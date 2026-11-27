// Gera os diagramas do site (D3) em src/assets/diagrams/<nome>.<locale>.svg.
// Um único desenho por diagrama, com rótulos por idioma, para que en e pt-br
// nunca divirjam no traço. As cores usam currentColor e variáveis CSS do
// tema (src/styles/theme.css), então os SVGs precisam ser renderizados
// inline (import como componente Astro), não via <img>.
// Uso: npm run diagrams  (os SVGs gerados são commitados)
import { mkdirSync, writeFileSync } from 'node:fs';

const OUT = new URL('../src/assets/diagrams/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FILL = 'var(--sl-color-gray-6)';
const LINE = 'var(--sl-color-gray-4)';
const ACCENT = 'var(--sl-color-accent)';
const OK = 'var(--asdlc-ok)';
const FAIL = 'var(--asdlc-fail)';
const MUTED = 'var(--sl-color-gray-3)';

function svg(w, h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}" font-family="inherit" fill="currentColor">
<title>${esc(title)}</title>
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${LINE}"/></marker></defs>
${body}
</svg>
`;
}

function box(x, y, w, h, title, sub, stroke = ACCENT) {
  const cx = x + w / 2;
  const t = sub
    ? `<text x="${cx}" y="${y + h / 2 - 4}" text-anchor="middle" font-size="13" font-weight="600">${esc(title)}</text>
<text x="${cx}" y="${y + h / 2 + 13}" text-anchor="middle" font-size="11" opacity="0.75">${esc(sub)}</text>`
    : `<text x="${cx}" y="${y + h / 2 + 4}" text-anchor="middle" font-size="13" font-weight="600">${esc(title)}</text>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${FILL}" stroke="${stroke}" stroke-width="1.5"/>
${t}`;
}

const arrow = (x1, y1, x2, y2, color = LINE, dash = '') =>
  `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${color}" stroke-width="1.6" fill="none" marker-end="url(#arrow)"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

const pill = (x, y, text, color) => {
  const w = text.length * 6.4 + 18;
  return `<rect x="${x}" y="${y}" width="${w}" height="20" rx="10" fill="none" stroke="${color}" stroke-width="1.3"/>
<text x="${x + w / 2}" y="${y + 14}" text-anchor="middle" font-size="11" fill="${color}" font-weight="600">${esc(text)}</text>`;
};

// ---------------------------------------------------------------- textos
const L = {
  en: {
    flowTitle: 'End-to-end flow: from card to pod',
    phases: ['Plan', 'Review', 'Build', 'Release', 'Deploy'],
    card: ['Card on the board', 'Kanzo'],
    agent: ['Agent proposes the change', 'opencode + OpenSpec'],
    mr: ['Merge request', 'opened by the agent'],
    mrGate: ['Secrets gate', 'gitleaks, on the MR'],
    mrReview: ['LLM code review', 'inline comments'],
    ci: ['Security gate', 'gitleaks, full history'],
    build: ['Rootless build', 'BuildKit, no DinD'],
    push: ['Push + scan', 'Harbor + Trivy'],
    sign: ['Signature', 'cosign'],
    chart: ['Helm chart', 'ChartMuseum'],
    gitops: ['Version commit', 'GitOps repo'],
    sync: ['Sync', 'ArgoCD'],
    verify: ['Admission', 'Kyverno verifies signature'],
    pod: ['Pod running', 'namespace webapps'],
    failClosed: '✕ fails closed: pipeline stops',
    denied: '✕ unsigned: admission denied',
    critical: 'critical finding fails the review',
    archTitle: 'Architecture: everything runs inside one kind cluster',
    cluster: 'kind cluster (local)',
    host: 'host: browser and make targets reach the UIs through NodePort',
    ns: {
      gitlab: ['GitLab CE', 'repositories, CI, merge requests'],
      harbor: ['Harbor', 'registry + Trivy scanOnPush'],
      cicd: [
        ['GitLab Runner', 'jobs as pods'],
        ['Argo Events', 'webhooks -> sensors'],
        ['Argo Workflows', 'gitleaks, LLM review'],
        ['BuildKit rootless', 'image builds'],
        ['ChartMuseum', 'Helm charts'],
        ['Kanzo + agent', 'board -> OpenSpec -> MR'],
      ],
      argocd: ['ArgoCD', 'app-of-apps over the GitOps repo'],
      kyverno: ['Kyverno', 'verifyImages (cosign)'],
      webapps: ['webapp (nginx)', 'signed images only'],
    },
    layersTitle: 'Security layers',
    layers: [
      ['Merge request review', 'secrets gate + LLM review on every MR', 'blocks'],
      ['Secrets gate', 'gitleaks over the full history, fail-closed', 'blocks'],
      ['Rootless build', 'BuildKit without privileged pods or DinD', 'hardening'],
      ['Vulnerability scan', 'Trivy scans every pushed image', 'informative'],
      ['Provenance', 'cosign signs every published image', 'evidence'],
      ['Admission control', 'Kyverno admits only signed images in webapps', 'blocks'],
      ['GitOps delivery', 'ArgoCD selfHeal, every release is a commit', 'audit trail'],
    ],
  },
  'pt-br': {
    flowTitle: 'Fluxo ponta a ponta: do card ao pod',
    phases: ['Planejar', 'Revisar', 'Construir', 'Publicar', 'Entregar'],
    card: ['Card no board', 'Kanzo'],
    agent: ['Agente propõe a change', 'opencode + OpenSpec'],
    mr: ['Merge request', 'aberto pelo agente'],
    mrGate: ['Gate de secrets', 'gitleaks, no MR'],
    mrReview: ['Review por LLM', 'comentários inline'],
    ci: ['Gate de segurança', 'gitleaks, histórico completo'],
    build: ['Build rootless', 'BuildKit, sem DinD'],
    push: ['Push + scan', 'Harbor + Trivy'],
    sign: ['Assinatura', 'cosign'],
    chart: ['Chart Helm', 'ChartMuseum'],
    gitops: ['Commit da versão', 'repositório GitOps'],
    sync: ['Sync', 'ArgoCD'],
    verify: ['Admissão', 'Kyverno verifica a assinatura'],
    pod: ['Pod rodando', 'namespace webapps'],
    failClosed: '✕ fail-closed: pipeline para',
    denied: '✕ sem assinatura: admissão negada',
    critical: 'achado critical reprova o review',
    archTitle: 'Arquitetura: tudo roda dentro de um cluster kind',
    cluster: 'cluster kind (local)',
    host: 'host: navegador e alvos do make acessam as UIs por NodePort',
    ns: {
      gitlab: ['GitLab CE', 'repositórios, CI, merge requests'],
      harbor: ['Harbor', 'registry + Trivy scanOnPush'],
      cicd: [
        ['GitLab Runner', 'jobs como pods'],
        ['Argo Events', 'webhooks -> sensores'],
        ['Argo Workflows', 'gitleaks, review por LLM'],
        ['BuildKit rootless', 'build de imagens'],
        ['ChartMuseum', 'charts Helm'],
        ['Kanzo + agente', 'board -> OpenSpec -> MR'],
      ],
      argocd: ['ArgoCD', 'app-of-apps sobre o repo GitOps'],
      kyverno: ['Kyverno', 'verifyImages (cosign)'],
      webapps: ['webapp (nginx)', 'só imagens assinadas'],
    },
    layersTitle: 'Camadas de segurança',
    layers: [
      ['Revisão do merge request', 'gate de secrets + review por LLM em todo MR', 'bloqueia'],
      ['Gate de secrets', 'gitleaks no histórico completo, fail-closed', 'bloqueia'],
      ['Build rootless', 'BuildKit sem pods privilegiados nem DinD', 'hardening'],
      ['Scan de vulnerabilidades', 'Trivy escaneia toda imagem publicada', 'informativo'],
      ['Proveniência', 'cosign assina toda imagem publicada', 'evidência'],
      ['Controle de admissão', 'Kyverno só admite imagens assinadas em webapps', 'bloqueia'],
      ['Entrega GitOps', 'ArgoCD com selfHeal, toda versão é um commit', 'trilha de auditoria'],
    ],
  },
};

// ---------------------------------------------------------------- fluxo
function flow(t) {
  const W = 780, X0 = 120, ROW = 104, BH = 56, GAP = 28;
  const rows = [
    [t.card, t.agent],
    [t.mr, [t.mrGate, t.mrReview]],
    [t.ci, t.build, t.push, t.sign],
    [t.chart, t.gitops],
    [t.sync, t.verify, t.pod],
  ];
  let b = '';
  rows.forEach((items, r) => {
    const y = 20 + r * ROW;
    b += `<text x="8" y="${y + BH / 2 + 5}" font-size="13" font-weight="700" fill="${ACCENT}">${esc(t.phases[r].toUpperCase())}</text>\n`;
    const w = (W - X0 - GAP * (items.length - 1)) / items.length;
    items.forEach((it, i) => {
      const x = X0 + i * (w + GAP);
      if (Array.isArray(it[0])) {
        // dois caminhos paralelos disparados pelo mesmo evento
        const h = (BH - 6) / 2 + 3;
        b += box(x, y - 8, w, h + 2, it[0][0], '') + '\n';
        b += box(x, y + h + 2, w, h + 2, it[1][0], '') + '\n';
        b += arrow(x - GAP, y + BH / 2, x - 2, y + 4) + '\n';
        b += arrow(x - GAP, y + BH / 2, x - 2, y + h + 14) + '\n';
      } else {
        b += box(x, y, w, BH, it[0], it[1]) + '\n';
        if (i > 0 && !Array.isArray(items[i][0])) b += arrow(x - GAP + 2, y + BH / 2, x - 3, y + BH / 2) + '\n';
      }
      if (i === 0 && r > 0) {
        // seta da linha anterior para o início desta
        b += arrow(X0 + 30, y - ROW + BH + (r === 2 ? 10 : 0), X0 + 30, y - 4) + '\n';
      }
    });
    if (r === 1) b += pill(X0 + (W - X0) / 2 + GAP / 2, y + BH + 12, t.critical, FAIL) + '\n';
    if (r === 2) b += pill(X0 + 48, y + BH + 10, t.failClosed, FAIL) + '\n';
    if (r === 4) {
      const w3 = (W - X0 - GAP * 2) / 3;
      b += pill(X0 + w3 + GAP, y + BH + 10, t.denied, FAIL) + '\n';
    }
  });
  return svg(W, 20 + rows.length * ROW + 10, t.flowTitle, b);
}

// ---------------------------------------------------------- arquitetura
function architecture(t) {
  const W = 780, H = 470;
  let b = `<rect x="4" y="4" width="${W - 8}" height="${H - 50}" rx="14" fill="none" stroke="${ACCENT}" stroke-width="1.5" stroke-dasharray="6 5"/>
<text x="22" y="28" font-size="13" font-weight="700" fill="${ACCENT}">${esc(t.cluster)}</text>
<text x="${W / 2}" y="${H - 14}" text-anchor="middle" font-size="12" opacity="0.8">${esc(t.host)}</text>\n`;
  const panel = (x, y, w, h, ns) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="none" stroke="${LINE}" stroke-width="1.2"/>
<text x="${x + 12}" y="${y + 20}" font-size="11" font-family="monospace" opacity="0.85">ns/${ns}</text>\n`;
  const colW = 236, gx = 22, top = 44;
  const c1 = 20, c2 = c1 + colW + gx, c3 = c2 + colW + gx;
  // coluna 1: gitlab e harbor
  b += panel(c1, top, colW, 170, 'gitlab') + box(c1 + 14, top + 34, colW - 28, 120, t.ns.gitlab[0], t.ns.gitlab[1]) + '\n';
  b += panel(c1, top + 186, colW, 170, 'harbor') + box(c1 + 14, top + 220, colW - 28, 120, t.ns.harbor[0], t.ns.harbor[1]) + '\n';
  // coluna 2: cicd (o centro da plataforma)
  b += panel(c2, top, colW, 356, 'cicd');
  t.ns.cicd.forEach(([name, sub], i) => {
    b += box(c2 + 14, top + 32 + i * 53, colW - 28, 44, name, sub) + '\n';
  });
  // coluna 3: argocd, kyverno, webapps
  const p3 = [['argocd', t.ns.argocd], ['kyverno', t.ns.kyverno], ['webapps', t.ns.webapps]];
  p3.forEach(([ns, [name, sub]], i) => {
    const y = top + i * 122;
    b += panel(c3, y, colW, 112, ns) + box(c3 + 14, y + 32, colW - 28, 66, name, sub, ns === 'webapps' ? OK : ACCENT) + '\n';
  });
  return svg(W, H, t.archTitle, b);
}

// --------------------------------------------------------------- camadas
function layers(t) {
  const W = 780, RH = 58, top = 12;
  const kind = (k) => (['blocks', 'bloqueia'].includes(k) ? OK : MUTED);
  let b = '';
  t.layers.forEach(([name, what, k], i) => {
    const y = top + i * (RH + 10);
    b += `<rect x="4" y="${y}" width="${W - 8}" height="${RH}" rx="10" fill="${FILL}" stroke="${LINE}" stroke-width="1"/>
<circle cx="36" cy="${y + RH / 2}" r="16" fill="none" stroke="${ACCENT}" stroke-width="2"/>
<text x="36" y="${y + RH / 2 + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="${ACCENT}">${i + 1}</text>
<text x="68" y="${y + 24}" font-size="14" font-weight="700">${esc(name)}</text>
<text x="68" y="${y + 43}" font-size="12" opacity="0.8">${esc(what)}</text>\n`;
    const pw = k.length * 6.4 + 18;
    b += pill(W - 20 - pw, y + RH / 2 - 10, k, kind(k)) + '\n';
  });
  return svg(W, top + t.layers.length * (RH + 10), t.layersTitle, b);
}

for (const [locale, t] of Object.entries(L)) {
  for (const [name, fn] of [['flow', flow], ['architecture', architecture], ['security-layers', layers]]) {
    writeFileSync(new URL(`${name}.${locale}.svg`, OUT), fn(t));
  }
}
console.log('diagramas gerados em src/assets/diagrams/');
