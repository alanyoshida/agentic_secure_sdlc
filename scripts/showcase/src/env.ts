// Preflight e conexão com o ambiente: falha ANTES de criar qualquer
// recurso se o cluster ou um componente necessário não responder.
import { REQUIRED_DEPLOYMENTS, REQUIRED_SECRETS, SERVICES } from './config.ts';
import { kubectl, portForward, readSecret, type Forward } from './kube.ts';
import { GitLab } from './gitlab.ts';
import { Harbor } from './harbor.ts';
import { Kanzo } from './kanzo.ts';
import { remember } from './vault.ts';
import { log } from './log.ts';

export interface Env {
  urls: Record<keyof typeof SERVICES, string>;
  gitlab: GitLab;
  harbor: Harbor;
  kanzo: Kanzo;
  creds: {
    harborAdmin: string;
    argocdAdmin: string;
    robotUser: string;
    robotPass: string;
  };
  forwards: Forward[];
}

export async function preflight(): Promise<void> {
  const problems: string[] = [];
  try {
    await kubectl(['get', 'nodes', '-o', 'name']);
  } catch (e) {
    throw new Error(`cluster indisponível: ${(e as Error).message.split('\n')[0]}`);
  }
  await Promise.all(
    REQUIRED_DEPLOYMENTS.map(async ([ns, name]) => {
      try {
        const ready = await kubectl(['-n', ns, 'get', 'deploy', name, '-o', 'jsonpath={.status.readyReplicas}']);
        if (!(Number(ready) >= 1)) problems.push(`deployment ${ns}/${name} sem réplica pronta`);
      } catch {
        problems.push(`deployment ${ns}/${name} não encontrado`);
      }
    }),
  );
  await Promise.all(
    REQUIRED_SECRETS.map(async ([ns, name]) => {
      try {
        await kubectl(['-n', ns, 'get', 'secret', name, '-o', 'name']);
      } catch {
        problems.push(`secret ${ns}/${name} ausente`);
      }
    }),
  );
  if (problems.length) throw new Error(`preflight falhou:\n  - ${problems.sort().join('\n  - ')}`);
  log('preflight ok: cluster, componentes e secrets presentes');
}

export async function connect(): Promise<Env> {
  const forwards: Forward[] = [];
  const urls = {} as Env['urls'];
  for (const [key, s] of Object.entries(SERVICES) as Array<[keyof typeof SERVICES, (typeof SERVICES)[keyof typeof SERVICES]]>) {
    let fw: Forward;
    try {
      fw = await portForward(s.ns, s.svc, s.port, 'localPort' in s ? s.localPort : 0);
    } catch (e) {
      throw new Error(`${key} não respondeu ao port-forward: ${(e as Error).message}`);
    }
    forwards.push(fw);
    // Kanzo valida o Host: precisa ser exatamente localhost:4242
    urls[key] = key === 'kanzo' ? `http://localhost:${fw.port}` : fw.url;
  }
  const token = await readSecret('cicd', 'gitlab-admin-token', 'token');
  const creds = {
    harborAdmin: await readSecret('harbor', 'harbor-core', 'HARBOR_ADMIN_PASSWORD'),
    argocdAdmin: await readSecret('argocd', 'argocd-initial-admin-secret', 'password'),
    robotUser: await readSecret('cicd', 'harbor-robot', 'username'),
    robotPass: await readSecret('cicd', 'harbor-robot', 'password'),
  };
  remember(`${creds.robotUser}:${creds.robotPass}`);
  const env: Env = {
    urls,
    gitlab: new GitLab(urls.gitlab, token),
    harbor: new Harbor(urls.harbor, 'admin', creds.harborAdmin),
    kanzo: new Kanzo(urls.kanzo),
    creds,
    forwards,
  };
  // as APIs respondem com as credenciais lidas
  await env.gitlab.api('GET', '/user');
  await env.harbor.projectId('apps');
  await env.kanzo.call('list_projects');
  log('conectado: GitLab, Harbor, ArgoCD, Argo Workflows e Kanzo via port-forward local');
  return env;
}
