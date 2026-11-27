# Design

## Context

Motivação e escopo em `proposal.md`; requisitos em `specs/docs-site/` e
`specs/showcase-capture/`. Restrições observadas no código que moldam a
abordagem:

- O repositório público é `alanyoshida/agentic_secure_sdlc`; o GitHub
  Pages de projeto serve em `https://alanyoshida.github.io/agentic_secure_sdlc/`,
  ou seja, com **base path** `/agentic_secure_sdlc`.
- As UIs do cluster são alcançáveis do host por NodePort no IP do nó kind:
  Harbor 30002, ArgoCD 30005, Argo Workflows 30006 e GitLab numa porta
  **atribuída pelo Kubernetes** (o value `nodePort: 30800` não é aplicado
  pelo chart 9.11.16; `make urls` lê a porta real). O Kanzo valida o header
  Host e só funciona via `kubectl port-forward` em `localhost:4242`.
- O kubeconfig do host tem vários clusters kind e pode não ter contexto
  ativo; todo comando da captura usa `--context kind-poc-secure-sdlc`.
- Repositórios de aplicação são semeados por scripts Python que falam com
  a API do GitLab via port-forward (`scripts/demo-app-setup.sh`,
  `scripts/webapp-setup.sh`): criam o projeto, as variáveis de CI do
  Harbor e o webhook de MR por projeto.
- O pipeline de `example-app/` tem gate → build → push → **sign**; o de
  `example-workspace/` não assina.
- O agente kanban (`scripts/kanban-agent-loop.sh`) atende **um único**
  projeto do Kanzo (`agent-workspace`) e um único repositório; a fase de
  propose commita `openspec/changes/<card>/` direto na `main` desse repo.
- A `ClusterPolicy` `cosign-verify-webapps` age sobre Pods em `webapps`
  com imagens `harbor.harbor.svc.cluster.local/apps/*`, `failurePolicy:
  Fail`.
- Host já tem Node 24 e navegadores do Playwright em cache.

## Goals / Non-Goals

**Goals:**
- Site estático, rápido, com cara de produto, mantido como Markdown/MDX
  no próprio repo
- Captura de screenshots reprodutível em uma rodada, sem intervenção
  manual depois de `make bootstrap`
- Nenhuma alteração no comportamento do cluster nem nos fluxos existentes

**Non-Goals:**
- Hardening de produção (TLS, senhas geradas, PATs não-root, ingress):
  apenas documentado como limitação conhecida
- Rebatizar nomes internos (cluster `poc-secure-sdlc`, labels, values)
- Rodar a captura no GitHub Actions (o CI não tem cluster)
- Domínio próprio, analytics, blog, versionamento de docs
- Tradução do README e dos artefatos OpenSpec (seguem em pt-BR)

## Decisions

### D1: Astro Starlight em `site/`, inglês na raiz

Projeto Astro + Starlight isolado em `site/` com `package.json` e
lockfile próprios. i18n com `defaultLocale: 'root'` (inglês, servido em
`/`) e locale `pt-br` (servido em `/pt-br/`); `site` e `base` apontando
para a URL do Pages. Conteúdo em `site/src/content/docs/` (inglês) e
`site/src/content/docs/pt-br/` (português), com os mesmos slugs.

*Alternativas*: MkDocs Material (escolha recomendada antes, preterida pelo
usuário por landing menos impactante); Docusaurus (React, mais pesado para
um site de ~8 páginas).

### D2: Paridade de idiomas e links verificados no build

O Starlight, por padrão, faz *fallback* silencioso para o idioma padrão
quando falta tradução, o que esconderia páginas sem equivalente. Um
script de verificação (`site/scripts/check-i18n-parity`) roda antes do
`astro build` e falha se o conjunto de slugs dos dois idiomas divergir.
Links internos são validados pelo plugin `starlight-links-validator`, que
falha o build em link quebrado.

### D3: Diagramas como SVG versionado, não Mermaid

Os 2-3 diagramas centrais (fluxo ponta a ponta, arquitetura por
namespace, camadas de segurança) são SVG feitos à mão em
`site/src/assets/diagrams/`, usando `currentColor` e variáveis CSS do
Starlight para funcionar em tema claro e escuro, com rótulos em arquivo
por idioma. Ficam com acabamento de produto e não exigem renderizador no
build.

*Alternativa*: Mermaid (via `rehype-mermaid` exige navegador no build;
via cliente gera layout genérico e "pisca" no carregamento). Aceitável
para diagramas secundários, se surgirem.

### D4: Publicação via GitHub Actions

Workflow `.github/workflows/pages.yml` disparado por push na `main` com
filtro de caminho `site/**` (mais o próprio workflow) e por
`workflow_dispatch`: `withastro/action` builda com o Node fixado e
`actions/deploy-pages` publica. Permissões mínimas (`contents: read`,
`pages: write`, `id-token: write`). Pré-requisito manual: nas
configurações do repositório, Pages com origem "GitHub Actions".

### D5: Conteúdo narrativo separado do README

