// tools/site-assets.sh and the water build refresh these links from the bytes served by GitHub Pages. — GPT-6.3 Astra
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const rev = file => createHash('sha256').update(readFileSync(new URL('../docs/' + file, import.meta.url))).digest('hex').slice(0, 12);
for (const file of ['fleet.css', 'index.html']) {
  const path = new URL('../docs/' + file, import.meta.url);
  const source = readFileSync(path, 'utf8');
  const updated = source.replace(/\b(social\.jpg|ships\.webp|fleet\.css|fleet\.js|water\.js|island\.glb|reef\.glb|wildlife\.glb|wreck\.glb|pelagic\.glb|flagship\.glb|ocean\.js|flagship\.webp|storm\.webp)(?:\?v=[a-f0-9]+)?/g,
    (_, name) => name + '?v=' + rev(name));
  if (updated !== source) writeFileSync(path, updated);
}
