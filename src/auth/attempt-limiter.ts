import { Injectable } from '@nestjs/common';
import { Clock } from './clock';

export const LOGIN_MAX_FAILURES = 20;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const REGISTER_MAX_CALLS = 30;
export const REGISTER_WINDOW_MS = 60 * 60 * 1000;

// Contador por chave com janela fixa, que começa no primeiro evento contado (R3).
export class FixedWindowCounter {
  entries = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  isBlocked(key: string, now: number): boolean {
    this.expire(key, now);
    const entry = this.entries.get(key);
    return entry !== undefined && entry.count >= this.limit;
  }

  hit(key: string, now: number): void {
    this.expire(key, now);
    const entry = this.entries.get(key);
    if (entry) {
      entry.count += 1;
    } else {
      this.entries.set(key, { start: now, count: 1 });
    }
  }

  // Descarta a entrada vencida no acesso, sem timer (R3).
  private expire(key: string, now: number): void {
    const entry = this.entries.get(key);
    if (entry && now - entry.start >= this.windowMs) {
      this.entries.delete(key);
    }
  }
}

// Contagens separadas de login e cadastro, por IP, na memória do processo (R2).
@Injectable()
export class AttemptLimiter {
  login = new FixedWindowCounter(LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS);
  register = new FixedWindowCounter(REGISTER_MAX_CALLS, REGISTER_WINDOW_MS);

  constructor(private readonly clock: Clock) {}

  isLoginBlocked(ip: string): boolean {
    return this.login.isBlocked(ip, this.clock.now());
  }

  recordLoginFailure(ip: string): void {
    this.login.hit(ip, this.clock.now());
  }

  isRegisterBlocked(ip: string): boolean {
    return this.register.isBlocked(ip, this.clock.now());
  }

  recordRegisterCall(ip: string): void {
    this.register.hit(ip, this.clock.now());
  }
}
