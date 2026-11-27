// Cenários de demonstração (design D8). start() dispara o que demora e
// capture() espera o resultado e fotografa; a ordem de start evita que um
// cenário contamine outro (o gate escaneia o histórico inteiro do SHA).
import { randomInt } from 'node:crypto';
import type { Page } from 'playwright';
import { DEMO, HARBOR_REGISTRY, TIMEOUTS } from './config.ts';
import { kubectl, kubectlExpectFailure, listWorkflows, waitFor } from './kube.ts';
import { seedFiles, type Demo } from './resources.ts';
import { debugShot, shot, type Camera } from './capture.ts';
import type { Env } from './env.ts';
import { log } from './log.ts';

export interface Ctx {
  env: Env;
  cam: Camera;
  demo: Demo;
  state: {
    mainSha?: string;
    mainPipeline?: number;
    reviewIid?: number;
    leakSha?: string;
    leakPipeline?: number;
    cardId?: string;
    denial?: { command: string; output: string };
  };
}

export interface Scenario {
  name: string;
  needs?: string[];
  start?(ctx: Ctx): Promise<void>;
  capture(ctx: Ctx): Promise<void>;
  captureOrder: number;
}

// ------------------------------------------------------------- logins
const loggedIn = new Set<string>();

async function gitlabPage(ctx: Ctx, path: string): Promise<Page> {
  const page = await ctx.cam.page();
  const base = ctx.env.urls.gitlab;
  if (!loggedIn.has('gitlab')) {
    await page.goto(`${base}/users/sign_in`);
    await page.locator('input[name="user[login]"]').fill(DEMO.user);
    await page.locator('input[name="user[password]"]').fill(ctx.demo.userPassword);
    await page.locator('form#new_user button[type="submit"], button[data-testid="sign-in-button"]').first().click();
    await page.waitForLoadState('domcontentloaded');
    if (/\/users\/sign_in/.test(page.url())) {
      await debugShot(page, 'gitlab-login');
      throw new Error('login no GitLab falhou (ver scripts/showcase/.debug/gitlab-login.png)');
    }
    loggedIn.add('gitlab');
  }
  await page.goto(`${base}${path}`);
  return page;
}

async function harborPage(ctx: Ctx, path: string): Promise<Page> {
  const page = await ctx.cam.page();
  const base = ctx.env.urls.harbor;
  if (!loggedIn.has('harbor')) {
    await page.goto(`${base}/harbor/sign-in`);
    await page.locator('#login_username').fill('admin');
    await page.locator('#login_password').fill(ctx.env.creds.harborAdmin);
    await page.locator('#log_in').click();
    await page.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 30_000 });
    loggedIn.add('harbor');
  }
  await page.goto(`${base}${path}`);
  return page;
}

async function argocdPage(ctx: Ctx, path: string): Promise<Page> {
  const page = await ctx.cam.page();
  const base = ctx.env.urls.argocd;
  if (!loggedIn.has('argocd')) {
    await page.goto(`${base}/login`);
    await page.locator('input[name="username"]').fill('admin');
    await page.locator('input[name="password"]').fill(ctx.env.creds.argocdAdmin);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
    loggedIn.add('argocd');
  }
  await page.goto(`${base}${path}`);
  return page;
}

async function argoWorkflowPage(ctx: Ctx, name: string): Promise<Page> {
  const page = await ctx.cam.page();
  // aba de resumo: fase, parâmetros (repo, sha) e duração do workflow
  await page.goto(`${ctx.env.urls.argo}/workflows/cicd/${name}?tab=summary`);
  return page;
}

