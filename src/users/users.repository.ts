export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
}

export interface NewUser {
  name: string;
  email: string;
  passwordHash: string;
}

// Lançado quando o e-mail já existe, inclusive pela violação do índice único (23505).
export class EmailTakenError extends Error {
  constructor() {
    super('E-mail já cadastrado');
    this.name = 'EmailTakenError';
  }
}

// Porta de acesso aos usuários: o TypeORM no app, um dublê em memória nos testes.
export abstract class UsersRepository {
  abstract findByEmail(email: string): Promise<StoredUser | null>;
  abstract findById(id: string): Promise<StoredUser | null>;
  abstract create(user: NewUser): Promise<StoredUser>;
}
