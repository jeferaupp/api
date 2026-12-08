import { hashPassword, verifyPassword } from './password';

describe('hashPassword e verifyPassword', () => {
  it('gera hash diferente da senha e com sal aleatório', async () => {
    const first = await hashPassword('segredo123');
    const second = await hashPassword('segredo123');
    expect(first).not.toContain('segredo123');
    expect(first.startsWith('scrypt$')).toBe(true);
    expect(first).not.toBe(second);
  });

  it('aceita a senha certa e recusa a errada', async () => {
    const stored = await hashPassword('segredo123');
    await expect(verifyPassword('segredo123', stored)).resolves.toBe(true);
    await expect(verifyPassword('outra-senha', stored)).resolves.toBe(false);
  });

  it('recusa hash em formato desconhecido', async () => {
    await expect(verifyPassword('segredo123', 'texto-qualquer')).resolves.toBe(false);
  });
});
