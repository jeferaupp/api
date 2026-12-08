import { buildDataSourceOptions, MIGRATIONS } from './database.options';
import { CreateUsersTable1796601600000 } from './migrations/1796601600000-CreateUsersTable';

describe('buildDataSourceOptions', () => {
  it('usa PostgreSQL, a URL recebida, as migrations e synchronize: false', () => {
    const options = buildDataSourceOptions('postgres://api:api@api-db:5432/api');
    expect(options).toMatchObject({
      type: 'postgres',
      url: 'postgres://api:api@api-db:5432/api',
      synchronize: false,
    });
    expect(options.migrations).toBe(MIGRATIONS);
    expect(MIGRATIONS).toContain(CreateUsersTable1796601600000);
  });
});
