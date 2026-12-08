import { ValidateBy, ValidationOptions } from 'class-validator';

// O varchar do PostgreSQL conta code points (o @Length ignora U+FE0F) e não grava U+0000.
export function FitsVarchar(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'fitsVarchar',
      constraints: [max],
      validator: {
        validate: (value: unknown) => typeof value === 'string' && [...value].length <= max && !value.includes('\u0000'),
      },
    },
    options,
  );
}
