# showcase-capture Specification

## Purpose

Captura reprodutível das evidências visuais do site: um comando roda no
host contra o cluster kind local, provoca os cenários de demonstração
(verdes e vermelhos), fotografa as UIs com higiene de credenciais e
remove os recursos de demonstração ao final.

## Requirements

### Requirement: Captura por comando único

O repositório SHALL oferecer um comando que, com o ambiente de
`make bootstrap` saudável, executa todos os cenários de demonstração e
grava os screenshots no diretório de assets do site, sobrescrevendo a
versão anterior.

#### Scenario: Rodada completa

- **WHEN** o desenvolvedor roda o comando de captura com o cluster saudável
- **THEN** todos os screenshots do catálogo são gerados no diretório de
  assets do site e o comando termina com sucesso

#### Scenario: Cluster indisponível

- **WHEN** o comando de captura roda sem o cluster kind ou com algum
  componente necessário fora do ar
- **THEN** o comando falha antes de criar qualquer recurso, indicando qual
  componente não respondeu

### Requirement: Catálogo de cenários

A captura SHALL cobrir no mínimo: pipeline aprovado, gate reprovando
secret, review por LLM inline no MR, imagem com scan Trivy e assinatura
no Harbor, aplicação sincronizada no ArgoCD, admissão rejeitando imagem
não assinada e card proposto pelo agente no Kanzo.

#### Scenario: Gate reprovando secret

- **WHEN** o cenário de secret roda
- **THEN** um commit com um secret falso no repositório de demonstração
  faz o pipeline falhar no gate e a captura mostra o workflow reprovado

#### Scenario: Imagem não assinada rejeitada

- **WHEN** o cenário de admissão roda
- **THEN** a tentativa de admitir no namespace `webapps` uma imagem sem
  assinatura é negada e a captura mostra a mensagem de rejeição, sem
  deixar nenhum recurso criado no cluster

#### Scenario: Review do LLM sem achado critical

- **WHEN** o review por LLM do MR de demonstração não reporta achado
  `critical`
- **THEN** a captura registra o review publicado como está e a rodada não
  falha por isso

### Requirement: Credenciais nunca persistidas

A captura SHALL ler as credenciais dos Secrets do Kubernetes em tempo de
execução e MUST NOT gravá-las em disco, em log ou no repositório.

#### Scenario: Execução sem credenciais em arquivo

- **WHEN** a captura termina
- **THEN** nenhum arquivo gerado (screenshots, logs, relatórios) contém
  senha, token ou chave usados na execução

### Requirement: Máscara de dados sensíveis nos screenshots

Antes de salvar cada screenshot, a captura SHALL ocultar tokens, senhas
e endereços IP visíveis na tela.

#### Scenario: Token visível na UI

- **WHEN** uma tela capturada exibe um token ou endereço IP
- **THEN** o PNG salvo mostra a região mascarada no lugar do valor

### Requirement: Recursos de demonstração isolados e removidos

Os cenários SHALL usar recursos de demonstração dedicados e
identificáveis (repositório, MRs, cards, imagens) e a captura MUST
removê-los ao final, inclusive quando um cenário falha.

#### Scenario: Limpeza após falha

- **WHEN** um cenário falha no meio da rodada
- **THEN** a captura ainda remove os recursos de demonstração criados até
  ali e reporta qual cenário falhou

#### Scenario: Ambiente preservado

- **WHEN** a captura termina, com sucesso ou não
- **THEN** aplicações, políticas e o conteúdo da `main` dos repositórios
  que existiam antes ficam como estavam; a única marca permitida é o
  histórico de commits do workspace do agente, onde a proposta de
  demonstração é criada e depois removida por um novo commit
