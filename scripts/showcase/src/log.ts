// Logger que redige qualquer valor secreto conhecido antes de imprimir.
import { redact } from './vault.ts';

const ts = () => new Date().toISOString().slice(11, 19);
const fmt = (args: unknown[]) =>
  redact(args.map((a) => (a instanceof Error ? a.message : typeof a === 'string' ? a : JSON.stringify(a))).join(' '));

export const log = (...args: unknown[]) => console.log(`[${ts()}]`, fmt(args));
export const warn = (...args: unknown[]) => console.warn(`[${ts()}] AVISO`, fmt(args));
export const fail = (...args: unknown[]) => console.error(`[${ts()}] ERRO`, fmt(args));
