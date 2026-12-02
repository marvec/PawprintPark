// The game's view of milestone 8 (no WebGL needed): facilities, decorations and landmarks from the state, the trophy
// shelf and the conservation wall, the walking sample of visitors with their emotions, the staff on shift, litter,
// build mode's piece ghosts, and freeing all of it.

import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { createAnimal } from '../src/core/animals.js';
import { generateMap } from '../src/core/map.js';
import { createSession } from '../src/core/session.js';
import { createWorld } from '../src/core/state.js';
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from '../src/core/time.js';
import { QUALITY } from '../src/data/quality.js';
import { isHouse } from '../src/core/enclosure.js';
import { footprintRect } from '../src/core/paths.js';
import { createSurface, groundY, SURFACE_LIFT, TILE } from '../src/scene/world/index.js';
import { statuesReady } from '../src/scene/world/statues.js';
import { shelfAwards, wallProjects } from '../src/scene/world/zoo-pieces.js';

const map = generateMap(7);

/** A zoo with a few pieces, goats, staff on shift and visitors in the park, at midday. */
function setup() {
  const state = createWorld({ seed: 7 });
  state.flags.tutorial = 'done';
  state.level = 50;
  state.coins = 1_000_000;
  const session = createSession(state, { map });
  // Midday, when the zoo is open and the day shift works.
  const day = Math.ceil(state.clock.minute / MINUTES_PER_DAY);
  state.clock.minute = day * MINUTES_PER_DAY + 12 * 60;
  const pen = state.placements.filter((p) => p.kind === 'enclosure')[1];
  for (let i = 0; i < 3; i++) createAnimal(state, { species: 'domestic-goat', sex: i ? 'female' : 'male', enclosure: pen.id, bornMinute: state.clock.minute - 3 * DAYS_PER_YEAR * MINUTES_PER_DAY });
  const placed = {};
  // A holiday decoration too, bought during Halloween (milestone 9); it stays after the holiday.
  session.setHoliday('halloween');
  for (const id of ['bench', 'hotdog', 'flowers', 'giraffe-statue', 'pumpkins']) {
    for (let z = map.start.z0; z < map.start.z1 && !placed[id]; z += 1) {
      for (let x = map.start.x0; x < map.start.x1 && !placed[id]; x += 1) {
        for (const rot of [0, 1, 2, 3]) {
          const r = session.place({ kind: 'piece', id }, { x, z, rot });
          if (r.ok) {
            placed[id] = r.placement;
            break;
          }
        }
      }
    }
  }
  session.setHoliday(null);
  for (const role of ['caretaker', 'guard']) session.hire(session.hiringList().find((c) => c.role === role).id);
  state.staff[0].task = { enclosure: pen.id, kind: 'feed', minute: state.clock.minute };
  state.crowd.inPark = 30;
  state.crowd.litter = 25;
  return { state, session, placed, pen };
}

const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
const rig = { target: new THREE.Vector3(240, 0, 460), dist: 30 };
camera.position.set(260, 30, 480);
camera.lookAt(rig.target);
camera.updateMatrixWorld();

