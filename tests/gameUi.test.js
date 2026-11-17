// The game's UI (milestones 4 and 5): the HUD shell, the screens and the care screens render from the world state
// with every string in the table, in English and long text; the view models; the light following the clock; the
// world view's GPU memory being freed when it is rebuilt.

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
  shopScreen, slotsScreen, starsScreen,
} from '../src/ui/screens.js';

const map = generateMap(7);

/** A `t` that fails on keys missing from the English table. */
function strict(long = false) {
  const base = createStrings('en', undefined, { long });
  const missing = new Set();
  const t = (key, params) => {
    if (!(key in STRINGS.en) && !key.startsWith('species.')) missing.add(key);
    return base.t(key, params);
  };
  return { t, missing };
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
    starsScreen(ctx, { packs: [25, 100, 500] }),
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
    controlsScreen(ctx),
    cameraButtons(ctx, { overview: true }),
    overviewHint(ctx),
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
});