// Remove da tela overlays que não fazem parte da evidência (pesquisas,
// banners de boas-vindas). Script como string: ver SCRUB_SCRIPT em capture.ts.
async function removeOverlays(page: Page, texts: string[]): Promise<void> {
  await page.evaluate(`(() => {
    const texts = ${JSON.stringify(texts)};
    const CONTAINER = '[role=dialog], .modal, .popup, clr-alert, .alert, .alert-app-level';
    for (const t of texts) {
      // o menor elemento que contém o texto (sem filho que também contenha)
      const leaf = Array.from(document.querySelectorAll('body *')).find(
        (el) => (el.textContent || '').includes(t) &&
          !Array.from(el.children).some((c) => (c.textContent || '').includes(t)));
      if (!leaf) continue;
      let box = leaf.closest(CONTAINER);
      if (!box) {
        // senão, o ancestral fixo mais próximo - só se for pequeno (um
        // overlay), nunca um contêiner da aplicação inteira
        for (let a = leaf.parentElement; a && a !== document.body; a = a.parentElement) {
          if (getComputedStyle(a).position === 'fixed') {
            if ((a.textContent || '').length < 2000) box = a;
            break;
          }
        }
      }
      if (box) box.remove();
    }
  })()`);
}

/** Espera a UI assentar: seletor visível + pequena pausa para animações. */
async function settle(page: Page, selector: string, name: string, timeout = 60_000): Promise<void> {
  try {
    await page.locator(selector).first().waitFor({ state: 'visible', timeout });
  } catch (e) {
    await debugShot(page, name);
    throw new Error(`${name}: elemento "${selector}" não apareceu (ver scripts/showcase/.debug/${name}.png)`);
  }
  await page.waitForTimeout(1_500);
}

async function gateWorkflow(sha: string, phase: 'Succeeded' | 'Failed') {
  return waitFor(`workflow gitleaks-scan ${phase} do commit ${sha.slice(0, 8)}`, TIMEOUTS.pipeline, async () => {
    const wf = (await listWorkflows()).find(
      (w) => w.template === 'gitleaks-scan' && w.params.sha === sha && w.params.repo_url?.includes(`/${DEMO.projectPath}.git`) && !w.params.mr_iid,
    );
    if (wf && ['Succeeded', 'Failed', 'Error'].includes(wf.phase)) {
      if (wf.phase !== phase) throw new Error(`workflow ${wf.name} terminou ${wf.phase}, esperado ${phase}`);
      return wf;
    }
    return undefined;
  });
}

// ---------------------------------------------------------- cenários
const pipeline: Scenario = {
  name: 'pipeline',
  captureOrder: 3,
  async start(ctx) {
    const { gitlab } = ctx.env;
    const c = await gitlab.commit(
      ctx.demo.projectId,
      'main',
      'Initial commit: app, Dockerfile and secure pipeline',
      seedFiles().map((f) => ({ action: 'create', file_path: f.path, content: f.content })),
    );
    ctx.state.mainSha = c.id;
    ctx.state.mainPipeline = (await gitlab.pipelineFor(ctx.demo.projectId, c.id)).id;
    log(`pipeline verde: commit ${c.short_id}, pipeline ${ctx.state.mainPipeline}`);
  },
  async capture(ctx) {
    const { gitlab } = ctx.env;
    const p = await gitlab.waitPipeline(ctx.demo.projectId, ctx.state.mainPipeline!, TIMEOUTS.pipeline);
    if (p.status !== 'success') throw new Error(`pipeline da main terminou ${p.status}`);
    const page = await gitlabPage(ctx, `/${DEMO.projectPath}/-/pipelines/${p.id}`);
    await settle(page, '[data-testid="pipeline-graph-container"], .pipeline-graph, [data-testid="pipeline-details-header"]', 'pipeline-passed');
    await shot(page, 'pipeline-passed');

    const wf = await gateWorkflow(ctx.state.mainSha!, 'Succeeded');
    const wp = await argoWorkflowPage(ctx, wf.name);
    await settle(wp, '.workflow-details, .white-box, table', 'gate-workflow-passed');
    await removeOverlays(wp, ['Tell us what you want to use Argo for']);
    await shot(wp, 'gate-workflow-passed');
  },
};

