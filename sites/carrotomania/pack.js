// Packs public/moto into files.js, so the game's few small files travel inside the Worker itself.
// (Cloudflare's separate asset upload signs in with a key of its own, which doesn't get through from a cloud session.)
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const from = new URL('../../public/moto/', import.meta.url), TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8' };
const out = {}; let size = 0;
for (const name of readdirSync(from).sort()) {
  const type = TYPES[name.split('.').pop()]; if (!type) throw new Error(`No content type for ${name}`);
  const body = readFileSync(new URL(name, from)); size += body.length;
  out['/' + (name === 'index.html' ? '' : name)] = [type, createHash('sha256').update(body).digest('hex').slice(0, 20), body.toString('base64')];
}
writeFileSync(new URL('./files.js', import.meta.url), `// made by pack.js\nexport default ${JSON.stringify(out)};\n`);
console.log(`Packed ${Object.keys(out).length} files, ${Math.round(size / 1024)} KB`);
