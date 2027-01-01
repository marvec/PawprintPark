// The game's UI (milestones 4–8): the HUD shell, the screens, the care screens, the economy and progression screens,
// and the staff, visitor and building screens render from the world state with every string in the table, in English
// and long text; the view models; the light following the clock; the world view's GPU memory being freed when it is
// rebuilt.

import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { enclosureCost, placeItem } from '../src/core/build.js';
import { generateMap } from '../src/core/map.js';
import { createSession } from '../src/core/session.js';
import { createWorld } from '../src/core/state.js';
import { createStrings } from '../src/core/strings.js';
import { STRINGS } from '../src/data/strings.js';
import { lookAtHour, TIME_LOOKS } from '../src/scene/world/atmosphere.js';
import { renderHud } from '../src/ui/hud.js';
import { dayOfPlay, hudModel, plotsModel, shopModel, slotRows } from '../src/ui/model.js';
import {
  buildScreen, cameraButtons, controlsScreen, nameScreen, overviewHint, pauseScreen, plotDialog, plotTags, sellDialog,
  shopScreen, slotsScreen,
} from '../src/ui/screens.js';
import { starsDialog } from '../src/ui/economy.js';
import { HOTKEYS } from '../src/ui/hud.js';
import { photoLayer, settingsSheet, speciesPage, zoopediaSheet } from '../src/ui/zoopedia.js';
import { filterEntries, speciesFacts, takePhoto, zoopediaOf, zoopediaTotals } from '../src/core/zoopedia.js';
import { defaultSettings } from '../src/core/settings.js';

const map = generateMap(7);

/** A `t` that fails on keys missing from the table (English, or Czech with `lang`). */
function strict(long = false, lang = 'en') {
  const base = createStrings(lang, undefined, { long });
  const missing = new Set();
  const t = (key, params) => {
    if (!(key in STRINGS[lang])) missing.add(key);
    return base.t(key, params);
  };
  return { t, missing };
}

/** The Zoopedia, a species page of each kind, photo mode and settings, for a zoo with a few photos. */
function m11Screens(ctx) {
  const state = createWorld({ seed: 7 });
  takePhoto(state, 'domestic-sheep');
  takePhoto(state, 'domestic-goat');
  const all = zoopediaOf(state);
  const entry = (id) => all.find((e) => e.id === id);
  const page = (id, photos = []) => speciesPage(ctx, { entry: entry(id), facts: speciesFacts(id), photos, photo: photos[0]?.id ?? null, prev: 'domestic-goat', next: null });
  return [
    zoopediaSheet(ctx, { entries: all, totals: zoopediaTotals(all), tab: 'all', biome: 'all', query: '' }),
    zoopediaSheet(ctx, { entries: filterEntries(all, { tab: 'owned' }), totals: zoopediaTotals(all), tab: 'owned', biome: 'farmyard', query: 'sh' }),
    zoopediaSheet(ctx, { entries: [], totals: zoopediaTotals(all), tab: 'owned', biome: 'all', query: '' }),
    page('domestic-sheep', [{ id: 1, src: 'data:image/jpeg;base64,AA', minute: 0 }]),
    page('domestic-sheep'),
    page('domestic-goat'),
    page('lion'),
    page('snow-leopard'),
    photoLayer(ctx, { grid: true, zoom: 40, tilt: 30, time: 'clock', goal: 'domestic-sheep', last: null, count: 0, taken: null, flash: false }),
    photoLayer(ctx, { grid: false, zoom: 40, tilt: 30, time: 'dusk', goal: null, last: { species: 'domestic-sheep', src: null }, count: 2, taken: { species: 'domestic-sheep', gold: true, src: 'data:image/jpeg;base64,AA' }, flash: true }),
    photoLayer(ctx, { grid: true, zoom: 40, tilt: 30, time: 'night', goal: null, last: { species: null, src: null }, count: 2, taken: { species: null, gold: false, src: null }, flash: false }),
    settingsSheet(ctx, defaultSettings(), { auto: 'medium', version: '0.1.0' }),
    settingsSheet(ctx, { ...defaultSettings(), quality: 'high', muted: true, language: 'cs', reducedMotion: true }, { auto: 'low', version: '0.1.0' }),
  ];
}

/** Every game screen, rendered for a new zoo. */
function renderAll(t, { long = false, touch = false } = {}) {
  const state = createWorld({ seed: 7 });
  const ctx = { t, long, layout: 'desktop', touch, data: { zoo: hudModel(state), alerts: [], goals: { active: [] } } };
  const pen = { biome: 'farmyard', n: 1 };
  return [
    renderHud(ctx, { disabled: ['alerts', 'stats', 'zoopedia'], skipNight: false }),
    renderHud(ctx, { parts: 'top', skipNight: null }),
    shopScreen(ctx, shopModel(state, 'polar')),
    starsDialog(ctx, { packs: [25, 100, 500], stars: 12, exchange: 5, rate: 100 }),
    buildScreen(ctx, { mode: 'place', item: { biome: 'polar', size: 'L' }, cost: enclosureCost(state, 'L'), check: { ok: true } }),
    ...['path', 'stars', 'cut-off', 'no-path'].map((reason) => buildScreen(ctx, { mode: 'place', item: { biome: 'coast', size: 'S' }, cost: enclosureCost(state, 'S'), check: { ok: false, reason } })),
    buildScreen(ctx, { mode: 'move', place: pen, check: { ok: true } }),
    buildScreen(ctx, { mode: 'select', place: pen, canMove: true, canSell: true }),
    buildScreen(ctx, { mode: 'select', place: pen, canMove: false, canSell: true, canJoin: true, joined: true }),
    buildScreen(ctx, { mode: 'join', place: pen, target: null, check: null, candidates: false }),
    buildScreen(ctx, { mode: 'join', place: pen, target: pen, check: { ok: true }, candidates: true }),
    ...['joined', 'same', 'biome', 'house', 'apart', 'mix', 'not-joined', 'no-feeder', 'crowded'].map((reason) => buildScreen(ctx, { mode: 'join', place: pen, target: pen, check: { ok: false, reason }, candidates: true })),
    buildScreen(ctx, { mode: 'plots' }),
    sellDialog(ctx, { place: pen, refund: 150 }),
    sellDialog(ctx, { place: pen, refund: 150, reason: 'occupied' }),
    plotDialog(ctx, { cost: 15, short: null }),
    plotDialog(ctx, { cost: 15, short: 'stars' }),
    plotTags(ctx, plotsModel(state)),
    nameScreen(ctx, { value: 'Pawprint Park', max: 28, first: true }),
    slotsScreen(ctx, { slots: slotRows([{ id: 1, name: 'Zoo <1>', day: 3, level: 1, savedAt: 0, bytes: 9000, hasThumbnail: false }], { now: 600000, current: 1, thumb: () => null }), usage: { bytes: 4.5e6, quota: 5 * 1024 * 1024, nearlyFull: true }, confirm: null, error: 'slots.importFormat', canClose: true }),
    slotsScreen(ctx, { slots: [], usage: { bytes: 0, quota: 1, nearlyFull: false }, canClose: false }),
    pauseScreen(ctx, { name: state.name, autosavedAgo: 30 }),
    pauseScreen(ctx, { name: state.name, autosavedAgo: null, nearlyFull: true }),
    controlsScreen(ctx),
    controlsScreen(ctx, { back: 'settings' }),
    cameraButtons(ctx, { overview: true }),
    cameraButtons(ctx, { overview: false }),
    overviewHint(ctx),
    ...m11Screens(ctx),
  ];
}

