import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { INVALID_SESSION_MESSAGE } from './auth.messages';
import type { AuthenticatedRequest, TokenPayload } from './auth.types';

// Exige Authorization: Bearer com JWT válido e guarda o sub em request.userId (R12).
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const [scheme, token] = typeof header === 'string' ? header.split(' ') : [];
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }
    try {
      const payload = await this.jwt.verifyAsync<TokenPayload>(token);
      if (typeof payload.sub !== 'string') {
        throw new Error('sub ausente');
      }
      request.userId = payload.sub;
    } catch {
      throw new UnauthorizedException(INVALID_SESSION_MESSAGE);
    }
    return true;
  }
}
