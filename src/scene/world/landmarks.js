// Landmarks, the conservation wall and the award trophies (PRD §11.9, §12.4): the zoo's showpieces. Landmarks are
// one-of-a-kind and big; some carry statues of real species (the animal builder's own models in stone, bronze, gold
// or clipped hedge). The conservation wall at the entrance pins every funded project on a world map with a plaque.
// Trophies come in bronze, silver and gold for each of the four awards, and stand on a shelf by the gate.
//
// `buildPiece(kind, id, ctx)` builds any of them as one group: its parts are merged per material, so a landmark is a
// handful of draw calls. Its round parts' segments follow the quality tier's detail (shapes.js), and statues are
// frozen, thinned animal models (statues.js), so every piece stays inside its triangle budget (`PIECE_BUDGETS`).
// Pure scene building: plain Object3D trees, no WebGL.

import * as THREE from 'three';
import { createRng } from '../../core/rng.js';
import { ECONOMY } from '../../data/economy.js';
import { kindsOf } from '../../data/world.js';
import { addFacility, addFountain, addDecoration, addSeasonal, addBin, addLitter } from './facilities.js';
import { createKit } from './kit.js';
import { addBush, addFlowers, addPalm, addBoulder, addTree, PROP_COLORS } from './props.js';
import { around, box, capsule, cone, cyl, ico, lathe, octa, sph, torus, withShapeDetail } from './shapes.js';
import { buildStatue, statueTriangles } from './statues.js';

const S = { smooth: true };

/** Statue finishes, as material colours (see `createPieceMaterials`). */
export const FINISHES = /** @type {const} */ (['stone', 'marble', 'bronze', 'gold', 'hedge']);

/** The landmarks, cheapest first; their footprints are in `FOOTPRINTS` (data/world.js). */
export const LANDMARKS = kindsOf('landmark');

/** Where each conservation project's pin goes: longitude and latitude in degrees. */
export const PROJECT_PINS = {
  'snow-leopard-valley': [78, 36],
  'turtle-beach': [-83.5, 10.5],
  'rhino-patrol': [17, -20],
  'orangutan-forest': [98, 3.5],
  'coral-reef': [147, -18],
  'eagle-forest': [125, 7.5],
};

export const AWARDS = ECONOMY.awards.map((a) => a.id);
export const GRADES = /** @type {const} */ (['bronze', 'silver', 'gold']);
const METAL = { bronze: 0xc8844a, silver: 0xd4d8e0, gold: 0xf2c14e };

/**
 * The materials pieces use besides the world's: metal (trophies, trims), unlit glow (lights), light beams, and the
 * statue finishes. Create once per scene; `dispose()` frees them.
 * @param {ReturnType<typeof import('./kit.js').createWorldMaterials>} world
 */
export function createPieceMaterials(world) {
  const m = {
    ...world,
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35, flatShading: false }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    beam: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    finish: {
      stone: new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.9, flatShading: true }),
      marble: new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.45 }),
      bronze: new THREE.MeshStandardMaterial({ color: 0xb87a46, roughness: 0.38, metalness: 0.45 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.3, metalness: 0.55 }),
      hedge: new THREE.MeshStandardMaterial({ color: 0x5f9a44, roughness: 1, flatShading: true }),
    },
    dispose() {
      world.dispose();
      for (const v of [m.metal, m.glow, m.beam, ...Object.values(m.finish)]) v.dispose();
    },
  };
  return m;
}

/** @typedef {{ solid: any, smooth: any, glass: any, water: any, glow: any, metal: any, beam: any }} PieceKits */

/**
 * Triangle budgets per piece, statues included, on High and on Low (Medium sits between). Landmarks are showpieces
 * seen from the game's camera, so they don't need many (milestone 7b); the shelf counts its 12 trophies.
 * `tests/peopleMockup.test.js` builds every piece at each tier against these.
 */
export const PIECE_BUDGETS = {
  landmark: { high: 8000, low: 4000 },
  facility: { high: 3000, low: 2000 },
  decoration: { high: 600, low: 400 },
  seasonal: { high: 800, low: 600 },
  trophy: { high: 900, low: 600 },
  shelf: { high: 5000, low: 5000 },
};

/**
 * Builds a piece of the zoo as one group, facing +z, its footprint centred on the origin, at the quality tier's
 * `detail` (default High). Statues with no finish keep the animal's own coat (the panda, the show arena's sea lion).
 * @param {'facility' | 'landmark' | 'decoration' | 'seasonal' | 'trophy' | 'shelf' | 'wall' | 'litter'} kind
 * @param {string} id the facility, landmark, decoration or seasonal id; for a trophy `award:grade`
 * @param {{ materials: ReturnType<typeof createPieceMaterials>, detail?: number, statues?: boolean,
 *   wallTexture?: THREE.Texture | null, awards?: { award: string, grade: number }[], projects?: string[], seed?: number }} ctx
 *   `statues: false` leaves the statues out.
 */
export function buildPiece(kind, id, ctx) {
  const detail = ctx.detail ?? 1;
  return withShapeDetail(detail, () => buildPieceAt(kind, id, ctx, detail));
}

function buildPieceAt(kind, id, ctx, detail) {
  const kits = { solid: createKit(), smooth: createKit(), glass: createKit(), water: createKit(), glow: createKit(), metal: createKit(), beam: createKit() };
  const group = new THREE.Group();
  group.name = `${kind}:${id}`;
  const rng = createRng(ctx.seed ?? 17);
  /** Statues to add after the kits: species, finish, where, and their triangles on Low (`statueTriangles`). */
  const statues = [];
  const statue = (species, finish, t, low) => statues.push({ species, finish, t, low });
  if (kind === 'facility') {
    addFacility(kits, id);
    // The show arena's star: a real sea lion on the stage.
    if (id === 'show-arena') statue('california-sea-lion', null, { x: 0.6, y: 0.8, z: -6.3, ry: 0.3 }, 700);
  }
  else if (kind === 'decoration') addDecoration(kits, id, rng);
  else if (kind === 'seasonal') addSeasonal(kits, id, rng);
  else if (kind === 'landmark') LANDMARK_BUILDERS[id](kits, { rng, statue });
  else if (kind === 'trophy') {
    const [award, grade] = id.split(':');
    addTrophy(kits, award, Number(grade));
  } else if (kind === 'shelf') addTrophyShelf(kits, ctx.awards ?? []);
  else if (kind === 'wall') addConservationWall(kits, ctx.projects ?? [], group, ctx);
  else if (kind === 'litter') {
    addLitter(kits, rng, { w: 6, d: 3, amount: 0.6 });
    kits.solid.within({ x: 3.6 }, () => kits.smooth.within({ x: 3.6 }, () => addBin(kits, { full: true, rng })));
  }
  const m = ctx.materials;
  for (const [key, mat] of [['solid', m.flat], ['smooth', m.smooth], ['metal', m.metal], ['glass', m.glass], ['water', m.water], ['glow', m.glow], ['beam', m.beam]]) {
    const mesh = kits[key].mesh(mat, { name: key, shadows: !['glass', 'water', 'glow', 'beam'].includes(key) });
    if (!mesh) continue;
    if (key === 'solid' || key === 'smooth' || key === 'metal') dropGroundFaces(mesh.geometry);
    group.add(mesh);
  }
  for (const s of statues) {
    if (ctx.statues === false) continue;
    const o = buildStatue(s.species, { triangles: statueTriangles(s.low, detail), material: s.finish ? m.finish[s.finish] : undefined });
    const t = s.t;
    o.position.set(t.x ?? 0, t.y ?? 0, t.z ?? 0);
    o.rotation.y = t.ry ?? 0;
    o.scale.setScalar(t.s ?? 1);
    group.add(o);
  }
  return group;
}

