// The game's 3D view of a session: the world scene (approved in milestone 2) built from the world state, the
// atmosphere following the clock, the keeper, the animals, the facilities, decorations, landmarks, trophy shelf and
// conservation wall, the visitors and staff (milestone 8), and build mode's overlays (the ghost, the selection, the
// land for sale). Rebuilds what changed when the session's world changes, and frees the GPU memory of what it drops.

import * as THREE from 'three';
import { lifeStage } from '../core/animals.js';
import { activityOf, hangoutOf } from '../core/behaviour.js';
import { equipmentAt } from '../core/chores.js';
import { areaOf, equipmentLayout, frameOf, groundOf, headOf, isHouse, kitOf, openSides, partsOf, pilesIn, poolOf, wearOf } from '../core/enclosure.js';
import { footprintRect } from '../core/paths.js';
import { hashString } from '../core/rng.js';
import { CARE, NEEDS } from '../data/animals.js';
import { plotCoords } from '../core/plots.js';
import { createStrings } from '../core/strings.js';
import { hourOf } from '../core/time.js';
import { weatherAt } from '../core/weather.js';
import { FOOTPRINTS, PLOT_SIZE } from '../data/world.js';
import { DRAW, MESH_DETAIL, QUALITY, visitorCapFor } from '../data/quality.js';
import { isPhone } from '../engine/platform.js';
import { animate, buildAnimal, createAnimalMaterial, setAnimalFade, STANDIN_UNIFORMS } from '../scene/animals/index.js';
import { createStandins } from '../scene/animals/standins.js';
import { animalItems, audibleOf, chooseDrawn } from '../core/drawing.js';
import { warningsOf } from '../core/alerts.js';
import { createAtmosphere } from '../scene/world/atmosphere.js';
import { buildWorldScene, createSurface, groundY, TILE } from '../scene/world/index.js';
import { createWorldMaterials, SWAY_UNIFORMS } from '../scene/world/kit.js';
import { paintEmotionAtlas } from '../scene/world/emotions.js';
import { paintConservationWall } from '../scene/world/wall-paint.js';
import { createZooPeople } from '../scene/world/zoo-people.js';
import { createZooPieces, pieceFrame } from '../scene/world/zoo-pieces.js';
import { animateKeeper, buildCart, buildKeeper } from '../scene/world/people.js';
import { paintSignTexture } from '../scene/world/sign.js';
import { buildTerrain } from '../scene/world/terrain.js';

/** The model an animal uses at its life stage: babies have their own; juveniles are smaller adults. */
export const modelAge = (stage) => (stage === 'baby' ? 'baby' : 'adult');
export const stageScale = (stage) => (stage === 'juvenile' ? 0.75 : 1);

/**
 * One enclosure as the world scene draws it: its fence wear, dirt, equipment, level and care, with the animals living
 * in it. A part of a joined enclosure is drawn with the shared care and level, its own equipment and the piles that
 * lie in it, and no fence where it meets the other parts.
 */
export function sceneLook(state, p) {
  if (p.kind !== 'enclosure') return p;
  const minute = state.clock.minute;
  const head = headOf(state, p);
  const residents = head === p ? state.animals.filter((a) => a.enclosure === p.id).map((a) => ({ species: a.species, sex: a.sex, age: modelAge(lifeStage(a, minute)), id: a.id, seed: a.seed })) : [];
  const joined = partsOf(state, p).length > 1;
  return {
    ...p,
    care: head.care,
    residents,
    wear: wearOf(head.care, CARE.fenceWornBelow),
    dirty: true,
    upgrade: head.upgrade ?? 0,
    equipment: p.equipment,
    open: openSides(state, p),
    ...(joined ? { piles: pilesIn(state, p) } : {}),
  };
}

/** Placements as the world scene draws them. */
export const sceneLooks = (state) => state.placements.map((p) => sceneLook(state, p));

/**
 * What of an enclosure's look can change while playing, as text: when it changes, the enclosure is rebuilt. Levels
 * are rounded so the slow hourly drift doesn't rebuild it every hour.
 */
export function lookKey(state, p) {
  if (p.kind !== 'enclosure') return '';
  const c = headOf(state, p).care;
  const fed = Object.values(c.feeder).some((n) => n > 0);
  const residents = isHouse(p) || p.biome === 'aviary' ? state.animals.filter((a) => a.enclosure === p.id).map((a) => `${a.species}${modelAge(lifeStage(a, state.clock.minute))}`).join(',') : '';
  return [wearOf(c, CARE.fenceWornBelow), Math.round(c.cleanliness / 10), c.poop.join('.'), fed, Math.round(c.water / 25), Math.round(c.waterQuality / 25), p.equipment.join('.'), headOf(state, p).upgrade, residents].join('|');
}

/** Whether a map point (tiles) lies in a placement frame. */
const insideFrame = (f, x, z) => {
  const [lx, lz] = f.toLocal(x, z);
  return Math.abs(lx) <= f.w / 2 && Math.abs(lz) <= f.d / 2;
};

/** The conservation wall's painted face (a canvas, so only in a browser). */
const browserWall = (projects, lang = 'en') => (typeof document === 'undefined' ? null : paintConservationWall(projects, createStrings(lang).t));
/** The emotion icons' atlas (a canvas, so only in a browser). */
const browserAtlas = () => (typeof document === 'undefined' ? null : paintEmotionAtlas());

/** Whether a placement kind is a piece the shop sells (a facility, decoration, holiday decoration or landmark). */
const isShopPiece = (kind) => ['facility', 'decoration', 'seasonal', 'landmark'].includes(FOOTPRINTS[kind]?.group) && kind !== 'storehouse';

const GHOST_OK = 0x4cc76a;
const GHOST_BAD = 0xe2513c;
const SELECTED = 0x8fd3ff;

