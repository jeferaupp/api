import { Body, Controller, Get, HttpCode, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { AttemptLimiter } from './attempt-limiter';
import { LoginAttemptsGuard, RegisterAttemptsGuard } from './attempt-limit.guard';
import { JwtAuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { resolveClientIp } from './client-ip';
import type { ClientIpRequest } from './client-ip';
import type { AuthenticatedRequest, LoginResult, PublicUser } from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly limiter: AttemptLimiter,
  ) {}

  @Post('register')
  @UseGuards(RegisterAttemptsGuard)
  register(@Body() dto: RegisterDto): Promise<PublicUser> {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(LoginAttemptsGuard)
  async login(@Body() dto: LoginDto, @Req() request: ClientIpRequest): Promise<LoginResult> {
    try {
      return await this.auth.login(dto);
    } catch (error) {
      // Só o 401 de credenciais conta; o await acima faz a rejeição chegar aqui (R4).
      if (error instanceof UnauthorizedException) {
        this.limiter.recordLoginFailure(resolveClientIp(request));
      }
      throw error;
    }
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Req() request: AuthenticatedRequest): Promise<PublicUser> {
    return this.auth.me(request.userId ?? '');
  }
}