describe('game screens', () => {
  test('render with every string key in the table, and no unfilled placeholders', () => {
    for (const long of [false, true]) {
      const s = strict(long);
      const html = renderAll(s.t, { long, touch: true }).join('\n');
      expect([...s.missing]).toEqual([]);
      expect(html).not.toMatch(/\{[a-z]+\}/i);
      expect(html).not.toContain('undefined');
      expect(html).not.toContain('NaN');
    }
  });

  test('render in Czech with every key in the Czech table (PRD §19)', () => {
    const s = strict(false, 'cs');
    const html = renderAll(s.t, { touch: true }).join('\n');
    expect([...s.missing]).toEqual([]);
    expect(html).not.toMatch(/\{[a-z]+\}/i);
    expect(html).toContain('Zoopedie');
    expect(html).toContain('Ovce domácí');
  });

  test('accessibility: every control is a real button or field with a name, so keys, mouse and touch reach it (PRD §19)', () => {
    const html = renderAll(strict().t, { touch: true }).join('\n');
    // Only buttons, fields and labels carry actions: no clickable divs or spans that keys can't reach.
    const acting = [...html.matchAll(/<(\w+)[^>]*\sdata-(?:act|go)=/g)].map((m) => m[1]);
    expect([...new Set(acting)].filter((tag) => !['button', 'input'].includes(tag))).toEqual([]);
    // Every button has words or an aria-label; every field a label.
    for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
      const text = m[2].replace(/<[^>]+>/g, '').trim();
      expect(text.length > 0 || /aria-label="[^"]+"/.test(m[1]), m[0].slice(0, 120)).toBe(true);
    }
    for (const m of html.matchAll(/<input\b([^>]*)>/g)) {
      const before = html.slice(Math.max(0, m.index - 400), m.index);
      const labelled = /aria-label="[^"]+"|id="/.test(m[1]) || before.lastIndexOf('<label') > before.lastIndexOf('</label>');
      expect(labelled, m[0]).toBe(true);
    }
  });

  test('accessibility, across every UI builder: actions sit only on buttons and fields, never on plain elements', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const bad = [];
    for (const f of readdirSync('src/ui').filter((x) => x.endsWith('.js'))) {
      const src = readFileSync(`src/ui/${f}`, 'utf8');
      for (const m of src.matchAll(/<(\w+)\b[^<>]*\sdata-(?:act|go)=/g)) if (!['button', 'input'].includes(m[1])) bad.push(`${f}: <${m[1]}`);
      // Images that show a species carry its name elsewhere (alt="" keeps screen readers from reading the file).
      for (const m of src.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/g)) bad.push(`${f}: ${m[0].slice(0, 60)}`);
    }
    expect(bad).toEqual([]);
  });

  test('the controls help lists every hotkey on the HUD, and the keys of build mode, photo mode and dialogs', () => {
    const html = controlsScreen({ t: createStrings('en').t, long: false, layout: 'desktop', touch: false, data: null });
    const kbds = [...html.matchAll(/<kbd>([^<]+)<\/kbd>/g)].map((m) => m[1]).join(' · ');
    for (const k of Object.keys(HOTKEYS)) expect(kbds.toLowerCase().split(/ · /).map((x) => x.trim()), k).toContain(k === 'escape' ? 'esc' : k);
    for (const title of ['Build mode', 'Photo mode', 'Menus and dialogs']) expect(html).toContain(title);
  });

  test('names from players are escaped', () => {
    const { t } = strict();
    const html = slotsScreen({ t, long: false, layout: 'phone', touch: true }, { slots: [{ id: 2, name: '<b>x</b>', day: 1, level: 1, savedAgo: 1, bytes: 1, thumb: null, current: false }], usage: { bytes: 1, quota: 10, nearlyFull: false }, canClose: true });
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  test('the HUD shows the new zoo: 2,000 coins, no stars, 1 March 7:00, normal speed; unbuilt screens are disabled', () => {
    const { t } = strict();
    const state = createWorld({ seed: 7 });
    const html = renderHud({ t, long: false, layout: 'desktop', touch: false, data: { zoo: hudModel(state), alerts: [], goals: { active: [] } } }, { disabled: ['stats'] });
    expect(html).toContain('2,000');
    expect(html).toContain('data-hud="stars">0<');
    expect(html).toContain('1 Mar');
    expect(html).toContain('7:00');
    expect(html).toMatch(/data-arg="1" aria-pressed="true"/);
    expect(html).toMatch(/data-go="stats"[^>]*disabled/);
    expect(html).not.toContain('class="joystick"');
    expect(html).not.toContain('hud-goals');
  });

  test('the place button is disabled while the ghost is refused', () => {
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false };
    const off = buildScreen(ctx, { mode: 'place', item: { biome: 'polar', size: 'S' }, cost: { stars: 1, coins: 1 }, check: { ok: false, reason: 'water' } });
    expect(off).toMatch(/data-act="place"[^>]*disabled|disabled[^>]*data-act="place"/);
    expect(off).toContain(t('build.reason.water'));
  });
});

describe('view models', () => {
  test('the shop prices each size and says what the player is short of', () => {
    const state = createWorld({ seed: 7 });
    const m = shopModel(state, 'farmyard');
    expect(m.sizes.map((s) => s.size)).toEqual(['S', 'M', 'L', 'XL']);
    expect(m.sizes.every((s) => s.short === 'stars')).toBe(true);
    state.stars = 1000;
    expect(shopModel(state, 'farmyard').sizes.map((s) => s.short)).toEqual([null, null, 'coins', 'coins']);
    expect(m.plot.buyable).toBe(plotsModel(state).length);
  });

  test('a new zoo is on day 1 of play', () => {
    const s = createSession(createWorld({ seed: 7 }), { map });
    expect(dayOfPlay(s.state)).toBe(1);
    for (let i = 0; i < 121 * 60; i++) s.step(1 / 60);
    expect(dayOfPlay(s.state)).toBe(2);
  });
});

describe('day and night', () => {
  test('the colours blend between the approved looks through the day', () => {
    expect(lookAtHour(13)).toMatchObject({ name: 'day', night: 0, sunI: TIME_LOOKS.day.sunI });
    expect(lookAtHour(23)).toMatchObject({ name: 'night', night: 1, skyTop: TIME_LOOKS.night.skyTop, sunI: TIME_LOOKS.night.sunI });
    expect(lookAtHour(19.4).skyTop).toBe(TIME_LOOKS.dusk.skyTop);
    const mid = lookAtHour(19.8);
    expect(mid.night).toBeGreaterThan(0);
    expect(mid.night).toBeLessThan(1);
    expect(mid.lamps).toBeGreaterThan(TIME_LOOKS.dusk.lamps);
  });

  test('the sun travels one arc, east to south to west, through the approved dawn and dusk directions', () => {
    const unit = (v) => v.map((x) => x / Math.hypot(...v));
    const close = (a, b) => unit(a).every((x, i) => Math.abs(x - unit(b)[i]) < 1e-6);
    expect(close(lookAtHour(5.6).sun, TIME_LOOKS.dawn.sun)).toBe(true);
    expect(close(lookAtHour(19.4).sun, TIME_LOOKS.dusk.sun)).toBe(true);
    expect(close(lookAtHour(23).sun, TIME_LOOKS.night.sun)).toBe(true);
    const [x9, , ] = lookAtHour(9).sun;
    const [x12, y12] = lookAtHour(12.5).sun;
    const [x16] = lookAtHour(16).sun;
    expect(x9).toBeGreaterThan(0.2);
    expect(Math.abs(x12)).toBeLessThan(0.1);
    expect(y12).toBeGreaterThan(0.85);
    expect(x16).toBeLessThan(-0.2);
  });

  test('shadows never jump: while the light is bright enough to cast them, it turns less than half a degree a minute', () => {
    const angle = (a, b) => Math.acos(Math.min(1, unitDot(a, b))) * (180 / Math.PI);
    const unitDot = (a, b) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b));
    let worst = 0;
    for (let m = 0; m < 24 * 60; m++) {
      const a = lookAtHour(m / 60);
      const b = lookAtHour((m + 1) / 60);
      // The switch between the sun and the moon happens in the dark, when there are no shadows to see.
      if (Math.min(a.sunI, b.sunI) < 0.2) {
        expect(Math.max(a.sunI, b.sunI)).toBeLessThan(0.35);
        continue;
      }
      worst = Math.max(worst, angle(a.sun, b.sun));
      expect(Math.abs(a.sunI - b.sunI)).toBeLessThan(0.12);
    }
    expect(worst).toBeLessThan(0.5);
  });
});