/**
 * Removes the faces nobody sees: triangles lying on the ground (y ≈ 0) and facing down, the undersides of bases,
 * plinths and posts. Works on a kit's merged, non-indexed geometry.
 */
function dropGroundFaces(g) {
  const pos = g.getAttribute('position');
  const keep = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let t = 0; t < pos.count; t += 3) {
    a.fromBufferAttribute(pos, t);
    b.fromBufferAttribute(pos, t + 1);
    c.fromBufferAttribute(pos, t + 2);
    const low = Math.max(a.y, b.y, c.y) < 0.02;
    const down = b.sub(a).cross(c.sub(a)).normalize().y < -0.99;
    if (!(low && down)) keep.push(t);
  }
  if (keep.length * 3 === pos.count) return;
  for (const [name, attr] of Object.entries(g.attributes)) {
    const out = new attr.array.constructor(keep.length * 3 * attr.itemSize);
    keep.forEach((t, i) => out.set(attr.array.subarray(t * attr.itemSize, (t + 3) * attr.itemSize), i * 3 * attr.itemSize));
    g.setAttribute(name, new THREE.BufferAttribute(out, attr.itemSize, attr.normalized));
  }
  g.computeBoundingSphere();
}

// ---- Landmarks -----------------------------------------------------------------------------------------------------

/** A stone plinth `w` square and `h` tall; returns its top. */
function plinth(kits, w, h = 1.2, color = PROP_COLORS.stone) {
  kits.solid.add(box(w + 0.4, 0.3, w + 0.4), PROP_COLORS.stoneDark, { y: 0.15 });
  kits.solid.add(box(w, h, w), color, { y: 0.3 + h / 2 });
  kits.solid.add(box(w + 0.2, 0.18, w + 0.2), PROP_COLORS.stoneDark, { y: 0.3 + h });
  kits.metal.add(box(w * 0.5, 0.3, 0.04), METAL.bronze, { y: 0.3 + h * 0.55, z: w / 2 + 0.01 });
  return 0.48 + h;
}

/** A round paved patch. */
const pave = (kits, r, color = 0xe8dcc4) => kits.solid.add(cyl(r, r, 0.08, 20), color, { y: 0.04 });

/** `n` water jets around a basin: each rises from radius `rr` at height `y` and arcs inward `2 × reach` into the pool. */
function addJets(kits, n, rr, y, reach, turn) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + turn;
    const c = rr - reach;
    kits.water.add(torus(reach, 0.035, 4, 8, Math.PI), 0xc8eef4, { x: Math.sin(a) * c, y, z: Math.cos(a) * c, ry: a - Math.PI / 2 });
  }
}

/**
 * The elephant fountain's water arc: it leaves the statue's trunk tip (the posed elephant's trunk hangs to 0.43 m above
 * its feet, 1.75 m in front of its middle; at scale 0.9 on the plinth that is y 1.69, z 0.98), rises and falls into
 * the pool in front.
 */
const TRUNK_ARC = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 1.72, 0.96), new THREE.Vector3(0, 2.8, 1.9), new THREE.Vector3(0, 0.84, 2.9));

