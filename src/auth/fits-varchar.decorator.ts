import { ValidateBy, ValidationOptions } from 'class-validator';

// O varchar do PostgreSQL conta code points (o @Length do class-validator ignora U+FE0F).
export function FitsVarchar(min: number, max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'fitsVarchar',
      constraints: [min, max],
      validator: {
        validate: (value: unknown) => {
          if (typeof value !== 'string') return false;
          const length = [...value].length;
          return length >= min && length <= max;
        },
      },
    },
    options,
  );
}

// O PostgreSQL não grava U+0000. Tipo errado fica por conta do @IsString, para não repetir mensagem.
export function NoNullChar(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'noNullChar',
      validator: {
        validate: (value: unknown) => typeof value !== 'string' || !value.includes('\u0000'),
      },
    },
    options,
  );
}
