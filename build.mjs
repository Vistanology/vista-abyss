// Builds the single-file executable index.html from src modules.
// No dependencies. Run: node build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const src = (f) => readFileSync(join(root, 'src', f), 'utf8');

const MODULES = [
  'config.js',
  'utils.js',
  'save.js',
  'audio.js',
  'input.js',
  'world.js',
  'physics.js',
  'particles.js',
  'entities.js',
  'render.js',
  'systems.js',
  'ui.js',
  'engine.js',
];

const css = src('style.css');
const shell = src('shell.html');
const js = MODULES.map((m) => `/* ---- ${m} ---- */\n${src(m)}`).join('\n');

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#070F20">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="description" content="VISTA: ABYSS — Beyond the Surface. Exploração e sobrevivência submarina por Vistanology Interactive.">
<title>VISTA: ABYSS — Beyond the Surface</title>
<style>
${css}
</style>
</head>
<body>
${shell}
<script>
(() => {
'use strict';
${js}
})();
</script>
</body>
</html>
`;

writeFileSync(join(root, 'index.html'), html);
console.log(`index.html built (${(html.length / 1024).toFixed(1)} KB) from ${MODULES.length} modules.`);