import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { FitsVarchar } from '../fits-varchar.decorator';
import { MaxUtf8Bytes } from '../max-utf8-bytes.decorator';
import { normalizeEmail, trim } from './transforms';

export class RegisterDto {
  @Transform(trim)
  @IsString({ message: 'O nome deve ser um texto.' })
  @Length(1, 100, { message: 'O nome deve ter de 1 a 100 caracteres.' })
  @FitsVarchar(100, { message: 'O nome deve ter no máximo 100 caracteres, sem caractere nulo.' })
  name: string;

  @Transform(normalizeEmail)
  @IsString({ message: 'O e-mail deve ser um texto.' })
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @MaxLength(254, { message: 'O e-mail deve ter no máximo 254 caracteres.' })
  email: string;

  @IsString({ message: 'A senha deve ser um texto.' })
  @Length(8, 72, { message: 'A senha deve ter de 8 a 72 caracteres.' })
  @MaxUtf8Bytes(72, { message: 'A senha deve ter no máximo 72 bytes.' })
  password: string;
}
