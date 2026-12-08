import { isIP, isIPv4 } from 'node:net';

// Só o que o IP do cliente precisa do request: cabeçalhos e endereço do par TCP (R1).
export interface ClientIpRequest {
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

const MAPPED_IPV4_PREFIX = '::ffff:';

// Converte ::ffff:a.b.c.d em a.b.c.d, para que o mesmo cliente tenha uma só chave (R1).
export function normalizeIp(ip: string): string {
  if (ip.slice(0, MAPPED_IPV4_PREFIX.length).toLowerCase() === MAPPED_IPV4_PREFIX) {
    const rest = ip.slice(MAPPED_IPV4_PREFIX.length);
    if (isIPv4(rest)) {
      return rest;
    }
  }
  return ip;
}

// Usa o último valor válido de X-Forwarded-For; sem ele, ou com ele inválido, o par TCP (R1).
export function resolveClientIp(request: ClientIpRequest): string {
  const header = request.headers['x-forwarded-for'];
  const value = Array.isArray(header) ? header.join(',') : header;
  if (value) {
    const last = value.split(',').pop()?.trim() ?? '';
    if (isIP(last) !== 0) {
      return normalizeIp(last);
    }
  }
  return normalizeIp(request.socket?.remoteAddress ?? '');
}
