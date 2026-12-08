import { INestApplication } from '@nestjs/common';
import { InvalidJsonFilter } from './http/invalid-json.filter';
import { createValidationPipe } from './validation';

// Configuração HTTP comum ao main.ts e aos testes: o mesmo pipe e o mesmo filtro (R7, R14).
export function configureApp(app: INestApplication): void {
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new InvalidJsonFilter());
}