O site é a narrativa para quem chega (o quê, por quê, como, segurança,
evidência); o README continua sendo o manual operacional em pt-BR
(comandos, credenciais, notas de implementação) e ganha apenas cabeçalho
com nome, logo e link para o site. O conteúdo do site é escrito a partir
dos specs em `openspec/specs/` e dos `design.md`, não copiado do README.
A página Decisões resume as decisões arquiteturais já registradas
(BuildKit rootless vs Kaniko, Harbor vs registry:2, gate fail-closed,
assinatura incondicional pós-push, enforcement restrito a `webapps`,
GitOps app-of-apps) com link para o `design.md` de origem no GitHub.

### D6: Captura em Playwright no host, pacote próprio

`scripts/showcase/` é um pacote Node (TypeScript via `tsx`) com
Playwright como biblioteca (não como test runner) e lockfile próprio. Um
orquestrador executa, em ordem: *preflight* (cluster, NodePorts e
Secrets presentes; falha antes de criar qualquer coisa), *setup* dos
recursos de demonstração, cenários, *capture*, e *cleanup* em `finally`.
Credenciais são lidas com `kubectl get secret` no início, mantidas só em
memória e passadas às chamadas de API/login; nada vai para disco ou log
(o logger redige valores conhecidos).

As UIs são acessadas por `kubectl port-forward` em portas locais de
`127.0.0.1` (uma por serviço), não pelo IP do nó: não depende da NodePort
do GitLab e o IP do nó nunca aparece nas telas. O navegador é o Google
Chrome do sistema (`channel: 'chrome'`), sem download de navegador.

Para o GitLab, a captura **não** usa a senha do `root`: cria via API um
usuário dedicado `showcase`, com senha aleatória gerada na execução e só em
memória, membro apenas de `root/showcase`, e o apaga no cleanup. O
ArgoCD usa o admin inicial do Secret `argocd-initial-admin-secret` e o
Harbor o admin do Secret do `harbor-core`, ambos do ambiente local.

Viewport fixo 1440x900, tema claro, idioma da UI em inglês onde a
ferramenta permitir. PNGs vão para `site/src/assets/screenshots/` com
nomes estáveis (ex.: `gate-failed.png`); o site os consome com o
componente `<Image>` do Astro, que otimiza para WebP no build.

### D7: Recursos de demonstração dedicados

| Recurso | Uso | Limpeza |
|---|---|---|
| Projeto GitLab `root/showcase` | semeado com o conteúdo de `example-app/` (pipeline com sign), variáveis de CI do Harbor e webhook de MR — mesmo procedimento de `demo-app-setup.sh`, parametrizado pelo nome | projeto apagado |
| Usuário GitLab `showcase` | login do Playwright no GitLab | usuário apagado |
| Repositório Harbor `apps/showcase` | imagens assinadas do pipeline verde e a tag `unsigned` | repositório apagado |
| Card no projeto `agent-workspace` do Kanzo, título prefixado `[showcase]` | cenário do agente | card apagado; commit que remove `openspec/changes/<card>/` da `main` do workspace |

O cenário do agente usa o projeto real do Kanzo porque o agente atende um
único projeto (ver Context); a remoção por novo commit é a exceção
registrada no spec de limpeza. Um alvo `make showcase-clean` executa só o
cleanup, de forma idempotente, para restos de uma rodada interrompida.

No GitLab CE o `DELETE` de projeto só agenda a exclusão e renomeia o
projeto para `<nome>-deletion_scheduled-<id>`; o cleanup localiza o
projeto pelo id e o remove de vez (`permanently_remove` com o caminho
novo), e também varre sobras com esse padrão no namespace `root`.

### D8: Roteiro dos cenários

Ordem pensada para que um cenário não contamine o seguinte (o gate
escaneia o histórico inteiro do SHA):

1. **Pipeline verde** — o commit de seed na `main` de `root/showcase`
   roda gate → build → push → sign. Captura: pipeline no GitLab e workflow
   aprovado no Argo.
2. **Harbor** — espera o scan do Trivy e o accessory `signature.cosign`
   da tag do passo 1; captura a lista de artefatos, com as tags assinadas
   e escaneadas ao lado da `unsigned` do passo 5.
3. **Review por LLM** — branch com um diff deliberadamente vulnerável
   (injeção de comando num script, **sem** secret, para o gate passar) e
   MR; espera o review publicado. Captura: discussão inline, enquadrando
   o primeiro achado `critical` quando houver. Severidade é a que o LLM
   der (spec: não falha sem `critical`). Um review que publicou falha
   (ex.: chave do LLM expirada) aborta o cenário com o log do workflow.
4. **Gate reprovando** — outra branch com uma chave AWS falsa no formato
   que o gitleaks detecta; push. Captura: job `security-gate` falho e
   workflow reprovado no Argo. A `main` não é tocada.
