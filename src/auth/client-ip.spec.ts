import { ClientIpRequest, resolveClientIp } from './client-ip';

describe('resolveClientIp', () => {
  it('usa o último valor de X-Forwarded-For, com espaços nas pontas aparados', () => {
    expect(resolveClientIp({ headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' } })).toBe('10.0.0.1');
    expect(resolveClientIp({ headers: { 'x-forwarded-for': '10.0.0.1 ,  10.0.0.2  ' } })).toBe('10.0.0.2');
  });

  it('junta um cabeçalho repetido em array e usa o último valor', () => {
    expect(resolveClientIp({ headers: { 'x-forwarded-for': ['203.0.113.9', '10.0.0.3'] } })).toBe('10.0.0.3');
  });

  it('aceita IPv6 e devolve como veio', () => {
    expect(resolveClientIp({ headers: { 'x-forwarded-for': '2001:db8::1' } })).toBe('2001:db8::1');
  });

  it('converte ::ffff:a.b.c.d em a.b.c.d, sem diferenciar maiúsculas', () => {
    expect(resolveClientIp({ headers: { 'x-forwarded-for': '::ffff:10.1.2.3' } })).toBe('10.1.2.3');
    expect(resolveClientIp({ headers: { 'x-forwarded-for': '::FFFF:10.1.2.3' } })).toBe('10.1.2.3');
  });

  it('cai no par TCP quando o último valor de X-Forwarded-For é inválido', () => {
    const request: ClientIpRequest = {
      headers: { 'x-forwarded-for': '10.0.0.1, not-an-ip' },
      socket: { remoteAddress: '::ffff:127.0.0.1' },
    };
    expect(resolveClientIp(request)).toBe('127.0.0.1');
  });

  it('usa o par TCP sem X-Forwarded-For', () => {
    expect(resolveClientIp({ headers: {}, socket: { remoteAddress: '192.0.2.7' } })).toBe('192.0.2.7');
  });

  it('devolve string vazia sem X-Forwarded-For e sem socket', () => {
    expect(resolveClientIp({ headers: {} })).toBe('');
  });
});
