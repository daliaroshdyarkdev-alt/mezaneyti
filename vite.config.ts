import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Writes dist/sw.js from sw.js with the list of built files, so the app opens offline. */
const offline = (): Plugin => ({
  name: 'offline',
  apply: 'build',
  closeBundle() {
    const files = readdirSync('dist', { recursive: true }).map(f => String(f).replaceAll('\\', '/')).filter(f => statSync(`dist/${f}`).isFile() && f !== 'sw.js').sort();
    const big = files.filter(f => statSync(`dist/${f}`).size > 500_000);
    const hash = createHash('sha256');
    for (const f of files) hash.update(f).update(readFileSync(`dist/${f}`));
    const entry = /assets\/index-[\w-]+\.js/.exec(readFileSync('dist/index.html', 'utf8'))![0];
    writeFileSync('dist/sw.js', readFileSync('sw.js', 'utf8')
      .replace('__VERSION__', hash.digest('hex').slice(0, 12))
      .replace('__ENTRY__', entry)
      .replace('__FILES__', JSON.stringify(files.filter(f => !big.includes(f) && f !== 'index.html')))
      .replace('__BIG__', JSON.stringify(big)));
  },
});

// Relative base so the build works on GitHub Pages (/mezaneyti/) or any other host path.
export default defineConfig({ base: './', plugins: [react(), tailwindcss(), offline()] });
