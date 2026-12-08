import { INestApplication } from '@nestjs/common';
import { createValidationPipe } from './validation';

// Configuração HTTP comum ao main.ts e aos testes: o mesmo pipe de validação (R7, R14).
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(createValidationPipe());
}