/** @type {Record<string, (kits: PieceKits, ctx: { rng: ReturnType<typeof createRng>, statue: Function }) => void>} */
const LANDMARK_BUILDERS = {
  'clock-tower': (kits) => {
    const k = kits.solid;
    k.add(box(4.6, 0.4, 4.6), PROP_COLORS.stoneDark, { y: 0.2 });
    k.add(box(3.6, 9, 3.6), 0xe8d8b8, { y: 4.9 });
    for (let y = 1.5; y < 9; y += 1.5) k.add(box(3.7, 0.12, 3.7), 0xcab894, { y });
    k.add(box(4.0, 2.6, 4.0), 0xd8c8a4, { y: 10.6 });
    k.add(cone(3.1, 3.6, 4), 0x4f8a5a, { y: 13.7, ry: Math.PI / 4 });
    kits.metal.add(cyl(0.05, 0.05, 1.4, 5), METAL.gold, { y: 16.1 });
    kits.metal.add(sph(0.2, 8, 6), METAL.gold, { y: 15.6 });
    kits.metal.add(cone(0.25, 0.7, 3), METAL.gold, { x: 0.35, y: 16.5, rz: Math.PI / 2, sz: 0.2 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const f = { x: Math.sin(a) * 2.02, z: Math.cos(a) * 2.02, ry: a };
      kits.smooth.within(f, () => {
        kits.smooth.add(cyl(1.05, 1.05, 0.08, 24), 0xfaf6ea, { y: 10.6, rx: Math.PI / 2 }, S);
        kits.smooth.add(torus(1.05, 0.09, 6, 24), METAL.gold, { y: 10.6 }, S);
      });
      kits.solid.within(f, () => {
        kits.solid.add(box(0.08, 0.75, 0.04), 0x2e2a28, { y: 10.6 + 0.33, z: 0.07 });
        kits.solid.add(box(0.55, 0.08, 0.04), 0x2e2a28, { x: 0.25, y: 10.6, z: 0.07 });
        for (let h = 0; h < 12; h++) kits.solid.add(box(0.06, 0.15, 0.03), 0x2e2a28, { x: Math.sin((h / 12) * Math.PI * 2) * 0.85, y: 10.6 + Math.cos((h / 12) * Math.PI * 2) * 0.85, z: 0.06 });
        // A door and windows on each side.
        kits.solid.add(box(0.5, 1.2, 0.05), 0x7fb6d0, { y: 7.2, z: -0.2 });
      });
    }
    k.add(box(1.3, 2.4, 0.1), 0x6a4a32, { y: 1.6, z: 1.82 });
    for (const x of [-1.7, 1.7]) kits.solid.within({ x, z: 2.6 }, () => kits.smooth.within({ x, z: 2.6 }, () => addFlowers(kits, createRng(x > 0 ? 1 : 2), 1.2)));
  },
  'topiary-garden': (kits, { rng, statue }) => {
    kits.solid.add(box(9.6, 0.12, 7.6), 0x7ab04a, { y: 0.06 });
    kits.solid.add(box(1.6, 0.14, 7.6), 0xe8dcc4, { y: 0.07 });
    for (const x of [-4.5, 4.5]) for (let z = -3.4; z <= 3.4; z += 1.1) kits.solid.add(ico(0.5, 1), 0x5a8a3a, { x, y: 0.45, z, sy: 0.9 });
    for (const [x, z, sp, s, ry] of [[-2.6, -1.6, 'reticulated-giraffe', 0.85, 0.6], [2.6, -1.4, 'asian-elephant', 0.75, -0.6], [-2.4, 1.9, 'chilean-flamingo', 1.4, 0.3], [2.5, 2.0, 'domestic-rabbit', 2.6, -0.4]]) {
      kits.solid.add(cyl(0.9, 1.0, 0.3, 10), 0x8a6446, { x, y: 0.15, z });
      statue(sp, 'hedge', { x, y: 0.3, z, s, ry }, 600);
    }
    // The beds sit on the lawn (its top is 0.12 m), so the two tops don't fight.
    for (const z of [-3.2, 3.2]) kits.solid.within({ y: 0.06, z }, () => kits.smooth.within({ y: 0.06, z }, () => addFlowers(kits, rng, 1.4)));
  },
  'jungle-gate': (kits, { rng }) => {
    const k = kits.solid;
    for (const s of [-1, 1]) {
      k.add(cyl(0.8, 1.1, 7.5, 8), 0x7a5a3a, { x: s * 4, y: 3.75 });
      for (let i = 0; i < 4; i++) k.add(torus(0.9 - i * 0.02, 0.12, 4, 10), 0x4f7a3a, { x: s * 4, y: 1.5 + i * 1.6, rx: Math.PI / 2, rz: i });
      // A carved mask on each pillar.
      kits.smooth.add(sph(0.6, 10, 8), 0xd8a05a, { x: s * 4, y: 5.4, z: 0.75, sz: 0.4 }, S);
      for (const e of [-1, 1]) kits.smooth.add(sph(0.12, 6, 4), 0x2e2a28, { x: s * 4 + e * 0.22, y: 5.55, z: 0.95 }, S);
      k.add(box(0.5, 0.1, 0.1), 0xc83a2c, { x: s * 4, y: 5.15, z: 0.98 });
    }
    k.add(box(10, 1.0, 1.4), 0x6a4a32, { y: 7.4 });
    for (let i = 0; i < 16; i++) k.add(ico(rng.range(0.6, 1.0), 0), [0x4f8a3a, 0x6aa84a, 0x3f7a3a][i % 3], { x: -5.2 + i * 0.7, y: 8.2 + rng.range(-0.2, 0.5), z: rng.range(-0.5, 0.5) });
    for (let i = 0; i < 9; i++) k.add(cyl(0.04, 0.04, rng.range(1.2, 2.6), 4), 0x4f7a3a, { x: -3.4 + i * 0.85, y: 6.2, z: 0.5 });
    // A toucan on the beam.
    kits.smooth.add(sph(0.28, 10, 8), 0x2e2a28, { x: 2.3, y: 8.3, z: 0.6, sy: 1.3 }, S);
    kits.smooth.add(sph(0.16, 8, 6), 0xf7f3ea, { x: 2.3, y: 8.45, z: 0.82 }, S);
    kits.smooth.add(cone(0.12, 0.5, 8), 0xf28a2c, { x: 2.3, y: 8.6, z: 1.05, rx: Math.PI / 2 }, S);
  },
  windmill: (kits) => {
    const k = kits.solid;
    k.add(cyl(1.6, 2.3, 7, 8), 0xe8dcc4, { y: 3.5 });
    k.add(cyl(2.6, 2.6, 0.2, 8), 0x8a6446, { y: 3.0 });
    k.add(cone(1.9, 2.2, 8), 0x8a5a3a, { y: 8.1 });
    k.add(box(0.9, 1.6, 0.1), 0x4f8a5a, { y: 1.0, z: 2.18 });
    for (const y of [4.5, 6]) k.add(box(0.6, 0.7, 0.1), 0x7fb6d0, { y, z: 1.95 - (y - 4.5) * 0.12 });
    kits.smooth.add(sph(0.35, 8, 6), 0x6a4a32, { y: 7.6, z: 1.8 }, S);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      kits.solid.within({ y: 7.6, z: 2.0, rz: a }, () => {
        kits.solid.add(box(0.18, 4.4, 0.1), 0x6a4a32, { y: 2.3 });
        kits.solid.add(box(1.0, 3.6, 0.04), 0xf7f3ea, { x: 0.55, y: 2.6 });
        for (let j = 0; j < 4; j++) kits.solid.add(box(1.0, 0.05, 0.06), 0x6a4a32, { x: 0.55, y: 1.1 + j * 1, z: 0.03 });
      });
    }
    for (const x of [-2, 2]) kits.solid.within({ x, z: 2.4 }, () => kits.smooth.within({ x, z: 2.4 }, () => addFlowers(kits, createRng(x), 1.2)));
  },
  'fountain-plaza': (kits, { rng }) => {
    pave(kits, 5.8);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      kits.solid.add(box(0.5, 0.1, 0.5), 0xd0c4a8, { x: Math.sin(a) * 5.3, y: 0.09, z: Math.cos(a) * 5.3, ry: a });
    }
    kits.solid.add(cyl(3.2, 3.4, 0.7, 20), PROP_COLORS.stone, { y: 0.35 });
    kits.water.add(cyl(3.0, 3.0, 0.06, 20), PROP_COLORS.water, { y: 0.73 });
    kits.solid.within({ y: 0.5 }, () => kits.water.within({ y: 0.5 }, () => addFountain(kits, { r: 1.8 })));
    kits.solid.add(cyl(0.12, 0.16, 1.0, 8), PROP_COLORS.stone, { y: 3.0 });
    kits.solid.add(cyl(0.6, 0.25, 0.2, 10), PROP_COLORS.stone, { y: 3.5 });
    kits.water.add(cyl(0.05, 0.12, 1.0, 8), 0xc8eef4, { y: 4.1 });
    // Jets around the rim.
    addJets(kits, 8, 2.8, 0.76, 0.45, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      kits.solid.within({ x: Math.sin(a) * 4.6, z: Math.cos(a) * 4.6, ry: a + Math.PI }, () => {
        kits.solid.add(box(1.6, 0.08, 0.45), PROP_COLORS.wood, { y: 0.45 });
        kits.solid.add(box(1.6, 0.35, 0.06), PROP_COLORS.wood, { y: 0.72, z: -0.22, rx: -0.15 });
        for (const x of [-0.65, 0.65]) kits.solid.add(box(0.08, 0.45, 0.4), PROP_COLORS.metal, { x, y: 0.22 });
      });
      kits.solid.within({ x: Math.sin(a + 0.78) * 4.9, z: Math.cos(a + 0.78) * 4.9 }, () => addBush(kits, rng, 0x6fa04a, 0.6));
    }
  },
  lighthouse: (kits, { rng }) => {
    const k = kits.solid;
    for (let i = 0; i < 4; i++) k.within({ x: [-1.6, 1.4, -1, 1.2][i], z: [1.2, 1.4, -1.6, -1.2][i] }, () => addBoulder(kits, rng, 1.0, 0xb0a898));
    for (let i = 0; i < 6; i++) k.add(cyl(1.5 - i * 0.12, 1.62 - i * 0.12, 1.6, 12), i % 2 ? 0xf7f3ea : 0xd8402c, { y: 0.8 + i * 1.6 });
    k.add(cyl(1.25, 1.25, 0.2, 12), 0x3a3a3a, { y: 9.7 });
    kits.glass.add(cyl(0.75, 0.75, 1.3, 10), 0xffffff, { y: 10.45 });
    kits.glow.add(sph(0.45, 10, 8), 0xfff0a0, { y: 10.45 });
    k.add(cone(1.0, 1.0, 10), 0xd8402c, { y: 11.6 });
    kits.metal.add(sph(0.15, 8, 6), METAL.gold, { y: 12.2 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      k.add(box(0.05, 0.6, 0.05), 0x3a3a3a, { x: Math.sin(a) * 1.2, y: 10.1, z: Math.cos(a) * 1.2 });
    }
    k.add(box(0.8, 1.6, 0.1), 0x3a6a8a, { y: 0.8, z: 1.55 });
  },
  'observation-tower': (kits) => {
    const k = kits.solid;
    const h = 10;
    for (const x of [-1.6, 1.6]) for (const z of [-1.6, 1.6]) k.add(box(0.3, h, 0.3), PROP_COLORS.woodDark, { x, y: h / 2, z });
    // Four storeys: a ring of beams at each floor, a diagonal brace across each storey's east and west sides, and a
    // flight of stairs inside from one floor's landing to the next, turning back at every floor.
    const storey = h / 4;
    const brace = Math.atan2(storey, 3.2);
    const run = 2.6;
    const slope = Math.atan2(storey, run);
    for (let i = 0; i < 4; i++) {
      const y0 = i * storey;
      if (i > 0) {
        for (const [x, z, w, d] of [[0, -1.6, 3.4, 0.15], [0, 1.6, 3.4, 0.15], [-1.6, 0, 0.15, 3.4], [1.6, 0, 0.15, 3.4]]) k.add(box(w, 0.15, d), PROP_COLORS.wood, { x, y: y0, z });
        k.add(box(1.9, 0.1, 0.7), PROP_COLORS.woodLight, { y: y0, z: i % 2 ? 1.25 : -1.25 });
      }
      const dir = i % 2 ? -1 : 1;
      for (const x of [-1.6, 1.6]) k.add(box(0.12, 0.12, Math.hypot(3.2, storey)), PROP_COLORS.wood, { x, y: y0 + storey / 2, rx: (x > 0 ? 1 : -1) * dir * brace });
      k.add(box(0.8, 0.1, Math.hypot(run, storey)), PROP_COLORS.woodLight, { x: dir * 0.5, y: y0 + storey / 2, rx: -dir * slope });
    }
    k.add(box(4.6, 0.25, 4.6), PROP_COLORS.woodLight, { y: h });
    for (const [x, z, w, d] of [[0, -2.25, 4.6, 0.08], [0, 2.25, 4.6, 0.08], [-2.25, 0, 0.08, 4.6], [2.25, 0, 0.08, 4.6]]) k.add(box(w, 0.08, d), PROP_COLORS.wood, { x, y: h + 1.0, z });
    for (const x of [-2.2, 2.2]) for (const z of [-2.2, 2.2]) k.add(box(0.14, 2.6, 0.14), PROP_COLORS.woodDark, { x, y: h + 1.3, z });
    k.add(cone(3.6, 1.6, 4), 0x4f8a5a, { y: h + 3.4, ry: Math.PI / 4 });
    kits.solid.add(box(0.9, 0.5, 0.05), 0xe8402c, { y: h + 4.6 });
    kits.metal.add(cyl(0.03, 0.03, 1.2, 4), METAL.silver, { y: h + 4.5 });
  },
  'giraffe-statue': (kits, { statue }) => {
    pave(kits, 2.9);
    const top = plinth(kits, 2.4, 1.2, 0xe8dcc4);
    statue('reticulated-giraffe', 'bronze', { y: top, s: 1.4, ry: 0.5 }, 2200);
    for (const a of [0.8, 2.4, 3.9, 5.5]) kits.solid.within({ x: Math.sin(a) * 2.4, z: Math.cos(a) * 2.4 }, () => addBush(kits, createRng(a * 10), 0x6fa04a, 0.5));
  },
  pagoda: (kits, { rng }) => {
    const k = kits.solid;
    k.add(box(8, 0.12, 8), 0xe8dcb4, { y: 0.06 });
    for (let i = 0; i < 6; i++) k.add(box(5.5, 0.02, 0.06), 0xd4c49c, { x: -0.8, y: 0.13, z: 2.0 + i * 0.25 });
    k.add(box(3.6, 0.6, 3.6), PROP_COLORS.stoneDark, { y: 0.3 });
    let w = 3.0;
    let y = 0.6;
    for (let floor = 0; floor < 3; floor++) {
      const h = 1.7 - floor * 0.2;
      k.add(box(w, h, w), 0xf4e8cf, { y: y + h / 2 });
      for (const x of [-w / 2, w / 2]) for (const z of [-w / 2, w / 2]) k.add(box(0.2, h, 0.2), 0xc83a2c, { x, y: y + h / 2, z });
      k.add(box(w * 0.4, h * 0.6, 0.06), 0xc83a2c, { y: y + h * 0.4, z: w / 2 + 0.01 });
      const r = w * 0.95 + 0.6;
      k.add(cyl(r * 0.45, r, 0.7, 4, 1), 0x3a4a5a, { y: y + h + 0.3, ry: Math.PI / 4 });
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.add(cone(0.12, 0.5, 4), 0x3a4a5a, { x: (x * r) / Math.SQRT2, y: y + h + 0.1, z: (z * r) / Math.SQRT2, rx: z * 0.9, rz: -x * 0.9 });
      y += h + 0.65;
      w *= 0.78;
    }
    kits.metal.add(cyl(0.06, 0.1, 1.6, 6), METAL.gold, { y: y + 0.6 });
    for (let i = 0; i < 4; i++) kits.metal.add(torus(0.16, 0.04, 4, 8), METAL.gold, { y: y + 0.3 + i * 0.3, rx: Math.PI / 2 });
    for (const [x, z] of [[-2.6, 2.6], [2.8, 2.2], [2.4, -2.8]]) k.within({ x, z }, () => addBoulder(kits, rng, 0.5, 0xa8a090));
    k.within({ x: -3, z: -2.6 }, () => addTree(kits, rng, { h: 3.5, color: 0xe88aa8 }));
  },
  'dino-skeleton': (kits) => {
    const k = kits.solid;
    const bone = 0xf0e6cc;
    k.add(box(9.6, 0.12, 5.6), 0xd8c08a, { y: 0.06 });
    for (const [x, z] of [[-4.6, -2.6], [4.6, -2.6], [-4.6, 2.6], [4.6, 2.6]]) k.add(box(0.12, 0.8, 0.12), PROP_COLORS.woodDark, { x, y: 0.4, z });
    for (const z of [-2.6, 2.6]) k.add(box(9.2, 0.05, 0.05), 0xd8402c, { y: 0.7, z });
    // A long-necked dinosaur: vertebrae along a curve, ribs, legs, a little skull.
    const spine = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const x = -4.0 + t * 8.2;
      const y = t < 0.35 ? 2.2 + Math.sin((t / 0.35) * Math.PI * 0.5) * 0.6 : t < 0.6 ? 2.8 : 2.8 + Math.pow((t - 0.6) / 0.4, 1.4) * 3.6;
      spine.push([x, y]);
      k.add(ico(t > 0.6 ? 0.16 : 0.22, 0), bone, { x, y });
    }
    for (let i = 8; i < 17; i++) {
      const [x, y] = spine[i];
      kits.smooth.add(torus(0.75, 0.05, 4, 10, Math.PI), bone, { x, y: y - 0.05, rx: 0, ry: Math.PI / 2, rz: Math.PI }, S);
    }
    for (const [x, z] of [[-1.2, -0.5], [-1.2, 0.5], [1.5, -0.5], [1.5, 0.5]]) {
      k.add(cyl(0.12, 0.1, 1.4, 6), bone, { x, y: 2.0, z });
      k.add(cyl(0.1, 0.09, 1.3, 6), bone, { x: x + 0.1, y: 0.75, z });
      kits.smooth.add(sph(0.14, 6, 4), bone, { x, y: 1.35, z }, S);
      k.add(box(0.4, 0.1, 0.3), bone, { x: x + 0.15, y: 0.1, z });
    }
    const [hx, hy] = spine[26];
    k.add(box(0.7, 0.35, 0.35), bone, { x: hx + 0.3, y: hy + 0.05 });
    kits.smooth.add(sph(0.06, 6, 4), 0x2e2a28, { x: hx + 0.35, y: hy + 0.12, z: 0.18 }, S);
    // An information board.
    k.add(box(0.08, 1.3, 0.08), PROP_COLORS.woodDark, { x: 3.4, y: 0.65, z: 2.2 });
    k.add(box(1.1, 0.7, 0.06), 0x4f8a5a, { x: 3.4, y: 1.3, z: 2.2, rx: -0.2 });
  },
  'panda-statue': (kits, { statue }) => {
    pave(kits, 2.9);
    const top = plinth(kits, 2.4, 0.9, 0xe8e2d6);
    statue('giant-panda', null, { y: top, s: 2.2, ry: 0.3 }, 2400);
    // Bamboo either side.
    for (const x of [-2.3, 2.3]) {
      for (let i = 0; i < 4; i++) {
        const h = 2.4 + i * 0.5;
        kits.solid.add(cyl(0.06, 0.07, h, 5), 0x7ab04a, { x: x + (i % 2 ? 0.25 : -0.25), y: h / 2, z: -1.6 + (i > 1 ? 0.3 : 0) });
        kits.solid.add(cone(0.2, 0.6, 3), 0x5a9a3a, { x: x + (i % 2 ? 0.45 : -0.45), y: h - 0.3, z: -1.6, rz: i % 2 ? -1 : 1 });
      }
    }
  },
  glasshouse: (kits, { rng }) => {
    const k = kits.solid;
    k.add(box(11.4, 0.4, 9.4), PROP_COLORS.stone, { y: 0.2 });
    // The front wing: glass walls in a white frame (rails top and bottom, posts along the sides) under a glass vault.
    kits.glass.add(box(10.6, 3.0, 4.2), 0xffffff, { y: 1.9, z: 2.0 });
    for (const y of [0.45, 3.38]) {
      for (const z of [-0.1, 4.1]) kits.metal.add(box(10.7, 0.1, 0.1), 0xf7f7f2, { y, z });
      for (const x of [-5.3, 5.3]) kits.metal.add(box(0.1, 0.1, 4.2), 0xf7f7f2, { x, y, z: 2.0 });
    }
    for (const x of [-5.3, 5.3]) for (let z = -0.1; z <= 4.2; z += 1.4) kits.metal.add(box(0.08, 3.0, 0.08), 0xf7f7f2, { x, y: 1.9, z });
    kits.glass.add(cyl(4.4, 4.4, 3.0, 16, 1), 0xffffff, { y: 1.9, z: -1.2 });
    kits.glass.add(sph(4.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xffffff, { y: 3.4, z: -1.2 });
    kits.glass.add(cyl(2.1, 2.1, 3.6, 8, 1), 0xffffff, { y: 2.2, z: 2.6, rz: Math.PI / 2, sx: 1, sz: 1 });
    // White frames: ribs over the dome, rings and the front wing's ridge.
    for (let i = 0; i < 8; i++) kits.metal.add(torus(4.42, 0.06, 4, 16, Math.PI), 0xf7f7f2, { y: 3.4, z: -1.2, ry: (i / 8) * Math.PI });
    for (const y of [0.6, 1.9, 3.4]) kits.metal.add(torus(4.42, 0.06, 4, 24), 0xf7f7f2, { y, z: -1.2, rx: Math.PI / 2 });
    for (let x = -5; x <= 5; x += 1.25) kits.metal.add(box(0.08, 3.1, 0.08), 0xf7f7f2, { x, y: 1.9, z: 4.1 });
    k.add(torus(2.1, 0.08, 4, 12, Math.PI), 0xf7f7f2, { y: 3.4, z: 4.1 });
    kits.metal.add(sph(0.4, 10, 8), METAL.gold, { y: 7.9, z: -1.2 });
    kits.metal.add(cyl(0.05, 0.05, 1.0, 5), METAL.gold, { y: 8.4, z: -1.2 });
    // Palms and ferns inside.
    for (const [x, z, h] of [[-1.6, -1.6, 4.6], [1.8, -0.4, 5.6], [0, -3.4, 4.2]]) kits.solid.within({ x, z }, () => addPalm(kits, rng, h));
    for (let i = 0; i < 6; i++) kits.solid.within({ x: rng.range(-3.5, 3.5), z: rng.range(-3.5, 1) }, () => addBush(kits, rng, 0x4f9a4a, 0.6));
    k.add(box(1.4, 2.4, 0.1), 0xf7f7f2, { y: 1.6, z: 4.12 });
  },
  'elephant-fountain': (kits, { statue }) => {
    pave(kits, 4.8);
    kits.solid.add(cyl(4.0, 4.2, 0.8, 20), PROP_COLORS.stone, { y: 0.4 });
    kits.water.add(cyl(3.8, 3.8, 0.06, 20), PROP_COLORS.water, { y: 0.83 });
    // The plinth ends under the front feet, so the trunk hangs free over the water.
    kits.solid.add(box(2.6, 1.0, 2.0), PROP_COLORS.stoneDark, { y: 0.8, z: -0.6 });
    statue('asian-elephant', 'bronze', { y: 1.3, z: -0.6, s: 0.9, ry: 0 }, 2200);
    // The water arc from its trunk into the pool.
    kits.water.add(new THREE.TubeGeometry(TRUNK_ARC, around(14), 0.07, 5), 0xc8eef4);
    addJets(kits, 6, 3.5, 0.86, 0.4, 0.5);
  },
  balloon: (kits) => {
    const k = kits.solid;
    pave(kits, 3.6, 0xd8c8a8);
    const colors = [0xe8402c, 0xf2c23c, 0x4aa8c8, 0x5ab06a, 0xf28a2c, 0xb07ad8];
    const n = 12;
    for (let i = 0; i < n; i++) {
      kits.smooth.add(sph(3.0, 3, 14, (i / n) * Math.PI * 2, (Math.PI * 2) / n, 0, Math.PI * 0.82), colors[i % 6], { y: 11.5, sy: 1.15 }, S);
    }
    kits.smooth.add(cyl(1.05, 0.7, 0.8, 12), colors[0], { y: 8.2 }, S);
    k.add(box(1.4, 1.0, 1.4), 0xb58a5c, { y: 6.6 });
    k.add(box(1.5, 0.12, 1.5), 0x8a6446, { y: 7.1 });
    for (const x of [-0.6, 0.6]) for (const z of [-0.6, 0.6]) k.add(cyl(0.02, 0.02, 1.4, 4), 0x6a4a32, { x: x * 1.2, y: 7.7, z: z * 1.2, rx: z * 0.3, rz: -x * 0.3 });
    k.add(box(0.8, 0.9, 0.4), PROP_COLORS.woodDark, { x: 2.4, y: 0.45, z: 2.2 });
  },
  'rainbow-bridge': (kits) => {
    const k = kits.solid;
    kits.water.add(box(3.6, 0.08, 6.2), PROP_COLORS.water, { y: 0.1 });
    for (const x of [-1.9, 1.9]) k.add(box(0.3, 0.3, 6.2), PROP_COLORS.stone, { x, y: 0.15 });
    const colors = [0xe8402c, 0xf28a2c, 0xf2d04a, 0x5ab06a, 0x4a8ad8, 0x8a5ad8];
    const span = 11;
    const rise = 1.6;
    const steps = around(16);
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const y0 = Math.sin(t0 * Math.PI) * rise;
      const y1 = Math.sin(t1 * Math.PI) * rise;
      const x = -span / 2 + ((t0 + t1) / 2) * span;
      const slope = Math.atan2(y1 - y0, span / steps);
      k.add(box(span / steps + 0.05, 0.25, 2.4), 0xd8c8a8, { x, y: (y0 + y1) / 2 + 0.3, rz: slope });
      colors.forEach((c, j) => {
        for (const s of [-1, 1]) k.add(box(span / steps + 0.03, 0.12, 0.08), c, { x, y: (y0 + y1) / 2 + 1.15 - j * 0.13, z: s * (1.18 + 0.001 * j), rz: slope });
      });
      if (i % 2 === 0) for (const s of [-1, 1]) k.add(box(0.1, 0.9, 0.1), 0xf7f3ea, { x, y: (y0 + y1) / 2 + 0.75, z: s * 1.18 });
    }
    for (const x of [-span / 2 - 0.2, span / 2 + 0.2]) for (const s of [-1, 1]) {
      k.add(box(0.5, 1.4, 0.5), PROP_COLORS.stone, { x, y: 0.7, z: s * 1.3 });
      kits.glow.add(sph(0.2, 8, 6), 0xfff0c0, { x, y: 1.6, z: s * 1.3 });
    }
  },
  'ferris-wheel': (kits) => {
    const k = kits.solid;
    const r = 6;
    const cy = r + 1.4;
    k.add(box(8, 0.4, 4.4), PROP_COLORS.stoneDark, { y: 0.2 });
    for (const z of [-1, 1]) {
      for (const s of [-1, 1]) k.add(box(0.3, cy * 1.06, 0.3), 0xf7f3ea, { x: s * 1.9, y: cy / 2, z: z * 1.2, rz: s * 0.25, rx: -z * 0.08 });
      kits.metal.add(torus(r, 0.12, 6, 32), 0xe8402c, { y: cy, z: z * 0.6 });
      for (let i = 0; i < 8; i++) k.add(box(0.08, r * 2, 0.08), 0xf7f3ea, { y: cy, z: z * 0.6, rz: (i / 8) * Math.PI });
    }
    k.add(cyl(0.35, 0.35, 1.6, 10), PROP_COLORS.metal, { y: cy, rx: Math.PI / 2 });
    const colors = [0xe8402c, 0xf2c23c, 0x4aa8c8, 0x5ab06a, 0xf28a2c, 0xb07ad8];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const x = Math.sin(a) * r;
      const y = cy + Math.cos(a) * r;
      kits.smooth.add(cyl(0.6, 0.55, 0.9, 10), colors[i % 6], { x, y: y - 0.75, z: 0 }, S);
      kits.smooth.add(sph(0.62, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xf7f3ea, { x, y: y - 0.3 }, S);
      k.add(box(0.05, 0.45, 0.05), PROP_COLORS.metal, { x, y: y - 0.1 });
      kits.glow.add(sph(0.08, 5, 4), 0xfff0a0, { x: x * 1.03, y: cy + Math.cos(a) * r * 1.03, z: 0.75 });
    }
    k.add(box(2.4, 2.2, 1.6), 0xf2c23c, { x: 3.6, y: 1.3, z: 1.2 });
    k.add(box(2.8, 0.2, 2.0), 0xe8402c, { x: 3.6, y: 2.5, z: 1.2 });
  },
  'light-show': (kits) => {
    const k = kits.solid;
    k.add(cyl(4.6, 4.8, 0.5, 24), 0x3a3a48, { y: 0.25 });
    k.add(cyl(4.3, 4.3, 0.06, 24), 0x22222c, { y: 0.52 });
    const colors = [0xff4a8a, 0x4ad8ff, 0xffd84a, 0x8aff6a, 0xb06aff, 0xff8a3a];
    // Light towers around the stage, each with a beam into the sky.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.sin(a) * 4.2;
      const z = Math.cos(a) * 4.2;
      k.add(box(0.4, 4, 0.4), 0x4a4a58, { x, y: 2.5, z });
      k.add(cyl(0.35, 0.25, 0.5, 8), 0x2a2a34, { x, y: 4.6, z, rx: -Math.cos(a) * 0.5, rz: Math.sin(a) * 0.5 });
      kits.glow.add(sph(0.26, 8, 6), colors[i], { x: x * 1.02, y: 4.8, z: z * 1.02 });
      const cone = cyl(1.6, 0.25, 14, 12, 1, true);
      cone.translate(0, 7, 0);
      kits.beam.add(cone, colors[i], { x, y: 4.8, z, rx: -Math.cos(a) * 0.45, rz: Math.sin(a) * 0.45 });
    }
    // A glowing orb sculpture in the middle and floor lights.
    kits.glow.add(ico(1.1, 1), 0xd8f0ff, { y: 2.2 });
    kits.solid.add(cyl(0.3, 0.5, 1.1, 8), 0x3a3a48, { y: 1.05 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      kits.glow.add(box(0.3, 0.06, 0.3), colors[i % 6], { x: Math.sin(a) * 3.2, y: 0.56, z: Math.cos(a) * 3.2, ry: a });
    }
  },
  'golden-ark': (kits, { statue }) => {
    const k = kits.solid;
    kits.water.add(box(15.6, 0.08, 9.6), PROP_COLORS.water, { y: 0.06 });
    k.add(box(15.8, 0.3, 0.3), PROP_COLORS.stone, { y: 0.15, z: 4.9 });
    // The hull: planks narrowing to the bow and stern.
    for (let i = 0; i < 5; i++) {
      const y = 0.4 + i * 0.55;
      const w = 9 + i * 0.9;
      k.add(box(w, 0.55, 3.6 + i * 0.3), i % 2 ? 0x9a6a3a : 0x8a5a32, { y });
      kits.metal.add(box(w + 0.05, 0.08, 3.62 + i * 0.3), METAL.gold, { y: y + 0.28 });
    }
    // The bow and the stern sweep up.
    for (const s of [-1, 1]) {
      k.add(box(2.6, 1.6, 3.4), 0x8a5a32, { x: s * 5.9, y: 2.0, rz: -s * 0.5 });
      kits.metal.add(box(2.7, 0.1, 3.45), METAL.gold, { x: s * 6.2, y: 2.85, rz: -s * 0.5 });
    }
    // The cabin with a gold roof.
    k.add(box(6, 2.2, 3), 0xd8b07a, { y: 4.1 });
    for (const x of [-2, 0, 2]) k.add(box(0.8, 0.8, 0.06), 0x3a2a1a, { x, y: 4.2, z: 1.52 });
    kits.metal.add(cyl(0.4, 2.4, 1.4, 4, 1), METAL.gold, { y: 5.9, ry: Math.PI / 4, sx: 1.8, sz: 0.9 });
    kits.metal.add(sph(0.35, 8, 6), METAL.gold, { y: 6.8 });
    // Golden animals two by two on deck.
    statue('reticulated-giraffe', 'gold', { x: -4.6, y: 2.9, z: -0.5, s: 1.0, ry: Math.PI / 2 }, 550);
    statue('reticulated-giraffe', 'gold', { x: -3.6, y: 2.9, z: 0.8, s: 0.9, ry: Math.PI / 2 }, 550);
    statue('asian-elephant', 'gold', { x: 4.4, y: 2.9, z: -0.4, s: 0.7, ry: -Math.PI / 2 }, 550);
    statue('asian-elephant', 'gold', { x: 4.2, y: 2.9, z: 1.0, s: 0.6, ry: -Math.PI / 2 }, 550);
    k.add(box(4, 0.15, 1.0), PROP_COLORS.woodDark, { x: 7.0, y: 1.3, z: 3.0, rx: 0, rz: -0.4 });
  },
};

