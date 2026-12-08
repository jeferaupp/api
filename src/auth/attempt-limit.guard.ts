import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { AttemptLimiter } from './attempt-limiter';
import { LOGIN_RATE_LIMIT_MESSAGE } from './auth.messages';
import { ClientIpRequest, resolveClientIp } from './client-ip';

// Corpo do 429 completo e sem campos extras (R6).
function tooManyRequests(message: string): HttpException {
  return new HttpException({ statusCode: 429, message, error: 'Too Many Requests' }, HttpStatus.TOO_MANY_REQUESTS);
}

// Recusa o login com 429 antes da validação e das credenciais. Não conta nada: a falha é contada no controller (R4).
@Injectable()
export class LoginAttemptsGuard implements CanActivate {
  constructor(private readonly limiter: AttemptLimiter) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<ClientIpRequest>();
    if (this.limiter.isLoginBlocked(resolveClientIp(request))) {
      throw tooManyRequests(LOGIN_RATE_LIMIT_MESSAGE);
    }
    return true;
  }
}
