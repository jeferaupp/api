import { DataSource, QueryFailedError } from 'typeorm';
import { TypeOrmUsersRepository } from './typeorm-users.repository';
import { EmailTakenError } from './users.repository';

function repositoryThatFailsWith(error: Error): TypeOrmUsersRepository {
  const fakeRepository = {
    create: (value: object) => value,
    save: async () => {
      throw error;
    },
  };
  const fakeDataSource = { getRepository: () => fakeRepository } as unknown as DataSource;
  return new TypeOrmUsersRepository(fakeDataSource);
}

const newUser = { name: 'Ana', email: 'ana@ex.com', passwordHash: 'hash' };

describe('TypeOrmUsersRepository.create', () => {
  it('converte a violação do índice único (23505) em EmailTakenError', async () => {
    const driverError = Object.assign(new Error('duplicate key'), { code: '23505' });
    const repository = repositoryThatFailsWith(new QueryFailedError('INSERT', [], driverError));
    await expect(repository.create(newUser)).rejects.toBeInstanceOf(EmailTakenError);
  });

  it('repassa outros erros do banco', async () => {
    const driverError = Object.assign(new Error('other'), { code: '08006' });
    const failure = new QueryFailedError('INSERT', [], driverError);
    const repository = repositoryThatFailsWith(failure);
    await expect(repository.create(newUser)).rejects.toBe(failure);
  });
});
