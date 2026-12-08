import { missingEnv } from './env';

describe('missingEnv', () => {
  it('não acusa nada quando as duas variáveis existem', () => {
    expect(missingEnv({ DATABASE_URL: 'postgres://x', JWT_SECRET: 's' })).toEqual([]);
  });

  it('acusa variável ausente', () => {
    expect(missingEnv({ DATABASE_URL: 'postgres://x' })).toEqual(['JWT_SECRET']);
  });

  it('acusa variável vazia ou só com espaços', () => {
    expect(missingEnv({ DATABASE_URL: '', JWT_SECRET: '  ' })).toEqual(['DATABASE_URL', 'JWT_SECRET']);
  });
});
