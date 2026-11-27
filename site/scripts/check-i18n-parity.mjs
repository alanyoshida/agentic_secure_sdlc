// Paridade de idiomas (D2): o Starlight faz fallback silencioso para o
// idioma padrão quando falta tradução, o que esconderia páginas sem
// equivalente. Falha se os slugs de en (raiz) e pt-br divergirem.
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DOCS = new URL('../src/content/docs/', import.meta.url).pathname;
const LOCALE = 'pt-br';
const EXT = /\.(md|mdx)$/;

function slugs(dir, skip = []) {
  const out = new Set();
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const full = join(d, name);
      if (statSync(full).isDirectory()) {
        if (d === dir && skip.includes(name)) continue;
        walk(full);
      } else if (EXT.test(name)) {
        out.add(relative(dir, full).replace(EXT, ''));
      }
    }
  };
  walk(dir);
  return out;
}

const en = slugs(DOCS, [LOCALE]);
const pt = slugs(join(DOCS, LOCALE));
const missingPt = [...en].filter((s) => !pt.has(s));
const missingEn = [...pt].filter((s) => !en.has(s));

if (missingPt.length || missingEn.length) {
  for (const s of missingPt) console.error(`sem equivalente em ${LOCALE}: ${s}`);
  for (const s of missingEn) console.error(`sem equivalente em en: ${s}`);
  console.error('paridade de idiomas: FALHOU');
  process.exit(1);
}
console.log(`paridade de idiomas: ok (${en.size} páginas em cada idioma)`);