describe('the world view frees what it drops', () => {
  test('rebuilding after a placement disposes the old scene, and dispose() frees the rest', async () => {
    // The view only needs three; a scene without a renderer is enough to count disposals.
    const { createWorldView } = await import('../src/game/view.js');
    const session = createSession(createWorld({ seed: 7 }), { map });
    session.addStars(100);
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
    const rig = { target: new THREE.Vector3(240, 0, 460), dist: 30 };
    camera.position.set(260, 30, 480);
    camera.lookAt(rig.target);
    camera.updateMatrixWorld();
    view.update(camera, rig, 0, { walking: false, dt: 0 });

    const live = new Set();
    const track = () => {
      scene.traverse((o) => {
        for (const r of [o.geometry, ...[o.material].flat()]) {
          if (!r || live.has(r)) continue;
          live.add(r);
          r.addEventListener('dispose', () => live.delete(r));
        }
      });
    };
    track();
    const first = view.world.group;
    // Build something: the world is rebuilt on the next update, and the old one's meshes are freed.
    let placed = null;
    session.state.level = 50;
    for (let z = map.start.z0; z < map.start.z1 && !placed; z += 2) {
      for (let x = map.start.x0; x < map.start.x1 && !placed; x += 2) {
        const r = session.place({ kind: 'enclosure', size: 'S', biome: 'polar' }, { x, z, rot: 0 });
        if (r.ok) placed = r;
      }
    }
    expect(placed).not.toBeNull();
    const oldMeshes = [];
    first.traverse((o) => o.isMesh && !o.isSkinnedMesh && o.parent?.name !== 'terrain' && oldMeshes.push(o.geometry));
    view.update(camera, rig, 0.1, { walking: false, dt: 0.1 });
    expect(view.world.group).not.toBe(first);
    expect(oldMeshes.length).toBeGreaterThan(10);
    // Every old geometry that isn't shared with the new world (terrain, cached animals) is gone.
    const kept = new Set();
    scene.traverse((o) => o.geometry && kept.add(o.geometry));
    expect(oldMeshes.filter((geo) => live.has(geo) && !kept.has(geo))).toEqual([]);
    // Ghosts come and go without leaking.
    view.setGhost({ kind: 'enclosure', size: 'M', x: 110, z: 200, rot: 0 }, true);
    track();
    view.setGhost(null);
    track();
    const animalParts = new Set();
    for (const a of view.animals) a.group.traverse((o) => [o.geometry, o.material].forEach((r) => r && animalParts.add(r)));
    view.dispose();
    // Only the animals' cached geometry stays: it is shared per species on purpose (buildAnimal's cache).
    expect([...live].every((r) => r.isBufferGeometry && animalParts.has(r))).toBe(true);
    expect(live.size).toBe(1);
  }, 30000);
});

describe('care screens (milestone 5)', async () => {
  const care = await import('../src/ui/care.js');
  const model = await import('../src/ui/model.js');
  const { createAnimal } = await import('../src/core/animals.js');
  const { fallIll } = await import('../src/core/illness.js');

  /** A zoo with the neglected sheep, a ram, a lamb and a death, every care screen rendered. */
  function renderCare(t, long = false) {
    const session = createSession(createWorld({ seed: 7 }), { map });
    const st = session.state;
    const sheep = st.animals[0];
    const pen = sheep.enclosure;
    const ram = createAnimal(st, { species: 'domestic-sheep', sex: 'male', enclosure: pen, bornMinute: st.clock.minute - 4 * 84 * 1440, name: 'Bramble' });
    const lamb = createAnimal(st, { species: 'domestic-sheep', sex: 'female', enclosure: pen, bornMinute: st.clock.minute, parents: [sheep.id, ram.id], origin: 'born', name: 'Pip' });
    sheep.pregnancy = { father: ram.id, due: st.clock.minute + 3 * 1440, litter: 1 };
    sheep.history.push({ illness: 'parasites', severity: 'serious', minute: st.clock.minute - 3000, outcome: 'vet' });
    fallIll(ram, 'injury', st.clock.minute, 'serious');
    ram.illness.nextCheck = st.clock.minute + 600;
    session.refreshAlerts();
    const ctx = { t, long, layout: 'desktop', touch: false, data: null };
    const out = [care.alertsScreen(ctx, model.alertRows(ctx, session)), care.alertsScreen(ctx, [])];
    for (const id of [sheep.id, ram.id, lamb.id]) for (const tab of ['overview', 'care', 'about']) out.push(care.animalScreen(ctx, model.animalModel(ctx, session, id), tab));
    out.push(care.enclosureScreen(ctx, model.enclosureModel(ctx, session, pen)));
    // A joined enclosure: a Farmyard S built against the sheep's, joined to it.
    st.stars = 999;
    st.coins += 1000;
    const next = placeItem(st, map, { kind: 'enclosure', size: 'S', biome: 'farmyard' }, { x: 108, z: 216, rot: 1 }).placement;
    expect(session.join(pen, next.id).ok).toBe(true);
    out.push(care.enclosureScreen(ctx, model.enclosureModel(ctx, session, next.id)));
    out.push(care.travelScreen(ctx, model.travelRows(session)), care.travelBanner(ctx, { place: { biome: 'farmyard', n: 1 }, seconds: 3 }));
    out.push(care.chorePrompt(ctx, { ok: true, label: 'x', reason: '', icon: 'food' }), care.choreRing(ctx, { progress: 0.5, chore: { icon: 'food' } }));
    out.push(care.animalNameScreen(ctx, { variant: 'baby', value: 'Pip', max: 20, species: 'domestic-sheep', mother: 'Daisy' }));
    out.push(care.animalNameScreen(ctx, { variant: 'baby', value: 'Pip', max: 20, species: 'domestic-sheep', mother: '' }));
    out.push(care.animalNameScreen(ctx, { variant: 'animal', value: 'Pip', max: 20, species: 'domestic-sheep' }));
    for (const cause of ['old-age', 'illness', 'fight', 'neglect']) out.push(care.deathDialog(ctx, { name: 'Bramble', species: 'domestic-sheep', cause, ageYears: 4 }));
    out.push(care.rememberedScreen(ctx, [{ name: 'Bramble', species: 'domestic-sheep', cause: 'old-age', daysAgo: 2 }]), care.rememberedScreen(ctx, []));
    for (const section of ['food', 'medicine', 'equipment']) {
      out.push(care.careShopSection(ctx, section, model.careShopModel(st, pen)));
      out.push(care.careShopSection(ctx, section, model.careShopModel(st, null)));
    }
    return out.join('\n');
  }

  test('every care screen renders with every string in the table and no empty placeholders', () => {
    for (const long of [false, true]) {
      const { t, missing } = strict(long);
      const html = renderCare(t, long);
      expect([...missing]).toEqual([]);
      expect(html).not.toMatch(/\{[a-z]+\}/i);
      expect(html).not.toContain('undefined');
      expect(html).not.toContain('NaN');
    }
  });

  test('build mode offers Join and Split; the panel shows a joined enclosure as one', () => {
    const session = createSession(createWorld({ seed: 7 }), { map });
    const st = session.state;
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const pen = st.animals[0].enclosure;
    const place = model.placeOf(st, pen);
    const select = buildScreen(ctx, { mode: 'select', place, canMove: true, canSell: true, canJoin: true, joined: false });
    expect(select).toContain('data-act="join"');
    expect(select).not.toContain('data-act="split"');
    st.stars = 999;
    const next = placeItem(st, map, { kind: 'enclosure', size: 'S', biome: 'farmyard' }, { x: 108, z: 216, rot: 1 }).placement;
    const valid = buildScreen(ctx, { mode: 'join', place, target: model.placeOf(st, next.id), check: session.checkJoin(pen, next.id), candidates: true });
    expect(valid).toContain('Can join');
    expect(valid).not.toMatch(/data-act="join-confirm"[^>]*disabled/);
    const refused = buildScreen(ctx, { mode: 'join', place, target: place, check: { ok: false, reason: 'biome' }, candidates: true });
    expect(refused).toContain('Only the same biome can be joined');
    expect(refused).toMatch(/data-act="join-confirm"[^>]*disabled|disabled[^>]*data-act="join-confirm"/);
    session.join(pen, next.id);
    const joined = buildScreen(ctx, { mode: 'select', place, canMove: false, canSell: true, canJoin: true, joined: true });
    expect(joined).toContain('data-act="split"');
    const m = model.enclosureModel(ctx, session, next.id);
    expect(m).toMatchObject({ id: pen, area: 288, slots: 8, parts: [{ id: pen, size: 'S' }, { id: next.id, size: 'S' }] });
    expect(care.enclosureScreen(ctx, m)).toContain('Joined from 2 enclosures (Small + Small) · 288 m²');
    expect(model.travelRows(session).some((r) => r.id === next.id)).toBe(false);
    expect(model.placeOf(st, next.id)).toEqual(place);
  });

  test('the details panel shows the name, species, age, stage, the four stats and what drives happiness', () => {
    const session = createSession(createWorld({ seed: 7 }), { map });
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const m = model.animalModel(ctx, session, session.state.animals[0].id);
    expect(m).toMatchObject({ species: 'domestic-sheep', sex: 'female', ageYears: 3, stage: 'adult' });
    expect(Object.keys(m.stats).sort()).toEqual(['food', 'happiness', 'health', 'water']);
    expect(m.drivers.map((d) => d.id)).toEqual(expect.arrayContaining(['space', 'biome', 'social', 'enrichment', 'cleanliness', 'temperature', 'visitors', 'personality', 'treat']));
    const html = care.animalScreen(ctx, m, 'overview');
    for (const s of ['Happiness', 'Health', 'Hunger', 'Thirst', 'Domestic sheep', 'Adult', 'Rename']) expect(html).toContain(s);
  });

  test('an empty enclosure’s panel adds animals: the market opens for it, and its listings pick it', async () => {
    const eco = await import('../src/ui/economy.js');
    const { marketOf, buyListing } = await import('../src/core/market.js');
    const session = createSession(createWorld({ seed: 5 }), { map: generateMap(5) });
    const st = session.state;
    st.flags.tutorial = 'done';
    st.level = 2;
    st.coins = 10_000;
    const empty = st.placements.find((p) => p.kind === 'enclosure' && !st.animals.some((a) => a.enclosure === p.id));
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const panel = care.enclosureScreen(ctx, model.enclosureModel(ctx, session, empty.id));
    expect(panel).toContain('Nobody lives here yet.');
    expect(panel).toContain(`data-act="shop-animals" data-arg="${empty.id}"`);
    const section = eco.animalsSection(ctx, model.marketModel(st, empty.id));
    expect(section).toContain('Moving into Farmyard 2: pick an animal.');
    expect(eco.animalsSection(ctx, model.marketModel(st))).not.toContain('Moving into');
    // An alpaca (new at level 2) is on the list, its listing picks the empty pen, and buying it puts it there.
    const alpaca = marketOf(st).listings.find((l) => l.species === 'alpaca');
    const l = model.listingModel(st, alpaca.id, empty.id);
    expect(l.place).toBe(empty.id);
    expect(buyListing(st, alpaca.id, l.place)).toMatchObject({ ok: true, animal: { species: 'alpaca', enclosure: empty.id } });
  });
});

