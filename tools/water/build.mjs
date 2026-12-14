import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path => fileURLToPath(new URL(path, import.meta.url));
const license = readFileSync(here('node_modules/three/LICENSE'), 'utf8');
await build({
  entryPoints: [here('ocean.js')],
  outfile: here('../../docs/ocean.js'),
  format: 'esm',
  target: 'es2022',
  bundle: true,
  minify: true,
  // Escape upstream multi-line shader literals without changing their contents.
  supported: { 'template-literal': false },
  banner: { js: '/* Generated from tools/water/ocean.js by npm run build --prefix tools/water.\n' + license + '*/' },
});
await import('../site-versions.mjs');
