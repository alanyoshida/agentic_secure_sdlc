// Cliente mínimo da API do Harbor (v2.0), via port-forward local.
import { redact } from './vault.ts';

export class Harbor {
  private auth: string;
  constructor(private base: string, user: string, password: string) {
    this.auth = 'Basic ' + Buffer.from(`${user}:${password}`).toString('base64');
  }

  async api<T = any>(method: string, path: string): Promise<{ status: number; body: T | undefined }> {
    const res = await fetch(`${this.base}/api/v2.0${path}`, {
      method,
      headers: { Authorization: this.auth, Accept: 'application/json' },
    });
    const text = await res.text();
    if (!res.ok && res.status !== 404) throw new Error(redact(`Harbor ${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`));
    return { status: res.status, body: text && res.ok ? (JSON.parse(text) as T) : undefined };
  }

  /** Artefato com resumo do scan e accessories (assinatura cosign). */
  async artifact(project: string, repo: string, reference: string) {
    const { body } = await this.api<any>(
      'GET',
      `/projects/${project}/repositories/${encodeURIComponent(repo)}/artifacts/${reference}?with_scan_overview=true&with_accessory=true`,
    );
    return body;
  }

  async projectId(project: string): Promise<number> {
    const { body } = await this.api<any>('GET', `/projects/${project}`);
    if (!body) throw new Error(`projeto ${project} não existe no Harbor`);
    return body.project_id;
  }

  async deleteRepository(project: string, repo: string): Promise<boolean> {
    const { status } = await this.api('DELETE', `/projects/${project}/repositories/${encodeURIComponent(repo)}`);
    return status !== 404;
  }
}
