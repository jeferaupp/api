import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsEmailAddress } from '../is-email-address.decorator';
import { MaxUtf8Bytes } from '../max-utf8-bytes.decorator';
import { normalizeEmail } from './transforms';

export class LoginDto {
  @Transform(normalizeEmail)
  @IsString({ message: 'O e-mail deve ser um texto.' })
  @IsEmailAddress({ message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'O e-mail deve ter no máximo 254 caracteres.' })
  email: string;

  @IsString({ message: 'A senha deve ser um texto.' })
  @IsNotEmpty({ message: 'Informe a senha.' })
  @MaxUtf8Bytes(72, { message: 'A senha deve ter no máximo 72 bytes.' })
  password: string;
}
