# docs-site Specification

## Purpose

Site público de documentação do projeto, publicado no GitHub Pages, que
apresenta o Agentic Secure SDLC como vitrine: como funciona, arquitetura,
camadas de segurança com limitações conhecidas e evidência visual, em
inglês e pt-BR.

## Requirements

### Requirement: Conjunto mínimo de páginas

O site SHALL conter as páginas Home, Como funciona, Arquitetura,
Segurança, Tour visual, Quickstart, Decisões e Roadmap, acessíveis pela
navegação lateral a partir de qualquer página.

#### Scenario: Navegação completa

- **WHEN** o visitante abre qualquer página do site
- **THEN** a navegação lista as oito páginas e cada link abre a página
  correspondente sem erro 404

#### Scenario: Home com chamada para o quickstart

- **WHEN** o visitante abre a Home
- **THEN** a página mostra o nome do produto, a tagline, um diagrama do
  fluxo ponta a ponta e um link para o Quickstart

### Requirement: Site bilíngue com inglês na raiz

O site SHALL servir o conteúdo em inglês na raiz e em pt-BR sob o
prefixo `/pt-br/`, com um seletor de idioma em todas as páginas que leva
à página equivalente no outro idioma.

#### Scenario: Idioma padrão

- **WHEN** o visitante abre a URL raiz do site
- **THEN** a Home é exibida em inglês

#### Scenario: Troca de idioma preserva a página

- **WHEN** o visitante está na página de Segurança em inglês e escolhe
  pt-BR no seletor
- **THEN** o site abre a página de Segurança em pt-BR

### Requirement: Paridade de páginas entre idiomas

Toda página publicada em um idioma SHALL existir também no outro; o
build do site MUST falhar se houver página sem equivalente.

#### Scenario: Página sem tradução

- **WHEN** uma página existe em inglês e não existe em pt-BR
- **THEN** o build do site falha indicando a página sem equivalente

### Requirement: Página de segurança com limitações conhecidas

A página de Segurança SHALL descrever cada camada de controle (revisão
de MR, gate de secrets, build rootless, scan de vulnerabilidades,
assinatura, admissão, entrega GitOps) e SHALL conter uma seção de
limitações conhecidas que nomeia explicitamente os atalhos de laboratório.

#### Scenario: Limitações explícitas

- **WHEN** o visitante lê a seção de limitações conhecidas
- **THEN** ela cita no mínimo: Harbor em HTTP, senha fixa do admin do
  Harbor, PATs do usuário root, acesso por NodePort sem TLS, dependência
  do Rekor público para assinatura/verificação e scan do Trivy apenas
  informativo

#### Scenario: Camada ligada à evidência

- **WHEN** o visitante lê a descrição de uma camada que tem screenshot no
  Tour visual
- **THEN** a descrição exibe ou referencia o screenshot correspondente

### Requirement: Identidade pública do produto

O site e o topo do README SHALL apresentar o projeto como "Agentic
Secure SDLC", com tagline e logo próprios, e o README SHALL apontar para
a URL pública do site; nomes internos do ambiente não fazem parte desta
identidade.

#### Scenario: README aponta para o site

- **WHEN** o visitante abre o README no GitHub
- **THEN** o topo mostra o nome do produto, o logo e um link para o site
  publicado

### Requirement: Publicação automática no GitHub Pages

Cada push na branch `main` que altere o site SHALL disparar o build e a
publicação no GitHub Pages; o build MUST rodar sem acesso ao cluster e
falhar em links internos quebrados.

#### Scenario: Push publica o site

- **WHEN** um commit que altera o site é enviado à `main`
- **THEN** o workflow builda o site e a versão nova fica disponível na URL
  do GitHub Pages

#### Scenario: Link interno quebrado

- **WHEN** uma página contém link para outra página inexistente do site
- **THEN** o build falha e nada é publicado

### Requirement: Execução local do site

O repositório SHALL oferecer um comando para servir o site localmente com
recarga automática e outro para gerar o build estático idêntico ao
publicado.

#### Scenario: Pré-visualização local

- **WHEN** o desenvolvedor roda o comando de pré-visualização documentado
- **THEN** o site fica acessível em localhost nos dois idiomas e reflete
  edições de conteúdo sem reiniciar
