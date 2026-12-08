import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '../testing/create-test-app';
import { LOGIN_WINDOW_MS } from './attempt-limiter';
import { LOGIN_RATE_LIMIT_MESSAGE } from './auth.messages';

const PASSWORD = 'segredo123';
const WRONG_PASSWORD = 'senha-errada';
const REGISTER_IP = '10.255.0.1';
const LOGIN_BLOCKED_BODY = { statusCode: 429, message: LOGIN_RATE_LIMIT_MESSAGE, error: 'Too Many Requests' };

describe('Limite de tentativas de login (HTTP)', () => {
  let app: INestApplication;
  let current: number;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'segredo-dos-testes';
    current = 1_000_000;
    ({ app } = await createTestApp({ now: () => current }));
    const response = await register(REGISTER_IP, { name: 'Ana', email: 'ana@ex.com', password: PASSWORD });
    expect(response.status).toBe(201);
  });

  afterEach(async () => {
    await app.close();
  });

  function register(ip: string, body: object) {
    return request(app.getHttpServer()).post('/auth/register').set('X-Forwarded-For', ip).send(body);
  }

  function login(ip: string | undefined, body: object) {
    const test = request(app.getHttpServer()).post('/auth/login');
    return (ip ? test.set('X-Forwarded-For', ip) : test).send(body);
  }

  async function failLogins(ip: string, times: number, email = 'ana@ex.com'): Promise<void> {
    for (let i = 0; i < times; i++) {
      const response = await login(ip, { email, password: WRONG_PASSWORD });
      expect(response.status).toBe(401);
    }
  }

  it('bloqueia o IP depois de 20 falhas, com senha certa e e-mail inexistente, sem afetar outro IP', async () => {
    const IP_A = '10.0.1.1';
    const IP_B = '10.0.1.2';
    await failLogins(IP_A, 20);

    const blocked = await login(IP_A, { email: 'ana@ex.com', password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(LOGIN_BLOCKED_BODY);
    expect(blocked.body.accessToken).toBeUndefined();

    const unknown = await login(IP_A, { email: 'ninguem@ex.com', password: PASSWORD });
    expect(unknown.status).toBe(429);
    expect(unknown.body).toEqual(LOGIN_BLOCKED_BODY);

    const other = await login(IP_B, { email: 'ana@ex.com', password: PASSWORD });
    expect(other.status).toBe(200);
  }, 30_000);

  it('não conta 200, 400 nem 429: só o 401 chega ao limite', async () => {
    const IP_C = '10.0.2.1';
    await failLogins(IP_C, 19);
    for (let i = 0; i < 5; i++) {
      const ok = await login(IP_C, { email: 'ana@ex.com', password: PASSWORD });
      expect(ok.status).toBe(200);
    }
    for (let i = 0; i < 3; i++) {
      const invalid = await login(IP_C, { email: 'ana@ex.com' });
      expect(invalid.status).toBe(400);
      expect(invalid.body).not.toHaveProperty('password');
    }
    await failLogins(IP_C, 1);

    const blocked = await login(IP_C, { email: 'ana@ex.com', password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(LOGIN_BLOCKED_BODY);
  }, 30_000);

  it('mantém o bloqueio até 1 ms antes do fim da janela de 15 minutos e libera no fim', async () => {
    const IP_D = '10.0.3.1';
    await failLogins(IP_D, 20);

    current += LOGIN_WINDOW_MS - 1;
    const stillBlocked = await login(IP_D, { email: 'ana@ex.com', password: PASSWORD });
    expect(stillBlocked.status).toBe(429);
    expect(stillBlocked.body).toEqual(LOGIN_BLOCKED_BODY);

    current += 1;
    const released = await login(IP_D, { email: 'ana@ex.com', password: PASSWORD });
    expect(released.status).toBe(200);
  }, 30_000);

  it('usa o último valor válido de X-Forwarded-For como IP contado', async () => {
    await failLogins('203.0.113.9, 10.0.5.1', 20);

    const blocked = await login('10.0.5.1', { email: 'ana@ex.com', password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(LOGIN_BLOCKED_BODY);

    const other = await login('203.0.113.9', { email: 'ana@ex.com', password: PASSWORD });
    expect(other.status).toBe(200);
  }, 30_000);

  it('usa o par TCP quando o último valor de X-Forwarded-For é inválido', async () => {
    await failLogins('10.0.5.2, not-an-ip', 20);

    const blockedByTcp = await login(undefined, { email: 'ana@ex.com', password: PASSWORD });
    expect(blockedByTcp.status).toBe(429);
    expect(blockedByTcp.body).toEqual(LOGIN_BLOCKED_BODY);

    const other = await login('10.0.5.2', { email: 'ana@ex.com', password: PASSWORD });
    expect(other.status).toBe(200);
  }, 30_000);

  it('trata ::ffff:a.b.c.d e a.b.c.d como o mesmo IP', async () => {
    await failLogins('::ffff:10.1.2.3', 20);

    const blocked = await login('10.1.2.3', { email: 'ana@ex.com', password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(LOGIN_BLOCKED_BODY);
  }, 30_000);

  it('não bloqueia GET /auth/me nem GET /health para um IP bloqueado no login', async () => {
    const IP_F = '10.0.6.1';
    const IP_G = '10.0.6.2';
    await failLogins(IP_F, 20);

    const session = await login(IP_G, { email: 'ana@ex.com', password: PASSWORD });
    expect(session.status).toBe(200);

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('X-Forwarded-For', IP_F)
      .set('Authorization', `Bearer ${session.body.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ name: 'Ana', email: 'ana@ex.com' });

    const health = await request(app.getHttpServer()).get('/health').set('X-Forwarded-For', IP_F);
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok' });
  }, 30_000);
});