/**
 * @param {THREE.Scene} scene
 * @param {ReturnType<typeof import('../core/session.js').createSession>} session
 * @param {{ quality: keyof typeof QUALITY, reduced?: boolean, sign?: (name: string) => THREE.Texture | null,
 *   wall?: (projects: string[]) => THREE.Texture | null, atlas?: () => THREE.Texture | null }} opts
 *   `sign` paints the gate's name board, `wall` the conservation wall's face and `atlas` the emotion icons (canvases,
 *   so tests pass ones that return null; the defaults do so outside a browser)
 */
export function createWorldView(scene, session, { quality, reduced = false, sign = paintSignTexture, wall = browserWall, atlas: paintAtlas = browserAtlas }) {
  const { map, state } = session;
  let tier = QUALITY[quality];
  let materials = createWorldMaterials();
  // One material for every animal (each one's coat comes from its seed in the skeleton), so rebuilds don't make more.
  let animalMaterial = createAnimalMaterial();
  let terrain = buildTerrain(map, { plots: state.plots });
  let atmosphere = createAtmosphere(scene, { ...tier, particles: { low: 1500, medium: 3000, high: 5000 }[quality] });
  scene.add(atmosphere.group);
  /** @type {ReturnType<typeof buildWorldScene> | null} */
  let world = null;
  /**
   * The animals drawn, by id: the model, where it is (metres), where it's heading, and what it's doing.
   * @type {Map<number, { id: number, group: THREE.Group, rig: any, offset: number, pose: string, stage: string,
   *   species: string, enclosure: number, x: number, z: number, yaw: number, tx: number, tz: number, slot: number,
   *   act: import('../core/behaviour.js').Activity | null, walkT: number, height: number, perch: boolean, fixed: { x: number, y: number, z: number, yaw: number } | null }>}
   */
  const animals = new Map();
  const animalGroup = new THREE.Group();
  animalGroup.name = 'animals';
  scene.add(animalGroup);
  /** The look of each enclosure as last built. */
  const builtLooks = new Map();
  let builtCare = -1;
  let keeper = buildKeeper(materials);
  scene.add(keeper.group);
  // The golf cart (it unlocks with a level): the keeper rides it on quick-travel.
  let cart = buildCart(materials);
  cart.group.visible = false;
  scene.add(cart.group);
  // Facilities, decorations, landmarks and the entrance's pieces; the visitors, staff and litter.
  let atlas = paintAtlas();
  /** The UI language: the conservation wall's plaques are painted in it. */
  let lang = 'en';
  const paintWall = (projects) => wall(projects, lang);
  let pieces = createZooPieces({ map, materials, detail: tier.detail, wall: paintWall, wallKey: () => lang });
  scene.add(pieces.group);
  /** Today's real-world holiday (PRD §13.5): the visitors' outfits. */
  let holiday = null;
  /** Where feet stand: the terrain, a path or an enclosure's ground (both drawn a little above the terrain). */
  const surface = createSurface(map, (p) => p.kind === 'enclosure' && !isHouse(p));
  const floorY = (x, z) => surface.y(x, z);
  let people = createZooPeople({ map, materials, detail: tier.detail, cap: visitorCapFor(quality, { phone: isPhone() }), shadows: tier.shadows, atlas, holiday, staffBudget: tier.staffBudget, floorY });
  scene.add(people.group);
  // Distant animals: one instanced stand-in per species (PRD §17.1).
  let standins = createStandins({ triangles: tier.standinTriangles });
  scene.add(standins.group);
  /** The awards and projects the shelf and the wall were last built for. */
  let builtProgress = '';
  /** Build mode's ghost of a piece: the piece itself, see-through, kept while the same kind moves around. */
  let ghostPiece = null;
  const ghostMaterials = {
    ok: new THREE.MeshBasicMaterial({ color: GHOST_OK, transparent: true, opacity: 0.55, depthWrite: false }),
    bad: new THREE.MeshBasicMaterial({ color: GHOST_BAD, transparent: true, opacity: 0.55, depthWrite: false }),
  };
  let builtRev = -1;
  let builtPlots = -1;
  let builtName = '';
  let lastHour = -1;
  let lastWeather = '';
  let walkT = 0;

  const overlay = new THREE.Group();
  overlay.name = 'overlay';
  scene.add(overlay);
  /** Named overlay parts, each a group of meshes; cleared one by one. */
  const parts = { ghost: null, selected: null, plots: null, join: null };
  /** World positions of anchors for the DOM layer. */
  const anchors = {};

  function buildWorld() {
    const old = world;
    world = buildWorldScene({
      map,
      plots: state.plots,
      placements: sceneLooks(state),
      network: session.network,
      name: state.name,
      materials,
      detail: tier.detail,
      sign,
      terrain,
      sway: tier.sway && !reduced,
    });
    if (old) {
      scene.remove(old.group);
      old.dispose();
    }
    scene.add(world.group);
    surface.set(state.placements, session.network.path);
    builtLooks.clear();
    for (const p of state.placements) builtLooks.set(p.id, lookKey(state, p));
    // Enclosures may have moved: every animal starts again from its enclosure's spots.
    disposeAnimals();
    syncAnimals();
    syncPieces();
    people.setNetwork(state, session.network);
    builtRev = session.rev;
    builtCare = session.careRev;
    builtName = state.name;
    lastHour = -1;
  }

  /** Rebuilds the enclosures whose look changed (a chore, an hour's poop), and keeps the animals in step. */
  function syncCare() {
    for (const p of state.placements) {
      const key = lookKey(state, p);
      if (builtLooks.get(p.id) === key) continue;
      builtLooks.set(p.id, key);
      const e = world.rebuildEnclosure(sceneLook(state, p));
      // Birds on perches and reptiles in tanks stand where the rebuilt enclosure puts them.
      if (e && (isHouse(p) || p.biome === 'aviary')) {
        for (const a of animals.values()) {
          const i = (e.placement.residents ?? []).findIndex((r) => r.id === a.id);
          if (a.enclosure === p.id && e.spots[i]) a.fixed = e.spots[i];
        }
      }
    }
    syncAnimals();
    builtCare = session.careRev;
  }

  /** Drops an animal's model: its skeleton holds its own bone texture; the geometry is cached and stays. */
  function dropModel(a) {
    if (!a.model) return;
    animalGroup.remove(a.model.group);
    a.model.group.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose());
    a.model = null;
  }
  function dropAnimal(a) {
    dropModel(a);
    animals.delete(a.id);
  }
  function disposeAnimals() {
    for (const a of [...animals.values()]) dropAnimal(a);
  }

  /** A species' height (metres, for the icons over it) and size, by age, measured once from its low model. */
  const heights = new Map();
  function measure(species, age) {
    const key = `${species}:${age}`;
    let m = heights.get(key);
    if (!m) {
      const built = buildAnimal(species, { age, detail: MESH_DETAIL.low, cache: true, material: animalMaterial });
      m = { height: new THREE.Box3().setFromObject(built.group).getSize(new THREE.Vector3()).y || 1, scale: built.group.scale.x };
      built.group.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose());
      heights.set(key, m);
    }
    return m;
  }

  /**
   * Keeps one light entry per animal (where it is, what it's doing, how faded in it is); only the ones the draw
   * selection picks get a model (`model`), the rest a stand-in or nothing (PRD §17.1). New animals (born, bought) get an
   * entry; gone ones lose theirs; one that grew up into another model or moved enclosure starts again.
   */
  function syncAnimals() {
    const minute = state.clock.minute;
    const live = new Set();
    for (const a of state.animals) {
      live.add(a.id);
      const stage = lifeStage(a, minute);
      const age = modelAge(stage);
      let cur = animals.get(a.id);
      if (cur && (cur.enclosure !== a.enclosure || cur.age !== age)) {
        dropAnimal(cur);
        cur = null;
      }
      if (cur) {
        if (cur.stage !== stage) {
          cur.stage = stage;
          cur.model?.group.scale.setScalar(cur.baseScale * stageScale(stage));
        }
        continue;
      }
      const m = measure(a.species, age);
      const entry = {
        id: a.id, species: a.species, sex: a.sex, seed: a.seed, enclosure: a.enclosure, stage, age, baseScale: m.scale, height: m.height,
        offset: (a.id % 7) * 1.3, pose: 'idle', x: 0, z: 0, yaw: 0, tx: 0, tz: 0, slot: -1, act: null, walkT: 0, fixed: null, out: false,
        model: null, fade: 0, sfade: 0,
      };
      const spot = spawnSpot(a, null);
      Object.assign(entry, spot, { tx: spot.x, tz: spot.z });
      animals.set(a.id, entry);
    }
    for (const a of [...animals.values()]) if (!live.has(a.id)) dropAnimal(a);
  }

  /** Builds an animal's full model at a mesh resolution, with its shadow from the low mesh (PRD §17.1). */
  function buildModel(a, res) {
    const built = buildAnimal(a.species, {
      sex: a.sex, age: a.age, detail: MESH_DETAIL[res], shadowDetail: tier.shadows ? MESH_DETAIL.low : undefined, cache: true, seed: a.seed, material: animalMaterial,
    });
    // The model carries its species' (and a baby's) size; juveniles are a smaller adult on top of that.
    a.baseScale = built.group.scale.x;
    built.group.scale.setScalar(a.baseScale * stageScale(a.stage));
    animalGroup.add(built.group);
    a.model = { group: built.group, rig: built.rig, res };
  }

  /**
   * Where an animal appears: where it was, its spot from the enclosure builder, or the enclosure's middle. In a
   * joined enclosure, anywhere in any of its parts.
   */
  function spawnSpot(a, at) {
    const e = world.enclosures.find((q) => q.placement.id === a.enclosure);
    if (at && e && !isHouse(e.placement) && e.placement.biome !== 'aviary') return at;
    const head = state.placements.find((q) => q.id === a.enclosure);
    if (head && partsOf(state, head).length > 1) return { ...wanderPoint(head, `${a.seed}:spawn`), yaw: ((a.seed % 628) / 100) - Math.PI, fixed: null };
    const i = (e?.placement.residents ?? []).findIndex((r) => r.id === a.id);
    const spot = e?.spots[i];
    if (spot) return { x: spot.x, z: spot.z, yaw: spot.yaw, fixed: isHouse(e.placement) || e.placement.biome === 'aviary' ? spot : null };
    const p = state.placements.find((q) => q.id === a.enclosure);
    const f = frameOf(p);
    return { x: f.cx * TILE, z: f.cz * TILE, yaw: 0, fixed: null };
  }

  /** The part of a (joined) enclosure a hash picks, weighted by the parts' ground. */
  function partFor(p, h) {
    const parts = partsOf(state, p);
    let k = h % groundOf(state, p);
    for (const q of parts) {
      k -= areaOf(q);
      if (k < 0) return q;
    }
    return parts[0];
  }

  /**
   * A point inside an enclosure (metres) for wandering, from a hash: clear of the fence and the pool, in any part of
   * a joined enclosure. `hang` (behaviour.js `hangoutOf`, PRD §6.8): 'front' keeps to the half by the viewing side
   * (curious and social animals), 'back' to the far half (shy ones).
   */
  function wanderPoint(head, seed, hang = null) {
    const p = partFor(head, hashString(`${seed}:part`));
    const f = frameOf(p);
    const pool = poolOf(p);
    for (let i = 0; i < 6; i++) {
      const h = hashString(`${seed}:${i}`);
      const lx = ((h % 1000) / 1000 - 0.5) * (f.w - 2.2);
      const u = ((h >>> 10) % 1000) / 1000;
      const lz = ((hang === 'front' ? 0.5 + u * 0.5 : hang === 'back' ? u * 0.5 : u) - 0.5) * (f.d - 2.2);
      if (pool && Math.hypot(lx - pool.lx, lz - pool.lz) < pool.r + 0.6) continue;
      const [x, z] = f.toMap(lx, lz);
      return { x: x * TILE, z: z * TILE };
    }
    return { x: f.cx * TILE, z: f.cz * TILE };
  }

  /** A spot (metres) a little way from where an animal on the loose stands, a new one each slot. */
  function loosePoint(a, slot) {
    const h = hashString(`${a.id}:loose:${slot}`);
    return { x: (a.escape.x + ((h % 100) / 100 - 0.5) * 2.4) * TILE, z: (a.escape.z + (((h >>> 8) % 100) / 100 - 0.5) * 2.4) * TILE };
  }

  /**
   * The map position (metres) of a piece of equipment, beside it rather than on it, a little apart per animal. In a
   * joined enclosure each animal goes to one of the parts' feeders (or water points, or toys).
   */
  function besideEquipment(head, id, k) {
    const all = partsOf(state, head).flatMap((part) => equipmentLayout(part).filter((q) => q.id === id).map((e) => ({ part, e })));
    if (!all.length) return null;
    const { part: p, e } = all[k % all.length];
    const f = frameOf(p);
    const ang = (k % 5) * 1.1 + 0.4;
    const [x, z] = f.toMap(e.lx + Math.cos(ang) * 0.75, e.lz + Math.abs(Math.sin(ang)) * 0.75 + 0.35);
    return { x: x * TILE, z: z * TILE };
  }

  /** Moves every animal a frame toward what it's doing, and poses it. */
  /** Last frame's draw choices (for the margins), the selection's counts, and the cached warnings. */
  let choices = new Map();
  let drawn = { overview: false, full: 0, standin: 0 };
  let warned = new Map();
  let warnedRev = -1;

  /**
   * Chooses what to draw (core/drawing.js: the tier's budget, the priority, detail by distance) and moves every
   * animal that is drawn a frame toward what it's doing: full models are posed, stand-ins bob; each fades in and out.
   */
  function stepAnimals(t, dt, camera, rig, selected) {
    const minute = state.clock.minute;
    if (warnedRev !== session.careRev) {
      warned = warningsOf(state, minute).animals;
      warnedRev = session.careRev;
    }
    const liveById = new Map(state.animals.map((b) => [b.id, b]));
    const placeById = new Map(state.placements.map((q) => [q.id, q]));
    // The selection: every animal where it stands, against the camera's frustum.
    frustum.setFromProjectionMatrix(projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const planes = frustum.planes.map((pl) => [pl.normal.x, pl.normal.y, pl.normal.z, pl.constant]);
    const items = animalItems(state, minute, {
      selected,
      warned,
      positionOf: (b) => {
        const a = animals.get(b.id);
        if (!a) return null;
        const fx = a.fixed;
        const x = fx ? fx.x : a.x;
        const z = fx ? fx.z : a.z;
        return { x, y: fx ? fx.y : floorY(x, z), z };
      },
    });
    const sel = chooseDrawn(items, { eye: camera.position, focus: { x: rig.target.x, z: rig.target.z }, dist: rig.dist, planes }, { budget: tier.animalBudget, best: tier.bestMesh }, choices);
    choices = sel.choices;
    drawn = sel;
    const k = reduced ? 1 : dt / DRAW.fade;
    const stand = [];
    for (const a of animals.values()) {
      const c = choices.get(a.id);
      const full = c?.mode === 'full';
      a.fade = Math.min(1, Math.max(0, a.fade + (full ? k : -k)));
      a.sfade = Math.min(1, Math.max(0, a.sfade + (c?.mode === 'standin' ? k : -k)));
      // A model at its resolution (a switch swaps the mesh; the shape stays); gone once it has faded out.
      if (full && (!a.model || a.model.res !== c.res)) {
        dropModel(a);
        buildModel(a, c.res);
      } else if (!full && a.model && a.fade <= 0) dropModel(a);
      if (!a.model && a.sfade <= 0) continue;
      const live = liveById.get(a.id);
      const p = live && placeById.get(live.enclosure);
      if (!live || !p) continue;
      // On the loose (PRD §13.2): it jumps out onto the path in front of its enclosure and paces about there; caught,
      // it's back inside.
      const loose = live.escape;
      if (loose && !a.out) {
        Object.assign(a, { out: true, fixed: null, x: loose.x * TILE, z: loose.z * TILE, tx: loose.x * TILE, tz: loose.z * TILE, slot: -1 });
      } else if (!loose && a.out) {
        const sp = spawnSpot(live, null);
        Object.assign(a, sp, { out: false, tx: sp.x, tz: sp.z, slot: -1 });
      }
      const slot = Math.floor(minute / 15);
      const kit = kitOf(state, p);
      if (slot !== a.slot || a.careSeen !== session.careRev) {
        a.careSeen = session.careRev;
        a.slot = slot;
        a.act = loose ? { pose: 'idle', at: 'wander' } : activityOf(live, minute, { hasToy: kit.includes('toy') });
        let to = null;
        if (a.act.at === 'feeder') to = besideEquipment(p, 'feeder', a.id);
        else if (a.act.at === 'water') to = besideEquipment(p, 'water', a.id);
        else if (a.act.at === 'toy') to = besideEquipment(p, 'toy', a.id);
        else if (a.act.at === 'wander') to = loose ? loosePoint(live, slot) : wanderPoint(p, `${live.seed}:${slot}`, hangoutOf(live));
        if (to && !a.fixed) {
          a.tx = to.x;
          a.tz = to.z;
        }
      }
      // Playing: little dashes around the toy (or the spot), a new one every few seconds.
      if (a.act?.pose === 'play' && !a.fixed) {
        const beat = Math.floor((t + a.offset) / 2.5);
        if (beat !== a.beat) {
          a.beat = beat;
          const h = hashString(`${a.id}:${beat}`);
          const base = a.act.at === 'toy' ? besideEquipment(p, 'toy', a.id) : { x: a.x, z: a.z };
          // Dashes stay inside the part the animal is in.
          const f = frameOf(partsOf(state, p).find((q) => insideFrame(frameOf(q), base.x / TILE, base.z / TILE)) ?? p);
          const [lx, lz] = f.toLocal((base.x + (((h % 100) / 100) - 0.5) * 5) / TILE, (base.z + ((((h >>> 8) % 100) / 100) - 0.5) * 5) / TILE);
          const cx = Math.max(-f.w / 2 + 1, Math.min(f.w / 2 - 1, lx));
          const cz = Math.max(-f.d / 2 + 1, Math.min(f.d / 2 - 1, lz));
          const [mx, mz] = f.toMap(cx, cz);
          a.tx = mx * TILE;
          a.tz = mz * TILE;
        }
      }
      const dx = a.tx - a.x;
      const dz = a.tz - a.z;
      const d = Math.hypot(dx, dz);
      const size = NEEDS[a.species].size;
      // Walk at a pace for the animal's size; far or playful trips are a run.
      const run = d > 9 || a.act?.pose === 'play';
      const speed = (0.7 + 0.35 * size) * (run ? 2.2 : 1) * stageScale(a.stage);
      let pose = a.act?.pose ?? 'idle';
      if (a.act?.pose === 'sleep' || a.fixed) {
        // Asleep or in a tank or on a perch: stays put.
      } else if (d > 0.15) {
        const step = Math.min(d, speed * dt);
        a.x += (dx / d) * step;
        a.z += (dz / d) * step;
        const want = Math.atan2(dx, dz);
        let turn = want - a.yaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        a.yaw += turn * Math.min(1, dt * 6);
        pose = 'walk';
        a.walkT += dt * (run ? 2 : 1);
      } else if (pose === 'walk' || pose === 'play') pose = 'idle';
      if (pose === 'drink') pose = 'eat';
      a.pose = pose;
      const fx = a.fixed;
      const x = fx ? fx.x : a.x;
      const z = fx ? fx.z : a.z;
      const y = fx ? fx.y : floorY(x, z);
      const yaw = fx ? fx.yaw : a.yaw;
      if (a.model) {
        a.model.group.position.set(x, y, z);
        a.model.group.rotation.y = yaw;
        setAnimalFade(a.model.rig.mesh, a.fade);
        animate(a.model.rig, pose, pose === 'walk' ? a.walkT : t + a.offset, { reduced });
      }
      if (a.sfade > 0) stand.push({ species: a.species, x, y, z, yaw, scale: a.baseScale * stageScale(a.stage), fade: a.sfade, seed: a.seed });
    }
    standins.set(stand);
    STANDIN_UNIFORMS.uBobTime.value = reduced ? 0 : t;
  }

  /** What the shelf and the wall show (awards won, projects funded): when it changes, they're rebuilt. */
  const progressKey = () => `${state.progress?.awards?.length ?? 0}:${Object.values(state.progress?.projects ?? {}).filter((v) => v > 0).length}:${lang}`;

  function syncPieces() {
    pieces.sync(state);
    builtProgress = progressKey();
  }

  function sync() {
    if (session.plotsRev !== builtPlots) {
      terrain.setPlots(state.plots);
      builtPlots = session.plotsRev;
    }
    if (session.rev !== builtRev || state.name !== builtName) buildWorld();
    else if (session.careRev !== builtCare) syncCare();
    // Statues arrive once their simplifier has loaded; trophies and plaques when they're won or funded.
    if (pieces.stale || progressKey() !== builtProgress) syncPieces();
  }

  // ---- Overlays -------------------------------------------------------------------------------------------------

  function clearPart(name) {
    const g = parts[name];
    if (!g) return;
    overlay.remove(g);
    g.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    parts[name] = null;
    delete anchors[name];
  }

  /** A translucent slab with an outline over a footprint (the approved ghost look). */
  function slab(rect, color, { height = 2.2, opacity = 0.45 } = {}) {
    const w = (rect.x1 - rect.x0) * TILE;
    const d = (rect.z1 - rect.z0) * TILE;
    const cx = ((rect.x0 + rect.x1) / 2) * TILE;
    const cz = ((rect.z0 + rect.z1) / 2) * TILE;
    let y = -Infinity;
    for (const [x, z] of [[rect.x0, rect.z0], [rect.x1, rect.z0], [rect.x0, rect.z1], [rect.x1, rect.z1], [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2]]) y = Math.max(y, groundY(map, x * TILE, z * TILE));
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, height, d);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    mesh.position.set(cx, y + height / 2 + 0.12, cz);
    mesh.renderOrder = 2;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color }));
    edges.position.copy(mesh.position);
    g.add(mesh, edges);
    return { group: g, top: new THREE.Vector3(cx, y + height + 1, cz) };
  }

  function dropGhostPiece() {
    if (!ghostPiece) return;
    overlay.remove(ghostPiece.group);
    pieces.free(ghostPiece.group);
    ghostPiece = null;
  }

  /**
   * Shows the ghost of a placement (`ok` colours it) or hides it with null. A facility, decoration or landmark shows
   * itself, see-through, over a flat outline of its footprint.
   */
  function setGhost(candidate, ok) {
    clearPart('ghost');
    if (!candidate || !isShopPiece(candidate.kind)) dropGhostPiece();
    if (!candidate) return;
    if (isShopPiece(candidate.kind)) {
      if (ghostPiece?.kind !== candidate.kind) {
        dropGhostPiece();
        const g = pieces.preview(candidate.kind);
        g.name = 'ghost-piece';
        overlay.add(g);
        ghostPiece = { kind: candidate.kind, group: g };
      }
      const f = pieceFrame(map, candidate);
      ghostPiece.group.position.set(f.x, f.y + 0.05, f.z);
      ghostPiece.group.rotation.y = f.yaw;
      const mat = ok ? ghostMaterials.ok : ghostMaterials.bad;
      ghostPiece.group.traverse((o) => {
        if (!o.isMesh) return;
        o.material = mat;
        o.castShadow = false;
        o.renderOrder = 2;
      });
    }
    const s = slab(footprintRect(candidate), ok ? GHOST_OK : GHOST_BAD, isShopPiece(candidate.kind) ? { height: 0.3, opacity: 0.35 } : undefined);
    // The front (where the path joins) is marked with a small arrow-like bar.
    parts.ghost = s.group;
    overlay.add(s.group);
    anchors.ghost = s.top;
  }

  /** Highlights the selected placement: every part of a joined enclosure. */
  function setSelected(p) {
    clearPart('selected');
    if (!p) return;
    const g = new THREE.Group();
    const list = p.kind === 'enclosure' ? partsOf(state, p) : [p];
    for (const q of list) {
      const s = slab(footprintRect(q), SELECTED, { height: 2.4, opacity: 0.4 });
      g.add(s.group);
      if (q === p) anchors.selected = s.top;
    }
    parts.selected = g;
    overlay.add(g);
  }

  /** In build mode's Join: the neighbour the pointer is on, green when it can join and red when not (or nothing). */
  function setJoinTarget(p, ok) {
    clearPart('join');
    if (!p) return;
    const g = new THREE.Group();
    for (const q of partsOf(state, p)) {
      const s = slab(footprintRect(q), ok ? GHOST_OK : GHOST_BAD);
      g.add(s.group);
      if (q === p) anchors.join = s.top;
    }
    parts.join = g;
    overlay.add(g);
  }

  /** Outlines the plots for sale, following the ground. */
  function setPlots(list) {
    clearPart('plots');
    for (const k of Object.keys(anchors)) if (k.startsWith('plot:')) delete anchors[k];
    if (!list?.length) return;
    const g = new THREE.Group();
    const pts = [];
    for (const { index } of list) {
      const { px, pz } = plotCoords(index);
      const x0 = px * PLOT_SIZE;
      const z0 = pz * PLOT_SIZE;
      const ring = [];
      for (let i = 0; i <= PLOT_SIZE; i++) ring.push([x0 + i, z0]);
      for (let i = 1; i <= PLOT_SIZE; i++) ring.push([x0 + PLOT_SIZE, z0 + i]);
      for (let i = 1; i <= PLOT_SIZE; i++) ring.push([x0 + PLOT_SIZE - i, z0 + PLOT_SIZE]);
      for (let i = 1; i <= PLOT_SIZE; i++) ring.push([x0, z0 + PLOT_SIZE - i]);
      for (let i = 0; i < ring.length - 1; i++) {
        for (const [x, z] of [ring[i], ring[i + 1]]) pts.push(x * TILE, groundY(map, x * TILE, z * TILE) + 0.6, z * TILE);
      }
      const cx = (x0 + PLOT_SIZE / 2) * TILE;
      const cz = (z0 + PLOT_SIZE / 2) * TILE;
      anchors[`plot:${index}`] = new THREE.Vector3(cx, groundY(map, cx, cz) + 3, cz);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffd25a })));
    parts.plots = g;
    overlay.add(g);
  }

  /**
   * Outlines the work areas over their enclosures (the approved M3 zones screen): the one being edited stronger, the
   * others faint. `list` is `{ id, color, enclosures }`; null clears them.
   */
  function setAreas(list, selected = null) {
    clearPart('areas');
    for (const k of Object.keys(anchors)) if (k.startsWith('area:')) delete anchors[k];
    if (!list?.length) return;
    const g = new THREE.Group();
    for (const a of list) {
      const on = a.id === selected;
      if (selected != null && !on && !a.enclosures.length) continue;
      for (const id of a.enclosures) {
        const p = state.placements.find((q) => q.id === id);
        if (!p) continue;
        for (const q of partsOf(state, p)) {
          const s = slab(footprintRect(q), new THREE.Color(a.color).getHex(), { height: on ? 1.4 : 0.8, opacity: on ? 0.6 : 0.25 });
          g.add(s.group);
          if (on && q === p) anchors[`area:${id}`] = s.top;
        }
      }
    }
    parts.areas = g;
    overlay.add(g);
  }

  // ---- Per frame ------------------------------------------------------------------------------------------------

  const frustum = new THREE.Frustum();
  const projView = new THREE.Matrix4();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 4);

  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {{ target: THREE.Vector3, dist: number }} rig
   * @param {number} t seconds since start (animation time)
   * @param {{ walking: boolean, dt: number, grid?: boolean, plotLines?: boolean, pointer?: { x: number, z: number } | null }} f
   *   `pointer`: where the mouse points on the ground (metres)
   */
  function update(camera, rig, t, f) {
    sync();
    const k = state.keeper;
    const kx = k.x * TILE;
    const kz = k.z * TILE;
    keeper.group.position.set(kx, floorY(kx, kz), kz);
    keeper.group.rotation.y = k.facing;
    if (f.walking) walkT += f.dt;
    const riding = !!session.travel && session.cart;
    cart.group.visible = riding;
    if (riding) {
      // Seated in the cart, which drives where the keeper goes.
      cart.group.position.copy(keeper.group.position);
      cart.group.rotation.y = k.facing;
      const c = Math.cos(k.facing);
      const sn = Math.sin(k.facing);
      keeper.group.position.add(new THREE.Vector3(cart.seat.x * c + cart.seat.z * sn, cart.seat.y - 0.45, -cart.seat.x * sn + cart.seat.z * c));
      animateKeeper(keeper.rig, 'sit', t);
    } else animateKeeper(keeper.rig, f.walking ? 'walk' : 'idle', f.walking ? walkT : t);
    // The light follows the clock.
    // The light follows the clock, and the sky, the rain or snow and the ground the day's weather (PRD §13.4).
    // Photo mode can show another time of day without moving the clock (`f.hour`).
    const hour = f.hour ?? hourOf(state.clock.minute);
    const weather = weatherAt(state);
    if (Math.abs(hour - lastHour) > 0.01 || weather !== lastWeather) {
      lastWeather = weather;
      const s = atmosphere.set({ hour, weather });
      world.lamps.setLevel(s.lamps);
      scene.environmentIntensity = s.env;
      lastHour = hour;
    }
    atmosphere.update(camera, rig.target, rig.dist, t);
    SWAY_UNIFORMS.uSwayTime.value = t;
    world.terrain.uniforms.uPlotLines.value = f.plotLines ? 1 : THREE.MathUtils.smoothstep(rig.dist, 180, 380);
    world.terrain.uniforms.uGrid.value = f.grid ? 1 : 0;
    world.setRoofs(rig.dist > 110);
    // Far enclosures and, zoomed out, the crowd cast no shadows (DRAW.enclosureShadow, DRAW.crowdShadow).
    for (const e of world.enclosures) {
      const near = Math.hypot(e.centre.x - rig.target.x, e.centre.z - rig.target.z) < DRAW.enclosureShadow + rig.dist * 0.5;
      castShadows(e.group, near);
    }
    castShadows(people.group, rig.dist < DRAW.crowdShadow, true);
    // Drawing a big zoo (PRD §17.1): full models up to the tier's budget, stand-ins further out, none in the overview
    // and none outside the view (skinned meshes skip three's culling; the selection checks the frustum).
    stepAnimals(t, Math.min(f.dt, 0.1), camera, rig, f.selectedAnimal ?? null);
    people.setIcons(!f.photo);
    people.update(state, session.grid, reduced ? t * 0.5 : t, Math.min(f.dt, 0.1), {
      inspector: session.inspector(),
      keeper: { x: kx, z: kz },
      // The mouse over the world shows the moods of the visitors around it.
      pointer: f.pointer ?? null,
      reduced,
      camera: { eye: camera.position, focus: { x: rig.target.x, z: rig.target.z }, dist: rig.dist, planes: frustum.planes.map((pl) => [pl.normal.x, pl.normal.y, pl.normal.z, pl.constant]) },
    });
  }

  /**
   * Turns an object's shadows off or back on, keeping each mesh's own setting (a mesh that never casts stays off).
   * Only walks the tree when the setting changes, unless `always` (the people, whose layers come and go).
   */
  function castShadows(obj, on, always = false) {
    if (!always && obj.userData.shadowsOn === on) return;
    obj.userData.shadowsOn = on;
    obj.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData.casts === undefined) o.userData.casts = o.castShadow;
      o.castShadow = on && o.userData.casts;
    });
  }

  /** Where an animal stands now (metres). */
  function positionOf(a) {
    const fx = a.fixed;
    const x = fx ? fx.x : a.x;
    const z = fx ? fx.z : a.z;
    return new THREE.Vector3(x, fx ? fx.y : floorY(x, z), z);
  }

  /** The animal under a screen ray (the closest one whose body the ray passes near), or null. */
  function animalAt(ray) {
    let best = null;
    const v = new THREE.Vector3();
    for (const a of animals.values()) {
      if (!a.model && a.sfade < 0.5) continue;
      const r = 0.5 + 0.35 * NEEDS[a.species].size;
      v.copy(positionOf(a)).y += a.height * stageScale(a.stage) * 0.5;
      const d = ray.distanceToPoint(v);
      const along = v.clone().sub(ray.origin).dot(ray.direction);
      if (d < r && (!best || along < best.along)) best = { id: a.id, along };
    }
    return best?.id ?? null;
  }

  /**
   * Screen anchors for the DOM: the keeper, the ghost, the selection, plots for sale, `animal:<id>` (over its head),
   * `enclosure:<id>` (over its middle) and `poop:<enclosure>:<serial>`.
   */
  function anchorAt(name) {
    if (name === 'keeper') return keeper.group.position.clone().add(new THREE.Vector3(0, 2.6, 0));
    if (name.startsWith('feeder:')) {
      // The enclosure's first feeder (the tutorial points at it).
      const p = headOf(state, state.placements.find((q) => q.id === Number(name.slice(7))));
      const at = p ? equipmentAt(state, p, 'feeder')[0] : null;
      if (!at) return null;
      const x = at.x * TILE;
      const z = at.z * TILE;
      return new THREE.Vector3(x, groundY(map, x, z) + 1.6, z);
    }
    if (name.startsWith('animal:')) {
      const a = animals.get(Number(name.slice(7)));
      if (!a || (!a.model && a.sfade <= 0)) return null;
      return positionOf(a).add(new THREE.Vector3(0, a.height * stageScale(a.stage) + 0.5, 0));
    }
    if (name.startsWith('enclosure:')) {
      const p = headOf(state, state.placements.find((q) => q.id === Number(name.slice(10))));
      if (!p) return null;
      // Over the middle of all its parts.
      const list = partsOf(state, p);
      const x = (list.reduce((s, q) => s + frameOf(q).cx * areaOf(q), 0) / groundOf(state, p)) * TILE;
      const z = (list.reduce((s, q) => s + frameOf(q).cz * areaOf(q), 0) / groundOf(state, p)) * TILE;
      return new THREE.Vector3(x, groundY(map, x, z) + (isHouse(p) ? 7 : p.biome === 'aviary' ? 11 : 4), z);
    }
    if (name.startsWith('piece:')) return pieceTop(Number(name.slice(6)));
    return anchors[name] ?? null;
  }

  /** Over the top of a piece (metres), or null when it isn't drawn. */
  function pieceTop(id) {
    const g = pieces.pieceOf(id);
    if (!g) return null;
    const box = new THREE.Box3().setFromObject(g);
    return new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y + 1, (box.min.z + box.max.z) / 2);
  }

  /** A piece's centre on the ground and its size (metres), for the camera to look at it; null when not drawn. */
  function pieceCentre(id) {
    const p = state.placements.find((q) => q.id === id);
    if (!p || !pieces.pieceOf(id)) return null;
    const f = pieceFrame(map, p);
    return { x: f.x, y: f.y, z: f.z, size: Math.max(f.w, f.d) };
  }

  function disposeAll() {
    for (const name of Object.keys(parts)) clearPart(name);
    dropGhostPiece();
    scene.remove(pieces.group, people.group, standins.group);
    pieces.dispose();
    people.dispose();
    standins.dispose();
    atlas?.dispose();
    atlas = null;
    if (world) {
      scene.remove(world.group);
      disposeAnimals();
      world.dispose();
      world = null;
    }
    terrain.dispose();
    scene.remove(atmosphere.group, keeper.group, cart.group, animalGroup);
    atmosphere.dispose();
    keeper.group.traverse((o) => o.isMesh && o.geometry.dispose());
    cart.group.traverse((o) => o.isMesh && o.geometry.dispose());
    materials.dispose();
    animalMaterial.dispose();
  }

  /** The pieces and people for the current tier and materials (after a quality change). */
  function createLayers() {
    atlas = paintAtlas();
    pieces = createZooPieces({ map, materials, detail: tier.detail, wall: paintWall, wallKey: () => lang });
    scene.add(pieces.group);
    people = createZooPeople({ map, materials, detail: tier.detail, cap: visitorCapFor(quality, { phone: isPhone() }), shadows: tier.shadows, atlas, holiday, staffBudget: tier.staffBudget, floorY });
    scene.add(people.group);
    standins = createStandins({ triangles: tier.standinTriangles });
    scene.add(standins.group);
  }

  buildWorld();
  builtPlots = session.plotsRev;

  return {
    get world() {
      return world;
    },
    get terrain() {
      return terrain;
    },
    /** The animals drawn in full: their model (`group`, `rig`), mesh resolution and fade. */
    get animals() {
      return [...animals.values()].filter((a) => a.model).map((a) => ({ ...a, group: a.model.group, rig: a.model.rig, res: a.model.res }));
    },
    /**
     * What the draw selection chose last frame (PRD §17.1): `full` and `standin` counts, `overview`, and each animal's
     * choice by id.
     */
    drawn: () => ({ overview: drawn.overview, full: drawn.full, standin: drawn.standin, standinsDrawn: standins.count, choices: choices }),
    /** The scene's parts by name (each a list of objects), for the dev helpers' cost report. */
    parts: () => ({
      terrain: [terrain.group],
      'trees, rocks': [world.scatter.group],
      paths: [world.paths].filter(Boolean),
      'enclosures, gate, lamps': world.group.children.filter((o) => o !== terrain.group && o !== world.scatter.group && o !== world.paths),
      'animals (full)': [animalGroup],
      'stand-ins': [standins.group],
      'visitors, staff': [people.group],
      pieces: [pieces.group],
      'keeper, cart': [keeper.group, cart.group],
      // The sky and the falling rain or snow, not the lights (hiding the sun would drop the shadow pass).
      'sky, weather': atmosphere.group.children.filter((o) => !o.isLight && o !== atmosphere.group.getObjectByName('sun')?.target),
    }),
    /** The animals that may make sounds: only those drawn in full, nearest the focus first (the audio's hook, M11). */
    audibleAnimals: () => audibleOf(choices),
    /**
     * Animals drawn now (full models and stand-ins seen at least half faded in), where they stand: for photo mode's
     * subject and the animals' calls. `{ id, species, x, y, z, r, full }` in metres.
     */
    visibleAnimals() {
      const out = [];
      for (const a of animals.values()) {
        const c = choices.get(a.id);
        if (!c || c.mode === 'none') continue;
        if (c.mode === 'full' ? !a.model || a.fade < 0.5 : a.sfade < 0.5) continue;
        const p = positionOf(a);
        out.push({ id: a.id, species: a.species, x: p.x, y: p.y, z: p.z, r: 0.5 + 0.35 * NEEDS[a.species].size, full: c.mode === 'full' });
      }
      return out;
    },
    /** The UI language (PRD §19): the conservation wall's plaques are painted again in it. */
    setLanguage(l) {
      lang = l;
    },
    /** Reduced motion (settings, or the device's): calmer animals and people, no swaying trees. */
    setReduced(r) {
      if (r === reduced) return;
      reduced = r;
      this.setQuality(quality);
    },
    animalAt,
    keeper: () => keeper,
    /** The pieces layer: facilities, decorations, landmarks, the shelf and the wall (`pieceOf(id)`, `count`). */
    get pieces() {
      return pieces;
    },
    /** Visitors walking now (the sample, up to the tier's cap). */
    crowdCount: () => people.visitorCount,
    /** Emotion icons shown now. */
    iconCount: () => people.iconCount,
    /** Pops up every visitor's mood now (they show for a few seconds, a few at a time): for screenshots. */
    popMoods: () => people.popMoods(),
    /** The visitors shown: where (metres), pose and emotion. */
    visitorList: () => people.visitorList(),
    /** Staff drawn and staff on shift (PRD §17.1's staff budget). */
    staffCount: () => people.staffCount,
    /** Staff on shift: id, role, where (metres) and pose. */
    staffFigures: () => people.staffFigures(),
    /** Staff figures straight to where they're heading (screenshots). */
    settlePeople: () => people.settle(),
    /** Litter bits drawn on the paths. */
    litterCount: () => people.litterCount,
    pieceCentre,
    update,
    setGhost,
    setSelected,
    setJoinTarget,
    setPlots,
    setAreas,
    anchorAt,
    /** Today's real-world holiday: the visitors put on its outfits (PRD §13.5). */
    setHoliday(h) {
      if (h === holiday) return;
      holiday = h;
      people.setHoliday(h);
    },
    get holiday() {
      return holiday;
    },
    /** Rebuilds everything for another quality tier. */
    setQuality(q) {
      disposeAll();
      quality = q;
      tier = QUALITY[q];
      materials = createWorldMaterials();
      animalMaterial = createAnimalMaterial();
      terrain = buildTerrain(map, { plots: state.plots });
      atmosphere = createAtmosphere(scene, { ...tier, particles: { low: 1500, medium: 3000, high: 5000 }[q] });
      scene.add(atmosphere.group);
      keeper = buildKeeper(materials);
      scene.add(keeper.group);
      cart = buildCart(materials);
      cart.group.visible = false;
      scene.add(cart.group);
      scene.add(overlay);
      scene.add(animalGroup);
      createLayers();
      buildWorld();
      builtPlots = session.plotsRev;
    },
    dispose() {
      disposeAll();
      ghostMaterials.ok.dispose();
      ghostMaterials.bad.dispose();
      scene.remove(overlay);
    },
  };
}
