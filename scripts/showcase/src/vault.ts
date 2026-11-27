// Segredos da execução (spec showcase-capture: credenciais nunca
// persistidas). Tudo o que é lido dos Secrets ou gerado aqui é registrado
// para que logs sejam redigidos e telas com segredo visível sejam recusadas.
import { randomBytes } from 'node:crypto';

const secrets = new Set<string>();

export function remember(value: string): string {
  if (value && value.length >= 6) {
    secrets.add(value);
    // formas derivadas que também podem aparecer em texto
    secrets.add(Buffer.from(value).toString('base64'));
  }
  return value;
}

export function generatePassword(): string {
  // letras, dígitos e símbolo: atende à política de senha do GitLab
  return remember(`Sc-${randomBytes(18).toString('base64url')}!9`);
}

export function redact(text: string): string {
  let out = text;
  for (const s of secrets) out = out.split(s).join('***');
  return out;
}

export function containsSecret(text: string): boolean {
  for (const s of secrets) if (text.includes(s)) return true;
  return false;
}