describe('the view of staff, visitors and pieces (milestone 8)', async () => {
  const { createWorldView } = await import('../src/game/view.js');

  test('every piece placed is drawn where it stands; the shelf and the wall follow awards and projects', async () => {
    const { session, placed, state } = setup();
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    view.update(camera, rig, 0, { walking: false, dt: 0.016 });
    for (const p of Object.values(placed)) {
      expect(view.pieces.pieceOf(p.id)).not.toBeNull();
      const c = view.pieceCentre(p.id);
      expect(Math.hypot(c.x - view.pieces.pieceOf(p.id).position.x, c.z - view.pieces.pieceOf(p.id).position.z)).toBeLessThan(1e-6);
      expect(view.anchorAt(`piece:${p.id}`)).not.toBeNull();
    }
    const shelf = state.placements.find((p) => p.kind === 'trophy-shelf');
    const wall = state.placements.find((p) => p.kind === 'conservation-wall');
    // Gate pieces, plus the five placed here (the holiday decoration too, after its holiday).
    expect(view.pieces.count).toBe(7);
    const before = view.pieces.pieceOf(shelf.id);
    for (let y = 0; y < 14; y++) state.progress.awards.push({ year: y + 1, id: 'welfare', grade: y % 3 });
    state.progress.projects['coral-reef'] = 2;
    view.update(camera, rig, 0.1, { walking: false, dt: 0.016 });
    expect(view.pieces.pieceOf(shelf.id)).not.toBe(before);
    expect(shelfAwards(state)).toHaveLength(12);
    expect(shelfAwards(state)[0].grade).toBe(2 % 3);
    expect(wallProjects(state)).toEqual(['coral-reef']);
    expect(view.pieces.pieceOf(wall.id)).not.toBeNull();
    // The statues arrive once their simplifier has loaded.
    await statuesReady;
    await Promise.resolve();
    view.update(camera, rig, 0.2, { walking: false, dt: 0.016 });
    let statue = false;
    view.pieces.pieceOf(placed['giraffe-statue'].id).traverse((o) => (statue ||= !!o.userData.statue));
    expect(statue).toBe(true);
    // Selling a piece takes it away.
    session.sell(placed.flowers.id);
    view.update(camera, rig, 0.3, { walking: false, dt: 0.016 });
    expect(view.pieces.pieceOf(placed.flowers.id)).toBeNull();
    view.dispose();
  }, 30000);

  test('visitors walk the paths as the crowd says, up to the tier’s cap, with emotions; none after closing', () => {
    const { session, state } = setup();
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    view.update(camera, rig, 0, { walking: false, dt: 0.016 });
    expect(view.crowdCount()).toBe(30);
    const before = view.visitorList().map((v) => `${v.x},${v.z}`);
    for (let i = 0; i < 20; i++) view.update(camera, rig, i * 0.1, { walking: false, dt: 0.1 });
    const after = view.visitorList();
    expect(after.filter((v, i) => `${v.x},${v.z}` !== before[i]).length).toBeGreaterThan(5);
    // On the paths (or a bench or a fence beside one).
    const path = session.network.path;
    const near = (v) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => path[(Math.floor(v.z / 2) + dz) * map.size + Math.floor(v.x / 2) + dx]));
    expect(after.every(near)).toBe(true);
    expect(after.some((v) => v.emotion)).toBe(true);
    // The moods a zoo opens with don't pop up: no icons until a mood changes or the mouse points at someone.
    expect(view.iconCount()).toBe(0);
    state.crowd.inPark = 10_000;
    view.update(camera, rig, 3, { walking: false, dt: 0.016 });
    expect(view.crowdCount()).toBe(QUALITY.low.visitorCap);
    state.crowd.inPark = 0;
    view.update(camera, rig, 3.1, { walking: false, dt: 0.016 });
    expect(view.crowdCount()).toBe(0);
    expect(view.iconCount()).toBe(0);
    view.dispose();
  }, 30000);

  test('emotion icons pop up when a mood changes, a few at a time, and show under the mouse', () => {
    const { session, state } = setup();
    state.crowd.inPark = 40;
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    for (let i = 0; i < 5; i++) view.update(camera, rig, i * 0.1, { walking: false, dt: 0.1 });
    expect(view.iconCount()).toBe(0);
    // The mouse over a visitor with a mood: the moods within a few metres show, nobody else's.
    const someone = view.visitorList().find((v) => v.emotion);
    view.update(camera, rig, 0.6, { walking: false, dt: 0.016, pointer: { x: someone.x, z: someone.z } });
    const hovered = view.visitorList();
    expect(view.iconCount()).toBeGreaterThan(0);
    for (const v of hovered.filter((v) => v.icon)) expect(Math.hypot(v.x - someone.x, v.z - someone.z)).toBeLessThan(4.2);
    view.update(camera, rig, 0.7, { walking: false, dt: 0.016 });
    expect(view.iconCount()).toBe(0);
    // A day of moods changing: icons come and go, never more than the cap (12% of the visitors, at least 6).
    let most = 0;
    let seen = 0;
    for (let i = 0; i < 600; i++) {
      if (i % 10 === 0) state.clock.minute += 10;
      view.update(camera, rig, 1 + i * 0.1, { walking: false, dt: 0.1 });
      most = Math.max(most, view.iconCount());
      seen += view.iconCount();
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(6);
    expect(seen / 600).toBeLessThan(6);
    // Each pops up for a few seconds, then goes.
    for (let i = 0; i < 50; i++) view.update(camera, rig, 70 + i * 0.1, { walking: false, dt: 0.1 });
    expect(view.iconCount()).toBe(0);
    // Photo mode hides them all.
    view.update(camera, rig, 76, { walking: false, dt: 0.016, photo: true, pointer: { x: someone.x, z: someone.z } });
    expect(view.iconCount()).toBe(0);
    view.dispose();
  }, 30000);

  test('visitors keep out of each other: their own side of the path, round anyone in the way', () => {
    const { session, state } = setup();
    // Crowded: the starting zoo's few paths with the Low tier's whole sample.
    state.crowd.inPark = 40;
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    let overlaps = 0;
    let frames = 0;
    for (let i = 0; i < 400; i++) {
      view.update(camera, rig, i * 0.05, { walking: false, dt: 0.05 });
      if (i < 40) continue;
      const list = view.visitorList().filter((v) => v.pose !== 'sit');
      for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) if (Math.hypot(list[a].x - list[b].x, list[a].z - list[b].z) < 0.25) overlaps++;
      frames++;
    }
    // Walking into one another was about ten pairs a frame here; now it's rare (in a jam they shuffle through).
    expect(overlaps / frames).toBeLessThan(0.5);
    view.dispose();
  }, 30000);

  test('animals stand on their enclosure’s ground, which lies a little above the terrain', () => {
    const { session, pen } = setup();
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    const r = footprintRect(pen);
    const target = new THREE.Vector3(((r.x0 + r.x1) / 2) * TILE, 0, ((r.z0 + r.z1) / 2) * TILE);
    const near = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
    near.position.set(target.x, 25, target.z + 25);
    near.lookAt(target);
    near.updateMatrixWorld();
    for (let i = 0; i < 3; i++) view.update(near, { target, dist: 30 }, i * 0.1, { walking: false, dt: 0.1 });
    const goats = view.animals.filter((a) => a.species === 'domestic-goat');
    expect(goats.length).toBe(3);
    for (const a of goats) expect(a.group.position.y).toBeCloseTo(groundY(map, a.group.position.x, a.group.position.z) + SURFACE_LIFT.floor, 5);
    view.dispose();
  }, 30000);

  test('the surface feet stand on: paths and enclosure ground are lifted, houses keep their own floors', () => {
    const { session, state, pen } = setup();
    const surface = createSurface(map, (p) => p.kind === 'enclosure' && !isHouse(p));
    surface.set(state.placements, session.network.path);
    const r = footprintRect(pen);
    const ix = (r.x0 + 1.5) * TILE;
    const iz = (r.z0 + 1.5) * TILE;
    expect(surface.y(ix, iz) - groundY(map, ix, iz)).toBeCloseTo(SURFACE_LIFT.floor, 6);
    const path = session.network.path;
    const t = path.findIndex((v) => v === 1);
    const px = ((t % map.size) + 0.5) * TILE;
    const pz = (Math.floor(t / map.size) + 0.5) * TILE;
    expect(surface.y(px, pz) - groundY(map, px, pz)).toBeCloseTo(SURFACE_LIFT.path, 6);
    // Bare grass, and a house (its animals have their own spots).
    expect(surface.y(5, 5) - groundY(map, 5, 5)).toBe(0);
    const house = { kind: 'enclosure', biome: 'reptile-house', x: r.x0, z: r.z0, rot: pen.rot, size: pen.size };
    surface.set([house], null);
    expect(surface.y(ix, iz) - groundY(map, ix, iz)).toBe(0);
  });

  test('far enclosures and, zoomed out, the crowd cast no shadows; near ones do (milestone 12)', () => {
    const { session, state } = setup();
    state.crowd.inPark = 30;
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'high', sign: () => null });
    const casting = (o) => { let n = 0; o.traverse((m) => m.isMesh && m.castShadow && n++); return n; };
    const pens = () => scene.children.flatMap((c) => c.getObjectsByProperty('name', 'enclosure:farmyard'));
    const near = { target: rig.target.clone(), dist: 30 };
    view.update(camera, near, 0, { walking: false, dt: 0.016 });
    const nearPens = pens().map(casting);
    expect(nearPens.some((n) => n > 0)).toBe(true);
    const crowd = scene.children.find((c) => c.name === 'people' || c.children.some((k) => k.name === 'visitors')) ?? null;
    // Far away from every enclosure, with the camera zoomed out past the crowd's distance.
    const far = { target: new THREE.Vector3(30, 0, 30), dist: 200 };
    view.update(camera, far, 0.1, { walking: false, dt: 0.016 });
    expect(pens().map(casting).every((n) => n === 0)).toBe(true);
    if (crowd) expect(casting(crowd)).toBe(0);
    view.update(camera, near, 0.2, { walking: false, dt: 0.016 });
    expect(pens().map(casting)).toEqual(nearPens);
    view.dispose();
  });

  test('staff on shift walk to their task and work there; off shift they’re gone', () => {
    const { session, state, pen } = setup();
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    // Staff off screen aren't drawn (PRD §17.1): this camera looks down on the start area from higher up.
    const wide = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
    wide.position.set(250, 110, 540);
    wide.lookAt(250, 0, 455);
    wide.updateMatrixWorld();
    const wideRig = { target: new THREE.Vector3(250, 0, 455), dist: 100 };
    view.update(wide, wideRig, 0, { walking: false, dt: 0.016 });
    expect(view.staffFigures().map((f) => f.role).sort()).toEqual(['caretaker', 'guard']);
    for (let i = 0; i < 400; i++) view.update(wide, wideRig, i * 0.1, { walking: false, dt: 0.1 });
    const caretaker = view.staffFigures().find((f) => f.role === 'caretaker');
    expect(caretaker.pose).toBe('work');
    const r = { x0: pen.x * 2, z0: pen.z * 2, x1: (pen.x + 6) * 2, z1: (pen.z + 6) * 2 };
    expect(caretaker.x > r.x0 - 3 && caretaker.x < r.x1 + 3 && caretaker.z > r.z0 - 3 && caretaker.z < r.z1 + 3).toBe(true);
    // Night: the day shift goes home.
    state.clock.minute += 11 * 60;
    view.update(wide, wideRig, 50, { walking: false, dt: 0.016 });
    expect(view.staffFigures()).toEqual([]);
    view.dispose();
  }, 30000);

  test('litter on the paths follows the crowd’s; piece ghosts come and go; dispose frees it all', () => {
    const { session, state } = setup();
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'low', sign: () => null });
    view.update(camera, rig, 0, { walking: false, dt: 0.016 });
    expect(view.litterCount()).toBe(25);
    state.crowd.litter = 0;
    view.update(camera, rig, 0.1, { walking: false, dt: 0.016 });
    expect(view.litterCount()).toBe(0);
    state.crowd.litter = 400;
    view.update(camera, rig, 0.2, { walking: false, dt: 0.016 });
    expect(view.litterCount()).toBeLessThanOrEqual(90);

    const live = new Set();
    const track = () =>
      scene.traverse((o) => {
        for (const r of [o.geometry, ...[o.material].flat()]) {
          if (!r || live.has(r) || o.userData.statue) continue;
          live.add(r);
          r.addEventListener('dispose', () => live.delete(r));
        }
      });
    // The ghost of a piece is the piece itself; moving it keeps the model, and changing kind frees the old one.
    view.setGhost({ id: -1, kind: 'restaurant', x: 110, z: 200, rot: 0 }, true);
    const ghost = scene.getObjectByName('ghost-piece');
    expect(ghost).toBeDefined();
    view.setGhost({ id: -1, kind: 'restaurant', x: 112, z: 200, rot: 1 }, false);
    expect(scene.getObjectByName('ghost-piece')).toBe(ghost);
    track();
    view.setGhost({ id: -1, kind: 'bench', x: 112, z: 200, rot: 1 }, true);
    track();
    view.setGhost(null);
    expect(scene.getObjectByName('ghost-piece')).toBeUndefined();
    track();
    const animalParts = new Set();
    for (const a of view.animals) a.group.traverse((o) => [o.geometry, o.material].forEach((r) => r && animalParts.add(r)));
    view.dispose();
    expect([...live].filter((r) => !animalParts.has(r))).toEqual([]);
  }, 30000);
});