describe('economy and progression screens (milestone 6)', async () => {
  const eco = await import('../src/ui/economy.js');
  const model = await import('../src/ui/model.js');
  const { createAnimal } = await import('../src/core/animals.js');
  const { runHours } = await import('../src/core/zoo.js');
  const { fillGoals, yearAwards } = await import('../src/core/goals.js');
  const { addXp } = await import('../src/core/progression.js');
  const { careShopSection } = await import('../src/ui/care.js');
  const YEAR = 84 * 1440;

  /** A zoo a few weeks in, with goals, achievements, an award and a zoo-born lamb; every M6 screen rendered. */
  function renderEconomy(t, long = false, layout = 'desktop') {
    const session = createSession(createWorld({ seed: 7 }), { map });
    const st = session.state;
    const ctx = { t, long, layout, touch: false, data: { zoo: hudModel(st), alerts: [], goals: model.goalsModel(st) } };
    const out = [];
    // The tutorial with its pointer, and the shop during it.
    out.push(eco.tutorialPanel(ctx, model.goalsModel(st), { anchor: 'feeder:3', label: 'tutorial.here' }));
    out.push(shopScreen(ctx, shopModel(st, 'polar'), 'animals', model.careShopModel(st, null), { market: model.marketModel(st), conservation: model.conservationModel(st) }));
    const goat = model.marketModel(st).listings[0];
    out.push(eco.marketDialog(ctx, model.listingModel(st, goat.id)));
    // After the tutorial: weeks of play, a lamb, goals, an award.
    session.skipTutorial();
    const sheep = st.animals[0];
    const ram = createAnimal(st, { species: 'domestic-sheep', sex: 'male', enclosure: sheep.enclosure, bornMinute: st.clock.minute - 4 * YEAR, name: 'Bramble' });
    createAnimal(st, { species: 'domestic-sheep', sex: 'female', enclosure: sheep.enclosure, bornMinute: st.clock.minute - YEAR / 2, parents: [sheep.id, ram.id], origin: 'born', name: 'Pip' });
    runHours(st, 24 * 30);
    st.loan = 1000;
    fillGoals(st);
    Object.assign(st.progress.year, { days: 84, happiness: 84 * 85, visitors: 84 * 60, cleanliness: 84 * 95 });
    yearAwards(st, 1);
    st.level = 7;
    ctx.data = { zoo: hudModel(st), alerts: [], goals: model.goalsModel(st) };
    out.push(renderHud(ctx, {}));
    for (const section of ['animals', 'conservation', 'enclosures', 'food', 'equipment']) {
      out.push(shopScreen(ctx, shopModel(st, 'coast'), section, model.careShopModel(st, sheep.enclosure), { market: model.marketModel(st), conservation: model.conservationModel(st) }));
    }
    out.push(careShopSection(ctx, 'food', model.careShopModel(st, null)));
    out.push(eco.starsDialog(ctx, { packs: [25, 100, 500], stars: st.stars, exchange: 3, rate: 100 }));
    // Anyone still here after the unattended month (the ram may not be).
    const adult = createAnimal(st, { species: 'domestic-sheep', sex: 'male', enclosure: sheep.enclosure, bornMinute: st.clock.minute - 3 * YEAR, name: 'Clover' });
    expect(ram.id).toBeGreaterThan(0);
    for (const how of ['sell', 'transfer']) out.push(eco.partDialog(ctx, model.partModel(ctx, st, adult.id, how)));
    const baby = createAnimal(st, { species: 'domestic-sheep', sex: 'male', enclosure: sheep.enclosure, bornMinute: st.clock.minute, origin: 'born' });
    out.push(eco.partDialog(ctx, model.partModel(ctx, st, baby.id, 'sell')));
    for (const tab of eco.STATS_TABS) out.push(eco.statsScreen(ctx, model.statsModel(st), tab));
    for (const step of [0, 2, 4]) out.push(eco.pricesDialog(ctx, model.pricesModel(st), step));
    for (const tab of eco.GOALS_TABS) out.push(eco.goalsSheet(ctx, model.goalsModel(st), model.recordsModel(st), tab));
    for (const id of ['goals', 'market', 'joining', 'upgrade', 'storehouse', 'exchange', 'loan', 'transfer', 'conservation', 'cart']) out.push(eco.tipCard(ctx, { id, icon: 'flag' }));
    for (const level of [2, 4, 8, 50]) {
      const events = [];
      const s2 = createWorld({ seed: 7 });
      s2.level = level - 1;
      s2.xp = 0;
      events.push(...addXp(s2, 1e6).filter((e) => e.level === level));
      const lu = events[0] ?? { level, stars: 2, unlocks: [] };
      out.push(eco.levelUpDialog(ctx, lu));
    }
    out.push(eco.ribbonDialog(ctx, { biome: 'wetland', species: ['chilean-flamingo'] }), eco.ribbonDialog(ctx, { biome: 'aviary', species: [] }));
    return out.join('\n');
  }

  test('the awards tab names the zoo that won them (PRD §3)', () => {
    const { t } = strict(false);
    const html = renderEconomy(t, false, 'desktop');
    const awards = html.slice(html.indexOf('class="awards"'));
    expect(awards).toContain('Pawprint Park, year 1');
  });

  test('every economy screen renders with every string in the table and no empty placeholders', () => {
    for (const long of [false, true]) {
      for (const layout of ['desktop', 'phone']) {
        const { t, missing } = strict(long);
        const html = renderEconomy(t, long, layout);
        expect([...missing]).toEqual([]);
        expect(html).not.toMatch(/\{[a-z]+\}/i);
        expect(html).not.toContain('undefined');
        expect(html).not.toContain('NaN');
      }
    }
  }, 60000);

  test('the HUD shows the real level, XP and reputation; the tutorial lists its seven steps with Skip', () => {
    const st = createWorld({ seed: 7 });
    st.level = 3;
    st.xp = 40;
    st.reputation = 47.6;
    const m = hudModel(st);
    expect([m.level, m.xp, m.xpNext, m.reputation]).toEqual([3, 40, 165, 48]);
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const panel = eco.tutorialPanel(ctx, model.goalsModel(st), null);
    expect(panel.match(/<li/g).length).toBe(7);
    expect(panel).toContain('data-act="skip-tutorial"');
    expect(panel).toContain('1,000');
  });

  test('the shop has every section; locked biomes and equipment show their level', () => {
    const st = createWorld({ seed: 7 });
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const html = shopScreen(ctx, shopModel(st, 'polar'), 'enclosures', model.careShopModel(st, null), { market: model.marketModel(st), conservation: model.conservationModel(st) });
    for (const id of ['animals', 'food', 'medicine', 'enclosures', 'equipment', 'facilities', 'decorations', 'conservation']) expect(html).toContain(`data-arg="${id}"`);
    expect(html).not.toMatch(/data-arg="facilities"[^>]*disabled/);
    expect(html).toContain('Level 4');
    const eq = careShopSection(ctx, 'equipment', model.careShopModel(st, 3));
    expect(eq).toContain('Level 6');
  });

  test('the shop’s Equipment section picks its enclosure itself, so it works when opened from the shop', () => {
    const st = createWorld({ seed: 7 });
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const pens = st.placements.filter((p) => p.kind === 'enclosure');
    const m = model.careShopModel(st, pens[1].id);
    expect(m.enclosures.map((e) => e.id)).toEqual(pens.map((p) => p.id));
    const eq = careShopSection(ctx, 'equipment', m);
    // One chip per enclosure, the picked one pressed; every item buys into it.
    expect(eq.match(/data-act="equip-for"/g).length).toBe(pens.length);
    expect(eq).toContain(`data-act="equip-for" data-arg="${pens[1].id}" aria-pressed="true"`);
    expect(eq).toContain(`data-act="equip-for" data-arg="${pens[0].id}" aria-pressed="false"`);
    expect(m.equipment.find((e) => e.id === 'feeder')).toMatchObject({ ok: true });
    // Nothing picked: the chips still offer every enclosure, and the hint says to pick one.
    const none = careShopSection(ctx, 'equipment', model.careShopModel(st, null));
    expect(none.match(/data-act="equip-for"/g).length).toBe(pens.length);
    expect(none).toContain('Pick the enclosure it goes into.');
    // A zoo without enclosures says to build one.
    const bare = { ...st, placements: st.placements.filter((p) => p.kind !== 'enclosure') };
    expect(careShopSection(ctx, 'equipment', model.careShopModel(bare, null))).toContain('Build an enclosure first');
  });

  test('the price slider is a 0–4 range with a prediction for the step shown', () => {
    const st = createWorld({ seed: 7 });
    st.reputation = 50;
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const html = eco.pricesDialog(ctx, model.pricesModel(st), 0);
    expect(html).toContain('type="range"');
    expect(html).toContain('min="0" max="4"');
    expect(html).toContain('more visitors');
    expect(eco.pricesDialog(ctx, model.pricesModel(st), 4)).toContain('fewer visitors');
  });
});

