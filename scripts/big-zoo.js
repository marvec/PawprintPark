// Drawing a big zoo (milestone 10, PRD §17.1): fills a zoo to economy.md §7's late-game size (`__pawprint.fillZoo`:
// 1,000+ animals, 100+ staff) at each quality tier, looks at it from near, mid and overview distances, and reports
// what each frame costs (`__pawprint.perf`: triangles, draw calls, the shadow pass's share, per part, and what the
// draw selection chose), with a screenshot of each into docs/game/m10/.
//
//   PORT=5428 bun run dev &
//   bun scripts/big-zoo.js [base-url] [--tiers=low,medium,high] [--phone]
//
// Headless Chrome on port 9438 (CDP_PORT overrides), software WebGL, a fresh profile per tier; stopped after. Writes
// docs/game/m10/perf.json and prints a table for the checklist.

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = Number(process.env.CDP_PORT ?? 9438);
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5428';
const tiers = process.argv.find((a) => a.startsWith('--tiers='))?.slice(8).split(',') ?? ['low', 'medium', 'high'];
const phone = process.argv.includes('--phone');
const out = 'docs/game/m10';
mkdirSync(out, { recursive: true });

/** The camera's distance from its focus (metres) for each view; the overview's is where the game's V zooms to. */
const VIEWS = [
  { name: 'near', dist: 34 },
  { name: 'mid', dist: 80 },
  { name: 'overview', dist: null },
];

const runs = [...tiers.map((tier) => ({ tier, device: 'desktop', w: 1440, h: 900, dpr: 1 })), ...(phone ? [{ tier: 'medium', device: 'phone', w: 390, h: 844, dpr: 2 }] : [])];
const report = {};
for (const run of runs) {
  const profile = await mkdtemp(join(tmpdir(), 'pawprint-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run', `--window-size=${run.w},${run.h}`, 'about:blank']);
  try {
    const page = await connect();
    await page.send('Emulation.setDeviceMetricsOverride', { width: run.w, height: run.h, deviceScaleFactor: run.dpr, mobile: run.device === 'phone' });
    if (run.device === 'phone') await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.send('Page.navigate', { url: `${base}/?seed=7&lang=en&quality=${run.tier}` });
    await page.until(`!!globalThis.__pawprint?.game?.session`, 60000);
    const filled = await page.eval(`(() => { __pawprint.newZoo(7, 'Pawprint Park'); const g = __pawprint.game; g.g.tipAfter = 1e12; g.g.levelQueue.length = 0; const r = __pawprint.fillZoo(); __pawprint.time('11:00'); __pawprint.crowd({ inPark: 150 }); g.show('hud'); return r; })()`);
    console.log(`${run.tier} ${run.device}: filled ${JSON.stringify(filled)}${page.errors.length ? `  (page errors: ${page.errors.join(' | ')})` : ''}`);
    // The busiest spot: the enclosure with the most enclosures around it.
    const focus = await page.eval(`(() => {
      const st = __pawprint.state();
      const pens = st.placements.filter((p) => p.kind === 'enclosure');
      const mid = (p) => ({ x: (p.x + 10) * 2, z: (p.z + 10) * 2 });
      let best = null;
      for (const p of pens) {
        const c = mid(p);
        const n = pens.filter((q) => Math.hypot(mid(q).x - c.x, mid(q).z - c.z) < 90).length;
        if (!best || n > best.n) best = { ...c, n };
      }
      return best;
    })()`);
    const key = `${run.tier}${run.device === 'phone' ? '-phone' : ''}`;
    report[key] = { filled, views: {} };
    for (const v of VIEWS) {
      page.errors.length = 0;
      await page.eval(`(() => { const g = __pawprint.game; g.show('hud'); g.setMode('play'); g.cam.focus(${focus.x}, ${focus.z}, ${v.dist ?? 300}); __step(1); g.snapCamera(); __step(40); return true; })()`);
      // The overview hides the models after their fade; a few more frames let everything settle.
      await page.eval(`__step(20)`);
      const perf = await page.eval(`__pawprint.perf()`);
      report[key].views[v.name] = perf;
      await Bun.sleep(300);
      const img = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      const file = `${out}/${v.name}-${key}.jpg`;
      await writeFile(file, Buffer.from(img.result.data, 'base64'));
      const d = perf.drawn;
      console.log(`${file}  dist ${perf.distance}: ${perf.total.tris.toLocaleString()} tris, ${perf.total.draws} draws, shadow pass ${perf.shadowPass.share}% of tris (${perf.shadowPass.drawShare}% of draws); full ${d.full} ${JSON.stringify(d.models)}, stand-ins ${d.standin}, staff ${d.staff.shown}/${d.staff.onShift}${page.errors.length ? `  (page errors: ${page.errors.join(' | ')})` : ''}`);
    }
    page.close();
  } finally {
    chrome.kill();
    await rm(profile, { recursive: true, force: true });
  }
}
await writeFile(`${out}/perf.json`, `${JSON.stringify(report, null, 2)}\n`);

// A table for the checklist.
console.log('\n| Tier | View | Triangles | Draw calls | Shadow pass (tris / draws) | Full models (by mesh) | Stand-ins | Staff drawn |');
console.log('|---|---|---|---|---|---|---|---|');
for (const [key, r] of Object.entries(report)) {
  for (const [view, p] of Object.entries(r.views)) {
    const d = p.drawn;
    console.log(`| ${key} | ${view} | ${p.total.tris.toLocaleString('en')} | ${p.total.draws} | ${p.shadowPass.share}% / ${p.shadowPass.drawShare}% | ${d.full} ${Object.entries(d.models).map(([k, n]) => `${k} ${n}`).join(', ') || ''} | ${d.standin} | ${d.staff.shown} of ${d.staff.onShift} |`);
  }
}

async function connect() {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try {
      target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
    } catch {}
    if (!target) await Bun.sleep(200);
  }
  if (!target) throw new Error('Chrome did not start');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
    else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      const timer = setTimeout(() => {
        pending.delete(n);
        reject(new Error(`${method} timed out`));
      }, 900000);
      pending.set(n, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await send('Runtime.enable');
  await send('Page.enable');
  const evalIn = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.error) throw new Error(`${expression.slice(0, 80)}…: ${r.error.message}`);
    if (r.result?.exceptionDetails) throw new Error(`${expression.slice(0, 200)}: ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
    return r.result?.result?.value;
  };
  return {
    send,
    errors,
    eval: evalIn,
    async until(expr, ms) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        try {
          if (await evalIn(expr)) return;
        } catch {}
        await Bun.sleep(250);
      }
      throw new Error(`Timed out waiting for ${expr}`);
    },
    close: () => ws.close(),
  };
}
