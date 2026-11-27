// Configuração da captura (change showcase-docs-site, design D6-D8).
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// O kubeconfig do host pode ter vários clusters kind e nenhum contexto
// ativo: todo kubectl leva o contexto explícito.
export const KUBE_CONTEXT = process.env.SHOWCASE_KUBE_CONTEXT ?? 'kind-poc-secure-sdlc';

export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const OUT_DIR = join(REPO_ROOT, 'site/src/assets/screenshots');
// telas de diagnóstico de uma rodada (ignoradas pelo git)
export const DEBUG_DIR = fileURLToPath(new URL('../.debug/', import.meta.url));

// Recursos de demonstração (D7): nomes fixos para limpeza idempotente.
export const DEMO = {
  projectName: 'showcase',
  projectPath: 'root/showcase',
  user: 'showcase',
  harborProject: 'apps',
  harborRepo: 'showcase',
  unsignedTag: 'unsigned',
  reviewBranch: 'showcase/llm-review',
  leakBranch: 'showcase/leaked-secret',
  agentProject: 'agent-workspace',
  agentRepo: 'root/agent-workspace',
  cardTitle: '[showcase] add a health check endpoint',
  // diretório da change que o agente cria: card-<N>-<slug do título>
  changeDirPattern: /^card-\d+-showcase-/,
  cranePod: 'showcase-crane',
};

// Fonte canônica do conteúdo do repo de demonstração: o pipeline de
// example-app vai até o sign. Os nomes fixos do demo-app são trocados para
// não publicar nada no repositório real.
export const SEED_DIR = join(REPO_ROOT, 'example-app');
export const SEED_REWRITES: Array<[string, string]> = [
  ['root/demo-app.git', `${DEMO.projectPath}.git`],
  ['apps/demo-app:', `apps/${DEMO.harborRepo}:`],
];

export const HOOK_URL = 'http://secrets-gate-eventsource-svc.cicd.svc.cluster.local:12000/mr';
export const HARBOR_REGISTRY = 'harbor.harbor.svc.cluster.local';

// Serviços acessados por port-forward em 127.0.0.1 (D6). O Kanzo valida o
// header Host e precisa exatamente de localhost:4242.
export const SERVICES = {
  gitlab: { ns: 'gitlab', svc: 'gitlab-webservice-default', port: 8181 },
  harbor: { ns: 'harbor', svc: 'harbor', port: 80 },
  argocd: { ns: 'argocd', svc: 'argocd-server', port: 80 },
  argo: { ns: 'cicd', svc: 'argo-workflows-server', port: 2746 },
  kanzo: { ns: 'cicd', svc: 'kanzo', port: 4242, localPort: 4242 },
} as const;

// Deployments que precisam estar prontos antes de qualquer recurso ser criado.
export const REQUIRED_DEPLOYMENTS: Array<[string, string]> = [
  ['gitlab', 'gitlab-webservice-default'],
  ['gitlab', 'gitlab-sidekiq-all-in-1-v2'],
  ['cicd', 'gitlab-runner'],
  ['cicd', 'argo-workflows-server'],
  ['cicd', 'argo-workflows-workflow-controller'],
  ['cicd', 'buildkitd'],
  ['cicd', 'kanzo'],
  ['cicd', 'kanban-agent'],
  ['harbor', 'harbor-core'],
  ['argocd', 'argocd-server'],
  ['kyverno', 'kyverno-admission-controller'],
];

export const REQUIRED_SECRETS: Array<[string, string]> = [
  ['cicd', 'gitlab-admin-token'],
  ['cicd', 'harbor-robot'],
  ['cicd', 'ocr-llm'],
  ['harbor', 'harbor-core'],
  ['argocd', 'argocd-initial-admin-secret'],
];

export const VIEWPORT = { width: 1440, height: 900 };

const MIN = 60_000;
export const TIMEOUTS = {
  pipeline: 15 * MIN,
  review: 12 * MIN,
  // o agente consulta o board a cada 30s e o propose tem até 10 min
  agent: 15 * MIN,
  scan: 5 * MIN,
  pod: 3 * MIN,
};