// ---- Trophies and the shelf ----------------------------------------------------------------------------------------

/** A cup's profile for a lathe: foot, stem, bowl, up to the rim. */
const CUP = [[0, 0], [0.32, 0], [0.32, 0.08], [0.12, 0.14], [0.08, 0.4], [0.16, 0.5], [0.3, 0.62], [0.36, 0.85], [0.38, 1.02], [0.34, 1.04]].map(([x, y]) => new THREE.Vector2(x, y));
/** The bowl's inside, from the rim down its inner wall to a floor, so the cup isn't see-through from above. */
const CUP_INSIDE = [[0.34, 1.04], [0.31, 0.98], [0.27, 0.86], [0, 0.86]].map(([x, y]) => new THREE.Vector2(x, y));

/**
 * A trophy, 1.4 m tall at scale 1 (the shelf shrinks them): a cup on a wooden base with the award's emblem on top
 * and its colour band on the base. Welfare: a heart; visitors: a person; conservation: a leaf; clean: a sparkle.
 * Gold is biggest, bronze smallest.
 */
export function addTrophy(kits, award, grade) {
  const metal = METAL[GRADES[grade]];
  const s = [0.82, 0.9, 1][grade];
  const band = { welfare: 0xe86a8a, visitors: 0x4a8ad8, conservation: 0x4ab06a, clean: 0x4ac8d8 }[award];
  kits.solid.within({ s }, () => kits.metal.within({ s }, () => kits.smooth.within({ s }, () => {
    kits.solid.add(box(0.7, 0.3, 0.7), 0x5a3a2a, { y: 0.15 });
    kits.solid.add(box(0.72, 0.08, 0.72), band, { y: 0.22 });
    kits.metal.add(lathe(CUP, 16), metal, { y: 0.3 }, S);
    kits.metal.add(lathe(CUP_INSIDE, 16), new THREE.Color(metal).multiplyScalar(0.62).getHex(), { y: 0.3 }, S);
    for (const sx of [-1, 1]) kits.metal.add(torus(0.17, 0.035, 6, 12, Math.PI), metal, { x: sx * 0.37, y: 1.0, rz: (-sx * Math.PI) / 2 }, S);
    const top = 1.45;
    kits.metal.add(cyl(0.05, 0.08, 0.32, 8), metal, { y: top - 0.17 }, S);
    if (award === 'welfare') {
      for (const sx of [-1, 1]) kits.metal.add(sph(0.12), metal, { x: sx * 0.09, y: top + 0.12, sz: 0.6 }, S);
      kits.metal.add(cone(0.2, 0.24, 12), metal, { y: top - 0.0, rx: Math.PI, sz: 0.6 }, S);
    } else if (award === 'visitors') {
      kits.metal.add(sph(0.1), metal, { y: top + 0.24 }, S);
      kits.metal.add(capsule(0.1, 0.12, 4, 8), metal, { y: top + 0.04 }, S);
      for (const sx of [-1, 1]) kits.metal.add(capsule(0.04, 0.14, 3, 6), metal, { x: sx * 0.15, y: top + 0.14, rz: -sx * 0.8 }, S);
    } else if (award === 'conservation') {
      kits.metal.add(sph(0.16, 12, 8), metal, { y: top + 0.12, sx: 0.55, sz: 0.2, sy: 1.25, rz: 0.5 }, S);
      kits.metal.add(sph(0.12, 10, 8), 0x5ab06a, { x: 0.1, y: top + 0.05, sx: 0.5, sz: 0.2, sy: 1.15, rz: -0.6 }, S);
    } else {
      kits.metal.add(octa(0.17, 0), metal, { y: top + 0.14, sx: 0.6, sz: 0.3 }, S);
      kits.metal.add(octa(0.08, 0), metal, { x: 0.15, y: top + 0.3, sz: 0.3 }, S);
    }
    // A grade plate on the front.
    kits.metal.add(box(0.36, 0.12, 0.02), metal, { y: 0.12, z: 0.36 });
  })));
}

