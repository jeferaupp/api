import { Clock } from './clock';
import {
  AttemptLimiter,
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
  REGISTER_MAX_CALLS,
  REGISTER_WINDOW_MS,
} from './attempt-limiter';

describe('AttemptLimiter', () => {
  let current: number;
  let limiter: AttemptLimiter;

  beforeEach(() => {
    current = 1_000_000;
    limiter = new AttemptLimiter({ now: () => current } as Clock);
  });

  function failLogin(ip: string, times: number): void {
    for (let i = 0; i < times; i++) {
      limiter.recordLoginFailure(ip);
    }
  }

  function callRegister(ip: string, times: number): void {
    for (let i = 0; i < times; i++) {
      limiter.recordRegisterCall(ip);
    }
  }

  it('bloqueia o login na 20ª falha e não bloqueia outro IP', () => {
    failLogin('10.0.0.1', LOGIN_MAX_FAILURES - 1);
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(false);
    limiter.recordLoginFailure('10.0.0.1');
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(true);
    expect(limiter.isLoginBlocked('10.0.0.2')).toBe(false);
  });

  it('mantém o login bloqueado até 1 ms antes do fim da janela e libera no fim', () => {
    const start = current;
    failLogin('10.0.0.1', LOGIN_MAX_FAILURES);
    current = start + LOGIN_WINDOW_MS - 1;
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(true);
    current = start + LOGIN_WINDOW_MS;
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(false);
    failLogin('10.0.0.1', LOGIN_MAX_FAILURES - 1);
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(false);
  });

  it('começa a janela no primeiro evento contado', () => {
    const start = current;
    failLogin('10.0.0.1', 10);
    current = start + 10 * 60 * 1000;
    failLogin('10.0.0.1', 10);
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(true);
    current = start + LOGIN_WINDOW_MS;
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(false);
  });

  it('bloqueia o cadastro na 30ª chamada e libera no fim da janela de 1 hora', () => {
    const start = current;
    callRegister('10.0.0.1', REGISTER_MAX_CALLS - 1);
    expect(limiter.isRegisterBlocked('10.0.0.1')).toBe(false);
    limiter.recordRegisterCall('10.0.0.1');
    expect(limiter.isRegisterBlocked('10.0.0.1')).toBe(true);
    current = start + REGISTER_WINDOW_MS - 1;
    expect(limiter.isRegisterBlocked('10.0.0.1')).toBe(true);
    current = start + REGISTER_WINDOW_MS;
    expect(limiter.isRegisterBlocked('10.0.0.1')).toBe(false);
  });

  it('mantém contagens separadas de login e cadastro', () => {
    failLogin('10.0.0.1', LOGIN_MAX_FAILURES);
    expect(limiter.isLoginBlocked('10.0.0.1')).toBe(true);
    expect(limiter.isRegisterBlocked('10.0.0.1')).toBe(false);
    callRegister('10.0.0.2', REGISTER_MAX_CALLS);
    expect(limiter.isRegisterBlocked('10.0.0.2')).toBe(true);
    expect(limiter.isLoginBlocked('10.0.0.2')).toBe(false);
  });
});