describe('staff, visitors and buildings (milestone 8)', async () => {
  const model = await import('../src/ui/model.js');
  const eco = await import('../src/ui/economy.js');
  const staffUi = await import('../src/ui/staff.js');
  const { runHours } = await import('../src/core/zoo.js');
  const { addXp } = await import('../src/core/progression.js');
  const { alertsOf } = await import('../src/core/alerts.js');
  const { createAnimal } = await import('../src/core/animals.js');
  const careUi = await import('../src/ui/care.js');

  /** A zoo a while in: staff hired (one unpaid), a quarters with a night shift, pieces built, a crowd and an incident. */
  function busyZoo() {
    const session = createSession(createWorld({ seed: 7 }), { map });
    const st = session.state;
    session.skipTutorial();
    st.level = 20;
    st.coins = 500000;
    const pen = st.placements.find((p) => p.kind === 'enclosure' && !st.animals.some((a) => a.enclosure === p.id));
    for (let i = 0; i < 4; i++) createAnimal(st, { species: 'domestic-goat', sex: i ? 'female' : 'male', enclosure: pen.id, bornMinute: st.clock.minute - 3 * 84 * 1440 });
    for (const role of ['caretaker', 'janitor', 'guard', 'vet']) session.hire(session.hiringList().find((c) => c.role === role).id);
    st.staff[1].unpaid = 1;
    session.setZone(st.staff[0].id, [pen.id]);
    runHours(st, 24 * 3);
    st.animals[0].incident = { kind: 'glass', minute: st.clock.minute };
    return { session, st, pen };
  }

  function renderStaff(t, long = false, layout = 'desktop') {
    const { session, st } = busyZoo();
    const ctx = { t, long, layout, touch: false, data: { zoo: hudModel(st), alerts: [], goals: model.goalsModel(st) } };
    const out = [];
    for (const tab of staffUi.STAFF_TABS) out.push(staffUi.staffScreen(ctx, model.staffModel(st), tab));
    out.push(staffUi.zonesSheet(ctx, model.zonesModel(st, st.staff[0].id)));
    out.push(staffUi.zonesSheet(ctx, model.zonesModel(st, st.staff[1].id)));
    // Work areas (milestone 8b): none yet, then two with people in them.
    out.push(staffUi.areasSheet(ctx, model.areasModel(st)));
    const farm = session.createArea({ name: 'Farm', enclosures: [st.placements.find((p) => p.kind === 'enclosure').id] }).area;
    session.createArea({ name: 'Empty' });
    session.setArea(st.staff[2].id, farm.id);
    out.push(staffUi.areasSheet(ctx, model.areasModel(st, farm.id)));
    out.push(staffUi.areasSheet(ctx, model.areasModel(st, st.areas[1].id)));
    out.push(staffUi.zonesSheet(ctx, model.zonesModel(st, st.staff[2].id)));
    out.push(staffUi.staffScreen(ctx, model.staffModel(st), 'team'));
    for (const level of [1, 20, 50]) {
      st.level = level;
      for (const section of ['facilities', 'decorations']) out.push(shopScreen(ctx, shopModel(st, 'coast'), section, model.careShopModel(st, null), { market: model.marketModel(st), conservation: model.conservationModel(st), pieces: model.piecesModel(st, section) }));
    }
    for (const tab of ['visitors', 'staff']) out.push(eco.statsScreen(ctx, model.statsModel(st), tab));
    out.push(eco.statsScreen(ctx, model.statsModel(createWorld({ seed: 7 })), 'staff'));
    for (const tab of eco.PRICES_TABS) out.push(eco.pricesDialog(ctx, model.pricesModel(st), 2, { stands: { hotdog: 4 }, tickets: { playground: 0 } }, tab));
    for (const tab of ['stands', 'rides']) out.push(eco.pricesDialog(ctx, model.pricesModel(createWorld({ seed: 7 })), 2, {}, tab));
    for (const id of ['flowers', 'toilet', 'golden-ark']) {
      out.push(buildScreen(ctx, { mode: 'place', item: { kind: 'piece', id }, cost: { stars: 0, coins: 500 }, check: { ok: false, reason: 'owned' } }));
      out.push(buildScreen(ctx, { mode: 'select', place: { building: id }, canMove: true, canSell: true, details: false }));
    }
    out.push(buildScreen(ctx, { mode: 'select', place: { building: 'trophy-shelf' }, canMove: false, canSell: false }));
    out.push(buildScreen(ctx, { mode: 'select', place: { building: 'conservation-wall' }, canMove: false, canSell: false }));
    out.push(sellDialog(ctx, { place: { building: 'carousel' }, refund: 1500 }));
    // Alerts in words: unpaid staff, a workload hint, an incident.
    st.staff[0].quality = 1;
    st.staff[0].speed = 0.05;
    const al = alertsOf(st, st.clock.minute);
    expect(al.some((a) => a.id === 'unpaid')).toBe(true);
    for (const a of al) out.push(model.alertText(ctx, st, a));
    for (const kind of ['feeding', 'litter', 'glass']) out.push(model.alertText(ctx, st, { key: `alert.incident.${kind}`, params: { animal: st.animals[0].id } }));
    // Level-up cards with staff, facilities, decorations and landmarks.
    for (const level of [2, 3, 4, 9, 10, 45]) {
      const s2 = createWorld({ seed: 7 });
      s2.level = level - 1;
      const lu = addXp(s2, 1e6).find((e) => e.level === level);
      out.push(eco.levelUpDialog(ctx, lu));
    }
    // The animal the incident happened to says so in its details.
    const panel = careUi.animalScreen(ctx, model.animalModel(ctx, session, st.animals[0].id), 'overview');
    expect(panel).toContain('callout warn');
    out.push(panel);
    expect(session.workload().length).toBe(4);
    return out.join('');
  }

  test('every staff, visitor and building screen renders with every string in the table and no empty placeholders', () => {
    for (const long of [false, true]) {
      for (const layout of ['desktop', 'phone']) {
        const { t, missing } = strict(long);
        const html = renderStaff(t, long, layout);
        expect([...missing]).toEqual([]);
        expect(html).not.toMatch(/\{[a-z]+\}/i);
        expect(html).not.toContain('undefined');
        expect(html).not.toContain('NaN');
      }
    }
  }, 60000);

  test('every chore, the visitors’ mess included, has its prompt and its done toast', async () => {
    const { CHORES } = await import('../src/core/chores.js');
    for (const kind of Object.keys(CHORES)) {
      expect(STRINGS.en[`chore.${kind}`]).toBeDefined();
      expect(STRINGS.en[`chore.done.${kind}`]).toBeDefined();
    }
  });

  test('the staff sheet lists candidates with Hire, and the team with zone, shift and Let go; the unpaid are flagged', () => {
    const { st } = busyZoo();
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const hire = staffUi.staffScreen(ctx, model.staffModel(st), 'hire');
    expect(hire.match(/data-act="hire"/g).length).toBeGreaterThan(4);
    const team = staffUi.staffScreen(ctx, model.staffModel(st), 'team');
    expect(team.match(/data-act="zone"/g).length).toBe(4);
    expect(team.match(/data-act="shift"/g).length).toBe(4);
    expect(team.match(/data-act="fire"/g).length).toBe(4);
    expect(team).toContain('Unpaid last month');
    // No staff quarters: night shifts are refused, and the sheet says why.
    expect(team).toContain('staff quarters');
    const zones = staffUi.zonesSheet(ctx, model.zonesModel(st, st.staff[0].id));
    expect(zones).toContain('data-act="zone-toggle" data-arg="all"');
    expect(zones.match(/checked/g).length).toBe(1);
  });

  test('work areas: the sheet lists every area, edits the one picked, and the team and zone sheets show them', () => {
    const { session, st, pen } = busyZoo();
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    expect(staffUi.areasSheet(ctx, model.areasModel(st))).toContain('No work areas yet');
    const goats = session.createArea({ name: 'Goat <hill>', enclosures: [pen.id] }).area;
    const other = session.createArea({ name: 'Other' }).area;
    session.setArea(st.staff[0].id, goats.id);
    session.setArea(st.staff[1].id, goats.id);
    session.setArea(st.staff[3].id, other.id);
    const m = model.areasModel(st, goats.id);
    expect(m.areas.map((a) => [a.name, a.staff, a.enclosures])).toEqual([['Goat <hill>', 2, 1], ['Other', 1, 0]]);
    const html = staffUi.areasSheet(ctx, m);
    // The name is escaped; both areas are listed with their swatch; the edited one is pressed.
    expect(html).toContain('value="Goat &lt;hill&gt;"');
    expect(html).toContain(`data-act="area-pick" data-arg="${goats.id}" aria-pressed="true"`);
    expect(html).toContain(`data-act="area-pick" data-arg="${other.id}" aria-pressed="false"`);
    expect(html.match(/class="color-pick"/g).length).toBe(8);
    expect(html.match(/data-act="area-staff"/g).length).toBe(st.staff.length);
    expect(html.match(/data-act="area-staff" data-arg="\d+" checked/g).length).toBe(2);
    expect(html).toContain(`data-act="area-enclosure" data-arg="${pen.id}" checked`);
    expect(html).toContain('data-act="area-delete"');
    expect(html).toContain('data-act="area-new"');
    // Someone in another area says which.
    expect(html).toContain('<small>Other</small>');
    // An empty area says its people work in the whole zoo.
    expect(staffUi.areasSheet(ctx, model.areasModel(st, other.id))).toContain('work in the whole zoo');
    const team = staffUi.staffScreen(ctx, model.staffModel(st), 'team');
    expect(team).toContain('Goat &lt;hill&gt;');
    expect(team).toContain('class="swatch"');
    expect(team).toContain('data-act="areas"');
    const zones = staffUi.zonesSheet(ctx, model.zonesModel(st, st.staff[0].id));
    expect(zones).toContain(`data-act="zone-area" data-arg="${goats.id}" aria-pressed="true"`);
    // In an area: neither Whole zoo nor any enclosure of their own is switched on.
    expect(zones.match(/checked/g)).toBeNull();
    for (let i = 0; i < 8; i++) session.createArea({ name: `A${i}` });
    expect(staffUi.areasSheet(ctx, model.areasModel(st))).toMatch(/data-act="area-new"\s+disabled/);
  });

  test('the shop’s Facilities and Decorations start build mode; landmarks show Built once built; locked ones their level', () => {
    const { session, st } = busyZoo();
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const fac = staffUi.piecesSection(ctx, 'facilities', model.piecesModel(st, 'facilities'));
    expect(fac).toContain('data-act="build-piece" data-arg="toilet"');
    expect(fac).not.toContain('data-arg="storehouse"');
    st.level = 1;
    expect(staffUi.piecesSection(ctx, 'facilities', model.piecesModel(st, 'facilities')).includes('Level 19')).toBe(true);
    st.placements.push({ id: 999, kind: 'clock-tower', x: 10, z: 10, rot: 0 });
    const dec = staffUi.piecesSection(ctx, 'decorations', model.piecesModel(st, 'decorations'));
    expect(dec).toContain('data-arg="clock-tower" aria-disabled="true"');
    expect(dec).toContain('Built');
    expect(dec).toContain('Level 45');
    expect(session.workload().find((w) => w.role === 'vet').staff).toBe(1);
  });

  test('the statistics page shows each role’s workload against capacity and the visitors’ needs', () => {
    const { st } = busyZoo();
    const { t } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    const staff = eco.statsScreen(ctx, model.statsModel(st), 'staff');
    expect(staff).toContain('Workload');
    const visitors = eco.statsScreen(ctx, model.statsModel(st), 'visitors');
    for (const need of ['Food', 'Drinks', 'Toilets']) expect(visitors).toContain(need);
    // A hotdog stand, a drinks stand and a carousel (the model only counts what's built).
    for (const [i, kind] of ['hotdog', 'drinks', 'carousel'].entries()) st.placements.push({ id: 900 + i, kind, x: 30 + i * 4, z: 30, rot: 0 });
    const m = model.pricesModel(st);
    expect(m.stands.map((r) => r.kind)).toEqual(['drinks', 'hotdog']);
    expect(m.tickets.map((r) => r.kind)).toEqual(['carousel']);
    const stands = eco.pricesDialog(ctx, m, 2, { stands: { hotdog: 0 } }, 'stands');
    // One slider per stand type built, each with its prediction.
    for (const r of m.stands) expect(stands).toContain(`id="stand-${r.kind}"`);
    expect(stands).toContain('buy a day');
    expect(stands).toContain('% more');
    const rides = eco.pricesDialog(ctx, m, 2, {}, 'rides');
    expect(rides).toContain('id="ticket-carousel"');
    expect(rides).toContain('ride a day');
  });
});

