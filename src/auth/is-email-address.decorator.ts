import { isEmail, ValidateBy, ValidationOptions } from 'class-validator';

// O isEmail lança URIError (vira 500) quando o texto tem surrogate solto; descarta antes de chamá-lo.
export function IsEmailAddress(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isEmailAddress',
      validator: {
        validate: (value: unknown) => typeof value === 'string' && !/\p{Surrogate}/u.test(value) && isEmail(value),
      },
    },
    options,
  );
}
