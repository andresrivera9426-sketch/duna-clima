// Compila DUNA Clima en docs/ (GitHub Pages sirve main:/docs).
//  docs/web.js        → web independiente (index.html)
//  docs/clima-app.js  → módulo que DUNA importa como extensión: export mount(contenedor, host)
import { build } from 'esbuild';
import { rmSync, mkdirSync, cpSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
const V = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 16).replace(/\D/g, '');
rmSync('docs', { recursive: true, force: true }); mkdirSync('docs', { recursive: true });
const r = await build({ entryPoints: { web: 'src/web.js', 'clima-app': 'src/app.js' }, bundle: true, minify: true, format: 'esm', splitting: true, target: ['es2020'], outdir: 'docs', chunkNames: 'c/[name]-[hash]', loader: { '.css': 'text' }, legalComments: 'none', define: { __DC_V__: JSON.stringify(V) }, metafile: true });
cpSync('web', 'docs', { recursive: true });
for (const f of ['index.html', 'sw.js']) writeFileSync('docs/' + f, readFileSync('docs/' + f, 'utf8').replaceAll('__V__', V));
writeFileSync('docs/version.json', JSON.stringify({ version: V, module: 'clima-app.js' }) + '\n');
writeFileSync('docs/.nojekyll', '');
for (const [f, o] of Object.entries(r.metafile.outputs)) console.log(f.padEnd(40), (o.bytes / 1024).toFixed(1) + ' KB');
console.log('versión', V);