describe('events (milestone 9)', async () => {
  const model = await import('../src/ui/model.js');
  const eco = await import('../src/ui/economy.js');
  const staffUi = await import('../src/ui/staff.js');
  const careUi = await import('../src/ui/care.js');
  const { createAnimal } = await import('../src/core/animals.js');
  const { inspect, inspectionGrades } = await import('../src/core/inspection.js');
  const { alertsOf } = await import('../src/core/alerts.js');

  /** A zoo past the tutorial with goats and lions, coins to spend. */
  function zoo() {
    const session = createSession(createWorld({ seed: 7 }), { map });
    const st = session.state;
    session.skipTutorial();
    st.level = 20;
    st.coins = 500000;
    const pen = st.placements.find((p) => p.kind === 'enclosure' && !st.animals.some((a) => a.enclosure === p.id));
    for (let i = 0; i < 2; i++) createAnimal(st, { species: i ? 'domestic-goat' : 'lion', sex: 'female', enclosure: pen.id, bornMinute: st.clock.minute - 3 * 84 * 1440 });
    return { session, st, pen, lion: st.animals.find((a) => a.species === 'lion'), goat: st.animals.find((a) => a.species === 'domestic-goat') };
  }

  test('an animal on the loose: its details say so, how to catch it, and offer the vet with a tranquilliser', () => {
    for (const long of [false, true]) {
      const { session, lion, goat } = zoo();
      const { t, missing } = strict(long);
      const ctx = { t, long, layout: 'desktop', touch: false, data: null };
      session.letOut(goat.id);
      session.letOut(lion.id);
      const g = careUi.animalScreen(ctx, model.animalModel(ctx, session, goat.id), 'overview');
      expect(g).toContain('data-escape');
      expect(g).not.toContain('call-tranq');
      const l = careUi.animalScreen(ctx, model.animalModel(ctx, session, lion.id), 'overview');
      expect(l).toContain('data-act="call-tranq"');
      session.callTranquilliser(lion.id);
      expect(careUi.animalScreen(ctx, model.animalModel(ctx, session, lion.id), 'overview')).not.toContain('data-act="call-tranq"');
      // The alerts name both, critical, with the escape icon.
      const rows = careUi.alertsScreen(ctx, model.alertRows(ctx, session));
      expect(rows).toContain('critical');
      // The visitors' statistics say what the escape costs.
      expect(eco.statsScreen(ctx, model.statsModel(session.state), 'visitors')).toContain(long ? '' : 'frightens visitors');
      expect([...missing]).toEqual([]);
    }
  });

  test('a visitor incident shows in the alerts and in the animal’s details with its cause', () => {
    const { session, goat } = zoo();
    const { t, missing } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    for (const kind of ['feeding', 'litter', 'glass']) {
      goat.incident = { kind, minute: session.state.clock.minute };
      session.refreshAlerts();
      const rows = model.alertRows(ctx, session);
      expect(rows.some((r) => r.id === `incident:${goat.id}`)).toBe(true);
      const panel = careUi.animalScreen(ctx, model.animalModel(ctx, session, goat.id), 'overview');
      expect(panel).toContain(t(`animal.incident.${kind}`));
      expect(panel).toContain(t('animal.incidentHint'));
    }
    expect([...missing]).toEqual([]);
  });

  test('the inspector’s report: the letter, the three grades, what cost safety, and the reward or the fine', () => {
    for (const long of [false, true]) {
      const { st, pen } = zoo();
      const { t, missing } = strict(long);
      const ctx = { t, long, layout: 'desktop', touch: false, data: null };
      for (const a of st.animals) Object.assign(a.stats, { happiness: 100, health: 100 });
      const good = inspect(st, st.clock.minute)[0];
      const html = eco.inspectionDialog(ctx, good);
      expect(html).toContain(`<span>${good.grade}</span>`);
      expect(html).toContain('data-act="inspection-ok"');
      pen.care.broken = true;
      for (const a of st.animals) Object.assign(a.stats, { happiness: 5, health: 5 });
      for (const p of st.placements.filter((q) => q.kind === 'enclosure')) p.care.cleanliness = 0;
      st.progress.year.escapes = 2;
      st.progress.year.incidents = 3;
      const bad = inspect(st, st.clock.minute)[0];
      expect(bad.fine).toBeGreaterThan(0);
      const out = eco.inspectionDialog(ctx, bad);
      expect(out).toContain('class="callout bad"');
      if (!long) for (const s of ['broken fence', 'escapes this year', 'visitor incidents', 'Dangerous animals and no guards']) expect(out).toContain(s);
      expect(inspectionGrades(st).safetyNotes.length).toBe(4);
      expect([...missing]).toEqual([]);
    }
  });

  test('the HUD shows the day’s weather and temperature; the shop sells holiday decorations only during the holiday', () => {
    const { session, st } = zoo();
    const { t, missing } = strict();
    const ctx = { t, long: false, layout: 'desktop', touch: false, data: null };
    session.forceWeather('snow');
    const m = hudModel(st);
    expect(m.weather).toBe('snow');
    expect(m.temperature).toBe(Math.round(session.temperature()));
    expect(renderHud({ ...ctx, data: { zoo: m, alerts: [], goals: { active: [] } } }, {})).toContain('title="Snow"');
    session.forceWeather('sun');
    st.clock.minute = Math.floor(st.clock.minute / 1440) * 1440 + 23 * 60;
    expect(hudModel(st).weather).toBe('moon');
    const none = staffUi.piecesSection(ctx, 'decorations', model.piecesModel(st, 'decorations', null));
    expect(none).not.toContain('Pumpkin pile');
    for (const [h, name] of [['halloween', 'Pumpkin pile'], ['christmas', 'Snowman']]) {
      const html = staffUi.piecesSection(ctx, 'decorations', model.piecesModel(st, 'decorations', h));
      expect(html).toContain(name);
      expect(html).toContain('class="item seasonal');
    }
    // During a holiday the session lets one be built; after it, not.
    session.setHoliday('halloween');
    expect(session.holiday).toBe('halloween');
    session.setHoliday('easter');
    expect(session.holiday).toBeNull();
    expect(alertsOf(st, st.clock.minute).every((a) => a.kind)).toBe(true);
    expect([...missing]).toEqual([]);
  });
});