5. **Admissão rejeitada** — um pod efêmero com `crane` (mesmo padrão de
   `scripts/buildkit-image.sh`) copia uma imagem pública pequena para
   `apps/showcase:unsigned`; depois `kubectl run ... -n webapps
   --dry-run=server` com essa imagem. O Kyverno nega na admissão e nada é
   persistido. Como é saída de terminal, a captura renderiza a mensagem
   numa página HTML com estilo de terminal e fotografa.
6. **ArgoCD** — captura somente leitura do estado atual: app-of-apps
   `root` e Application `webapp` Synced/Healthy. Não dispara deploy.
7. **Agente kanban** — cria o card em `todo`, espera o comentário de
   proposta (timeout de 15 min, o loop roda a cada ~5 min). Captura:
   board e card com a proposta. O prompt de propose manda o agente falhar
   em card vago, então a descrição do card já traz as decisões que ele
   pediria (servidor, porta, semântica do endpoint, escopo).

### D9: Higiene de credenciais nos screenshots

Três camadas antes de cada `page.screenshot`:
1. `mask` do Playwright sobre seletores conhecidos de campos sensíveis
   (tokens, senhas, variáveis de CI);
2. substituição no DOM, por script na página, de IPs (`\d+\.\d+\.\d+\.\d+`)
   e da URL com IP do nó por um host neutro (`kind.local`);
3. verificação de que o `innerText` da página não contém nenhum dos
   valores secretos em memória — se contiver, a captura daquela tela
   falha em vez de salvar.

Revisão visual dos PNGs no diff antes do commit continua sendo o último
controle.

### D10: Identidade pública

Nome "Agentic Secure SDLC"; tagline "From card to pod — secure at every
step" / "Do card ao pod — seguro em cada passo"; logo SVG simples
(escudo + seta de fluxo) em `site/src/assets/logo.svg`, reutilizado no
README. O README recebe o logo, o nome e o link para o site acima dos
badges.

### D11: Ferramentas fora do kind

Node, Astro, Playwright e GitHub Actions rodam no host e no CI do GitHub,
**não** no cluster. A regra do AGENTS.md ("não introduzir componentes
fora do cluster kind sem atualizar o design") trata de componentes de
runtime da plataforma; ferramentas de documentação e captura não fazem
parte do sistema descrito. Esta decisão registra a distinção.

### D12: Alvos do Makefile

`site-dev` (servidor local com recarga), `site-build` (verificação de
paridade + build estático), `showcase` (captura completa) e
`showcase-clean` (só limpeza). Cada alvo instala as dependências do
pacote correspondente com `npm ci` quando faltarem.

### D13: Correção de plataforma descoberta na implementação

A limpeza do projeto `root/showcase` revelou que o GitLab da plataforma
não conseguia apagar **nenhum** projeto: `helm/gitlab-values.yaml`
desligava só o subchart do registry, o chart calcula
`global.registry.enabled=true` por padrão, e o `DELETE` consultava um
registry inexistente (HTTP 500). Com aprovação do usuário, esta change
adiciona `global.registry.enabled: false` ao values (o registry é o
Harbor) e aplica com `helm upgrade` do GitLab. É a única mudança de
comportamento da plataforma nesta change.

*Alternativas descartadas*: apagar via `gitlab-rails runner` contornando
a checagem (deixaria o bug para todos os fluxos); manter o projeto de
demonstração entre rodadas (contraria o spec de limpeza).

## Risks / Trade-offs

- [Review por LLM varia entre rodadas] → diff com vulnerabilidade
  evidente; o spec aceita qualquer severidade; a nota resumo é capturada
  de qualquer forma.
- [Agente lento ou fora do ar] → timeout de 15 min no cenário 7; a
  falha é reportada, o cleanup roda e os screenshots dos outros cenários
  já salvos permanecem.
- [Vazamento de segredo em PNG] → D9 (máscara, reescrita do DOM e
  verificação textual) + revisão do diff antes do commit.
- [Seletores das UIs quebram em upgrade de GitLab/Harbor/ArgoCD] →
  versões fixadas no bootstrap; seletores centralizados por ferramenta
  para ajuste rápido.
- [Commit de remoção no workspace do agente suja o histórico] → aceito e
  registrado no spec; mensagens de commit marcadas `[showcase]`.
- [Conteúdo bilíngue diverge com o tempo] → verificação de paridade no
  build (D2) garante a existência da página, não a equivalência do
  texto; revisão manual cobre o restante.
- [Base path do Pages quebra links e assets] → `base` configurado no
  Astro e validação de links no build; pré-visualização local com o mesmo
  base path.
- [Custo de tokens a cada rodada] → captura é manual (`make showcase`),
  não agendada.

## Migration Plan

Sem migração: tudo é aditivo. Ordem de entrega: site com conteúdo e
diagramas → workflow do Pages (Pages habilitado manualmente) → script de
captura → screenshots commitados → cabeçalho do README. Rollback:
remover `site/`, `scripts/showcase/`, o workflow e os alvos do Makefile;
desabilitar o Pages.

## Open Questions

- Texto final da tagline e traço do logo — ajustáveis na revisão do site
  sem mudar specs nem tarefas.
