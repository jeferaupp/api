import { Injectable } from '@nestjs/common';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { UserEntity } from './user.entity';
import { EmailTakenError, NewUser, StoredUser, UsersRepository } from './users.repository';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class TypeOrmUsersRepository extends UsersRepository {
  private readonly repository: Repository<UserEntity>;

  constructor(dataSource: DataSource) {
    super();
    this.repository = dataSource.getRepository(UserEntity);
  }

  findByEmail(email: string): Promise<StoredUser | null> {
    return this.repository.findOneBy({ email });
  }

  findById(id: string): Promise<StoredUser | null> {
    return this.repository.findOneBy({ id });
  }

  async create(user: NewUser): Promise<StoredUser> {
    try {
      return await this.repository.save(this.repository.create(user));
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new EmailTakenError();
      }
      throw error;
    }
  }
}