const harbor: Scenario = {
  name: 'harbor',
  needs: ['pipeline'],
  captureOrder: 4,
  async capture(ctx) {
    const tag = ctx.state.mainSha!.slice(0, 8);
    await waitFor(`scan e assinatura de ${DEMO.harborRepo}:${tag}`, TIMEOUTS.scan, async () => {
      const a = await ctx.env.harbor.artifact(DEMO.harborProject, DEMO.harborRepo, tag);
      const scan = a && (Object.values(a.scan_overview ?? {})[0] as any);
      const signed = a?.accessories?.some((x: any) => x.type === 'signature.cosign');
      return scan?.scan_status === 'Success' && signed ? a : undefined;
    });
    const pid = await ctx.env.harbor.projectId(DEMO.harborProject);
    const page = await harborPage(ctx, `/harbor/projects/${pid}/repositories/${DEMO.harborRepo}/artifacts-tab`);
    await settle(page, 'clr-dg-row, .datagrid-row', 'harbor-signed-scanned');
    const light = page.getByText('LIGHT', { exact: true });
    if (await light.isVisible().catch(() => false)) {
      await light.click();
      await page.waitForTimeout(1_000);
    }
    await removeOverlays(page, ['The default scanner has been installed']);
    await shot(page, 'harbor-signed-scanned');
  },
};

const review: Scenario = {
  name: 'review',
  needs: ['pipeline'],
  captureOrder: 7,
  async start(ctx) {
    const { gitlab } = ctx.env;
    // vulnerável de propósito (injeção de comando, TLS desligado), sem secret:
    // o gate passa e o review tem o que apontar
    const script = [
      '#!/bin/sh',
      '# Generates a report of the directory requested by the user and uploads it.',
      'dir="$1"',
      'target="$2"',
      'eval "ls -la $dir" > /tmp/report.txt',
      'curl -k -X POST "https://$target/upload" --data-binary @/tmp/report.txt',
      '',
    ].join('\n');
    await gitlab.commit(ctx.demo.projectId, DEMO.reviewBranch, 'Add directory report script', [{ action: 'create', file_path: 'report.sh', content: script }], 'main');
    const mr = await gitlab.api<any>('POST', `/projects/${ctx.demo.projectId}/merge_requests`, {
      source_branch: DEMO.reviewBranch,
      target_branch: 'main',
      title: 'Add directory report script',
      description: 'Adds a helper that lists a directory and uploads the report.',
    });
    ctx.state.reviewIid = mr.iid;
    log(`review: MR !${mr.iid} aberto`);
  },
  async capture(ctx) {
    const { gitlab } = ctx.env;
    const pid = ctx.demo.projectId;
    const iid = ctx.state.reviewIid!;
    await waitFor(`workflow mr-code-review do MR !${iid}`, TIMEOUTS.review, async () => {
      const wf = (await listWorkflows()).find(
        (w) => w.template === 'mr-code-review' && w.params.project_id === String(pid) && w.params.mr_iid === String(iid),
      );
      // Failed também vale: significa achado critical, que é o comportamento esperado
      return wf && ['Succeeded', 'Failed'].includes(wf.phase) ? wf : undefined;
    });
    const discussions = await waitFor(`discussões do review no MR !${iid}`, 120_000, async () => {
      const d = await gitlab.api<any[]>('GET', `/projects/${pid}/merge_requests/${iid}/discussions?per_page=100`);
      const real = d.filter((x) => x.notes.some((n: any) => !n.system));
      return real.length ? real : undefined;
    });
    // um review que falhou (ex.: LLM inacessível) não é evidência de review
    const bodies = discussions.flatMap((d: any) => d.notes.map((n: any) => String(n.body)));
    if (bodies.some((b) => /review failed/i.test(b))) {
      const wf = (await listWorkflows()).find((w) => w.template === 'mr-code-review' && w.params.mr_iid === String(iid) && w.params.project_id === String(pid));
      const tail = wf
        ? await kubectl(['-n', 'cicd', 'logs', '-l', `workflows.argoproj.io/workflow=${wf.name}`, '-c', 'main', '--tail=15']).catch(() => '')
        : '';
      throw new Error(`o review por LLM publicou uma falha, não um review (verifique o Secret ocr-llm):\n${tail.trim()}`);
    }
    const inline = discussions.some((d: any) => d.notes.some((n: any) => n.type === 'DiffNote'));
    log(`review: ${discussions.length} discussão(ões) publicadas (${inline ? 'com' : 'sem'} comentário inline)`);
    if (inline) {
      const page = await gitlabPage(ctx, `/${DEMO.projectPath}/-/merge_requests/${iid}/diffs`);
      await settle(page, '.diff-file .notes .note, [data-testid="diff-discussions"]', 'mr-llm-review');
      // enquadra o achado que reprova o MR ([<categoria> · critical]), se houver
      const notes = page.locator('.diff-file .notes .note');
      const critical = notes.filter({ hasText: /·\s*critical\]/i });
      const target = (await critical.count()) ? critical.first() : notes.first();
      await target.scrollIntoViewIfNeeded();
      await shot(page, 'mr-llm-review');
    } else {
      const page = await gitlabPage(ctx, `/${DEMO.projectPath}/-/merge_requests/${iid}`);
      await settle(page, '.notes .note:not(.system-note) .note-text, [data-testid="noteable-note-container"]', 'mr-llm-review');
      await page.locator('.notes .note:not(.system-note)').first().scrollIntoViewIfNeeded();
      await page.evaluate('window.scrollBy(0, -120)');
      await shot(page, 'mr-llm-review');
    }
  },
};

