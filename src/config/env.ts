// Variáveis obrigatórias: o app não sobe sem elas (R5).
export const REQUIRED_ENV = ['DATABASE_URL', 'JWT_SECRET'] as const;

export function missingEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  return REQUIRED_ENV.filter((name) => !env[name]?.trim());
}
