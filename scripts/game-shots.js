// Screenshots of the playable game for review, at desktop and phone sizes. `--set=m04` (the default): naming a new
// zoo, walking, the overview, build mode with the ghost, picking an enclosure, buying land, night, and the shop, pause
// menu and slot picker, into docs/game/m04/. `--set=m05`: animals and care (a hungry animal and its alert, a chore
// under way, poop and a dirty enclosure, a sick animal, a baby, the details panel…, and joining two enclosures) into
// docs/game/m05/. `--set=m06`: economy and progression (each tutorial step, the shop and the market, the statistics
// page, prices, goals, achievements and awards, a tip, a level-up and its ribbon cutting, selling an animal, the golf
// cart) into docs/game/m06/. `--set=m08`: a busy zoo (staff at work, visitors with their emotions, facilities,
// landmarks, the trophy shelf and the conservation wall, the staff sheet and zones, the shop's facilities and
// decorations, workload and visitor statistics, the stands' price, an incident) into docs/game/m08/. `--set=m08b`: work
// areas (the areas sheet with an area outlined, the team and a zone sheet with areas), the Prices dialog's entrance,
// stands and rides, and the statistics with ticket income, into docs/game/m08b/. `--set=m09`: events (an escape and
// its catch, a lion out and the tranquilliser, the inspector and their reports, snow, a heat wave, the zoo at Halloween
// and Christmas) into docs/game/m09/. `--set=m11`: the Zoopedia (all, owned, a species with its photo, one locked, one
// coming soon), photo mode (framing, the shot, dusk light), an animal's fact card, settings and the controls help, the
// same in Czech, and storage nearly full, into docs/game/m11/. Each set checks that a saved zoo reloads identically.
//
//   PORT=5428 bun run dev &                      (the dev server for agents and tools)
//   bun scripts/game-shots.js [base-url] [--set=m05] [--only=desktop,phone] [--shots=walk,build]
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
const set = process.argv.find((a) => a.startsWith('--set='))?.slice(6) ?? 'm04';
const out = process.env.OUT ?? `docs/game/${set}`;

const DEVICES = {
  desktop: { w: 1440, h: 900, dpr: 1 },
  phone: { w: 390, h: 844, dpr: 2 },
};

/**
 * The shots, in order (each starts from where the last one left the game). `run` is evaluated in the page and may
 * return a promise; `frames` are stepped after it.
 */