/** Chave AWS falsa no formato que o gitleaks detecta, gerada em tempo de
 *  execução (o padrão nunca fica no repositório). */
function fakeAwsKey(): { id: string; secret: string } {
  const b32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const pick = (abc: string, n: number) => Array.from({ length: n }, () => abc[randomInt(abc.length)]).join('');
  return { id: ['AK', 'IA'].join('') + pick(b32, 16), secret: pick(b64, 40) };
}

const leak: Scenario = {
  name: 'leak',
  needs: ['pipeline'],
  captureOrder: 5,
  async start(ctx) {
    const { gitlab } = ctx.env;
    const k = fakeAwsKey();
    const content = `# deploy settings\nAWS_REGION=us-east-1\nAWS_ACCESS_KEY_ID=${k.id}\nAWS_SECRET_ACCESS_KEY=${k.secret}\n`;
    const c = await gitlab.commit(ctx.demo.projectId, DEMO.leakBranch, 'Add deploy settings', [{ action: 'create', file_path: 'deploy.env', content }], 'main');
    ctx.state.leakSha = c.id;
    ctx.state.leakPipeline = (await gitlab.pipelineFor(ctx.demo.projectId, c.id)).id;
    log(`leak: commit ${c.short_id} com chave falsa, pipeline ${ctx.state.leakPipeline}`);
  },
  async capture(ctx) {
    const { gitlab } = ctx.env;
    const p = await gitlab.waitPipeline(ctx.demo.projectId, ctx.state.leakPipeline!, TIMEOUTS.pipeline);
    if (p.status !== 'failed') throw new Error(`pipeline com secret terminou ${p.status}, esperado failed`);
    const jobs = await gitlab.api<any[]>('GET', `/projects/${ctx.demo.projectId}/pipelines/${p.id}/jobs`);
    const gate = jobs.find((j) => j.name === 'security-gate');
    if (gate?.status !== 'failed') throw new Error(`job security-gate terminou ${gate?.status}`);
    if (jobs.some((j) => j.name === 'build' && j.status === 'success')) throw new Error('build rodou apesar do gate reprovado');
    const main = await gitlab.api<any>('GET', `/projects/${ctx.demo.projectId}/repository/branches/main`);
    if (main.commit.id === ctx.state.leakSha) throw new Error('o commit com secret chegou à main');
    const page = await gitlabPage(ctx, `/${DEMO.projectPath}/-/pipelines/${p.id}`);
    await settle(page, '[data-testid="pipeline-graph-container"], .pipeline-graph, [data-testid="pipeline-details-header"]', 'gate-job-failed');
    await shot(page, 'gate-job-failed');

    const wf = await gateWorkflow(ctx.state.leakSha!, 'Failed');
    const wp = await argoWorkflowPage(ctx, wf.name);
    await settle(wp, '.workflow-details, .white-box, table', 'gate-workflow-failed');
    await removeOverlays(wp, ['Tell us what you want to use Argo for']);
    await shot(wp, 'gate-workflow-failed');
  },
};

