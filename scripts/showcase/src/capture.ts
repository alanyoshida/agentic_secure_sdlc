// Navegador e higiene dos screenshots (design D9):
//  1. mask do Playwright sobre campos sensíveis;
//  2. reescrita no DOM de endereços IP e URLs locais de port-forward;
//  3. recusa da tela se algum segredo da execução estiver no texto visível.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from 'playwright';
import { DEBUG_DIR, OUT_DIR, VIEWPORT } from './config.ts';
import { containsSecret } from './vault.ts';
import { log } from './log.ts';

export class Camera {
  private browser?: Browser;
  context?: BrowserContext;

  async open(): Promise<BrowserContext> {
    // Chrome do sistema: nenhum navegador é baixado
    this.browser = await chromium.launch({ channel: 'chrome', headless: true });
    this.context = await this.browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      colorScheme: 'light',
      locale: 'en-US',
      timezoneId: 'UTC',
    });
    mkdirSync(OUT_DIR, { recursive: true });
    mkdirSync(DEBUG_DIR, { recursive: true });
    return this.context;
  }

  async page(): Promise<Page> {
    if (!this.context) await this.open();
    return this.context!.newPage();
  }

  async close(): Promise<void> {
    await this.browser?.close();
  }
}

// Script como string: o tsx (esbuild com keepNames) injetaria um helper
// __name em funções nomeadas, inexistente dentro da página.
const SCRUB_SCRIPT = `(() => {
  const local = /https?:\\/\\/127\\.0\\.0\\.1:\\d+/g;
  const ip = /\\b(?:\\d{1,3}\\.){3}\\d{1,3}(?::\\d+)?\\b/g;
  const fix = (s) => s.replace(local, 'http://localhost').replace(ip, 'kind.local');
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const v = n.nodeValue || '';
    const hit = local.test(v) || ip.test(v);
    local.lastIndex = 0;
    ip.lastIndex = 0;
    if (hit) n.nodeValue = fix(v);
  }
  for (const el of document.querySelectorAll('input, textarea')) {
    if (el.type !== 'password' && el.value) el.value = fix(el.value);
  }
})()`;

/** Substitui IPs e URLs de port-forward visíveis por nomes neutros. */
export async function scrubDom(page: Page): Promise<void> {
  await page.evaluate(SCRUB_SCRIPT);
}

/** Texto visível + valores de campos, para a verificação de segredos. */
async function visibleText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const vals = Array.from(document.querySelectorAll('input, textarea')).map((e) => (e as HTMLInputElement).value);
    return `${document.body.innerText}\n${vals.join('\n')}`;
  });
}

export interface ShotOptions {
  masks?: Locator[];
  fullPage?: boolean;
  clip?: { x: number; y: number; width: number; height: number };
}

/** Grava site/src/assets/screenshots/<name>.png depois das três camadas de higiene. */
export async function shot(page: Page, name: string, opts: ShotOptions = {}): Promise<string> {
  await scrubDom(page);
  if (containsSecret(await visibleText(page))) {
    // nenhuma imagem é gravada, nem de diagnóstico
    throw new Error(`tela ${name} recusada: um segredo da execução está visível`);
  }
  const path = join(OUT_DIR, `${name}.png`);
  await page.screenshot({
    path,
    fullPage: opts.fullPage ?? false,
    clip: opts.clip,
    animations: 'disabled',
    mask: [page.locator('input[type="password"]'), ...(opts.masks ?? [])],
    maskColor: '#4f46e5',
  });
  log(`screenshot salvo: ${name}.png`);
  return path;
}

/** Tela de diagnóstico (fora do site, ignorada pelo git). Mesma higiene: com
 *  segredo visível, nada é gravado. */
export async function debugShot(page: Page, name: string): Promise<void> {
  try {
    await scrubDom(page);
    if (containsSecret(await visibleText(page))) return;
    await page.screenshot({ path: join(DEBUG_DIR, `${name}.png`), mask: [page.locator('input[type="password"]')] });
  } catch {
    /* diagnóstico é melhor-esforço */
  }
}
