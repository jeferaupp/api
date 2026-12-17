import 'reflect-metadata';
import type { Server } from 'node:http';
import { Logger } from '@nestjs/common';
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
  const server: Server = await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
  const address = server.address();
  if (address && typeof address !== 'string') {
    Logger.log(`API iniciada na porta ${address.port}`, 'Bootstrap');
  }
}

void bootstrap();
