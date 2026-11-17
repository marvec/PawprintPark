// Screenshots of the people and buildings mockup for review: every view at High and Low, into docs/mockups/people/.
//
//   PORT=5428 bun run dev &                      (the dev server for agents and tools)
//   bun scripts/people-mockup-shots.js [base-url] [--only=name,name] [--perf]
//
// --perf skips the screenshots and prints what the crowd view costs at each tier (`__people.perf()`).
// Takes a while: headless Chrome renders WebGL in software.

import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { LANDMARKS } from '../src/scene/world/landmarks.js';

const base = process.argv.find((a) => a.startsWith('http')) ?? 'http://localhost:5428';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const out = 'docs/mockups/people';

if (process.argv.includes('--perf')) {
  for (const q of ['low', 'medium', 'high']) {
    spawnSync('bun', ['scripts/screenshot.js', `${base}/mockups/people/?focus=crowd&quality=${q}&still=1&ui=0`, `/tmp/pawprint-people-perf-${q}.jpg`], {
      stdio: 'inherit',
      env: { WIDTH: '1280', HEIGHT: '800', WAIT: '9000', EVAL: '__people.perf(3)', ...process.env },
    });
  }
  process.exit(0);
}

/** name → URL parameters. */
const VIEWS = {
  overview: 'focus=overview',
  entrance: 'focus=entrance',
  trophies: 'focus=trophies',
  'trophy-shelf': 'piece=shelf:shelf',
  'trophies-gold': 'piece=trophy:conservation:2&zoom=0.6',
  wall: 'focus=wall',
  visitors: 'focus=visitors&zoom=1.5',
  'visitors-close': 'focus=visitors&zoom=3.2',
  emotions: 'focus=emotions&zoom=1.5',
  outfits: 'focus=holidays&zoom=1.5',
  staff: 'focus=staff&zoom=1.9',
  poses: 'focus=poses',
  crowd: 'focus=crowd',
  'crowd-close': 'focus=crowd&zoom=2.5',
  'crowd-halloween': 'focus=crowd&holiday=halloween&zoom=2.5',
  'crowd-christmas': 'focus=crowd&holiday=christmas&zoom=2.5',
  'crowd-dusk': 'focus=crowd&time=dusk&zoom=1.6',
  food: 'focus=food',
  facilities: 'focus=facilities',
  fun: 'focus=fun',
  decorations: 'focus=decorations',
  landmarks: 'focus=landmarks',
  ...Object.fromEntries(LANDMARKS.map((id) => [`landmark-${id}`, `landmark=${id}`])),
  halloween: 'focus=halloween',
  'halloween-night': 'focus=halloween&time=night',
  christmas: 'focus=christmas',
  'christmas-night': 'focus=christmas&time=night',
  'christmas-snow': 'focus=christmas&weather=snow',
  litter: 'focus=litter',
};

mkdirSync(out, { recursive: true });
const pairs = [];
for (const [name, query] of Object.entries(VIEWS)) {
  if (only && !only.includes(name)) continue;
  for (const q of ['high', 'low']) pairs.push(`${base}/mockups/people/?${query}&quality=${q}&still=1&ui=0`, `${out}/${name}-${q}.jpg`);
}
const r = spawnSync('bun', ['scripts/screenshot.js', ...pairs], {
  stdio: 'inherit',
  env: { WIDTH: '1280', HEIGHT: '800', WAIT: '9000', ...process.env },
});
process.exit(r.status ?? 1);
