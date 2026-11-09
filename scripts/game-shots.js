// Screenshots of the playable game (milestone 4) for review, into docs/game/m04/: naming a new zoo, walking, the
// overview, build mode with the ghost, picking an enclosure, buying land, night, and the shop, pause menu and slot
// picker; at desktop and phone sizes. It also checks that a saved zoo reloads identically.
//
//   PORT=5428 bun run dev &                      (the dev server for agents and tools)
//   bun scripts/game-shots.js [base-url] [--only=desktop,phone] [--shots=walk,build]
//
// Each device gets a fresh Chrome profile (empty localStorage), drives the game through the `__pawprint` dev
// helpers and steps frames by hand with `__step`. Headless Chrome on port 9438 (CDP_PORT overrides); stopped after.

import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = Number(process.env.CDP_PORT ?? 9438);
const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5428';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const shotsOnly = process.argv.find((a) => a.startsWith('--shots='))?.slice(8).split(',');
const out = process.env.OUT ?? 'docs/game/m04';

const DEVICES = {
  desktop: { w: 1440, h: 900, dpr: 1 },
  phone: { w: 390, h: 844, dpr: 2 },
};

/**
 * The shots, in order (each starts from where the last one left the game). `run` is evaluated in the page and may
 * return a promise; `frames` are stepped after it.
 */
const SHOTS = [
  { name: 'new-zoo', run: `true`, frames: 2 },
  { name: 'walk', run: `__pawprint.newZoo(7, 'Pawprint Park'); __pawprint.walk(-9, -14, { by: true })`, frames: 40 },
  { name: 'overview', run: `__pawprint.game.session.stopWalking(); __pawprint.view('overview')`, frames: 4 },
  { name: 'build', run: `__pawprint.build('M', 'african-savanna')`, frames: 4 },
  { name: 'build-invalid', run: `(() => { const g = __pawprint.game; const gate = g.session.state.placements[0]; g.cam.focus((gate.x + 3) * 2, (gate.z - 10) * 2, 130); g.g.ghostFrom = 'centre'; })()`, frames: 4 },
  { name: 'placed', run: `(() => { __pawprint.build('M', 'african-savanna'); return __pawprint.place(); })()`, frames: 4 },
  { name: 'select', run: `(() => { const g = __pawprint.game; const p = g.session.state.placements.at(-1); g.select(p.id); })()`, frames: 4 },
  { name: 'land', run: `__pawprint.game.setMode('play'); __pawprint.land()`, frames: 4 },
  { name: 'shop', run: `__pawprint.game.setMode('play'); __pawprint.view('keeper'); __pawprint.game.show('shop')`, frames: 4 },
  { name: 'night', run: `__pawprint.game.show('hud'); __pawprint.time('night'); __pawprint.view('keeper')`, frames: 4 },
  { name: 'night-overview', run: `__pawprint.view('overview')`, frames: 4 },
  { name: 'dusk', run: `__pawprint.time('19:30'); __pawprint.view('keeper')`, frames: 4 },
  { name: 'pause', run: `__pawprint.time('day'); __pawprint.save(); __pawprint.game.show('pause')`, frames: 2 },
  { name: 'slots', run: `__pawprint.game.show('slots')`, frames: 2 },
];

mkdirSync(out, { recursive: true });

