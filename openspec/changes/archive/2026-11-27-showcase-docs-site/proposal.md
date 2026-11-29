# Proposal

## Why

O projeto funciona de ponta a ponta (card → MR com gate + review por LLM
→ build rootless → imagem escaneada e assinada → GitOps → admissão só de
imagem assinada), mas **só se explica por dentro**: README longo em pt-BR,
specs e designs no OpenSpec, nenhuma evidência visual. Quem chega pelo
repositório público (`agentic_secure_sdlc`) não consegue ver em poucos
minutos o que o sistema faz, por que cada camada de segurança existe e
quais são os limites conscientes da implementação. O objetivo agora é
apresentá-lo como **vitrine** — uma página pública com cara de produto —
sem transformá-lo num produto instalável/operável (o hardening de
produção fica fora deste escopo).

## What Changes

- **Site público no GitHub Pages** construído com **Astro Starlight** em
  `site/`, **bilíngue**: inglês na raiz (`/`) e pt-BR em `/pt-br/`, com o
  mesmo conjunto de páginas nos dois idiomas:
  - Home (problema, proposta de valor, fluxo em um diagrama, CTA para o
    quickstart)
  - Como funciona (a jornada card → pod, incluindo o agente kanban)
  - Arquitetura (componentes, namespaces, fluxo de eventos, por que cada
    escolha)
  - Segurança (as camadas, modelo de ameaça e **limitações conhecidas**
    explícitas: Harbor em HTTP, senha fixa do Harbor, PATs do root,
    NodePort sem TLS, dependência do Rekor público, Trivy informativo)
  - Tour visual (screenshots dos fluxos verdes e vermelhos)
  - Quickstart, Decisões (resumo dos `design.md`) e Roadmap
- **Workflow do GitHub Actions** que builda o site e publica no GitHub
  Pages a cada push na `main` que toque `site/`; o CI **não** tem cluster
  e só builda — os screenshots chegam commitados
- **Script Playwright de captura** (`scripts/showcase/`, roda no host
  contra o cluster kind local) que **orquestra os cenários de
  demonstração e captura as telas**: pipeline verde, gate reprovando
  secret, review por LLM inline no MR, imagem com scan Trivy e
  `signature.cosign` no Harbor, app sincronizada no ArgoCD, Kyverno
  rejeitando imagem não assinada e card proposto pelo agente no Kanzo;
  credenciais lidas dos Secrets em tempo de execução, nunca gravadas, e
  tokens/IPs mascarados antes de salvar o PNG
- **Recursos de demonstração dedicados e removíveis** (repo `root/showcase`
  no GitLab, MRs e cards marcados) criados pelo script e limpos ao final
- **Identidade pública "Agentic Secure SDLC"**: nome, tagline e logo SVG
  no site e no topo do README (com link para o site). Nomes internos
  (cluster kind `poc-secure-sdlc`, labels, helm values) **não mudam**
- Novos alvos no `Makefile` para o ciclo do site (dev local, build,
  captura de screenshots)

Não muda: nenhum componente do cluster, nenhum pipeline, nenhuma política
de segurança. O site **descreve** o sistema; não altera o comportamento
dele.

## Capabilities

### New Capabilities

- `docs-site`: site público de documentação do projeto — conteúdo
  bilíngue com paridade de páginas, identidade pública, página de
  segurança com limitações conhecidas, build reprodutível e publicação no
  GitHub Pages
- `showcase-capture`: captura reprodutível das evidências visuais — o
  script orquestra os cenários de demonstração no cluster local, captura
  as telas com higiene de credenciais e limpa os recursos de demonstração

### Modified Capabilities

(nenhuma)

## Impact

- **Novos diretórios/arquivos**: `site/` (projeto Astro Starlight,
  conteúdo `en` e `pt-br`, screenshots em `site/src/assets/screenshots/`),
  `scripts/showcase/` (Playwright), `.github/workflows/pages.yml`, alvos
  novos no `Makefile`, cabeçalho do `README.md`
- **Novas dependências fora do cluster**: Node.js/npm (Astro, Starlight,
  Playwright) no host e no GitHub Actions. Não são componentes de runtime
  da plataforma — a regra de "tudo dentro do kind" continua valendo para
  o sistema; o design registra essa distinção
- **Configuração manual no GitHub**: habilitar Pages com origem "GitHub
  Actions" nas configurações do repositório (ação do dono do repo)
- **Custo**: cada rodada completa de captura consome tokens do LLM (review
  do MR e proposta do agente) e leva vários minutos (o agente processa
  cards a cada ~5 min)
- **Riscos**: o review por LLM não é determinístico (o achado pode não
  sair `critical`); screenshots podem vazar segredos se a máscara falhar —
  mitigado por revisão dos PNGs antes do commit; conteúdo bilíngue dobra a
  manutenção
