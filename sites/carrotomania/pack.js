// Packs public/moto into files.js, so the game's few small files travel inside the Worker itself.
// (Cloudflare's separate asset upload signs in with a key of its own, which doesn't get through from a cloud session.)
// The scripts are put into the page itself. While a new version spreads over Cloudflare's network, one visit can be
// answered by both the old and the new one, and a page from one with scripts from the other doesn't work.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const from = new URL('../../public/moto/', import.meta.url), TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
const out = {}; let size = 0;
const built = await Bun.build({ entrypoints: [new URL('game.js', from).pathname], target: 'browser' }); if (!built.success) throw new Error(built.logs.join('\n'));
const script = (await built.outputs[0].text()).replaceAll('</script', '<\\/script'), TAG = '<script type="module" src="game.js"></script>';
for (const name of readdirSync(from).sort()) {
  if (name.endsWith('.js')) continue;
  const type = TYPES[name.split('.').pop()]; if (!type) throw new Error(`No content type for ${name}`);
  let body = readFileSync(new URL(name, from));
  if (name === 'index.html') { const page = body.toString(); if (page.split(TAG).length !== 2) throw new Error('index.html should load game.js once'); body = Buffer.from(page.replace(TAG, () => `<script type="module">\n${script}</script>`)); } size += body.length;
  out['/' + (name === 'index.html' ? '' : name)] = [type, createHash('sha256').update(body).digest('hex').slice(0, 20), body.toString('base64')];
}
writeFileSync(new URL('./files.js', import.meta.url), `// made by pack.js\nexport default ${JSON.stringify(out)};\n`);
console.log(`Packed ${Object.keys(out).length} files, ${Math.round(size / 1024)} KB`);