for (const [device, d] of Object.entries(DEVICES)) {
  if (only && !only.includes(device)) continue;
  const profile = await mkdtemp(join(tmpdir(), 'pawprint-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run', `--window-size=${d.w},${d.h}`, 'about:blank']);
  try {
    const page = await connect();
    await page.send('Emulation.setDeviceMetricsOverride', { width: d.w, height: d.h, deviceScaleFactor: d.dpr, mobile: device === 'phone' });
    if (device === 'phone') await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.send('Page.navigate', { url: `${base}/?seed=7` });
    await page.until(`!!globalThis.__pawprint?.game?.session`, 30000);
    for (const shot of SHOTS) {
      if (shotsOnly && !shotsOnly.includes(shot.name)) continue;
      page.errors.length = 0;
      const r = await page.eval(shot.run);
      // A frame for the controller to react, the camera straight to where it's heading, then the frames to show.
      await page.eval(`__step(1); __pawprint.game.snapCamera(); __step(${shot.frames})`);
      await Bun.sleep(300);
      const img = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
      const file = `${out}/${shot.name}-${device}.jpg`;
      await writeFile(file, Buffer.from(img.result.data, 'base64'));
      console.log(`${file}${r !== undefined ? `  → ${JSON.stringify(r)}` : ''}${page.errors.length ? `  (page errors: ${page.errors.join(' | ')})` : ''}`);
    }
    // A saved zoo reloads identically. The clock stops first: closing the page saves again (pagehide), and that
    // save must be the same one.
    const before = await page.eval(`(__pawprint.game.show('hud'), __pawprint.game.session.setSpeed(0), __pawprint.game.session.stopWalking(), __pawprint.save(), __pawprint.snapshot())`);
    // Without ?seed the game continues the zoo played last.
    await page.send('Page.navigate', { url: `${base}/` });
    await Bun.sleep(1000);
    await page.until(`!!globalThis.__pawprint?.game?.session && __pawprint.game.slotId !== null`, 30000);
    const after = await page.eval(`__pawprint.loaded()`);
    console.log(`${device}: reload ${before === after ? 'identical' : 'DIFFERENT'} (${before.length} characters)`);
    // Checks in the browser: menus pausing the clock, the autosaves, context loss, GPU memory over rebuilds.
    const checks = await page.eval(`(async () => {
      const g = __pawprint.game;
      const st = () => g.session.state;
      const out = {};
      g.show('shop');
      out.shopPauses = g.isPaused;
      g.show('pause');
      out.menuPauses = g.isPaused;
      g.show('hud');
      g.session.setSpeed(1);
      const m0 = st().clock.minute;
      __step(10);
      out.clockRuns = st().clock.minute > m0;
      // The autosave at the end of the day.
      const savedAt = () => g.saves.store.list().find((s) => s.id === g.slotId).savedAt;
      const a0 = savedAt();
      __pawprint.time('23:58');
      await new Promise((r) => setTimeout(r, 20));
      __step(30);
      out.autosaveAtMidnight = savedAt() > a0;
      // The autosave when the page goes to the background.
      const a1 = savedAt();
      await new Promise((r) => setTimeout(r, 20));
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      out.autosaveInBackground = savedAt() > a1;
      const hiddenMinute = st().clock.minute;
      await new Promise((r) => setTimeout(r, 500));
      out.stillWhileHidden = st().clock.minute === hiddenMinute;
      Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
      // GPU memory stays flat while things are built and sold again and again (measured after a warm-up, so
      // one-off uploads such as shader-side textures don't count).
      const cycle = () => {
        __pawprint.build('S', 'polar');
        __pawprint.place();
        __step(2);
        g.session.sell(st().placements.at(-1).id);
        __step(2);
      };
      for (let i = 0; i < 4; i++) cycle();
      const mem0 = __pawprint.memory();
      out.geometriesPerCycle = [];
      for (let i = 0; i < 6; i++) {
        cycle();
        out.geometriesPerCycle.push(__pawprint.memory().geometries);
      }
      const mem1 = __pawprint.memory();
      out.memory = { geometries: [mem0.geometries, mem1.geometries], textures: [mem0.textures, mem1.textures] };
      out.noLeak = mem1.geometries === mem0.geometries && mem1.textures === mem0.textures;
      out.contextLoss = await __pawprint.loseContext();
      return out;
    })()`);
    console.log(`${device}: checks ${JSON.stringify(checks)}`);
    page.close();
  } finally {
    chrome.kill();
    await rm(profile, { recursive: true, force: true });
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
  // Every call gets an answer or fails after ten minutes, so a stuck page can't hang the script.
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      const timer = setTimeout(() => {
        pending.delete(n);
        reject(new Error(`${method} timed out`));
      }, 600000);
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
    if (r.result?.exceptionDetails) throw new Error(`${expression}: ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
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
