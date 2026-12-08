import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { missingEnv } from './config/env';

async function bootstrap(): Promise<void> {
  const missing = missingEnv();
  if (missing.length > 0) {
    for (const name of missing) {
      console.error(`Erro: a variável de ambiente ${name} é obrigatória e está ausente ou vazia.`);
    }
    process.exit(1);
  }
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  app.enableShutdownHooks();
  await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
}

void bootstrap();
