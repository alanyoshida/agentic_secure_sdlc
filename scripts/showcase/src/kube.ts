// kubectl com contexto fixo, leitura de Secrets e port-forwards locais.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import { KUBE_CONTEXT } from './config.ts';
import { remember, redact } from './vault.ts';

const exec = promisify(execFile);

export async function kubectl(args: string[], input?: string): Promise<string> {
  const full = ['--context', KUBE_CONTEXT, ...args];
  if (input === undefined) {
    try {
      const { stdout } = await exec('kubectl', full, { maxBuffer: 32 * 1024 * 1024 });
      return stdout;
    } catch (e: any) {
      throw new Error(redact(`kubectl ${args.join(' ')}: ${e.stderr || e.message}`.trim()));
    }
  }
  return new Promise((resolve, reject) => {
    const p = spawn('kubectl', full, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) =>
      code === 0 ? resolve(out) : reject(new Error(redact(`kubectl ${args.join(' ')}: ${err || out}`.trim()))),
    );
    p.stdin.end(input);
  });
}

/** Resultado de um comando que deve falhar (ex.: admissão negada). */
export async function kubectlExpectFailure(args: string[]): Promise<{ ok: boolean; output: string }> {
  try {
    const out = await exec('kubectl', ['--context', KUBE_CONTEXT, ...args]);
    return { ok: true, output: out.stdout + out.stderr };
  } catch (e: any) {
    return { ok: false, output: redact(`${e.stdout ?? ''}${e.stderr ?? ''}`) };
  }
}

/** Lê uma chave de Secret e a registra no cofre (nunca é impressa). */
export async function readSecret(ns: string, name: string, key: string): Promise<string> {
  const b64 = await kubectl(['-n', ns, 'get', 'secret', name, '-o', `go-template={{index .data "${key}"}}`]);
  const value = Buffer.from(b64.trim(), 'base64').toString('utf8');
  if (!value) throw new Error(`Secret ${ns}/${name} sem a chave ${key}`);
  return remember(value);
}

export interface Forward {
  url: string;
  port: number;
  close(): void;
}

const forwards: ChildProcess[] = [];

/** kubectl port-forward em 127.0.0.1; porta local aleatória salvo se fixada. */
export function portForward(ns: string, svc: string, port: number, localPort = 0): Promise<Forward> {
  return new Promise((resolve, reject) => {
    const p = spawn(
      'kubectl',
      ['--context', KUBE_CONTEXT, '-n', ns, 'port-forward', '--address', '127.0.0.1', `svc/${svc}`, `${localPort || ''}:${port}`],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    forwards.push(p);
    let err = '';
    const timer = setTimeout(() => reject(new Error(`port-forward ${ns}/${svc}: sem resposta em 20s ${err}`)), 20_000);
    p.stderr.on('data', (d) => (err += d));
    p.stdout.on('data', (d: Buffer) => {
      const m = /Forwarding from 127\.0\.0\.1:(\d+)/.exec(d.toString());
      if (m) {
        clearTimeout(timer);
        const lp = Number(m[1]);
        resolve({ url: `http://127.0.0.1:${lp}`, port: lp, close: () => p.kill() });
      }
    });
    p.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`port-forward ${ns}/${svc} encerrou (${code}): ${err.trim()}`));
    });
  });
}

export function closeAllForwards(): void {
  for (const p of forwards) if (p.exitCode === null) p.kill();
}

export async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

/** Repete fn até devolver um valor definido ou estourar o prazo. */
export async function waitFor<T>(what: string, timeoutMs: number, fn: () => Promise<T | undefined>, everyMs = 10_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v !== undefined) return v;
    if (Date.now() > deadline) throw new Error(`tempo esgotado (${Math.round(timeoutMs / 60_000)} min) esperando ${what}`);
    await sleep(everyMs);
  }
}

interface WorkflowParam {
  name: string;
  value?: string;
}
export interface Workflow {
  name: string;
  template: string;
  phase: string;
  params: Record<string, string>;
  created: string;
}

/** Workflows do namespace cicd com seus parâmetros (para achar o de um commit/MR). */
export async function listWorkflows(): Promise<Workflow[]> {
  const raw = JSON.parse(await kubectl(['-n', 'cicd', 'get', 'workflows', '-o', 'json']));
  return raw.items.map((w: any) => ({
    name: w.metadata.name,
    template: w.spec.workflowTemplateRef?.name ?? '',
    phase: w.status?.phase ?? 'Pending',
    created: w.metadata.creationTimestamp,
    params: Object.fromEntries(((w.spec.arguments?.parameters ?? []) as WorkflowParam[]).map((p) => [p.name, p.value ?? ''])),
  }));
}