describe('drawing a big zoo (milestone 10, PRD §17.1)', async () => {
  const { createWorldView } = await import('../src/game/view.js');
  const { SHADOW_LAYER } = await import('../src/scene/animals/index.js');

  /** Sixty goats in the second starting pen, and a camera close over it. */
  function crowded() {
    const { session, state, pen } = setup();
    for (let i = 0; i < 60; i++) createAnimal(state, { species: 'domestic-goat', sex: i % 2 ? 'female' : 'male', enclosure: pen.id, bornMinute: state.clock.minute - 2 * DAYS_PER_YEAR * MINUTES_PER_DAY });
    session.touch();
    const cx = (pen.x + 3) * 2;
    const cz = (pen.z + 3) * 2;
    const near = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
    near.position.set(cx, 24, cz + 26);
    near.lookAt(cx, 0, cz);
    near.updateMatrixWorld();
    return { session, state, pen, near, rig: { target: new THREE.Vector3(cx, 0, cz), dist: 35 } };
  }
  const run = (view, cam, rig, frames = 40, sel = null) => {
    for (let i = 0; i < frames; i++) view.update(cam, rig, i * 0.05, { walking: false, dt: 0.05, selectedAnimal: sel });
  };

  test('full models up to the tier’s budget, the rest stand-ins; each model fades in; the shadow comes from the low mesh', async () => {
    await statuesReady;
    const { session, near, rig } = crowded();
    const scene = new THREE.Scene();
    const view = createWorldView(scene, session, { quality: 'medium', sign: () => null });
    run(view, near, rig);
    const d = view.drawn();
    expect(d.overview).toBe(false);
    // Every animal on screen gets a model: there are fewer than Medium's budget.
    const onScreen = [...d.choices.values()].filter((c) => c.mode !== 'none').length;
    expect(onScreen).toBeGreaterThan(55);
    expect(d.full).toBe(onScreen);
    expect(view.animals).toHaveLength(d.full);
    // Medium never draws the high mesh; the coarse shadow mesh lives on the shadow camera's layer only.
    for (const a of view.animals) {
      expect(a.res).not.toBe('high');
      expect(a.fade).toBe(1);
      expect(a.rig.shadow.layers.mask).toBe(1 << SHADOW_LAYER);
      expect(a.rig.mesh.castShadow).toBe(false);
      expect(a.rig.shadow.geometry.index.count).toBeLessThan(a.rig.mesh.geometry.index.count + 1);
    }
    // Low: a smaller budget.
    const low = createWorldView(new THREE.Scene(), session, { quality: 'low', sign: () => null });
    run(low, near, rig);
    expect(low.drawn().full).toBe(QUALITY.low.animalBudget);
    expect(low.drawn().standin).toBeGreaterThan(0);
    expect(low.drawn().standinsDrawn).toBe(low.drawn().standin);
    for (const a of low.animals) expect(a.res).toBe('low');
    low.dispose();
    view.dispose();
  }, 60000);

  test('zoomed out to the overview no animal is drawn; zooming back in fades them in again; sounds only from drawn ones', async () => {
    await statuesReady;
    const { session, state, near, rig } = crowded();
    const view = createWorldView(new THREE.Scene(), session, { quality: 'low', sign: () => null });
    run(view, near, rig);
    const before = view.audibleAnimals();
    expect(before.length).toBe(view.drawn().full);
    // A goat that was only a stand-in.
    const sheep = [...view.drawn().choices].find(([, c]) => c.mode === 'standin')[0];
    // The overview: everything fades out, then the models go.
    const far = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
    far.position.set(rig.target.x, 260, rig.target.z + 160);
    far.lookAt(rig.target);
    far.updateMatrixWorld();
    view.update(far, { target: rig.target, dist: 300 }, 0, { walking: false, dt: 0.05 });
    expect(view.drawn().overview).toBe(true);
    // Fading out, not gone at once.
    expect(view.animals.length).toBeGreaterThan(0);
    expect(view.animals.every((a) => a.fade < 1)).toBe(true);
    run(view, far, { target: rig.target, dist: 300 }, 30);
    expect(view.animals).toHaveLength(0);
    expect(view.audibleAnimals()).toEqual([]);
    expect(view.drawn().standinsDrawn).toBe(0);
    // Back in, the selected animal first.
    view.update(near, rig, 0, { walking: false, dt: 0.05, selectedAnimal: sheep });
    expect(view.animals.find((a) => a.id === sheep)).toBeDefined();
    expect(view.animals.every((a) => a.fade < 1)).toBe(true);
    view.dispose();
  }, 60000);
});