describe('drawing a big zoo (milestone 10)', async () => {
  const model = await import('../src/ui/model.js');
  const careUi = await import('../src/ui/care.js');
  const { createAnimal } = await import('../src/core/animals.js');

  test('the overview shows a badge per enclosure with animals: species, count and warnings; tapping one lists its animals', () => {
    for (const long of [false, true]) {
      const session = createSession(createWorld({ seed: 7 }), { map });
      const st = session.state;
      session.skipTutorial();
      const pen = st.placements.find((p) => p.kind === 'enclosure' && !st.animals.some((a) => a.enclosure === p.id));
      for (let i = 0; i < 3; i++) createAnimal(st, { species: 'domestic-goat', sex: i ? 'female' : 'male', enclosure: pen.id, bornMinute: st.clock.minute - 3 * 84 * 1440 });
      createAnimal(st, { species: 'domestic-sheep', sex: 'female', enclosure: pen.id, bornMinute: st.clock.minute - 3 * 84 * 1440 });
      st.animals.find((a) => a.enclosure === pen.id).stats.food = 3;
      session.refreshAlerts();
      const { t, missing } = strict(long);
      const ctx = { t, long, layout: 'desktop', touch: false, data: null };
      const badges = model.badgesModel(st, st.clock.minute, session.alerts);
      expect(badges.map((b) => b.id).sort()).toEqual(st.placements.filter((p) => p.kind === 'enclosure' && st.animals.some((a) => a.enclosure === p.id)).map((p) => p.id).sort());
      const b = badges.find((x) => x.id === pen.id);
      expect(b).toMatchObject({ species: 'domestic-goat', count: 4 });
      expect(b.warnings.some((w) => w.kind === 'hunger' && w.level === 'critical')).toBe(true);
      expect(b.warnings.length).toBeLessThanOrEqual(3);
      const html = careUi.overviewBadges(ctx, badges, pen.id);
      expect(html).toContain(`data-anchor="enclosure:${pen.id}"`);
      expect(html).toContain('data-act="badge"');
      const list = model.badgeListModel(ctx, st, pen.id, st.clock.minute, session.alerts);
      expect(list.animals).toHaveLength(4);
      expect(list.mixed).toBe(true);
      const pop = careUi.badgePopover(ctx, list);
      expect((pop.match(/data-act="open-animal"/g) ?? []).length).toBe(4);
      expect(pop).toContain('data-act="go-enclosure"');
      expect(pop).toContain('data-act="open-enclosure"');
      // One species: "3 × Domestic goat".
      const sheepPen = badges.find((x) => x.id !== pen.id);
      const one = model.badgeListModel(ctx, st, sheepPen.id, st.clock.minute, session.alerts);
      expect(careUi.badgePopover(ctx, one)).toContain(long ? '×' : '1 × Domestic sheep');
      expect([...missing]).toEqual([]);
    }
  });
});

