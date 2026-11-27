// Cliente MCP do Kanzo (mesmo protocolo de scripts/mcp-kanzo.py), via
// port-forward em localhost:4242 - o Kanzo só aceita esse Host.
export class Kanzo {
  constructor(private base: string) {}

  private async post(payload: unknown, session?: string) {
    const res = await fetch(`${this.base}/mcp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(session ? { 'mcp-session-id': session } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Kanzo MCP HTTP ${res.status}`);
    return { session: res.headers.get('mcp-session-id') ?? undefined, raw: await res.text() };
  }

  async call(tool: string, args: Record<string, unknown> = {}): Promise<string> {
    const { session } = await this.post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'showcase-capture', version: '1.0' } },
    });
    await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' }, session);
    const { raw } = await this.post({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: tool, arguments: args } }, session);
    const line = raw.split('\n').find((l) => l.startsWith('data:') && l.slice(5).trim());
    const msg = JSON.parse(line ? line.slice(5) : raw);
    if (msg.error) throw new Error(`Kanzo ${tool}: ${msg.error.message}`);
    const text = (msg.result?.content ?? []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('\n');
    if (msg.result?.isError) throw new Error(`Kanzo ${tool}: ${text}`);
    return text;
  }

  /** Ids (ex.: agent-workspace#12) dos cards cujo título contém o texto. */
  async findTasks(project: string, titleIncludes: string): Promise<string[]> {
    const out: string[] = [];
    for (const status of ['backlog', 'todo', 'doing', 'review', 'done']) {
      const text = await this.call('list_tasks', { project, status }).catch(() => '');
      for (const line of text.split('\n')) {
        const id = line.split(' ')[0];
        if (id.includes('#') && line.includes(titleIncludes)) out.push(id);
      }
    }
    return [...new Set(out)];
  }
}
