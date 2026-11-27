# Site público (Astro Starlight)

Fonte do site publicado em <https://alanyoshida.github.io/agentic_secure_sdlc/>
(change `showcase-docs-site`). Conteúdo bilíngue: inglês na raiz
(`src/content/docs/`) e pt-BR em `src/content/docs/pt-br/`, com os mesmos
nomes de arquivo nos dois idiomas.

## Comandos

A partir da raiz do repositório:

```bash
make site-dev     # servidor local com recarga: http://localhost:4321/agentic_secure_sdlc/
make site-build   # paridade de idiomas + links validados + build estático em site/dist
```

Dentro de `site/`:

```bash
npm run diagrams  # regenera os SVGs de src/assets/diagrams/ a partir de scripts/build-diagrams.mjs
```

## Regras que o build aplica

- **Paridade de idiomas** (`scripts/check-i18n-parity.mjs`): toda página em
  inglês precisa existir em pt-BR e vice-versa, senão o build falha.
- **Links internos** (`starlight-links-validator`): link ou âncora quebrada
  falha o build. Links internos levam o base path: `/agentic_secure_sdlc/...`
  em inglês e `/agentic_secure_sdlc/pt-br/...` em português.

## Diagramas e screenshots

- Diagramas: edite os textos e o desenho em `scripts/build-diagrams.mjs`,
  rode `npm run diagrams` e commite os SVGs gerados. Use o componente
  `<Diagram name="..." />`, que escolhe o idioma da página.
- Screenshots: gerados por `make showcase` em
  `src/assets/screenshots/<nome>.png`. O componente
  `<Screenshot name="..." />` mostra um espaço reservado enquanto o PNG não
  existe.

## Publicação

O workflow `.github/workflows/pages.yml` builda e publica a cada push na
`main` que altere `site/`, e também pode ser disparado manualmente
(`workflow_dispatch`).

**Pré-requisito (uma vez, pelo dono do repositório):** em
*Settings > Pages > Build and deployment > Source*, escolha
**GitHub Actions**. Sem isso o job `deploy` falha.