describe('input for every player (milestone 12 review)', () => {
  test('the chore prompt is a button that does the chore, with the E hint on desktop and the icon on touch', async () => {
    const care = await import('../src/ui/care.js');
    const { t } = strict();
    const desk = care.chorePrompt({ t, long: false, layout: 'desktop', touch: false }, { ok: true, label: 'Fill the feeder', reason: '', icon: 'food' });
    expect(desk).toMatch(/^<button type="button" class="key-prompt [^"]*" data-act="action"/);
    expect(desk).toContain('<kbd');
    expect(desk).toContain('Fill the feeder');
    const touch = care.chorePrompt({ t, long: false, layout: 'phone', touch: true }, { ok: false, label: 'Pet <Daisy>', reason: 'Too far', icon: 'hand' });
    expect(touch).toContain('class="key-prompt off"');
    expect(touch).not.toContain('<kbd');
    expect(touch).toContain('Pet &lt;Daisy&gt; · Too far');
  });

  test('the dock has a "Go to" button (T) for quick-travel, in both languages', () => {
    for (const lang of ['en', 'cs']) {
      const { t, missing } = strict(false, lang);
      const html = renderHud({ t, long: false, layout: 'desktop', touch: false, data: { zoo: hudModel(createWorld({ seed: 7 })), alerts: [], goals: { active: [] } } }, { active: 'travel' });
      expect(html).toMatch(/class="dock-btn" data-go="travel" aria-pressed="true" aria-label="[^"]+"/);
      expect(html).toMatch(/data-go="travel"[^]*?<kbd[^>]*>T<\/kbd>/i);
      expect([...missing]).toEqual([]);
    }
  });

  test('a focused control is found again after a render by its id, action and argument, link or input key', async () => {
    const { focusSelector } = await import('../src/ui/focus.js');
    expect(focusSelector({ tagName: 'INPUT', id: 'fee-step', dataset: {} })).toBe('[id="fee-step"]');
    expect(focusSelector({ tagName: 'BUTTON', dataset: { act: 'species', arg: 'lion' } })).toBe('button[data-act="species"][data-arg="lion"]');
    expect(focusSelector({ tagName: 'BUTTON', dataset: { act: 'place' } })).toBe('button[data-act="place"]:not([data-arg])');
    expect(focusSelector({ tagName: 'BUTTON', dataset: { go: 'shop' } })).toBe('button[data-go="shop"]');
    expect(focusSelector({ tagName: 'INPUT', dataset: { input: 'zp-search' } })).toBe('[data-input="zp-search"]');
    expect(focusSelector({ tagName: 'BUTTON', dataset: { act: 'go-alert', arg: 'a"b\\c' } })).toBe('button[data-act="go-alert"][data-arg="a\\"b\\\\c"]');
    expect(focusSelector({ tagName: 'DIV', dataset: {} })).toBeNull();
    expect(focusSelector(null)).toBeNull();
  });

  test('Tab wraps round inside a dialog and comes back into it from outside', async () => {
    const { tabStep } = await import('../src/ui/focus.js');
    expect(tabStep(3, 0, false)).toBe(1);
    expect(tabStep(3, 2, false)).toBe(0);
    expect(tabStep(3, 0, true)).toBe(2);
    expect(tabStep(3, -1, false)).toBe(0);
    expect(tabStep(3, -1, true)).toBe(2);
    expect(tabStep(0, -1, false)).toBe(-1);
  });
});

describe('icons the game asks for (milestone 12)', () => {
  test('every chore’s icon exists (brushing used to throw on its toast)', async () => {
    const { CHORES } = await import('../src/core/chores.js');
    const { ICON_NAMES } = await import('../src/ui/icons.js');
    for (const [kind, c] of Object.entries(CHORES)) expect([kind, ICON_NAMES.includes(c.icon)]).toEqual([kind, true]);
  });
});
