import { ValidateBy, ValidationOptions } from 'class-validator';

// Limite em bytes UTF-8 (R7): "ç" ou um emoji ocupam mais de um byte.
export function MaxUtf8Bytes(max: number, options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'maxUtf8Bytes',
      constraints: [max],
      validator: {
        validate: (value: unknown) => typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= max,
      },
    },
    options,
  );
}
