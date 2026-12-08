import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './database.options';

// Usado só pelo CLI do TypeORM: npm run migration:run (depois de npm run build).
export default new DataSource(buildDataSourceOptions(process.env.DATABASE_URL ?? ''));
