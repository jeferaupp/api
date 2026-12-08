import { DataSourceOptions } from 'typeorm';
import { UserEntity } from '../users/user.entity';
import { CreateUsersTable1796601600000 } from './migrations/1796601600000-CreateUsersTable';

// Migrations listadas uma a uma: valem igual no Jest (ts) e no dist (js).
export const MIGRATIONS = [CreateUsersTable1796601600000];

export function buildDataSourceOptions(url: string): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    entities: [UserEntity],
    migrations: MIGRATIONS,
    synchronize: false,
  };
}
