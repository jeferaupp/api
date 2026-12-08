import { ValidationPipe } from '@nestjs/common';

// O mesmo pipe vale para o main.ts e para os testes HTTP (R7, R14).
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({ whitelist: true, transform: true });
}
