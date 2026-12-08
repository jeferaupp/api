import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { HealthModule } from '../health/health.module';
import { InMemoryUsersRepository } from '../users/in-memory-users.repository';
import { UsersModule } from '../users/users.module';
import { UsersRepository } from '../users/users.repository';
import { configureApp } from '../app.setup';

export interface TestApp {
  app: INestApplication;
  users: InMemoryUsersRepository;
}

// Sobe o app em memória sem AppModule: sem banco e sem a checagem de ambiente do main.ts (R14).
export async function createTestApp(): Promise<TestApp> {
  const users = new InMemoryUsersRepository();
  const moduleRef = await Test.createTestingModule({
    imports: [HealthModule, UsersModule, AuthModule],
  })
    .overrideProvider(UsersRepository)
    .useValue(users)
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, users };
}
