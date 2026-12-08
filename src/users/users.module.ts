import { Module } from '@nestjs/common';
import { TypeOrmUsersRepository } from './typeorm-users.repository';
import { UsersRepository } from './users.repository';

@Module({
  providers: [{ provide: UsersRepository, useClass: TypeOrmUsersRepository }],
  exports: [UsersRepository],
})
export class UsersModule {}