/** The detail of the trophies on the shelf (shapes.js: the "tiny" segment scale). */
const SHELF_TROPHY_DETAIL = 0.3;

/**
 * The trophy shelf by the gate (PRD §12.4): a roofed wooden cabinet with three glass-fronted shelves, holding up to
 * 12 trophies, oldest first. `awards` lists `{ award, grade }`.
 */
export function addTrophyShelf(kits, awards) {
  const k = kits.solid;
  const w = 4.2;
  k.add(box(w + 0.4, 0.3, 1.4), PROP_COLORS.stoneDark, { y: 0.15 });
  k.add(box(w, 3.2, 0.12), PROP_COLORS.woodDark, { y: 1.9, z: -0.5 });
  for (const x of [-w / 2, w / 2]) k.add(box(0.16, 3.2, 1.1), PROP_COLORS.woodDark, { x, y: 1.9 });
  k.add(box(w + 0.6, 0.18, 1.5), 0x4f8a5a, { y: 3.6, rx: 0.12 });
  k.add(box(w + 0.2, 0.5, 0.12), 0x4f8a5a, { y: 3.95, z: 0.4 });
  kits.metal.add(octa(0.3, 0), METAL.gold, { y: 4.5, sz: 0.4 });
  const shelves = [0.55, 1.55, 2.55];
  for (const y of shelves) k.add(box(w - 0.1, 0.1, 1.0), PROP_COLORS.woodLight, { y });
  kits.glass.add(box(w - 0.1, 3.0, 0.04), 0xffffff, { y: 1.9, z: 0.53 });
  for (const y of [0.5, 1.5, 2.5, 3.45]) kits.metal.add(box(w, 0.05, 0.05), METAL.gold, { y, z: 0.55 });
  awards.slice(0, 12).forEach((a, i) => {
    const y = shelves[Math.floor(i / 4)] + 0.05;
    const x = -1.5 + (i % 4) * 1.0;
    // Small and behind glass: the shelf's trophies are built at the lowest detail on every tier.
    withShapeDetail(SHELF_TROPHY_DETAIL, () => kits.solid.within({ x, y, s: 0.66 }, () => kits.metal.within({ x, y, s: 0.66 }, () => kits.smooth.within({ x, y, s: 0.66 }, () => addTrophy(kits, a.award, a.grade)))));
  });
}

