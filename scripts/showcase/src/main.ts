// Captura dos screenshots do site (change showcase-docs-site).
//   npm run capture            rodada completa: preflight -> setup -> cenários -> cleanup
//   npm run clean              só o cleanup (restos de uma rodada interrompida)
//   npm run preflight          só verifica o ambiente
//   tsx src/main.ts --setup-check   cria e remove os recursos de demonstração
//   tsx src/main.ts --only=a,b      roda só alguns cenários (diagnóstico)
import { closeAllForwards } from './kube.ts';
import { connect, preflight, type Env } from './env.ts';
import { cleanup, setup } from './resources.ts';
import { Camera } from './capture.ts';
import { SCENARIOS, type Ctx } from './scenarios.ts';
import { fail, log, warn } from './log.ts';

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');

async function run(): Promise<number> {
  await preflight();
  if (flag('--preflight')) return 0;

  const env: Env = await connect();
  if (flag('--clean')) {
    const errors = await cleanup(env);
    return errors.length ? 1 : 0;
  }

  // começa de um estado limpo, caso uma rodada anterior tenha sido interrompida
  const leftovers = await cleanup(env);
  if (leftovers.length) throw new Error(`restos de uma rodada anterior não puderam ser removidos; nada foi criado`);
  const cam = new Camera();
  const failed: Array<[string, string]> = [];
  const done: string[] = [];
  let cleanupErrors: string[] = [];
  try {
    const demo = await setup(env);
    const ctx: Ctx = { env, cam, demo, state: {} };
    // --setup-check: só cria e remove os recursos, sem cenários
    const selected = flag('--setup-check') ? [] : SCENARIOS.filter((s) => !only || only.includes(s.name));
    const started = new Set<string>();
    // inicia tudo que demora (pipelines, review, agente) antes de capturar
    for (const s of selected) {
      if (s.needs?.some((n) => !started.has(n) && selected.some((x) => x.name === n))) {
        failed.push([s.name, `depende de ${s.needs.join(', ')}, que não iniciou`]);
        continue;
      }
      try {
        log(`cenário ${s.name}: iniciando`);
        await s.start?.(ctx);
        started.add(s.name);
      } catch (e) {
        failed.push([s.name, (e as Error).message]);
        fail(`cenário ${s.name} falhou ao iniciar: ${(e as Error).message}`);
      }
    }
    for (const s of [...selected].sort((a, b) => a.captureOrder - b.captureOrder)) {
      if (!started.has(s.name)) continue;
      try {
        log(`cenário ${s.name}: capturando`);
        await s.capture(ctx);
        done.push(s.name);
      } catch (e) {
        failed.push([s.name, (e as Error).message]);
        fail(`cenário ${s.name} falhou: ${(e as Error).message}`);
      }
    }
  } finally {
    await cam.close();
    cleanupErrors = await cleanup(env);
    if (cleanupErrors.length) warn(`cleanup incompleto (${cleanupErrors.length}); rode "make showcase-clean"`);
  }

  if (!flag('--setup-check')) {
    log(`resumo: ${done.length} cenário(s) ok${done.length ? ` (${done.join(', ')})` : ''}`);
    for (const [name, why] of failed) fail(`cenário ${name}: ${why}`);
  }
  return failed.length || cleanupErrors.length ? 1 : 0;
}

run()
  .then((code) => {
    closeAllForwards();
    process.exit(code);
  })
  .catch((e) => {
    fail((e as Error).message);
    closeAllForwards();
    process.exit(1);
  });
