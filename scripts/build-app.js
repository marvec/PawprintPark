// App build: the game alone (src/index.html) → mobile/www, for Capacitor to wrap (handbook §10, mobile/README.md).
// The same production bundle as the website (dev helpers stripped), plus public/ (the icon and manifest).

import { cp, rm } from 'node:fs/promises';

const out = 'mobile/www';
await rm(out, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: ['./src/index.html'],
  outdir: out,
  minify: true,
  define: { __DEV__: 'false' },
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

await cp('public', out, { recursive: true });
console.log(`Built ${result.outputs.length} files into ${out}/`);
