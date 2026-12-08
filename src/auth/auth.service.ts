import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { EmailTakenError, StoredUser, UsersRepository } from '../users/users.repository';
import { EMAIL_TAKEN_MESSAGE, INVALID_CREDENTIALS_MESSAGE, INVALID_SESSION_MESSAGE } from './auth.messages';
import type { LoginResult, PublicUser, TokenPayload } from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { hashPassword, verifyPassword } from './password';

// Só estes três campos saem do serviço: nunca a senha nem o hash (R9).
function toPublicUser(user: StoredUser): PublicUser {
  return { id: user.id, name: user.name, email: user.email };
}

@Injectable()
export class AuthService {
  // Hash de comparação para e-mail inexistente: o tempo do 401 fica parecido (R11).
  private readonly dummyHash = hashPassword('senha-de-comparacao');

  constructor(
    private readonly users: UsersRepository,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<PublicUser> {
    if (await this.users.findByEmail(dto.email)) {
      throw new ConflictException(EMAIL_TAKEN_MESSAGE);
    }
    try {
      const passwordHash = await hashPassword(dto.password);
      const user = await this.users.create({ name: dto.name, email: dto.email, passwordHash });
      return toPublicUser(user);
    } catch (error) {
      if (error instanceof EmailTakenError) {
        throw new ConflictException(EMAIL_TAKEN_MESSAGE);
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.users.findByEmail(dto.email);
    const stored = user ? user.passwordHash : await this.dummyHash;
    const valid = await verifyPassword(dto.password, stored);
    if (!user || !valid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
    }
    const payload: TokenPayload = { sub: user.id };
    const accessToken = await this.jwt.signAsync(payload);
    return { accessToken, user: toPublicUser(user) };
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }
    return toPublicUser(user);
  }
}