const admission: Scenario = {
  name: 'admission',
  captureOrder: 2,
  async start(ctx) {
    const image = `${HARBOR_REGISTRY}/${DEMO.harborProject}/${DEMO.harborRepo}:${DEMO.unsignedTag}`;
    // pod efêmero com crane (padrão de scripts/buildkit-image.sh); as
    // credenciais chegam por secretKeyRef, nunca na linha de comando
    const pod = {
      apiVersion: 'v1',
      kind: 'Pod',
      metadata: { name: DEMO.cranePod, namespace: 'cicd', labels: { app: 'showcase' } },
      spec: {
        restartPolicy: 'Never',
        containers: [
          {
            name: 'crane',
            image: 'gcr.io/go-containerregistry/crane:debug',
            command: ['sh', '-c'],
            args: [
              `crane auth login --insecure ${HARBOR_REGISTRY}:80 -u "$U" -p "$P" >/dev/null && crane copy --insecure docker.io/library/busybox:1.36 ${image.replace(HARBOR_REGISTRY, `${HARBOR_REGISTRY}:80`)}`,
            ],
            env: [
              { name: 'U', valueFrom: { secretKeyRef: { name: 'harbor-robot', key: 'username' } } },
              { name: 'P', valueFrom: { secretKeyRef: { name: 'harbor-robot', key: 'password' } } },
            ],
          },
        ],
      },
    };
    await kubectl(['apply', '-f', '-'], JSON.stringify(pod));
    await waitFor(`cópia da imagem sem assinatura (${DEMO.cranePod})`, TIMEOUTS.pod, async () => {
      const phase = (await kubectl(['-n', 'cicd', 'get', 'pod', DEMO.cranePod, '-o', 'jsonpath={.status.phase}'])).trim();
      if (phase === 'Failed') throw new Error(`pod ${DEMO.cranePod} falhou: ${await kubectl(['-n', 'cicd', 'logs', DEMO.cranePod]).catch(() => '')}`);
      return phase === 'Succeeded' ? true : undefined;
    }, 3_000);
    await kubectl(['-n', 'cicd', 'delete', 'pod', DEMO.cranePod, '--wait=false']);

    const before = await kubectl(['-n', 'webapps', 'get', 'pods', '-o', 'name']);
    const cmd = ['-n', 'webapps', 'run', 'showcase-unsigned', `--image=${image}`, '--restart=Never', '--dry-run=server'];
    const r = await kubectlExpectFailure(cmd);
    if (r.ok) throw new Error('a admissão aceitou a imagem sem assinatura');
    const after = await kubectl(['-n', 'webapps', 'get', 'pods', '-o', 'name']);
    if (before !== after) throw new Error('o namespace webapps mudou durante o teste de admissão');
    ctx.state.denial = { command: `kubectl ${cmd.join(' ')}`, output: r.output.trim() };
    log('admission: imagem sem assinatura negada; nada criado em webapps');
  },
  async capture(ctx) {
    const { command, output } = ctx.state.denial!;
    const page = await ctx.cam.page();
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    await page.setContent(`<!doctype html><html><head><style>
      body{margin:0;background:#0f172a;font:15px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#e2e8f0}
      .bar{background:#1e293b;padding:10px 16px;display:flex;gap:8px;align-items:center}
      .dot{width:12px;height:12px;border-radius:50%}
      .title{margin-left:12px;color:#94a3b8;font-size:13px}
      pre{margin:0;padding:24px 28px;white-space:pre-wrap;word-break:break-word}
      .prompt{color:#5eead4}.err{color:#fca5a5}
    </style></head><body>
      <div class="bar"><span class="dot" style="background:#f87171"></span><span class="dot" style="background:#fbbf24"></span><span class="dot" style="background:#34d399"></span><span class="title">kubectl - admission check in namespace webapps</span></div>
      <pre><span class="prompt">$</span> ${esc(command)}
<span class="err">${esc(output)}</span></pre>
    </body></html>`);
    await shot(page, 'kyverno-denied');
  },
};

