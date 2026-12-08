import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthModule } from '../auth/auth.module';
import { Clock } from '../auth/clock';
import { HealthModule } from '../health/health.module';
import { InMemoryUsersRepository } from '../users/in-memory-users.repository';
import { UsersModule } from '../users/users.module';
import { UsersRepository } from '../users/users.repository';
import { configureApp } from '../app.setup';

export interface TestApp {
  app: INestApplication;
  users: InMemoryUsersRepository;
}

export interface TestAppOptions {
  // Relógio em ms usado pelo limite de tentativas; sem ele, vale Date.now().
  now?: () => number;
}

// Sobe o app em memória sem AppModule: sem banco e sem a checagem de ambiente do main.ts (R14).
export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const users = new InMemoryUsersRepository();
  let builder = Test.createTestingModule({
    imports: [HealthModule, UsersModule, AuthModule],
  }).overrideProvider(UsersRepository).useValue(users);
  if (options.now) {
    builder = builder.overrideProvider(Clock).useValue({ now: options.now });
  }
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  return { app, users };
}
