# Tasks

## 1. Esqueleto do site

- [x] 1.1 Criar o projeto Astro + Starlight em `site/` (Node fixado, `package.json` e lockfile próprios), com `site`/`base` da URL do Pages e i18n inglês na raiz + `pt-br` (D1); verificar `npm run build` gerando `dist/` e `/` e `/pt-br/` servidos por `npm run preview`
- [x] 1.2 Criar `site/scripts/check-i18n-parity` e encadeá-lo antes do `astro build` (D2); verificar que o build falha ao remover temporariamente uma página do `pt-br` e passa com as duas árvores iguais
- [x] 1.3 Adicionar o `starlight-links-validator` (D2); verificar que um link interno quebrado de teste faz o build falhar
- [x] 1.4 Adicionar ao `Makefile` os alvos `site-dev` e `site-build` (D12); verificar que `make site-dev` serve em localhost com recarga ao editar uma página e que `make site-build` roda a paridade e o build

## 2. Identidade e diagramas

- [x] 2.1 Criar `site/src/assets/logo.svg` e configurar logo, título "Agentic Secure SDLC" e tagline nos dois idiomas (D10); verificar no `site-dev` o logo no cabeçalho em tema claro e escuro
- [x] 2.2 Criar os SVGs de fluxo ponta a ponta, arquitetura por namespace e camadas de segurança em `site/src/assets/diagrams/`, com rótulos em inglês e pt-BR e cores via `currentColor`/variáveis do tema (D3); verificar legibilidade nos dois temas e em largura de celular (375px)

## 3. Conteúdo bilíngue

- [x] 3.1 Escrever Home (nome, tagline, diagrama de fluxo, CTA para o Quickstart) e Como funciona (jornada card → pod, incluindo o agente) em inglês e pt-BR, a partir de `openspec/specs/` (D5); verificar o cenário "Home com chamada para o quickstart" no `site-dev`
- [x] 3.2 Escrever Arquitetura (componentes, namespaces, eventos, versões fixadas) em inglês e pt-BR; verificar que cada componente citado bate com `scripts/bootstrap.sh` e `helm/`
- [x] 3.3 Escrever Segurança (as sete camadas e a seção de limitações conhecidas com os seis itens do spec) em inglês e pt-BR; verificar o cenário "Limitações explícitas" item a item
- [x] 3.4 Escrever Quickstart, Decisões (com link para o `design.md` de origem no GitHub) e Roadmap em inglês e pt-BR; verificar que os comandos do Quickstart batem com o `Makefile` e que os links para o GitHub abrem
- [x] 3.5 Criar a página Tour visual com espaços reservados para o catálogo de screenshots (nomes estáveis do D6) nos dois idiomas; verificar navegação com as oito páginas, troca de idioma preservando a página e `make site-build` passando

## 4. Publicação no GitHub Pages

- [x] 4.1 Criar `.github/workflows/pages.yml` (push na `main` com filtro `site/**` + `workflow_dispatch`, `withastro/action` + `actions/deploy-pages`, permissões mínimas) (D4); verificar com `actionlint` e documentar no README do site o pré-requisito de habilitar Pages com origem "GitHub Actions"
- [ ] 4.2 Após o dono do repositório habilitar o Pages, disparar o workflow; verificar a URL `https://alanyoshida.github.io/agentic_secure_sdlc/` em inglês e `/pt-br/` com assets e links funcionando sob o base path

## 5. Captura: fundação

- [x] 5.1 Criar o pacote `scripts/showcase/` (Node + TypeScript via `tsx`, Playwright como biblioteca, lockfile próprio) com orquestrador preflight → setup → cenários → capture → cleanup em `finally` (D6); verificar que o preflight com o cluster parado falha antes de criar recursos, indicando o componente
- [x] 5.2 Implementar leitura de credenciais dos Secrets em memória e logger que redige valores conhecidos (D6); verificar com `grep` nos logs e arquivos gerados de uma rodada de preflight que nenhum valor de Secret aparece
- [x] 5.3 Implementar as três camadas de higiene antes de cada screenshot — `mask`, reescrita de IPs no DOM e verificação textual de segredos (D9); verificar contra uma página de teste com um token e um IP que o PNG sai mascarado e que um segredo não mascarado faz a captura daquela tela falhar
- [x] 5.4 Implementar setup e cleanup idempotentes dos recursos de demonstração (`root/showcase` semeado de `example-app/` com variáveis de CI e webhook de MR, `apps/showcase` no Harbor, card `[showcase]`) e o alvo `make showcase-clean` (D7, D12); verificar setup → cleanup → cleanup de novo sem erro e sem restos no GitLab, Harbor e Kanzo

## 6. Captura: cenários

- [x] 6.1 Cenários 1 e 2: pipeline verde de `root/showcase` e tag assinada com scan no Harbor (D8); verificar os PNGs do pipeline, do workflow aprovado no Argo e da tag com `signature.cosign`
- [x] 6.2 Cenário 3: MR com diff vulnerável sem secret e espera do review publicado (D8); verificar o PNG com discussão inline e nota resumo, e que a rodada segue mesmo sem achado `critical`
- [x] 6.3 Cenário 4: branch com chave AWS falsa (D8); verificar os PNGs do job `security-gate` falho e do workflow reprovado, e que a `main` de `root/showcase` não recebeu o commit
- [x] 6.4 Cenário 5: cópia de imagem para `apps/showcase:unsigned` via pod efêmero com `crane` e `kubectl run --dry-run=server` em `webapps`, com a negação renderizada em página estilo terminal (D8); verificar o PNG com a mensagem do Kyverno e `kubectl get pods -n webapps` sem recurso novo
- [x] 6.5 Cenários 6 e 7: captura somente leitura do ArgoCD (`root` e `webapp` Synced/Healthy) e card do agente com proposta comentada, com timeout de 15 min (D8); verificar os PNGs e, após o cleanup, a `main` do `agent-workspace` sem o diretório da change de demonstração

## 7. Integração

- [x] 7.1 Adicionar o alvo `make showcase` e rodar a captura completa com o ambiente saudável; verificar todos os PNGs do catálogo em `site/src/assets/screenshots/`, nenhum recurso de demonstração restante e a `main` dos repositórios pré-existentes com o mesmo conteúdo de antes
- [x] 7.2 Revisar visualmente cada PNG em busca de segredos ou IPs não mascarados e ligar os screenshots no Tour visual e nas camadas da página de Segurança; verificar o cenário "Camada ligada à evidência" e `make site-build` passando
- [ ] 7.3 Atualizar o topo do `README.md` (logo, nome, link para o site) e documentar os alvos `site-dev`, `site-build`, `showcase` e `showcase-clean` e o custo de tokens da captura; verificar os comandos como documentados e o link para o site publicado
- [x] 7.4 Atualizar `AGENTS.md` com a distinção de ferramentas fora do kind (D11) e o estado da change; verificar coerência com o design

## Workflow follow-up

- Arquivar a change após revisão, sincronizando `docs-site` e `showcase-capture` para `openspec/specs/`.
