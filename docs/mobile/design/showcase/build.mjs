// node build.mjs <folder holding node_modules/three and font/nunito-latin-wght-normal.woff2>
// Makes one self-contained HTML file. three.js is MIT, Nunito is SIL OFL 1.1.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), dep = resolve(process.argv[2]), out = resolve(process.argv[3] || here + '/showcase.html');
const root = createRequire(here + '/../../../../package.json'), esbuild = root('esbuild');
const r = await esbuild.build({ entryPoints: [here + '/src/main.js'], bundle: true, minify: true, format: 'iife', write: false, nodePaths: [dep + '/node_modules'], legalComments: 'inline', target: 'es2022' });
const font = readFileSync(dep + '/font/package/files/nunito-latin-wght-normal.woff2').toString('base64');
const css = ['style', 'app', 'cards', 'web', 'cmd'].map((f) => readFileSync(here + '/src/' + f + '.css', 'utf8')).join('\n').replace('%NUNITO%', 'data:font/woff2;base64,' + font);
const web = process.argv[4] === 'web', html = readFileSync(here + '/src/index.html', 'utf8').replace('APPMODE', web ? 'web' : 'app').replace('<title>Annie app mockup</title>', web ? '<title>Annie web mockup</title>' : '<title>Annie app mockup</title>').replace('/*CSS*/', () => css).replace('/*JS*/', () => r.outputFiles[0].text.replaceAll('</script', '<\\/script'));
writeFileSync(out, html); console.log(out, (html.length / 1024 | 0) + ' KB');
