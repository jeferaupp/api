import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildDataSourceOptions } from './database.options';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...buildDataSourceOptions(process.env.DATABASE_URL ?? ''),
        // Aplica as migrations pendentes antes de o app aceitar requisições (R6).
        migrationsRun: true,
      }),
    }),
  ],
})
export class DatabaseModule {}
