import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UsersModule } from '../users/users.module';
import { AttemptLimiter } from './attempt-limiter';
import { LoginAttemptsGuard, RegisterAttemptsGuard } from './attempt-limit.guard';
import { AuthController } from './auth.controller';
import { JwtAuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { Clock } from './clock';

const ONE_HOUR_IN_SECONDS = 3600;

@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({
      // Lido na criação do módulo: o main.ts já garantiu que JWT_SECRET existe (R5).
      useFactory: () => ({
        secret: process.env.JWT_SECRET,
        signOptions: { expiresIn: ONE_HOUR_IN_SECONDS },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, Clock, AttemptLimiter, LoginAttemptsGuard, RegisterAttemptsGuard],
})
export class AuthModule {}
