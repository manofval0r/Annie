// node onboarding/build.mjs   (from web/) writes public/onboarding/index.html, one self-contained file.
// three.js is MIT, Nunito is SIL OFL 1.1.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url)), need = createRequire(here + '/../package.json');
const esbuild = createRequire(need.resolve('vite'))('esbuild');
const js = await esbuild.build({ entryPoints: [here + '/src/entry.js'], bundle: true, minify: true, format: 'iife', write: false, legalComments: 'inline', target: 'es2022', nodePaths: [here + '/../node_modules'] });
const font = readFileSync(need.resolve('@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2')).toString('base64');
const css = ['style', 'app', 'cards'].map((f) => readFileSync(`${here}/src/${f}.css`, 'utf8')).join('\n').replace('%NUNITO%', 'data:font/woff2;base64,' + font)
  // full screen, not the mockup's drawn phone
  + '\n#phone{width:100vw;height:100vh;height:100dvh;border-radius:0;box-shadow:none}.mockstatus{display:none}';
const code = js.outputFiles[0].text.replaceAll('</script', '<\\/script');
writeFileSync(here + '/../public/onboarding/index.html', `<!DOCTYPE html>
<html lang="en" data-mode="app" data-app="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Meet Annie</title>
<style>${css}</style></head><body><main id="phone" aria-label="Meet Annie"><div id="introHere"></div></main><script>${code}</script></body></html>`);
