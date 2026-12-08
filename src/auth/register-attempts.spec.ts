import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '../testing/create-test-app';
import { InMemoryUsersRepository } from '../users/in-memory-users.repository';
import { REGISTER_WINDOW_MS } from './attempt-limiter';
import { REGISTER_RATE_LIMIT_MESSAGE } from './auth.messages';

const PASSWORD = 'segredo123';
const REGISTER_BLOCKED_BODY = { statusCode: 429, message: REGISTER_RATE_LIMIT_MESSAGE, error: 'Too Many Requests' };

describe('Limite de tentativas de cadastro (HTTP)', () => {
  let app: INestApplication;
  let users: InMemoryUsersRepository;
  let current: number;

  beforeEach(async () => {
    process.env.JWT_SECRET = 'segredo-dos-testes';
    current = 1_000_000;
    ({ app, users } = await createTestApp({ now: () => current }));
  });

  afterEach(async () => {
    await app.close();
  });

  function register(ip: string, body: object) {
    return request(app.getHttpServer()).post('/auth/register').set('X-Forwarded-For', ip).send(body);
  }

  function login(ip: string, body: object) {
    return request(app.getHttpServer()).post('/auth/login').set('X-Forwarded-For', ip).send(body);
  }

  it('bloqueia o IP na 31ª chamada, sem criar a conta, e aceita outro IP e o login do bloqueado', async () => {
    const IP_D = '10.1.0.1';
    const IP_E = '10.1.0.2';

    for (let i = 0; i < 10; i++) {
      const created = await register(IP_D, { name: 'Ana', email: `user${i}@ex.com`, password: PASSWORD });
      expect(created.status).toBe(201);
    }
    for (let i = 0; i < 10; i++) {
      const invalid = await register(IP_D, { email: `invalido${i}@ex.com`, password: PASSWORD });
      expect(invalid.status).toBe(400);
    }
    for (let i = 0; i < 10; i++) {
      const conflict = await register(IP_D, { name: 'Ana', email: 'user0@ex.com', password: PASSWORD });
      expect(conflict.status).toBe(409);
    }

    const blocked = await register(IP_D, { name: 'Ana', email: 'novo@ex.com', password: PASSWORD });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual(REGISTER_BLOCKED_BODY);
    await expect(users.findByEmail('novo@ex.com')).resolves.toBeNull();

    const other = await register(IP_E, { name: 'Ana', email: 'novo@ex.com', password: PASSWORD });
    expect(other.status).toBe(201);

    const session = await login(IP_D, { email: 'user1@ex.com', password: PASSWORD });
    expect(session.status).toBe(200);
  }, 30_000);

  it('libera o cadastro no fim da janela de 1 hora, e não antes', async () => {
    const IP_G = '10.1.1.1';
    for (let i = 0; i < 30; i++) {
      const invalid = await register(IP_G, { email: 'janela@ex.com', password: PASSWORD });
      expect(invalid.status).toBe(400);
    }

    current += REGISTER_WINDOW_MS - 1;
    const stillBlocked = await register(IP_G, { name: 'Ana', email: 'janela@ex.com', password: PASSWORD });
    expect(stillBlocked.status).toBe(429);
    expect(stillBlocked.body).toEqual(REGISTER_BLOCKED_BODY);

    current += 1;
    const released = await register(IP_G, { name: 'Ana', email: 'janela@ex.com', password: PASSWORD });
    expect(released.status).toBe(201);
  }, 30_000);

  it('não conta as respostas 429: a janela vence no tempo do primeiro evento', async () => {
    const IP_H = '10.1.2.1';
    const start = current;
    for (let i = 0; i < 30; i++) {
      const invalid = await register(IP_H, { email: 'retorno@ex.com', password: PASSWORD });
      expect(invalid.status).toBe(400);
    }
    for (let i = 0; i < 5; i++) {
      const blocked = await register(IP_H, { name: 'Ana', email: 'retorno@ex.com', password: PASSWORD });
      expect(blocked.status).toBe(429);
      expect(blocked.body).toEqual(REGISTER_BLOCKED_BODY);
    }

    current = start + REGISTER_WINDOW_MS;
    const released = await register(IP_H, { name: 'Ana', email: 'retorno@ex.com', password: PASSWORD });
    expect(released.status).toBe(201);
  }, 30_000);
});
