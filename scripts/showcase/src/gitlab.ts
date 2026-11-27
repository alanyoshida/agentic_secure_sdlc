// Cliente mínimo da API do GitLab (v4), via port-forward local.
import { redact } from './vault.ts';
import { sleep, waitFor } from './kube.ts';

export class GitLabError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface CommitAction {
  action: 'create' | 'update' | 'delete';
  file_path: string;
  content?: string;
}

export class GitLab {
  constructor(private base: string, private token: string) {}

  async api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${this.base}/api/v4${path}`, {
      method,
      headers: { 'PRIVATE-TOKEN': this.token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new GitLabError(res.status, redact(`GitLab ${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`));
    return (text ? JSON.parse(text) : {}) as T;
  }

  async find<T = any>(path: string): Promise<T | undefined> {
    try {
      return await this.api<T>('GET', path);
    } catch (e) {
      if (e instanceof GitLabError && e.status === 404) return undefined;
      throw e;
    }
  }

  project(path: string) {
    return this.find<any>(`/projects/${encodeURIComponent(path)}`);
  }

  /** Apaga o projeto e espera ele sumir (CE pode só marcar para exclusão). */
  async deleteProject(path: string): Promise<boolean> {
    const p = await this.project(path);
    if (!p) return false;
    await this.api('DELETE', `/projects/${p.id}`);
    await sleep(2_000);
    // A exclusão adiada renomeia o projeto (<path>-deletion_scheduled-<id>):
    // procurar pelo id, não pelo caminho original, e remover de vez.
    await this.purgeScheduled(p.id);
    await waitFor(`remoção do projeto ${path}`, 120_000, async () => ((await this.project(path)) ? undefined : true), 3_000);
    return true;
  }

  /** Remove de vez um projeto já marcado para exclusão adiada; espera sumir. */
  async purgeScheduled(id: number): Promise<void> {
    const cur = await this.find<any>(`/projects/${id}`);
    if (!cur) return;
    await this.api('DELETE', `/projects/${id}?permanently_remove=true&full_path=${encodeURIComponent(cur.path_with_namespace)}`);
    await waitFor(`remoção definitiva do projeto ${cur.path_with_namespace}`, 120_000, async () => ((await this.find(`/projects/${id}`)) ? undefined : true), 3_000);
  }

  /** Projetos de um namespace marcados para exclusão adiada cujo nome deriva de `name`. */
  async scheduledLeftovers(namespace: string, name: string): Promise<any[]> {
    const list = await this.api<any[]>('GET', `/projects?search=${encodeURIComponent(name)}&per_page=100&simple=true`);
    const re = new RegExp(`^${name}-deletion_scheduled-\\d+$`);
    return list.filter((p) => p.namespace?.full_path === namespace && re.test(p.path));
  }

  async user(username: string) {
    const list = await this.api<any[]>('GET', `/users?username=${encodeURIComponent(username)}`);
    return list[0];
  }

  async deleteUser(username: string): Promise<boolean> {
    const u = await this.user(username);
    if (!u) return false;
    await this.api('DELETE', `/users/${u.id}?hard_delete=true`);
    await waitFor(`remoção do usuário ${username}`, 120_000, async () => ((await this.user(username)) ? undefined : true), 3_000);
    return true;
  }

  commit(projectId: number, branch: string, message: string, actions: CommitAction[], startBranch?: string) {
    return this.api<any>('POST', `/projects/${projectId}/repository/commits`, {
      branch,
      start_branch: startBranch,
      commit_message: message,
      actions,
    });
  }

  /** Pipeline do commit (espera ele aparecer). */
  pipelineFor(projectId: number, sha: string, timeoutMs = 120_000) {
    return waitFor(`pipeline do commit ${sha.slice(0, 8)}`, timeoutMs, async () => {
      const list = await this.api<any[]>('GET', `/projects/${projectId}/pipelines?sha=${sha}`);
      return list[0];
    }, 5_000);
  }

  /** Espera o pipeline terminar e devolve o status final. */
  async waitPipeline(projectId: number, pipelineId: number, timeoutMs: number): Promise<any> {
    return waitFor(`fim do pipeline ${pipelineId}`, timeoutMs, async () => {
      const p = await this.api<any>('GET', `/projects/${projectId}/pipelines/${pipelineId}`);
      return ['success', 'failed', 'canceled', 'skipped'].includes(p.status) ? p : undefined;
    });
  }
}