const M04 = [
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

/**
 * Milestone 5: the neglected sheep's pen on seed 7 (enclosure 3), a ram and the ewe, then illness, a birth and a
 * death. `S` is the sheep's id in the new zoo.
 */
const PEN = 3;
const S = 5;
const M05 = [
  { name: 'hungry', run: `(() => { __pawprint.newZoo(7, 'Pawprint Park'); __pawprint.time('10:00'); __pawprint.game.session.setSpeed(0); __pawprint.enter(${PEN}); __pawprint.game.show('alerts'); return __pawprint.alerts().map((a) => a.key); })()`, frames: 30 },
  { name: 'dirty', run: `(() => { __pawprint.game.show('hud'); __pawprint.walk(0, -2, { by: true }); return __pawprint.state().placements.find((p) => p.id === ${PEN}).care.poop.length; })()`, frames: 40 },
  { name: 'enclosure', run: `__pawprint.enclosurePanel(${PEN})`, frames: 4 },
  { name: 'chore', run: `(() => { __pawprint.game.show('hud'); const g = __pawprint.game; const f = g.session.state.placements.find((p) => p.id === ${PEN}); const st = g.session.state; const c = __pawprint.chore().find((x) => x.kind === 'poop') ?? null; if (c) { st.keeper.x = c.x + 0.6; st.keeper.z = c.z; } return g.session.startChore(); })()`, frames: 34 },
  { name: 'fed', run: `(() => { const st = __pawprint.state(); const p = st.placements.find((q) => q.id === ${PEN}); __step(40); return __pawprint.game.session.startChore({ kind: 'feed', enclosure: ${PEN}, x: 0, z: 0, ok: true }); })()`, frames: 60 },
  { name: 'details', run: `(() => { __pawprint.tutorial(false); __pawprint.addAnimal('domestic-sheep', { enclosure: ${PEN}, sex: 'male', years: 4, name: 'Bramble' }); __pawprint.stats(${S}, { happiness: 64 }); __pawprint.panel(${S}, 'overview'); })()`, frames: 30 },
  { name: 'sick', run: `(() => { __pawprint.ill(${S}, 'parasites', 'serious'); __pawprint.panel(${S}, 'care'); })()`, frames: 4 },
  { name: 'vet', run: `(() => { __pawprint.game.session.callVet(${S}); __pawprint.hours(5); __pawprint.panel(${S}, 'care'); return __pawprint.state().animals.find((a) => a.id === ${S}).illness; })()`, frames: 4 },
  { name: 'baby-name', run: `(() => { __pawprint.game.show('hud'); __pawprint.game.session.setSpeed(1); __pawprint.ill(${S}, 'cold', 'mild'); __pawprint.state().animals.find((a) => a.id === ${S}).illness = null; __pawprint.breed(${S}, 0); return __pawprint.hours(1); })()`, frames: 4 },
  { name: 'baby', run: `(() => { __pawprint.game.actions?.['animal-name-save']; document.querySelector('[data-act="animal-name-save"]')?.click(); __pawprint.game.session.setSpeed(0); __pawprint.time('11:00'); const baby = __pawprint.animals().find((a) => a.stage === 'baby'); const st = __pawprint.state(); const b = __pawprint.game.view.animals.find((x) => x.id === baby.id); if (b) { st.keeper.x = b.x / 2 + 2; st.keeper.z = b.z / 2 + 1; } __pawprint.game.cam.followKeeper(18); return baby && baby.name; })()`, frames: 60 },
  { name: 'baby-panel', run: `(() => { const baby = __pawprint.animals().find((a) => a.stage === 'baby'); __pawprint.panel(baby.id, 'care'); return baby.id; })()`, frames: 4 },
  { name: 'travel', run: `(() => { __pawprint.game.show('hud'); __pawprint.game.show('travel'); })()`, frames: 4 },
  { name: 'shop-food', run: `(() => { __pawprint.game.g.shopSection = 'food'; __pawprint.game.show('shop'); })()`, frames: 2 },
  { name: 'night', run: `(() => { __pawprint.game.show('hud'); __pawprint.time('night'); __pawprint.view('keeper'); })()`, frames: 30 },
  { name: 'death', run: `(() => { __pawprint.time('day'); const ram = __pawprint.animals().find((a) => a.name === 'Bramble'); __pawprint.die(ram.id, 'old-age'); })()`, frames: 4 },
  // Milestone 5b: a Farmyard S with two goats built against the sheep's pen, joined, the animals in it, its panel.
  { name: 'join-select', run: `(() => { const g = __pawprint.game; g.show('hud'); g.setMode('play'); __pawprint.stars(100); __pawprint.coins(5000); const r = g.session.place({ kind: 'enclosure', size: 'S', biome: 'farmyard' }, { x: 108, z: 216, rot: 1 }); __pawprint.addAnimal('domestic-goat', { enclosure: r.placement.id, name: 'Clover' }); __pawprint.addAnimal('domestic-goat', { enclosure: r.placement.id, sex: 'male', name: 'Basil' }); g.select(${PEN}); g.cam.focus(111 * 2, 222 * 2, 64); return r.ok; })()`, frames: 30 },
  { name: 'join-pick', run: `__pawprint.joinMode(${PEN}, __pawprint.state().placements.at(-1).id)`, frames: 4 },
  { name: 'joined', run: `(() => { document.querySelector('[data-act="join-confirm"]').click(); return __pawprint.parts(${PEN}); })()`, frames: 30 },
  { name: 'joined-animals', run: `(() => { const g = __pawprint.game; g.setMode('play'); __pawprint.time('10:00'); const st = __pawprint.state(); st.keeper.x = 110.5; st.keeper.z = 223.5; st.keeper.facing = Math.PI; g.snapCamera(); return __pawprint.animals().map((a) => a.enclosure); })()`, frames: 30 },
  { name: 'joined-panel', run: `__pawprint.enclosurePanel(${PEN})`, frames: 4 },
];

/**
 * Milestone 6: the neglected-sheep tutorial step by step on seed 7 (the sheep's pen is 3, the empty one 4, the sheep
 * 5), then a few weeks of play for the books, the shop, the statistics, goals and a level-up.
 */
const EMPTY = 4;
const pen = `__pawprint.state().placements.find((p) => p.id === ${PEN})`;
const M06 = [
  { name: 'tut-walk', run: `(() => { __pawprint.newZoo(7, 'Pawprint Park'); __pawprint.time('10:00'); __pawprint.game.session.setSpeed(0); __pawprint.view('keeper'); return __pawprint.steps(); })()`, frames: 30 },
  { name: 'tut-clean', run: `(() => { __pawprint.enter(${PEN}); __step(2); __pawprint.game.render(); return __pawprint.steps(); })()`, frames: 30 },
  { name: 'tut-feed', run: `(() => { __pawprint.care(${PEN}, { piles: 0, cleanliness: 100 }); __pawprint.game.session.progress(); __pawprint.game.render(); return __pawprint.steps(); })()`, frames: 30 },
  { name: 'tut-name', run: `(() => { const p = ${pen}; p.care.feeder = { hay: 2 }; p.care.fedAt = __pawprint.state().clock.minute; p.care.water = 100; __pawprint.game.session.progress(); __pawprint.game.render(); return __pawprint.steps(); })()`, frames: 30 },
  { name: 'tut-treat', run: `(() => { __pawprint.game.session.rename(${S}, 'Dolly'); __pawprint.game.session.progress(); __pawprint.panel(${S}, 'care'); return __pawprint.steps(); })()`, frames: 6 },
  { name: 'tut-goat', run: `(() => { __pawprint.state().animals.find((a) => a.id === ${S}).illness = null; __pawprint.game.session.progress(); __pawprint.game.show('hud'); __pawprint.game.render(); return __pawprint.steps(); })()`, frames: 6 },
  { name: 'shop-animals', run: `__pawprint.open('shop', 'animals')`, frames: 4 },
  { name: 'market', run: `__pawprint.open('market', 0)`, frames: 4 },
  // The goats are the zoo's first new species: their XP reaches level 2. That card waits for its own shot.
  { name: 'tut-fee', run: `(() => { document.querySelector('[data-act="buy-animal"]').click(); __pawprint.buy(1, ${EMPTY}); const g = __pawprint.game.g; g.held = g.levelQueue.splice(0); __pawprint.game.show('hud'); __pawprint.open('stats', 'money'); return __pawprint.steps(); })()`, frames: 4 },
  { name: 'prices', run: `__pawprint.open('prices', 1)`, frames: 4 },
  { name: 'tut-done', run: `(() => { document.querySelector('[data-act="set-price"]').click(); __pawprint.game.show('hud'); __pawprint.game.g.tipAfter = 1e12; return __pawprint.state().flags.tutorial; })()`, frames: 6 },
  { name: 'levelup', run: `(() => { const g = __pawprint.game.g; g.levelQueue.push(...(g.held ?? [])); __pawprint.game.show('hud'); __step(1); return [__pawprint.state().level, g.screen]; })()`, frames: 6 },
  { name: 'ribbon', run: `(() => { document.querySelector('[data-act="ribbon"], [data-act="levelup-ok"]').click(); return __pawprint.game.g.screen; })()`, frames: 6 },
  { name: 'tip', run: `(() => { document.querySelector('[data-act="ribbon-cut"]')?.click(); __pawprint.game.show('hud'); return __pawprint.tip('goals'); })()`, frames: 4 },
  { name: 'goals', run: `(() => { document.querySelector('[data-act="tip-ok"]')?.click(); __pawprint.game.g.tipAfter = 1e12; __pawprint.open('goals', 'goals'); return __pawprint.state().progress.goals.map((g) => g.kind); })()`, frames: 4 },
  { name: 'stats-money', run: `(() => { __pawprint.game.show('hud'); __pawprint.game.g.tipAfter = 1e12; __pawprint.tutorial(false); for (let d = 0; d < 21; d++) { const st = __pawprint.state(); for (const p of st.placements.filter((q) => q.kind === 'enclosure')) { p.care.feeder = { hay: 6 }; p.care.fedAt = st.clock.minute; p.care.water = 100; p.care.waterQuality = 100; p.care.cleanliness = 100; p.care.poop = []; } __pawprint.hours(24); } __pawprint.game.g.levelQueue.length = 0; __pawprint.open('stats', 'money'); return __pawprint.economy(); })()`, frames: 4 },
  { name: 'stats-visitors', run: `__pawprint.open('stats', 'visitors')`, frames: 4 },
  { name: 'stats-reputation', run: `__pawprint.open('stats', 'reputation')`, frames: 4 },
  { name: 'stats-food', run: `__pawprint.open('stats', 'food')`, frames: 4 },
  { name: 'stats-welfare', run: `__pawprint.open('stats', 'welfare')`, frames: 4 },
  { name: 'stats-staff', run: `__pawprint.open('stats', 'staff')`, frames: 4 },
  { name: 'shop-conservation', run: `(() => { __pawprint.game.show('hud'); __pawprint.xp(0, { level: 7 }); __pawprint.game.g.levelQueue.length = 0; __pawprint.coins(20000); return __pawprint.open('shop', 'conservation'); })()`, frames: 4 },
  { name: 'shop-food', run: `__pawprint.open('shop', 'food')`, frames: 4 },
  { name: 'shop-enclosures', run: `(() => { __pawprint.game.g.biome = 'aviary'; return __pawprint.open('shop', 'enclosures'); })()`, frames: 4 },
  { name: 'stars', run: `(() => { __pawprint.game.show('hud'); __pawprint.stars(30); return __pawprint.open('stars'); })()`, frames: 4 },
  { name: 'sell', run: `(() => { __pawprint.game.show('hud'); const lamb = __pawprint.addAnimal('domestic-sheep', { enclosure: ${PEN}, sex: 'male', years: 1, name: 'Pip' }); return __pawprint.open('part', 'transfer:' + lamb.id); })()`, frames: 4 },
  { name: 'achievements', run: `(() => { __pawprint.game.show('hud'); __pawprint.game.session.progress(); return __pawprint.open('goals', 'achievements'); })()`, frames: 4 },
  { name: 'awards', run: `(() => { const st = __pawprint.state(); Object.assign(st.progress.year, { days: 84, happiness: 84 * 82, visitors: 84 * 60, cleanliness: 84 * 92 }); __pawprint.goals(true); __pawprint.game.g.levelQueue.length = 0; return __pawprint.open('goals', 'awards'); })()`, frames: 4 },
  { name: 'cart', run: `(() => { __pawprint.game.show('hud'); __pawprint.xp(0, { level: 8 }); __pawprint.game.g.levelQueue.length = 0; __pawprint.game.g.tipAfter = 1e12; __pawprint.game.session.setSpeed(0); __pawprint.enter(${PEN}); __pawprint.travel(${EMPTY}); __step(20); return __pawprint.game.session.cart; })()`, frames: 4 },
];

/**
 * Milestone 8: a busy zoo. The setup builds stands, a playground, benches, bins, toilets, decorations by the gate and
 * two landmarks near the entrance (the first free spot outward from the avenue), hires one of each role, wins six
 * trophies and funds three projects, and fills the zoo with visitors at 11:00.
 */
const BUSY = `(() => {
  __pawprint.newZoo(7, 'Pawprint Park');
  const g = __pawprint.game;
  const s = g.session;
  const st = s.state;
  __pawprint.skipTutorial();
  __pawprint.xp(0, { level: 35 });
  g.g.levelQueue.length = 0;
  g.g.tipAfter = 1e12;
  s.setSpeed(0);
  __pawprint.coins(900000);
  for (const [sex, name] of [['male', 'Basil'], ['female', 'Clover'], ['female', 'Daisy']]) __pawprint.addAnimal('domestic-goat', { enclosure: ${EMPTY}, sex, name });
  const put = (id, cx, cz, r = 14) => {
    for (let d = 0; d <= r; d++) for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      for (const rot of [0, 1, 2, 3]) {
        const spot = { x: cx + dx, z: cz + dz, rot };
        if (s.checkPlace({ kind: 'piece', id }, spot).ok) return s.place({ kind: 'piece', id }, spot).placement.id;
      }
    }
    return null;
  };
  const placed = {};
  for (const [id, x, z] of [['hotdog', 122, 228], ['drinks', 122, 224], ['coffee', 116, 230], ['toilet', 126, 228], ['bench', 121, 232], ['bench', 119, 226], ['bench', 121, 236], ['bin', 121, 230], ['bin', 119, 224], ['playground', 128, 222], ['souvenir', 114, 232], ['clock-tower', 126, 216], ['panda-statue', 112, 216], ['quarters', 132, 230]]) placed[id] = put(id, x, z);
  for (const [id, x, z] of [['flowers', 116, 238], ['flowers', 124, 238], ['planter', 116, 237], ['planter', 124, 237], ['tree', 115, 236], ['tree', 125, 236], ['bush', 126, 238], ['statue-lion', 114, 238]]) put(id, x, z, 4);
  for (const role of ['caretaker', 'janitor', 'guard', 'vet']) __pawprint.hire(role, { zone: role === 'caretaker' ? [${EMPTY}] : null });
  __pawprint.hire('caretaker', { pick: 1, zone: [${PEN}] });
  for (const [id, grade] of [['welfare', 2], ['visitors', 1], ['clean', 2], ['conservation', 0], ['welfare', 1], ['clean', 0]]) __pawprint.award(id, grade);
  for (const id of ['snow-leopard-valley', 'turtle-beach', 'coral-reef']) __pawprint.fund(id);
  __pawprint.time('09:00');
  for (const p of st.placements.filter((q) => q.kind === 'enclosure')) Object.assign(p.care, { water: 30, cleanliness: 55 });
  __pawprint.hours(2);
  __pawprint.reputation(80);
  __pawprint.crowd({ inPark: 160, litter: 25, dayVisitors: 420 });
  g.show('hud');
  window.__placed = placed;
  return placed;
})()`;
/** Looks at a tile from a distance (metres) with the crowd and the staff in place; `turn` quarter-turns the camera. */
const at = (x, z, dist, turn = 0, moods = false) => `(() => { const g = __pawprint.game; g.show('hud'); g.setMode('play'); __pawprint.crowd({ inPark: 160 }); __step(2); g.view.settlePeople();${moods ? ' g.view.popMoods();' : ''} g.cam.turn(${turn}); g.cam.focus(${x} * 2, ${z} * 2, ${dist}); return { visitors: g.view.crowdCount(), icons: g.view.iconCount(), staff: g.view.staffFigures().map((f) => f.role + ':' + f.pose) }; })()`;
/** Looks at a piece; `turn` quarter-turns the camera first (the shelf and the wall face the avenue, east). */
const atPiece = (kind, dist, turn = 0) => `(() => { const g = __pawprint.game; g.show('hud'); g.setMode('play'); const p = __pawprint.state().placements.find((q) => q.kind === '${kind}'); const c = g.view.pieceCentre(p.id); g.cam.turn(${turn}); g.cam.focus(c.x, c.z, ${dist}); return { kind: '${kind}', centre: c }; })()`;
const M08 = [
  { name: 'busy', run: BUSY, frames: 2 },
  { name: 'busy', run: at(120, 226, 120), frames: 3 },
  { name: 'emotions', run: at(120, 230, 46, 0, true), frames: 3 },
  { name: 'staff-work', run: `(() => { const g = __pawprint.game; const p = __pawprint.state().placements.find((q) => q.id === ${EMPTY}); __step(2); g.view.settlePeople(); const r = { x: p.x + 3, z: p.z + 3 }; g.cam.focus(r.x * 2, r.z * 2, 40); return g.view.staffFigures(); })()`, frames: 3 },
  { name: 'facilities', run: at(122, 226, 60), frames: 3 },
  { name: 'landmark', run: atPiece('clock-tower', 60), frames: 3 },
  { name: 'statue', run: atPiece('panda-statue', 50), frames: 3 },
  { name: 'shelf', run: atPiece('trophy-shelf', 15, 1), frames: 3 },
  { name: 'wall', run: atPiece('conservation-wall', 32), frames: 3 },
  // The shelf turned the camera a quarter; the entrance turns it back.
  { name: 'entrance', run: at(120, 236, 50, -1), frames: 3 },
  { name: 'staff-hire', run: `__pawprint.open('staff', 'hire')`, frames: 2 },
  { name: 'staff-team', run: `(() => { __pawprint.state().staff[1].unpaid = 1; return __pawprint.open('staff', 'team'); })()`, frames: 2 },
  { name: 'zones', run: `__pawprint.open('zones', __pawprint.state().staff[0].id)`, frames: 2 },
  { name: 'shop-facilities', run: `(() => { __pawprint.game.show('hud'); return __pawprint.open('shop', 'facilities'); })()`, frames: 2 },
  { name: 'shop-decorations', run: `__pawprint.open('shop', 'decorations')`, frames: 2 },
  { name: 'stats-staff', run: `(() => { __pawprint.game.show('hud'); return __pawprint.open('stats', 'staff'); })()`, frames: 2 },
  { name: 'stats-visitors', run: `__pawprint.open('stats', 'visitors')`, frames: 2 },
  { name: 'prices', run: `(() => { __pawprint.game.show('hud'); return __pawprint.open('prices'); })()`, frames: 2 },
  { name: 'incident', run: `(() => { __pawprint.game.show('hud'); const goat = __pawprint.state().animals.find((a) => a.name === 'Basil'); __pawprint.incident(goat.id, 'glass'); __pawprint.panel(goat.id, 'overview'); return goat.incident; })()`, frames: 2 },
  { name: 'build-piece', run: `(() => { const g = __pawprint.game; g.show('hud'); g.cam.focus(134 * 2, 218 * 2, 70); __step(1); return __pawprint.piece('carousel'); })()`, frames: 2 },
  { name: 'night', run: `(() => { const g = __pawprint.game; g.setMode('play'); g.show('hud'); __pawprint.time('21:00'); __pawprint.hours(1); g.cam.focus(120 * 2, 228 * 2, 90); return { visitors: g.view.crowdCount(), inPark: __pawprint.state().crowd.inPark }; })()`, frames: 3 },
];

/**
 * Milestone 8b: the busy zoo of milestone 8, with an ice-cream stand, a carousel and two more enclosures (a Savanna S
 * and a Wetland S east of the stands), six more hours for the books, and two work areas: Farmyard (the two
 * starting pens: the first caretaker and the guard) and Savanna and Wetland (the new pens: the second caretaker and
 * the janitor). Then the areas sheet with each area outlined, the team and a person's zone sheet with the areas, the
 * Prices dialog's three tabs (two stand types and a ride moved off fair), and the statistics with ticket income.
 */
const BUSY_8B = `(() => {
  ${BUSY};
  const g = __pawprint.game;
  const s = g.session;
  const st = s.state;
  __pawprint.stars(200);
  const put = (item, cx, cz, r = 16) => {
    for (let d = 0; d <= r; d++) for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      for (const rot of [0, 1, 2, 3]) {
        const spot = { x: cx + dx, z: cz + dz, rot };
        if (s.checkPlace(item, spot).ok) return s.place(item, spot).placement.id;
      }
    }
    return null;
  };
  put({ kind: 'piece', id: 'ice-cream' }, 116, 226);
  put({ kind: 'piece', id: 'carousel' }, 134, 222);
  const savanna = put({ kind: 'enclosure', size: 'S', biome: 'african-savanna' }, 140, 214);
  const wet = put({ kind: 'enclosure', size: 'S', biome: 'wetland' }, 140, 232);
  s.setSpeed(0);
  __pawprint.hours(6);
  const [care1, janitor, guard, vet, care2] = st.staff;
  const farm = __pawprint.area('Farmyard', [${PEN}, ${EMPTY}], { staff: [care1.id, guard.id], color: 0 });
  const wild = __pawprint.area('Savanna and Wetland', [savanna, wet].filter((x) => x != null), { staff: [care2.id, janitor.id], color: 1 });
  __pawprint.time('11:00');
  __pawprint.crowd({ inPark: 160 });
  g.show('hud');
  window.__areas = { farm: farm.id, wild: wild.id, savanna, wet };
  return { areas: __pawprint.areas(), savanna, wet };
})()`;
/** The areas sheet with one area picked (the game centres the camera on its enclosures). */
const areasShot = (which) => `(() => { const g = __pawprint.game; g.show('hud'); const r = __pawprint.open('areas', window.__areas.${which}); const a = __pawprint.state().areas.find((x) => x.id === window.__areas.${which}); return { screen: r, outlined: a.enclosures.map((id) => !!g.view.anchorAt('area:' + id)), key: g.g.areasKey.length }; })()`;
const M08B = [
  { name: 'areas', run: BUSY_8B, frames: 2 },
  { name: 'areas', run: areasShot('farm'), frames: 3 },
  { name: 'areas-second', run: areasShot('wild'), frames: 3 },
  { name: 'areas-new', run: `(() => { __pawprint.game.actions['area-new'](); __step(1); return __pawprint.areas().map((a) => a.name); })()`, frames: 3 },
  { name: 'team', run: `(() => { const g = __pawprint.game; const extra = __pawprint.areas().find((a) => a.name === 'Area 1'); if (extra) g.actions['area-delete'](extra.id); g.show('hud'); return __pawprint.open('staff', 'team'); })()`, frames: 2 },
  { name: 'zone-area', run: `__pawprint.open('zones', __pawprint.state().staff[0].id)`, frames: 2 },
  { name: 'prices', run: `(() => { __pawprint.game.show('hud'); return __pawprint.open('prices'); })()`, frames: 2 },
  { name: 'prices-stands', run: `(() => { const g = __pawprint.game; __pawprint.open('prices', 'stands'); g.g.priceDraft.stands.hotdog = 0; g.g.priceDraft.stands.drinks = 4; g.render(); return g.g.priceDraft.stands; })()`, frames: 2 },
  { name: 'prices-rides', run: `(() => { const g = __pawprint.game; g.actions['prices-tab']('rides'); g.g.priceDraft.tickets.carousel = 3; g.render(); return g.g.priceDraft.tickets; })()`, frames: 2 },
  { name: 'stats-money', run: `(() => { const g = __pawprint.game; g.actions['set-price'](); g.show('hud'); const r = __pawprint.open('stats', 'money'); return { rides: __pawprint.state().ledger.month.income.rides, prices: __pawprint.state().prices }; })()`, frames: 2 },
];

/**
 * Milestone 9: events. The busy zoo of milestone 8 with a Savanna M of two lions east of the stands. Basil the goat gets
 * out through a broken fence (visitors hurry away), the keeper walks up and holds the action button, and Basil is back;
 * a lion gets out and its details offer the vet with a tranquilliser; the welfare inspector walks the zoo and grades
 * it (a good report, then a poor one with a fine); then the clock jumps to next year for snow in January, a heat wave in
 * July, and the zoo at Halloween (October) and Christmas (December) with their decorations and outfits.
 */
const BUSY_9 = `(() => {
  ${BUSY};
  const g = __pawprint.game;
  const s = g.session;
  const st = s.state;
  __pawprint.stars(200);
  const put = (item, cx, cz, r = 16) => {
    for (let d = 0; d <= r; d++) for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      for (const rot of [0, 1, 2, 3]) {
        const spot = { x: cx + dx, z: cz + dz, rot };
        if (s.checkPlace(item, spot).ok) return s.place(item, spot).placement.id;
      }
    }
    return null;
  };
  const den = put({ kind: 'enclosure', size: 'M', biome: 'african-savanna' }, 142, 214);
  for (const [sex, name] of [['male', 'Rex'], ['female', 'Nala']]) __pawprint.addAnimal('lion', { enclosure: den, sex, name });
  window.__put = put;
  window.__den = den;
  s.setSpeed(0);
  __pawprint.time('11:00');
  __pawprint.crowd({ inPark: 160 });
  g.show('hud');
  return { den };
})()`;
/** Looks at an animal on the loose (or anyone by id) from a distance (metres). */
const atAnimal = (name, dist, turn = 0) => `(() => { const g = __pawprint.game; g.show('hud'); g.setMode('play'); __pawprint.crowd({ inPark: 160 }); const a = __pawprint.state().animals.find((b) => b.name === '${name}'); const e = a.escape ?? { x: 0, z: 0 }; g.cam.turn(${turn}); g.cam.focus(e.x * 2, e.z * 2, ${dist}); __step(2); return { escape: a.escape, visitors: g.view.crowdCount() }; })()`;
/** Looks at the middle of the placed pieces of some kinds (metres), with the crowd in place. */
const atKinds = (kinds, dist, turn = 0) => `(() => { const g = __pawprint.game; g.show('hud'); g.setMode('play'); __pawprint.crowd({ inPark: 160 }); const list = __pawprint.state().placements.filter((p) => ${JSON.stringify(kinds)}.includes(p.kind)).map((p) => g.view.pieceCentre(p.id)); const c = list.reduce((s, q) => ({ x: s.x + q.x / list.length, z: s.z + q.z / list.length }), { x: 0, z: 0 }); g.cam.turn(${turn}); g.cam.focus(c.x, c.z, ${dist}); __step(2); g.view.settlePeople(); return { pieces: list.length, centre: c }; })()`;
const HALLOWEEN = ['pumpkins', 'lantern', 'scarecrow', 'gravestones', 'spooky-tree', 'bat-arch'];
const CHRISTMAS = ['christmas-tree', 'snowman', 'presents', 'candy-canes', 'light-arch', 'reindeer'];
/** Moves the clock on to a day of a month next year (0 is January) at an hour, with the day's weather. */
const jump = (month, hour, weather) => `(() => { const g = __pawprint.game; const st = __pawprint.state(); const year = Math.floor(st.clock.minute / (84 * 1440)) + 1; st.clock.minute = (year * 84 + ${month} * 7 + 3) * 1440 + ${hour} * 60; __pawprint.weather('${weather}'); g.session.touch(); g.g.weatherDay = Math.floor(st.clock.minute / 1440); __pawprint.crowd({ inPark: 160 }); g.show('hud'); g.setMode('play'); return __pawprint.weather(); })()`;
const M09 = [
  { name: 'escape', run: BUSY_9, frames: 2 },
  { name: 'escape', run: `(() => { const st = __pawprint.state(); const p = st.placements.find((q) => q.id === ${EMPTY}); p.care.broken = true; p.care.fence = 0; const goat = st.animals.find((a) => a.name === 'Basil'); return __pawprint.escape(goat.id); })()`, frames: 2 },
  { name: 'escape', run: atAnimal('Basil', 44), frames: 4 },
  { name: 'escape-panel', run: `(() => { const goat = __pawprint.state().animals.find((a) => a.name === 'Basil'); return __pawprint.panel(goat.id, 'overview'); })()`, frames: 2 },
  { name: 'catch', run: `(() => { const g = __pawprint.game; g.show('hud'); const goat = __pawprint.state().animals.find((a) => a.name === 'Basil'); const r = __pawprint.catch(goat.id, { ring: 0.6 }); g.cam.followKeeper(26); return r; })()`, frames: 2 },
  { name: 'caught', run: `(() => { const g = __pawprint.game; const goat = __pawprint.state().animals.find((a) => a.name === 'Basil'); g.session.chore.t = g.session.chore.seconds; __step(3); __pawprint.care(${EMPTY}, { fence: 100, broken: false }); return { escape: goat.escape }; })()`, frames: 3 },
  { name: 'escape-lion', run: `(() => { const g = __pawprint.game; g.show('hud'); const st = __pawprint.state(); const p = st.placements.find((q) => q.id === window.__den); p.care.broken = true; const rex = st.animals.find((a) => a.name === 'Rex'); __pawprint.escape(rex.id); const e = rex.escape; g.cam.focus(e.x * 2, e.z * 2, 40); __step(2); return __pawprint.panel(rex.id, 'overview'); })()`, frames: 3 },
  { name: 'inspector', run: `(() => { const g = __pawprint.game; g.show('hud'); const st = __pawprint.state(); const rex = st.animals.find((a) => a.name === 'Rex'); __pawprint.catch(rex.id, { by: 'guard' }); st.placements.find((q) => q.id === window.__den).care.broken = false; __pawprint.inspector(); __step(2); g.view.settlePeople(); __step(2); const f = g.view.staffFigures().find((x) => x.role === 'inspector'); g.cam.focus(f.x, f.z, 30); return f; })()`, frames: 3 },
  { name: 'inspection', run: `(() => { const st = __pawprint.state(); for (const a of st.animals) Object.assign(a.stats, { happiness: 95, health: 100 }); for (const p of st.placements.filter((q) => q.kind === 'enclosure')) Object.assign(p.care, { cleanliness: 95, fence: 100, broken: false }); st.progress.year.escapes = 0; st.flags.inspector = null; return __pawprint.inspector({ now: true }); })()`, frames: 2 },
  { name: 'inspection-fine', run: `(() => { const g = __pawprint.game; g.actions['inspection-ok'](); const st = __pawprint.state(); for (const a of st.animals) Object.assign(a.stats, { happiness: 25, health: 60 }); for (const p of st.placements.filter((q) => q.kind === 'enclosure')) Object.assign(p.care, { cleanliness: 20, fence: 10 }); st.placements.find((q) => q.id === window.__den).care.broken = true; st.progress.year.escapes = 2; st.progress.year.incidents = 6; st.staff = st.staff.filter((m) => m.role !== 'guard'); return __pawprint.inspector({ now: true }); })()`, frames: 2 },
  { name: 'snow', run: `(() => { const g = __pawprint.game; g.actions['inspection-ok'](); const st = __pawprint.state(); for (const a of st.animals) Object.assign(a.stats, { happiness: 80, health: 100 }); for (const p of st.placements.filter((q) => q.kind === 'enclosure')) Object.assign(p.care, { cleanliness: 90, fence: 100, broken: false }); return ${jump(0, 11, 'snow')}; })()`, frames: 2 },
  { name: 'snow', run: at(124, 224, 80), frames: 4 },
  { name: 'heat', run: jump(6, 15, 'heat'), frames: 2 },
  { name: 'heat', run: at(124, 224, 80), frames: 4 },
  { name: 'halloween', run: `(() => { const r = ${jump(9, 16, 'sun')}; __pawprint.holiday('halloween'); const put = window.__put; const s = __pawprint.game.session; for (const [id, x, z] of [['pumpkins', 117, 239], ['lantern', 123, 239], ['scarecrow', 113, 236], ['gravestones', 127, 236], ['spooky-tree', 112, 240], ['bat-arch', 128, 240]]) put({ kind: 'piece', id }, x, z, 6); return { weather: r, holiday: s.holiday, seasonal: __pawprint.state().placements.filter((p) => ['pumpkins', 'lantern', 'scarecrow', 'gravestones', 'spooky-tree', 'bat-arch'].includes(p.kind)).length }; })()`, frames: 2 },
  { name: 'halloween', run: atKinds(HALLOWEEN, 34), frames: 4 },
  { name: 'shop-halloween', run: `(() => { __pawprint.game.show('hud'); return __pawprint.open('shop', 'decorations'); })()`, frames: 2 },
  { name: 'christmas', run: `(() => { __pawprint.game.show('hud'); const r = ${jump(11, 12, 'snow')}; __pawprint.holiday('christmas'); const put = window.__put; for (const [id, x, z] of [['christmas-tree', 112, 232], ['snowman', 128, 232], ['presents', 113, 235], ['candy-canes', 126, 241], ['light-arch', 116, 241], ['reindeer', 129, 236]]) put({ kind: 'piece', id }, x, z, 6); return { weather: r, holiday: __pawprint.game.session.holiday }; })()`, frames: 2 },
  { name: 'christmas', run: atKinds(CHRISTMAS, 34), frames: 4 },
];


/**
 * Milestone 11: the Zoopedia, photo mode, settings and languages. The busy zoo of milestone 9: the Zoopedia (all and
 * owned), photo mode on the lions (framing, then the shot with its gold mark), the lion's page with its photo, a
 * species not unlocked yet and one not built yet, the fact card in an animal's details, settings and the controls
 * help; then the same in Czech (settings, the Zoopedia, a species page, the HUD, photo mode); and the storage nearly
 * full in the slot picker and the pause menu.
 */
const lionId = `__pawprint.state().animals.find((a) => a.name === 'Rex').id`;
const M11 = [
  { name: 'zoopedia', run: `(() => { const r = ${BUSY_9}; const g = __pawprint.game; g.session.setSpeed(0); __pawprint.tutorial(false);
    // A few more species, so the Zoopedia has owned pages of several biomes.
    const farm = window.__put({ kind: 'enclosure', size: 'M', biome: 'farmyard' }, 104, 214);
    for (const [species, n] of [['domestic-pig', 2], ['chicken', 4], ['domestic-rabbit', 3]]) for (let i = 0; i < n; i++) __pawprint.addAnimal(species, { enclosure: farm, sex: i % 2 ? 'male' : 'female' });
    const plains = window.__put({ kind: 'enclosure', size: 'L', biome: 'african-savanna' }, 160, 236);
    for (const [species, n] of [['plains-zebra', 3], ['meerkat', 4]]) for (let i = 0; i < n; i++) __pawprint.addAnimal(species, { enclosure: plains, sex: i % 2 ? 'male' : 'female' });
    __pawprint.marks('domestic-goat', { silver: true });
    __pawprint.marks('chicken', { silver: true, gold: true });
    return __pawprint.zoopedia(); })()`, frames: 2 },
  { name: 'zoopedia-owned', run: `__pawprint.zoopedia(null, { tab: 'owned' })`, frames: 2 },
  { name: 'photo', run: `(() => { const g = __pawprint.game; g.show('hud'); const id = ${lionId}; const p = g.view.anchorAt('enclosure:' + window.__den); g.cam.focus(p.x, p.z, 30); __step(40); return __pawprint.photo({ focus: id, dist: 11, tilt: 0.3, turn: 0.4 }); })()`, frames: 40 },
  // Software rendering is slow: the toast is held for the screenshot.
  { name: 'photo-taken', run: `(() => { const r = __pawprint.photo({ shoot: true }); const g = __pawprint.game; g.g.photo.toastUntil = performance.now() + 120000; g.g.photo.flashUntil = 0; g.render(); return r; })()`, frames: 2 },
  { name: 'photo-dusk', run: `(() => { __pawprint.game.g.photo.toastUntil = 0; __pawprint.game.actions['photo-grid'](); return __pawprint.photo({ time: 2, dist: 16, tilt: 0.18, turn: -0.9 }); })()`, frames: 20 },
  { name: 'species-owned', run: `(() => { const g = __pawprint.game; g.actions['photo-grid'](); g.show('hud'); __pawprint.zoopedia('lion'); const last = __pawprint.state().progress.photos.at(-1); g.actions['zp-photo'](last.id); return { photos: __pawprint.state().progress.photos.length, gold: __pawprint.state().progress.photographed }; })()`, frames: 2 },
  { name: 'species-locked', run: `(() => { const st = __pawprint.state(); window.__level = st.level; st.level = 8; __pawprint.zoopedia('polar-bear'); return { level: st.level, locked: !!document.querySelector('.sp-hero.locked .silhouette') }; })()`, frames: 2 },
  { name: 'species-soon', run: `(() => { __pawprint.state().level = window.__level; return __pawprint.zoopedia('snow-leopard'); })()`, frames: 2 },
  { name: 'animal-about', run: `(() => { __pawprint.game.show('hud'); return __pawprint.panel(${lionId}, 'about'); })()`, frames: 2 },
  { name: 'settings', run: `(() => { const g = __pawprint.game; g.show('pause'); g.actions.settings(); return __pawprint.settings(); })()`, frames: 2 },
  { name: 'controls', run: `__pawprint.game.show('controls')`, frames: 2 },
  { name: 'settings-cs', run: `(() => { const g = __pawprint.game; g.show('settings'); __pawprint.lang('cs'); return __pawprint.settings(); })()`, frames: 2 },
  { name: 'zoopedia-cs', run: `(() => { __pawprint.game.show('hud'); return __pawprint.zoopedia(); })()`, frames: 2 },
  { name: 'species-cs', run: `(() => { __pawprint.zoopedia('lion'); return __pawprint.game.g.zp.species; })()`, frames: 2 },
  { name: 'hud-cs', run: `(() => { const g = __pawprint.game; g.show('hud'); g.cam.followKeeper(34); return document.documentElement.lang; })()`, frames: 4 },
  { name: 'photo-cs', run: `(() => __pawprint.photo({ focus: ${lionId}, dist: 12, tilt: 0.35 }))()`, frames: 20 },
  { name: 'controls-cs', run: `(() => { const g = __pawprint.game; g.show('hud'); g.show('pause'); g.actions.settings(); g.show('controls'); })()`, frames: 2 },
  { name: 'slots-full', run: `(() => { const g = __pawprint.game; __pawprint.lang('en'); g.show('hud'); __pawprint.save(); const u = __pawprint.storage(0.86); g.show('slots'); return u; })()`, frames: 2 },
  { name: 'pause-full', run: `__pawprint.game.show('pause')`, frames: 2 },
  { name: 'saved-full', run: `(() => { const g = __pawprint.game; g.show('hud'); g.save({ quiet: false }); return g.g.toast; })()`, frames: 2 },
];


/**
 * Milestone 12: the first hour, played through the dev helpers and the keeper's real actions on seed 7 (the sheep's pen
 * is 3, the empty one 4, the sheep 5): a fresh zoo with the tutorial's sheep, walking in, picking up the poop and
 * cleaning, feeding and watering, naming and treating the sheep, the goats from the market and the entrance fee; then
 * the first expansion (a plot and an enclosure for the stars earned), the first hire (a caretaker who works the next
 * day), the first event (rain, a goat out through a broken fence and caught, the inspector's report); and a mid-game
 * zoo built by `__pawprint.midGame()`, loaded again from its slot after a reload.
 */
const FH = `window.__fh = (() => {
  const g = __pawprint.game;
  const s = () => g.session;
  const st = () => g.session.state;
  const tick = (input = {}) => { const r = s().step(1 / 30, input); g.events(r.happened); return r.happened; };
  const arrive = () => { for (let t = 0; t < 240 && (s().route.length || s().travel); t += 1 / 30) tick(); };
  // A chore under way runs to its end (holding the action button, for a held one).
  const finish = () => { const out = []; for (let t = 0; t < 10 && s().chore; t += 1 / 30) out.push(...tick()); return out; };
  // Every chore of these kinds in reach, one after another.
  const doKinds = (kinds) => { const done = []; for (let i = 0; i < 40; i++) { const c = s().chores().find((x) => x.ok && kinds.includes(x.kind)); if (!c) break; s().startChore(c); finish(); done.push(c.kind); } return done; };
  // Walks a grid over an enclosure (tiles around its centre), doing the chores of these kinds in reach at each point.
  const sweep = (id, kinds, r = 4) => { const c = g.view.anchorAt('enclosure:' + id); const cx = c.x / 2; const cz = c.z / 2; const done = []; for (let dz = -r; dz <= r; dz += 1.5) for (let dx = -r; dx <= r; dx += 1.5) { if (!s().walkTo(cx + dx, cz + dz)) continue; arrive(); done.push(...doKinds(kinds)); } return done; };
  // One in-game day of a keeper's play from 8:00: hay bought when it runs low, every enclosure with animals looked
  // after (feed, water, poop, cleaning, a pet and a brush), then the clock runs at 1× to 8:00 the next day.
  const day = () => {
    if ((st().store.food.hay ?? 0) < 8) s().buyFood('hay', 12);
    const pens = st().placements.filter((p) => p.kind === 'enclosure' && st().animals.some((a) => a.enclosure === p.id)).map((p) => p.id);
    const done = [];
    for (const id of pens) { s().travelTo({ enclosure: id }); arrive(); done.push(...sweep(id, ['poop', 'clean', 'feed', 'water', 'pet', 'brush', 'repair'], 4)); }
    s().setSpeed(1);
    const day0 = Math.floor(st().clock.minute / 1440);
    // The clock runs without drawing; what happened is shown once at the end (toasts and cards only).
    const out = [];
    while (Math.floor(st().clock.minute / 1440) === day0 || st().clock.minute % 1440 < 480) out.push(...s().step(1 / 30, {}).happened);
    g.events(out);
    g.g.levelQueue.length = 0;
    return done.length;
  };
  // Days of play until a test is true (or a limit): the real minutes it took at 1×, and where the zoo stands.
  const playUntil = (test, max = 15) => { let days = 0; while (days < max && !test()) { day(); days++; } const z = st(); return { days, realMinutes: days * 2, level: z.level, stars: z.stars, coins: Math.round(z.coins), reached: !!test() }; };
  const steps = () => __pawprint.steps().filter((x) => x.startsWith('✓')).map((x) => x.slice(2));
  return { tick, arrive, finish, doKinds, sweep, day, playUntil, steps };
})()`;
const M12 = [
  { name: 'fresh', run: `(() => { __pawprint.newZoo(7, 'Pawprint Park'); ${FH}; __pawprint.time('10:00'); __pawprint.view('keeper'); const st = __pawprint.state(); return { tutorial: st.flags.tutorial, animals: st.animals.map((a) => a.species + ':' + (a.illness?.id ?? 'well')), steps: __pawprint.steps() }; })()`, frames: 30 },
  { name: 'tut-walk', run: `(() => { const s = __pawprint.game.session; s.travelTo({ enclosure: ${PEN} }); __fh.arrive(); __pawprint.game.snapCamera(); return __fh.steps(); })()`, frames: 30 },
  { name: 'tut-clean', run: `(() => { const done = __fh.sweep(${PEN}, ['poop', 'clean']); done.push(...__fh.doKinds(['clean'])); return { done, steps: __fh.steps() }; })()`, frames: 30 },
  { name: 'tut-feed', run: `(() => { const done = __fh.sweep(${PEN}, ['feed', 'water'], 5); return { done, steps: __fh.steps() }; })()`, frames: 30 },
  { name: 'tut-treat', run: `(() => { const s = __pawprint.game.session; s.rename(${S}, 'Dolly'); const done = []; for (let i = 0; i < 6 && __pawprint.state().animals.find((b) => b.id === ${S}).illness; i++) { const b = __pawprint.game.view.animals.find((x) => x.id === ${S}); s.walkTo(b.x / 2 + 0.8, b.z / 2); __fh.arrive(); done.push(...__fh.doKinds(['medicine'])); } __fh.tick(); __pawprint.panel(${S}, 'care'); return { done, steps: __fh.steps() }; })()`, frames: 8 },
  { name: 'tut-goat', run: `(() => { __pawprint.game.show('hud'); const goats = []; for (let k = 0; k < 2; k++) { const i = __pawprint.market().listings.findIndex((l) => l.species === 'domestic-goat' && !l.bought); if (i >= 0) goats.push(__pawprint.buy(i, ${EMPTY})); } __fh.tick(); return { bought: goats.map((x) => x.name ?? x.reason), steps: __fh.steps() }; })()`, frames: 4 },
  { name: 'tut-done', run: `(() => { const g = __pawprint.game; g.show('hud'); __pawprint.open('prices', 2); document.querySelector('[data-act="set-price"]').click(); __fh.tick(); g.show('hud'); const st = __pawprint.state(); return { tutorial: st.flags.tutorial, level: st.level, coins: st.coins, stars: st.stars }; })()`, frames: 6 },
  // Then the keeper plays day by day until the zoo can afford a Farmyard S (6 stars) and the caretaker is unlocked.
  { name: 'play', run: `(() => { const g = __pawprint.game; g.g.tipAfter = 1e12; g.show('hud'); return __fh.playUntil(() => __pawprint.state().stars >= 6 && __pawprint.state().level >= 3); })()`, frames: 20 },
  // The first expansion with the stars earned: a Farmyard S beside the avenue, and the land a plot costs.
  { name: 'expand-land', run: `(() => { const g = __pawprint.game; g.show('hud'); const st = __pawprint.state(); const before = { stars: st.stars }; g.setMode('plots'); g.render(); return before; })()`, frames: 4 },
  { name: 'expand-build', run: `(() => { const g = __pawprint.game; const s = g.session; const st = __pawprint.state(); g.setMode('play'); const item = { kind: 'enclosure', size: 'S', biome: 'farmyard' }; const gate = st.placements[0]; let spot = null; for (let d = 6; d < 30 && !spot; d++) for (let dx = -d; dx <= d && !spot; dx++) for (const rot of [0, 1, 2, 3]) { const q = { x: gate.x + dx, z: gate.z - d, rot }; if (s.checkPlace(item, q).ok) { spot = q; break; } } const check = s.checkPlace(item, spot); g.startPlacing(item); g.g.spot = spot; g.g.check = check; g.cam.focus(spot.x * 2, spot.z * 2, 70); return { spot, check: { ok: check.ok, reason: check.reason, cost: check.cost }, stars: st.stars }; })()`, frames: 4 },
  { name: 'expand-placed', run: `(() => { const st = __pawprint.state(); const n = st.placements.length; const stars = st.stars; __pawprint.place(); return { placed: st.placements.length > n, stars: [stars, st.stars], coins: st.coins }; })()`, frames: 20 },
  // The first hire, paid from the zoo's own coins: a caretaker, who works the next day.
  { name: 'hire', run: `(() => { const g = __pawprint.game; const s = g.session; const st = __pawprint.state(); g.setMode('play'); g.show('hud'); const c = s.hiringList().find((x) => x.role === 'caretaker'); const coins = st.coins; const r = s.hire(c.id); __pawprint.open('staff', 'team'); return { level: st.level, coins: Math.round(coins), wage: c.wage, ok: r.ok, reason: r.reason }; })()`, frames: 2 },
  { name: 'hire-works', run: `(() => { const g = __pawprint.game; g.show('hud'); const st = __pawprint.state(); __pawprint.store({ hay: 30 }); __pawprint.hours(24); __pawprint.time('11:00'); g.g.levelQueue.length = 0; g.view.settlePeople(); const p = st.placements.find((q) => q.id === ${PEN}); g.cam.focus(p.x * 2, p.z * 2, 40); return { staff: __pawprint.staff().map((m) => m.role + ':' + (m.task?.kind ?? m.task ?? '-')), work: st.work.last, animals: st.animals.length, deaths: st.remembered.length }; })()`, frames: 6 },
  // The first events: rain, a goat out through a broken fence and the keeper catching it, the inspector's visit.
  { name: 'rain', run: `(() => { const g = __pawprint.game; g.show('hud'); const w = __pawprint.weather('rain'); g.session.touch(); __pawprint.view('keeper'); return w; })()`, frames: 30 },
  { name: 'escape', run: `(() => { const st = __pawprint.state(); __pawprint.weather('sun'); const goat = st.animals.find((a) => a.species === 'domestic-goat'); __pawprint.care(${EMPTY}, { fence: 0 }); st.placements.find((p) => p.id === ${EMPTY}).care.broken = true; __pawprint.escape(goat.id); __pawprint.game.cam.focus(goat.escape.x * 2, goat.escape.z * 2, 30); return { goat: goat.id, escape: goat.escape, alerts: __pawprint.alerts().map((a) => a.key) }; })()`, frames: 30 },
  // The keeper beside it holds the action button: the ring fills and the goat goes home.
  { name: 'caught', run: `(() => { const st = __pawprint.state(); const goat = st.animals.find((a) => a.species === 'domestic-goat' && a.escape); const r = __pawprint.catch(goat.id, { by: 'keeper', ring: 0 }); const ev = __fh.finish(); return { started: r.ok, events: ev.map((e) => e.type), home: goat.escape === null }; })()`, frames: 30 },
  { name: 'inspector', run: `(() => { const g = __pawprint.game; g.show('hud'); return __pawprint.inspector({ now: true }); })()`, frames: 4 },
  { name: 'first-hour', run: `(() => { const g = __pawprint.game; g.show('hud'); const st = __pawprint.state(); __pawprint.view('overview'); return { level: st.level, coins: Math.round(st.coins), stars: st.stars, enclosures: st.placements.filter((p) => p.kind === 'enclosure').length, animals: st.animals.length, staff: st.staff.length, deaths: st.remembered.length, tutorial: st.flags.tutorial }; })()`, frames: 6 },
  // A mid-game zoo from the helper, saved, then the page reloaded: the game continues the zoo played last.
  { name: 'mid-game', run: `__pawprint.midGame()`, frames: 2 },
  { name: 'mid-game', reload: true, run: `(() => { const g = __pawprint.game; const st = __pawprint.state(); __pawprint.view('overview'); return { slot: g.slotId, name: st.name, level: st.level, enclosures: st.placements.filter((p) => p.kind === 'enclosure').length, animals: st.animals.length, staff: st.staff.length, visitors: st.crowd.inPark }; })()`, frames: 6 },
  { name: 'mid-game-near', run: `(() => { const g = __pawprint.game; g.setMode('play'); __pawprint.view('keeper'); const gate = __pawprint.state().placements[0]; g.view.settlePeople(); g.cam.focus((gate.x + 8) * 2, (gate.z - 12) * 2, 60); return g.view.crowdCount(); })()`, frames: 6 },
  { name: 'mid-game-stats', run: `__pawprint.open('stats', 'money')`, frames: 2 },
];

const SHOTS = { m04: M04, m05: M05, m06: M06, m08: M08, m08b: M08B, m09: M09, m11: M11, m12: M12 }[set];


mkdirSync(out, { recursive: true });

for (const [device, d] of Object.entries(DEVICES)) {
  if (only && !only.includes(device)) continue;
  const profile = await mkdtemp(join(tmpdir(), 'pawprint-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--no-first-run', `--window-size=${d.w},${d.h}`, 'about:blank']);
  try {
    const page = await connect();
    await page.send('Emulation.setDeviceMetricsOverride', { width: d.w, height: d.h, deviceScaleFactor: d.dpr, mobile: device === 'phone' });
    if (device === 'phone') await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.send('Page.navigate', { url: `${base}/?seed=7&lang=en` });
    await page.until(`!!globalThis.__pawprint?.game?.session`, 30000);
    for (const shot of SHOTS) {
      if (shotsOnly && !shotsOnly.includes(shot.name)) continue;
      page.errors.length = 0;
      if (shot.reload) {
        // Without ?seed the game continues the zoo played last.
        await page.eval(`window.__old = true`);
        await page.send('Page.navigate', { url: `${base}/?lang=en` });
        await Bun.sleep(1000);
        await page.until(`!window.__old && !!globalThis.__pawprint?.game?.session && __pawprint.game.slotId !== null`, 60000);
      }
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
    await page.eval(`window.__old = true`);
    await page.send('Page.navigate', { url: `${base}/` });
    await Bun.sleep(1000);
    await page.until(`!window.__old && !!globalThis.__pawprint?.game?.session && __pawprint.game.slotId !== null`, 60000);
    const after = await page.eval(`__pawprint.loaded()`);
    console.log(`${device}: reload ${before === after ? 'identical' : 'DIFFERENT'} (${before.length} characters)`);
    if (before !== after) {
      let i = 0;
      while (i < before.length && before[i] === after[i]) i++;
      console.log(`  first difference at ${i}:\n  saved:  …${before.slice(i - 80, i + 80)}\n  loaded: …${after?.slice(i - 80, i + 80)}`);
    }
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
      // one-off uploads such as shader-side textures don't count, and with everything in the scene drawn, so things
      // first coming into view don't count either).
      const cycle = () => {
        __pawprint.build('S', 'farmyard');
        __pawprint.place();
        __step(2);
        g.session.sell(st().placements.at(-1).id);
        __step(2);
      };
      // The clock stands still, so care (poop, water) doesn't change what the enclosures are made of meanwhile.
      g.session.setSpeed(0);
      for (let i = 0; i < 4; i++) cycle();
      const mem0 = __pawprint.memory({ all: true });
      out.geometriesPerCycle = [];
      for (let i = 0; i < 6; i++) {
        cycle();
        out.geometriesPerCycle.push(__pawprint.memory({ all: true }).geometries);
      }
      const mem1 = __pawprint.memory({ all: true });
      out.memory = { geometries: [mem0.geometries, mem1.geometries], textures: [mem0.textures, mem1.textures] };
      out.noLeak = mem1.geometries === mem0.geometries && mem1.textures === mem0.textures;
      // Enclosures rebuilt for their care (poop picked up, dirt) free what they drop.
      const pen = st().placements.find((p) => p.kind === 'enclosure').id;
      const careCycle = (i) => {
        __pawprint.care(pen, { piles: i % 2 ? 6 : 0, cleanliness: i % 2 ? 20 : 100 });
        __step(2);
      };
      for (let i = 0; i < 4; i++) careCycle(i);
      const c0 = __pawprint.memory({ all: true });
      for (let i = 0; i < 6; i++) careCycle(i);
      const c1 = __pawprint.memory({ all: true });
      out.careMemory = { geometries: [c0.geometries, c1.geometries], textures: [c0.textures, c1.textures] };
      out.careNoLeak = c0.geometries === c1.geometries && c0.textures === c1.textures;
      // Splitting and joining again (milestone 5b) frees the fences and ground it drops.
      const parts = __pawprint.parts(pen);
      if (parts.length > 1) {
        const joinCycle = () => {
          g.session.split(pen);
          __step(2);
          g.session.join(pen, parts[1]);
          __step(2);
        };
        for (let i = 0; i < 3; i++) joinCycle();
        const j0 = __pawprint.memory({ all: true });
        for (let i = 0; i < 4; i++) joinCycle();
        const j1 = __pawprint.memory({ all: true });
        out.joinMemory = { geometries: [j0.geometries, j1.geometries], textures: [j0.textures, j1.textures] };
        out.joinNoLeak = j0.geometries === j1.geometries && j0.textures === j1.textures;
      }
      out.contextLoss = await __pawprint.loseContext();
      return out;
    })()`);
    console.log(`${device}: checks ${JSON.stringify(checks)}${page.errors.length ? `  (page errors: ${page.errors.join(' | ')})` : ''}`);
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
    if (r.error) throw new Error(`${expression.slice(0, 80)}…: ${r.error.message}`);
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
