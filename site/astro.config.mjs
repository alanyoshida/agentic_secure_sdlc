// Site público do Agentic Secure SDLC (change showcase-docs-site).
// GitHub Pages de projeto: https://alanyoshida.github.io/agentic_secure_sdlc/
// -> base path /agentic_secure_sdlc. Inglês na raiz, pt-BR em /pt-br/ (D1).
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightLinksValidator from 'starlight-links-validator';

export default defineConfig({
  site: 'https://alanyoshida.github.io',
  base: '/agentic_secure_sdlc',
  integrations: [
    starlight({
      title: 'Agentic Secure SDLC',
      description: 'From card to pod - secure at every step.',
      logo: {
        light: './src/assets/logo-light.svg',
        dark: './src/assets/logo-dark.svg',
        alt: 'Agentic Secure SDLC',
      },
      customCss: ['./src/styles/theme.css'],
      // links internos quebrados falham o build (D2)
      plugins: [starlightLinksValidator()],
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        'pt-br': { label: 'Português (Brasil)', lang: 'pt-BR' },
      },
      // as oito páginas, na ordem da narrativa; rótulos vêm do título de
      // cada página no idioma corrente
      sidebar: [
        'index',
        'how-it-works',
        'architecture',
        'security',
        'tour',
        'quickstart',
        'decisions',
        'roadmap',
      ],
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/alanyoshida/agentic_secure_sdlc' },
      ],
    }),
  ],
});
