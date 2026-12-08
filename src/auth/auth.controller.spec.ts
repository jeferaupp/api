import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '../testing/create-test-app';
import { InMemoryUsersRepository } from '../users/in-memory-users.repository';

const PASSWORD = 'segredo123';
const FORBIDDEN_KEYS = ['password', 'passwordHash', 'password_hash'];

function expectNoSecrets(body: unknown): void {
  const text = JSON.stringify(body);
  for (const key of FORBIDDEN_KEYS) {
    expect(text).not.toContain(`"${key}"`);
  }
  expect(text).not.toContain(PASSWORD);
}

describe('AuthController (HTTP)', () => {
  let app: INestApplication;
  let users: InMemoryUsersRepository;

  beforeAll(async () => {
    process.env.JWT_SECRET = 'segredo-dos-testes';
    ({ app, users } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    users.users.clear();
  });

  function register(body: object) {
    return request(app.getHttpServer()).post('/auth/register').send(body);
  }

  function login(body: object) {
    return request(app.getHttpServer()).post('/auth/login').send(body);
  }

  async function registerAna(): Promise<void> {
    const response = await register({ name: 'Ana', email: 'ana@ex.com', password: PASSWORD });
    expect(response.status).toBe(201);
  }

  describe('POST /auth/register', () => {
    it('cadastra com 201, normaliza nome e e-mail e grava só o hash', async () => {
      const response = await register({ name: '  Ana  ', email: '  Ana@Ex.com ', password: PASSWORD });
      expect(response.status).toBe(201);
      expect(Object.keys(response.body).sort()).toEqual(['email', 'id', 'name']);
      expect(response.body).toMatchObject({ name: 'Ana', email: 'ana@ex.com' });
      expectNoSecrets(response.body);
      const stored = await users.findById(response.body.id);
      expect(stored?.passwordHash).toBeDefined();
      expect(stored?.passwordHash).not.toBe(PASSWORD);
      expect(stored?.passwordHash).not.toContain(PASSWORD);
    });

    it('devolve 409 para e-mail repetido com caixa diferente', async () => {
      await registerAna();
      const response = await register({ name: 'Outra Ana', email: 'ANA@EX.COM', password: PASSWORD });
      expect(response.status).toBe(409);
      expect(response.body).toEqual({
        statusCode: 409,
        message: 'Este e-mail já está cadastrado.',
        error: 'Conflict',
      });
    });

    it.each([
      ['name vazio', { name: '   ', email: 'ana@ex.com', password: PASSWORD }],
      ['name acima de 100 code points', { name: '❤️'.repeat(60), email: 'ana@ex.com', password: PASSWORD }],
      ['name com caractere nulo', { name: 'a\u0000b', email: 'ana@ex.com', password: PASSWORD }],
      ['e-mail inválido', { name: 'Ana', email: 'ana-sem-arroba', password: PASSWORD }],
      ['e-mail com surrogate solto', { name: 'Ana', email: 'a\ud800b@ex.com', password: PASSWORD }],
      ['senha curta', { name: 'Ana', email: 'ana@ex.com', password: 'curta' }],
      ['senha acima de 72 bytes', { name: 'Ana', email: 'ana@ex.com', password: 'ç'.repeat(37) }],
      ['campo ausente', { email: 'ana@ex.com', password: PASSWORD }],
      ['tipo errado', { name: 'Ana', email: 123, password: PASSWORD }],
    ])('devolve 400 para %s', async (_case, body) => {
      const response = await register(body);
      expect(response.status).toBe(400);
      expect(response.body.statusCode).toBe(400);
      expect(response.body.error).toBe('Bad Request');
      expect(Array.isArray(response.body.message)).toBe(true);
      expect(response.body.message.length).toBeGreaterThan(0);
      expect(users.users.size).toBe(0);
    });

    it.each([
      ['101 caracteres', 'a'.repeat(101), 'O nome deve ter de 1 a 100 caracteres.'],
      ['emojis acima de 100 code points', '❤️'.repeat(60), 'O nome deve ter de 1 a 100 caracteres.'],
      ['só espaços', '   ', 'O nome deve ter de 1 a 100 caracteres.'],
      ['caractere nulo', 'a\u0000b', 'O nome contém um caractere inválido.'],
    ])('devolve uma única mensagem para nome com %s', async (_case, name, message) => {
      const response = await register({ name, email: 'ana@ex.com', password: PASSWORD });
      expect(response.body.message).toEqual([message]);
    });

    it('não repete mensagens quando o nome está ausente', async () => {
      const response = await register({ email: 'ana@ex.com', password: PASSWORD });
      expect([...response.body.message].sort()).toEqual([
        'O nome deve ser um texto.',
        'O nome deve ter de 1 a 100 caracteres.',
      ]);
    });

    it('devolve 400 sem ecoar o corpo quando o JSON é malformado', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .set('Content-Type', 'application/json')
        .send(`{"name":"Ana","email":"ana@ex.com","password":${PASSWORD}}`);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        statusCode: 400,
        message: 'O corpo da requisição não é um JSON válido.',
        error: 'Bad Request',
      });
      expectNoSecrets(response.body);
    });

    it('mostra mensagens de validação em pt-BR', async () => {
      const response = await register({ name: 'Ana', email: 'ana@ex.com', password: 'curta' });
      expect(response.body.message).toContain('A senha deve ter de 8 a 72 caracteres.');
    });
  });

  describe('POST /auth/login', () => {
    it('devolve 200 com accessToken e user para credenciais corretas', async () => {
      await registerAna();
      const response = await login({ email: ' ANA@ex.com ', password: PASSWORD });
      expect(response.status).toBe(200);
      expect(typeof response.body.accessToken).toBe('string');
      expect(response.body.user).toMatchObject({ name: 'Ana', email: 'ana@ex.com' });
      expect(Object.keys(response.body.user).sort()).toEqual(['email', 'id', 'name']);
      expectNoSecrets(response.body);
    });

    it('devolve 401 com a mesma message para senha errada e e-mail inexistente', async () => {
      await registerAna();
      const wrongPassword = await login({ email: 'ana@ex.com', password: 'senha-errada' });
      const unknownEmail = await login({ email: 'ninguem@ex.com', password: PASSWORD });
      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(wrongPassword.body.message).toBe('E-mail ou senha inválidos.');
      expect(unknownEmail.body).toEqual(wrongPassword.body);
    });

    it('devolve 400 para corpo inválido', async () => {
      const response = await login({ email: 'ana@ex.com' });
      expect(response.status).toBe(400);
    });

    it('devolve 400 para e-mail com surrogate solto', async () => {
      const response = await login({ email: 'a\ud800b@ex.com', password: PASSWORD });
      expect(response.status).toBe(400);
      expect(response.body.message).toEqual(['Informe um e-mail válido.']);
    });
  });

  describe('GET /auth/me', () => {
    it('devolve 200 com o usuário do token', async () => {
      await registerAna();
      const { body } = await login({ email: 'ana@ex.com', password: PASSWORD });
      const response = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${body.accessToken}`);
      expect(response.status).toBe(200);
      expect(response.body).toEqual(body.user);
      expectNoSecrets(response.body);
    });

    it('devolve 401 sem cabeçalho Authorization', async () => {
      const response = await request(app.getHttpServer()).get('/auth/me');
      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Sessão inválida ou expirada. Entre novamente.');
    });

    it('devolve 401 com token inválido', async () => {
      const response = await request(app.getHttpServer()).get('/auth/me').set('Authorization', 'Bearer abc');
      expect(response.status).toBe(401);
    });

    it('devolve 401 quando o usuário do token não existe mais', async () => {
      await registerAna();
      const { body } = await login({ email: 'ana@ex.com', password: PASSWORD });
      users.users.clear();
      const response = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${body.accessToken}`);
      expect(response.status).toBe(401);
    });
  });
});
