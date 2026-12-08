import { randomUUID } from 'node:crypto';
import { EmailTakenError, NewUser, StoredUser, UsersRepository } from './users.repository';

// Dublê usado nos testes: guarda os usuários num Map, sem PostgreSQL.
export class InMemoryUsersRepository extends UsersRepository {
  readonly users = new Map<string, StoredUser>();

  async findByEmail(email: string): Promise<StoredUser | null> {
    return [...this.users.values()].find((user) => user.email === email) ?? null;
  }

  async findById(id: string): Promise<StoredUser | null> {
    return this.users.get(id) ?? null;
  }

  async create(user: NewUser): Promise<StoredUser> {
    if (await this.findByEmail(user.email)) {
      throw new EmailTakenError();
    }
    const stored = { id: randomUUID(), ...user };
    this.users.set(stored.id, stored);
    return stored;
  }
}