// ---- The conservation wall ----------------------------------------------------------------------------------------

/** The wall's painted face: width and height in metres (the texture matches its aspect). */
export const WALL_FACE = { w: 9, h: 3.6 };

/**
 * The conservation wall (PRD §11.9): a stone wall with a world map and a plaque for every funded project (both on
 * the painted face, `ctx.wallTexture`) and a pin standing out of the map at each project.
 */
function addConservationWall(kits, projects, group, ctx) {
  const k = kits.solid;
  const { w, h } = WALL_FACE;
  k.add(box(w + 1.2, 0.3, 1.6), PROP_COLORS.stoneDark, { y: 0.15 });
  k.add(box(w + 0.8, h + 0.9, 0.7), 0xd8ccb4, { y: 0.3 + (h + 0.9) / 2, z: -0.2 });
  k.add(box(w + 1.1, 0.25, 0.95), PROP_COLORS.stoneDark, { y: 0.3 + h + 0.9 + 0.12, z: -0.2 });
  for (const x of [-w / 2 - 0.55, w / 2 + 0.55]) {
    k.add(box(0.6, h + 1.6, 0.9), PROP_COLORS.stone, { x, y: 0.3 + (h + 1.6) / 2, z: -0.2 });
    kits.smooth.add(sph(0.3, 10, 8), 0x4ab06a, { x, y: h + 2.25 }, S);
  }
  for (const x of [-w / 2 + 1, w / 2 - 1]) kits.solid.within({ x, z: 0.95 }, () => kits.smooth.within({ x, z: 0.95 }, () => addFlowers(kits, createRng(x * 3), 1.6)));
  // The painted face.
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: ctx.wallTexture ? 0xffffff : 0x9ac8d8, map: ctx.wallTexture ?? null, roughness: 0.85 }));
  face.name = 'wall-face';
  face.position.set(0, 0.3 + 0.45 + h / 2, 0.16);
  face.receiveShadow = true;
  group.add(face);
  // Pins on the map (the top part of the face).
  const map = wallMapRect();
  for (const id of projects) {
    const [lon, lat] = PROJECT_PINS[id] ?? [0, 0];
    const x = -w / 2 + (map.x + ((lon + 180) / 360) * map.w) * w;
    const y = 0.3 + 0.45 + h - (map.y + ((90 - lat) / 180) * map.h) * h;
    k.add(cyl(0.02, 0.02, 0.3, 4), 0x3a3a3a, { x, y, z: 0.3, rx: Math.PI / 2 });
    kits.smooth.add(sph(0.11, 10, 8), 0xe8402c, { x, y, z: 0.45 }, S);
  }
}

/** Where the world map sits on the wall's face, as fractions of its width and height. */
export const wallMapRect = () => ({ x: 0.04, y: 0.05, w: 0.92, h: 0.58 });
