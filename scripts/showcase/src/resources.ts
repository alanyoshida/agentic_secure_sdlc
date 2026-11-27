// Recursos de demonstração (design D7): criados no setup, removidos no
// cleanup - inclusive depois de falha - e o cleanup é idempotente.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEMO, HARBOR_REGISTRY, HOOK_URL, SEED_DIR, SEED_REWRITES } from './config.ts';
import { kubectl, listWorkflows } from './kube.ts';
import { generatePassword, remember } from './vault.ts';
import type { Env } from './env.ts';
import { log, warn } from './log.ts';

export interface Demo {
  projectId: number;
  userPassword: string;
}

const SEED_FILES = ['README.md', 'hello.sh', 'Dockerfile', '.gitlab-ci.yml', 'ci/gate-poll.sh'];

/** Conteúdo de example-app com os nomes do demo-app trocados por showcase. */
export function seedFiles(): Array<{ path: string; content: string }> {
  return SEED_FILES.map((path) => {
    let content = readFileSync(join(SEED_DIR, path), 'utf8');
    for (const [from, to] of SEED_REWRITES) content = content.split(from).join(to);
    return { path, content };
  });
}

export async function setup(env: Env): Promise<Demo> {
  const { gitlab } = env;
  const project = await gitlab.api<any>('POST', '/projects', {
    name: DEMO.projectName,
    visibility: 'private',
    default_branch: 'main',
    description: 'Recursos de demonstração da captura de screenshots (removido ao final).',
  });
  const auth = remember(Buffer.from(`${env.creds.robotUser}:${env.creds.robotPass}`).toString('base64'));
  for (const [key, value, masked] of [
    ['HARBOR_REGISTRY', HARBOR_REGISTRY, false],
    ['HARBOR_REGISTRY_AUTH', auth, true],
  ] as const) {
    await gitlab.api('POST', `/projects/${project.id}/variables`, { key, value, masked, protected: false });
  }
  await gitlab.api('POST', `/projects/${project.id}/hooks`, {
    url: HOOK_URL,
    merge_requests_events: true,
    push_events: false,
    enable_ssl_verification: false,
    description: 'security gate + LLM review (showcase)',
  });
  // conta dedicada só para o login do navegador: sem a senha do root
  const userPassword = generatePassword();
  const user = await gitlab.api<any>('POST', '/users', {
    username: DEMO.user,
    name: 'Showcase',
    email: 'showcase@example.invalid',
    password: userPassword,
    skip_confirmation: true,
  });
  // Reporter: vê pipelines e MRs, não altera nada
  await gitlab.api('POST', `/projects/${project.id}/members`, { user_id: user.id, access_level: 20 });
  log(`setup: projeto ${DEMO.projectPath}, variáveis de CI, webhook de MR e usuário ${DEMO.user} criados`);
  return { projectId: project.id, userPassword };
}

/** Remove tudo o que a captura cria. Não lança: reporta o que não conseguiu. */
export async function cleanup(env: Env): Promise<string[]> {
  const errors: string[] = [];
  const step = async (what: string, fn: () => Promise<unknown>) => {
    try {
      const r = await fn();
      if (r) log(`cleanup: ${what}`);
    } catch (e) {
      errors.push(`${what}: ${(e as Error).message}`);
      warn(`cleanup falhou em "${what}": ${(e as Error).message}`);
    }
  };

  const project = await env.gitlab.project(DEMO.projectPath).catch(() => undefined);
  await step('workflows de demonstração removidos', async () => {
    const names = (await listWorkflows())
      .filter((w) => w.params.repo_url?.includes(`/${DEMO.projectPath}.git`) || (project && w.params.project_id === String(project.id)))
      .map((w) => w.name);
    if (names.length) await kubectl(['-n', 'cicd', 'delete', 'workflow', ...names, '--wait=false']);
    return names.length;
  });
  await step(`pod ${DEMO.cranePod} removido`, async () =>
    (await kubectl(['-n', 'cicd', 'delete', 'pod', DEMO.cranePod, '--ignore-not-found', '--wait=false'])).trim(),
  );
  await step(`projeto ${DEMO.projectPath} removido`, () => env.gitlab.deleteProject(DEMO.projectPath));
  await step(`sobras de exclusão adiada de ${DEMO.projectPath} removidas`, async () => {
    const [ns, name] = [DEMO.projectPath.split('/')[0], DEMO.projectPath.split('/')[1]];
    const left = await env.gitlab.scheduledLeftovers(ns, name);
    for (const p of left) await env.gitlab.purgeScheduled(p.id);
    return left.length;
  });
  await step(`usuário ${DEMO.user} removido`, () => env.gitlab.deleteUser(DEMO.user));
  await step(`repositório ${DEMO.harborProject}/${DEMO.harborRepo} removido do Harbor`, () =>
    env.harbor.deleteRepository(DEMO.harborProject, DEMO.harborRepo),
  );
  await step('cards [showcase] removidos do Kanzo', async () => {
    const ids = await env.kanzo.findTasks(DEMO.agentProject, '[showcase]');
    for (const id of ids) await env.kanzo.call('delete_task', { id });
    return ids.length;
  });
  await step(`proposta de demonstração removida da main de ${DEMO.agentRepo}`, () => removeAgentProposal(env));
  return errors;
}

/** O agente commita a proposta direto na main do workspace; a remoção é
 *  um commit novo (exceção registrada no spec de limpeza). */
async function removeAgentProposal(env: Env): Promise<number> {
  const ws = await env.gitlab.project(DEMO.agentRepo);
  if (!ws) return 0;
  const tree = await env.gitlab
    .api<any[]>('GET', `/projects/${ws.id}/repository/tree?path=openspec/changes&per_page=100`)
    .catch(() => [] as any[]);
  const dirs = tree.filter((e) => e.type === 'tree' && DEMO.changeDirPattern.test(e.name)).map((e) => e.path);
  if (!dirs.length) return 0;
  const actions = [];
  for (const dir of dirs) {
    const files = await env.gitlab.api<any[]>('GET', `/projects/${ws.id}/repository/tree?path=${encodeURIComponent(dir)}&recursive=true&per_page=100`);
    for (const f of files.filter((x) => x.type === 'blob')) actions.push({ action: 'delete' as const, file_path: f.path });
  }
  await env.gitlab.commit(ws.id, 'main', '[showcase] remove a proposta de demonstração', actions);
  return dirs.length;
}
