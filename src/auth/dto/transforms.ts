import { TransformFnParams } from 'class-transformer';

// Só mexe em strings: outro tipo segue intacto e cai na validação de tipo (400).
export function trim({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export function normalizeEmail({ value }: TransformFnParams): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}
