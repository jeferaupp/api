import { Transform } from 'class-transformer';
import { IsString, Length, MaxLength } from 'class-validator';
import { FitsVarchar, NoNullChar } from '../fits-varchar.decorator';
import { IsEmailAddress } from '../is-email-address.decorator';
import { MaxUtf8Bytes } from '../max-utf8-bytes.decorator';
import { normalizeEmail, trim } from './transforms';

export class RegisterDto {
  @Transform(trim)
  @IsString({ message: 'O nome deve ser um texto.' })
  @FitsVarchar(1, 100, { message: 'O nome deve ter de 1 a 100 caracteres.' })
  @NoNullChar({ message: 'O nome contém um caractere inválido.' })
  name: string;

  @Transform(normalizeEmail)
  @IsString({ message: 'O e-mail deve ser um texto.' })
  @IsEmailAddress({ message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'O e-mail deve ter no máximo 254 caracteres.' })
  email: string;

  @IsString({ message: 'A senha deve ser um texto.' })
  @Length(8, 72, { message: 'A senha deve ter de 8 a 72 caracteres.' })
  @MaxUtf8Bytes(72, { message: 'A senha deve ter no máximo 72 bytes.' })
  password: string;
}