const argocd: Scenario = {
  name: 'argocd',
  captureOrder: 1,
  async capture(ctx) {
    for (const app of ['root', 'webapp']) {
      const st = (await kubectl(['-n', 'argocd', 'get', 'application', app, '-o', 'jsonpath={.status.sync.status}/{.status.health.status}'])).trim();
      if (st !== 'Synced/Healthy') throw new Error(`Application ${app} está ${st}, esperado Synced/Healthy`);
    }
    const page = await argocdPage(ctx, '/applications');
    await settle(page, '.applications-list, .applications-tiles, .applications-list__entry', 'argocd-synced');
    await shot(page, 'argocd-synced');
  },
};

const agent: Scenario = {
  name: 'agent',
  captureOrder: 8,
  async start(ctx) {
    const out = await ctx.env.kanzo.call('create_task', {
      project: DEMO.agentProject,
      title: DEMO.cardTitle,
      // O agente falha de propósito em cards vagos ("/falhou: <o que falta>"):
      // a descrição já traz as decisões que ele pediria.
      description: [
        'Add an HTTP liveness endpoint to the image so the platform can probe it.',
        '',
        'Decisions already made:',
        '- Server: busybox `httpd` (already in busybox:1.36), started by a new script `scripts/serve-health.sh` running `httpd -f -p 8080 -h /app/www`.',
        '- Endpoint: `GET /healthz` serves the static file `www/healthz` with body `ok`; always HTTP 200 (liveness only, no dependency checks).',
        '- Exposure: container port 8080 only. No Service, ingress or Kubernetes manifest changes (out of scope).',
        '- The Dockerfile keeps its current CMD; it only gains `COPY www/ /app/www/` and `EXPOSE 8080`.',
        '- The CI pipeline is unchanged.',
      ].join('\n'),
      status: 'todo',
    });
    const id = /[\w-]+#\d+/.exec(out)?.[0];
    if (!id) throw new Error(`não consegui ler o id do card criado: ${out.slice(0, 200)}`);
    ctx.state.cardId = id;
    log(`agent: card ${id} criado em todo`);
  },
  async capture(ctx) {
    const id = ctx.state.cardId!;
    await waitFor(`proposta do agente no card ${id}`, TIMEOUTS.agent, async () => {
      const t = await ctx.env.kanzo.call('get_task', { id });
      if (/falhou:propose/.test(t)) throw new Error(`o agente falhou no propose do card ${id}`);
      return /Proposta \[/.test(t) ? t : undefined;
    }, 15_000);
    const page = await ctx.cam.page();
    await page.goto(`${ctx.env.urls.kanzo}/#${DEMO.agentProject}`);
    await settle(page, `text=${DEMO.cardTitle}`, 'kanzo-board');
    await page.locator(`text=${DEMO.cardTitle}`).first().click();
    await settle(page, 'text=Proposta', 'kanzo-proposal');
    // A descrição do card é longa: rola o painel até o comentário do agente
    // (a proposta é a evidência), deixando um respiro acima dele.
    const proposal = page.locator('text=/Proposta \\[/').first();
    const box = await proposal.boundingBox();
    if (box && box.y > 160) {
      await page.mouse.move(box.x + 20, box.y);
      await page.mouse.wheel(0, box.y - 140);
      await page.waitForTimeout(500);
    }
    await shot(page, 'kanzo-proposal');
  },
};

export const SCENARIOS: Scenario[] = [pipeline, review, leak, agent, admission, harbor, argocd];
