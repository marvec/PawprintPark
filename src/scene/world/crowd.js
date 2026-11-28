// People in the zoo (PRD §9, §10, §17): visitors, staff and the welfare inspector as toy-like figures in the
// keeper's style, drawn as a crowd. Every person is the same rounded figure (body, head, two legs, two arms) plus the
// items they wear or carry (hair, hats, bags, holiday outfits, uniforms). The figure is one instanced mesh, and each
// item is one more, so a whole crowd costs one draw call per item kind, not one per person. Colours (skin, top,
// bottom, hair, shoes, accent), body shape and the pose come per instance; the vertex shader swings the limbs, so
// walking, idling and sitting cost no CPU work per frame.
//
// Pure scene building: plain Object3D trees, no WebGL until a renderer draws them.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { placeMatrix } from './kit.js';

/** Limbs, each with its pivot (metres, for a figure about 1.7 m tall). */
export const LIMBS = /** @type {const} */ (['body', 'head', 'legL', 'legR', 'armL', 'armR']);
const PIVOTS = [[0, 0.84, 0], [0, 1.3, 0], [-0.1, 0.84, 0], [0.1, 0.84, 0], [-0.25, 1.24, 0], [0.25, 1.24, 0]];

/** Colour slots: a part takes the person's colour for its slot; `fixed` keeps the part's own colour. */
export const SLOTS = /** @type {const} */ (['skin', 'top', 'bottom', 'hair', 'shoes', 'accent', 'fixed']);

/** Poses the shader knows. `cheer` raises both arms (a wowed visitor), `point` raises one (staff at work). */
export const PERSON_POSES = /** @type {const} */ (['idle', 'walk', 'sit', 'cheer', 'work']);

/** The figure's height before a person's own height scale. */
export const PERSON_HEIGHT = 1.72;

/** Shared by every crowd material: the clock that drives the limbs, and the ground lift for seated people. */
export const CROWD_UNIFORMS = { uPeopleTime: { value: 0 } };

const _m = new THREE.Matrix4();

/**
 * Collects parts of a person or an item: each part sits on a limb and takes a colour slot. The merged geometry
 * carries `position`, `normal`, `color` (the part's own colour, or white for slotted parts) and `aPart` (limb, slot).
 */
function createPartKit(seg) {
  const parts = [];
  const kit = {
    seg,
    /**
     * @param {THREE.BufferGeometry} geo
     * @param {{ limb: typeof LIMBS[number], slot: typeof SLOTS[number], color?: number, flat?: boolean }} on
     * @param {import('./kit.js').Place} [t]
     */
    add(geo, on, t) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && !(name === 'normal' && !on.flat)) g.deleteAttribute(name);
      g.applyMatrix4(placeMatrix(t, _m));
      if (on.flat || !g.getAttribute('normal')) g.computeVertexNormals();
      const n = g.getAttribute('position').count;
      const color = new Float32Array(n * 3);
      const c = new THREE.Color(on.slot === 'fixed' ? on.color ?? 0xffffff : 0xffffff);
      for (let i = 0; i < n; i++) color.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(color, 3));
      const part = new Float32Array(n * 2);
      const limb = LIMBS.indexOf(on.limb);
      const slot = SLOTS.indexOf(on.slot);
      for (let i = 0; i < n; i++) part.set([limb, slot], i * 2);
      g.setAttribute('aPart', new THREE.BufferAttribute(part, 2));
      parts.push(g);
      geo.dispose();
      return kit;
    },
    geometry() {
      const g = mergeGeometries(parts, false);
      for (const p of parts) p.dispose();
      parts.length = 0;
      g.computeBoundingSphere();
      return g;
    },
  };
  return kit;
}

// ---- Geometry: the figure and the items ----------------------------------------------------------------------------

const sphere = (k, r, w = 1, h = 1) => new THREE.SphereGeometry(r, Math.max(5, Math.round(k.seg * w)), Math.max(3, Math.round(k.seg * 0.7 * h)));
const capsule = (k, r, len) => new THREE.CapsuleGeometry(r, len, Math.max(2, Math.round(k.seg / 4)), Math.max(6, Math.round(k.seg * 0.75)));
const cyl = (k, rt, rb, h, open = false) => new THREE.CylinderGeometry(rt, rb, h, Math.max(6, Math.round(k.seg * 0.85)), 1, open);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cone = (k, r, h) => new THREE.ConeGeometry(r, h, Math.max(5, Math.round(k.seg * 0.7)));
const torus = (k, r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 5, Math.max(8, k.seg), arc);
/** A dome: the top half of a sphere. */
const dome = (k, r, cut = Math.PI / 2) => new THREE.SphereGeometry(r, Math.max(6, k.seg), Math.max(3, Math.round(k.seg * 0.4)), 0, Math.PI * 2, 0, cut);

const HEAD_Y = 1.5;
const DARK = 0x2e2620;

/** The figure: chunky body, big head with eyes, legs with shoes, arms with hands. Faces +z, feet on y = 0. */
function figure(k) {
  const B = { limb: 'body', slot: 'top' };
  k.add(capsule(k, 0.2, 0.26), B, { y: 1.06, sz: 0.82 });
  k.add(cyl(k, 0.205, 0.2, 0.12), { limb: 'body', slot: 'bottom' }, { y: 0.88, sz: 0.82 });
  // Collar.
  k.add(cyl(k, 0.1, 0.13, 0.06), B, { y: 1.33 });
  const H = { limb: 'head', slot: 'skin' };
  k.add(sphere(k, 0.2), H, { y: HEAD_Y });
  k.add(sphere(k, 0.045), H, { y: HEAD_Y - 0.04, z: 0.19, sx: 1.1 });
  for (const s of [-1, 1]) {
    k.add(sphere(k, 0.028, 0.4, 0.4), { limb: 'head', slot: 'fixed', color: DARK }, { x: s * 0.075, y: HEAD_Y + 0.03, z: 0.18 });
    k.add(sphere(k, 0.045, 0.5, 0.6), H, { x: s * 0.195, y: HEAD_Y, sz: 0.6 });
    const leg = { limb: s < 0 ? 'legL' : 'legR', slot: 'bottom' };
    k.add(capsule(k, 0.085, 0.42), leg, { x: s * 0.1, y: 0.52 });
    k.add(sphere(k, 0.1, 0.7, 0.6), { limb: leg.limb, slot: 'shoes' }, { x: s * 0.1, y: 0.08, z: 0.04, sy: 0.75, sz: 1.35 });
    const arm = s < 0 ? 'armL' : 'armR';
    k.add(capsule(k, 0.068, 0.3), { limb: arm, slot: 'top' }, { x: s * 0.27, y: 1.04, rz: s * 0.1 });
    k.add(sphere(k, 0.07, 0.6, 0.6), { limb: arm, slot: 'skin' }, { x: s * 0.29, y: 0.8 });
  }
}

/** Where a hand is, for things held in it. */
const HAND = { L: { x: -0.29, y: 0.78 }, R: { x: 0.29, y: 0.78 } };
const hat = (k, slot, color) => ({ limb: 'head', slot, color });
const fixed = (limb, color) => ({ limb, slot: 'fixed', color });

/**
 * Every item a person can wear or carry. Each builds at the figure's scale, on the limb it moves with.
 * @type {Record<string, (k: ReturnType<typeof createPartKit>) => void>}
 */
const ITEM_BUILDERS = {
  // Hair (slot `hair`).
  'hair-short': (k) => k.add(dome(k, 0.212, Math.PI * 0.55), { limb: 'head', slot: 'hair' }, { y: HEAD_Y + 0.01, rx: -0.25 }),
  'hair-long': (k) => {
    k.add(dome(k, 0.215, Math.PI * 0.55), { limb: 'head', slot: 'hair' }, { y: HEAD_Y + 0.01, rx: -0.2 });
    k.add(capsule(k, 0.15, 0.2), { limb: 'head', slot: 'hair' }, { y: HEAD_Y - 0.12, z: -0.09, sx: 1.35, sz: 0.7 });
  },
  'hair-bun': (k) => {
    k.add(dome(k, 0.212, Math.PI * 0.52), { limb: 'head', slot: 'hair' }, { y: HEAD_Y + 0.01, rx: -0.2 });
    k.add(sphere(k, 0.09), { limb: 'head', slot: 'hair' }, { y: HEAD_Y + 0.2, z: -0.1 });
  },
  'hair-ponytail': (k) => {
    k.add(dome(k, 0.212, Math.PI * 0.52), { limb: 'head', slot: 'hair' }, { y: HEAD_Y + 0.01, rx: -0.2 });
    k.add(capsule(k, 0.06, 0.18), { limb: 'head', slot: 'hair' }, { y: HEAD_Y - 0.02, z: -0.24, rx: 0.5 });
  },
  'hair-curly': (k) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      k.add(sphere(k, 0.085, 0.6, 0.6), { limb: 'head', slot: 'hair' }, { x: Math.sin(a) * 0.15, y: HEAD_Y + 0.12, z: Math.cos(a) * 0.15 - 0.03 });
    }
    k.add(sphere(k, 0.13), { limb: 'head', slot: 'hair' }, { y: HEAD_Y + 0.17, z: -0.03 });
  },
  beard: (k) => k.add(sphere(k, 0.13), { limb: 'head', slot: 'hair' }, { y: HEAD_Y - 0.11, z: 0.11, sy: 0.75, sz: 0.6 }),
  // Hats and bits (slot `accent`, or fixed colours).
  cap: (k) => {
    k.add(dome(k, 0.218), hat(k, 'accent'), { y: HEAD_Y + 0.04 });
    k.add(cyl(k, 0.17, 0.17, 0.025), hat(k, 'accent'), { y: HEAD_Y + 0.05, z: 0.14, sz: 0.9 });
  },
  sunhat: (k) => {
    k.add(cyl(k, 0.34, 0.34, 0.025), hat(k, 'accent'), { y: HEAD_Y + 0.08 });
    k.add(cyl(k, 0.17, 0.2, 0.15), hat(k, 'accent'), { y: HEAD_Y + 0.16 });
    k.add(cyl(k, 0.205, 0.205, 0.04), fixed('head', 0xf7f3ea), { y: HEAD_Y + 0.11 });
  },
  beanie: (k) => {
    k.add(dome(k, 0.222), hat(k, 'accent'), { y: HEAD_Y + 0.04, sy: 1.15 });
    k.add(sphere(k, 0.06), fixed('head', 0xf7f3ea), { y: HEAD_Y + 0.3 });
  },
  glasses: (k) => {
    for (const s of [-1, 1]) k.add(torus(k, 0.045, 0.01), fixed('head', DARK), { x: s * 0.075, y: HEAD_Y + 0.03, z: 0.195 });
    k.add(box(0.06, 0.012, 0.012), fixed('head', DARK), { y: HEAD_Y + 0.035, z: 0.2 });
  },
  backpack: (k) => {
    k.add(box(0.3, 0.34, 0.14), { limb: 'body', slot: 'accent' }, { y: 1.06, z: -0.2 });
    k.add(box(0.26, 0.12, 0.06), { limb: 'body', slot: 'accent' }, { y: 0.95, z: -0.29 });
  },
  skirt: (k) => k.add(cone(k, 0.3, 0.32), { limb: 'body', slot: 'bottom' }, { y: 0.78, sz: 0.85 }),
  balloon: (k) => {
    k.add(cyl(k, 0.004, 0.004, 0.9, true), fixed('armR', 0xf7f3ea), { x: HAND.R.x, y: HAND.R.y + 0.45 });
    k.add(sphere(k, 0.16, 1, 1), { limb: 'armR', slot: 'accent' }, { x: HAND.R.x, y: HAND.R.y + 0.98, sy: 1.15 });
  },
  cane: (k) => k.add(cyl(k, 0.02, 0.02, 0.8), fixed('armR', 0x6a4a32), { x: HAND.R.x + 0.02, y: HAND.R.y - 0.38, z: 0.06 }),
  // Halloween.
  'witch-hat': (k) => {
    k.add(cyl(k, 0.36, 0.36, 0.025), fixed('head', 0x2c2438), { y: HEAD_Y + 0.12 });
    k.add(cone(k, 0.2, 0.5), fixed('head', 0x2c2438), { y: HEAD_Y + 0.38, rx: -0.15 });
    k.add(cyl(k, 0.19, 0.2, 0.06), fixed('head', 0x8a4ac8), { y: HEAD_Y + 0.17 });
  },
  'pumpkin-head': (k) => {
    k.add(sphere(k, 0.25), fixed('head', 0xf08a24), { y: HEAD_Y + 0.02, sy: 0.85 });
    for (const s of [-1, 1]) k.add(cone(k, 0.04, 0.05), fixed('head', 0x2e2620), { x: s * 0.08, y: HEAD_Y + 0.06, z: 0.22, rx: Math.PI / 2 });
    k.add(box(0.14, 0.03, 0.02), fixed('head', 0x2e2620), { y: HEAD_Y - 0.06, z: 0.225 });
    k.add(cyl(k, 0.025, 0.03, 0.08), fixed('head', 0x4f7a3a), { y: HEAD_Y + 0.24 });
  },
  'cat-ears': (k) => {
    k.add(torus(k, 0.2, 0.012, Math.PI), fixed('head', 0x2c2438), { y: HEAD_Y + 0.02 });
    for (const s of [-1, 1]) k.add(cone(k, 0.07, 0.13), fixed('head', 0x2c2438), { x: s * 0.12, y: HEAD_Y + 0.21, rz: -s * 0.35 });
  },
  horns: (k) => {
    for (const s of [-1, 1]) k.add(cone(k, 0.045, 0.13), fixed('head', 0xd8402c), { x: s * 0.1, y: HEAD_Y + 0.2, rz: -s * 0.4 });
  },
  cape: (k) => {
    k.add(cyl(k, 0.14, 0.3, 0.75, true), fixed('body', 0x2c2438), { y: 0.98, z: -0.04, sz: 0.85 });
    k.add(cyl(k, 0.16, 0.16, 0.05), fixed('body', 0xc82c3a), { y: 1.35 });
  },
  ribs: (k) => {
    for (const y of [1.0, 1.08, 1.16]) k.add(box(0.2, 0.025, 0.02), fixed('body', 0xf7f3ea), { y, z: 0.165 });
    k.add(box(0.025, 0.24, 0.02), fixed('body', 0xf7f3ea), { y: 1.08, z: 0.17 });
  },
  // Christmas.
  'santa-hat': (k) => {
    k.add(cyl(k, 0.225, 0.225, 0.07), fixed('head', 0xf7f3ea), { y: HEAD_Y + 0.1 });
    k.add(cone(k, 0.2, 0.32), fixed('head', 0xd8302c), { y: HEAD_Y + 0.27, z: -0.05, rx: -0.5 });
    k.add(sphere(k, 0.055), fixed('head', 0xf7f3ea), { y: HEAD_Y + 0.37, z: -0.17 });
  },
  'elf-hat': (k) => {
    k.add(cyl(k, 0.225, 0.225, 0.06), fixed('head', 0xd8302c), { y: HEAD_Y + 0.1 });
    k.add(cone(k, 0.2, 0.42), fixed('head', 0x3a8a4a), { y: HEAD_Y + 0.33, rz: 0.35 });
    k.add(sphere(k, 0.04), fixed('head', 0xf2c23c), { x: -0.18, y: HEAD_Y + 0.5 });
  },
  antlers: (k) => {
    for (const s of [-1, 1]) {
      k.add(cyl(k, 0.018, 0.022, 0.24), fixed('head', 0x8a6446), { x: s * 0.12, y: HEAD_Y + 0.28, rz: -s * 0.3 });
      k.add(cyl(k, 0.015, 0.018, 0.12), fixed('head', 0x8a6446), { x: s * 0.2, y: HEAD_Y + 0.3, rz: -s * 1.1 });
    }
    k.add(sphere(k, 0.04), fixed('head', 0xd8302c), { y: HEAD_Y - 0.04, z: 0.23 });
  },
  scarf: (k) => {
    k.add(torus(k, 0.13, 0.05), { limb: 'body', slot: 'accent' }, { y: 1.33, rx: Math.PI / 2 });
    k.add(box(0.08, 0.26, 0.04), { limb: 'body', slot: 'accent' }, { x: 0.07, y: 1.2, z: 0.15, rz: 0.1 });
  },
  'jumper-band': (k) => {
    for (const y of [1.0, 1.14]) k.add(cyl(k, 0.2, 0.2, 0.04), fixed('body', 0xf7f3ea), { y, sz: 0.82, sx: 1.02 });
  },
  // Staff and the inspector.
  'bush-hat': (k) => {
    k.add(cyl(k, 0.33, 0.33, 0.03), fixed('head', 0x7a7a4a), { y: HEAD_Y + 0.1 });
    k.add(cyl(k, 0.18, 0.21, 0.16), fixed('head', 0x7a7a4a), { y: HEAD_Y + 0.18 });
    k.add(cyl(k, 0.21, 0.21, 0.04), fixed('head', 0x4a4a2a), { y: HEAD_Y + 0.13 });
  },
  overalls: (k) => {
    k.add(box(0.26, 0.24, 0.04), { limb: 'body', slot: 'bottom' }, { y: 1.04, z: 0.155 });
    for (const s of [-1, 1]) k.add(box(0.05, 0.3, 0.03), { limb: 'body', slot: 'bottom' }, { x: s * 0.1, y: 1.18, z: 0.15, rx: -0.15 });
    k.add(box(0.1, 0.07, 0.02), fixed('body', 0xe0c86a), { y: 1.06, z: 0.18 });
  },
  bucket: (k) => {
    k.add(cyl(k, 0.13, 0.1, 0.2, true), fixed('armR', 0x5a9ad0), { x: HAND.R.x, y: HAND.R.y - 0.2 });
    k.add(cyl(k, 0.1, 0.1, 0.02), fixed('armR', 0x5a9ad0), { x: HAND.R.x, y: HAND.R.y - 0.29 });
    k.add(cyl(k, 0.11, 0.11, 0.05), fixed('armR', 0xe8c86a), { x: HAND.R.x, y: HAND.R.y - 0.12 });
  },
  'work-cap': (k) => {
    k.add(dome(k, 0.218), fixed('head', 0x3a5a7a), { y: HEAD_Y + 0.04 });
    k.add(cyl(k, 0.17, 0.17, 0.025), fixed('head', 0x3a5a7a), { y: HEAD_Y + 0.05, z: 0.14, sz: 0.9 });
  },
  'hi-vis': (k) => {
    k.add(cyl(k, 0.212, 0.212, 0.3, true), fixed('body', 0xe8e040), { y: 1.06, sz: 0.84 });
    for (const y of [0.98, 1.14]) k.add(cyl(k, 0.216, 0.216, 0.035, true), fixed('body', 0xd8dde0), { y, sz: 0.85 });
    for (const s of [-1, 1]) k.add(cyl(k, 0.092, 0.092, 0.04, true), fixed(s < 0 ? 'legL' : 'legR', 0xd8dde0), { x: s * 0.1, y: 0.42 });
  },
  broom: (k) => {
    k.add(cyl(k, 0.02, 0.02, 1.3), fixed('armL', 0xb58a5c), { x: HAND.L.x - 0.02, y: HAND.L.y - 0.1, z: 0.12, rx: -0.35 });
    k.add(box(0.36, 0.08, 0.1), fixed('armL', 0x4a4a4a), { x: HAND.L.x - 0.02, y: HAND.L.y - 0.7, z: 0.34, rx: -0.35 });
    k.add(box(0.34, 0.1, 0.08), fixed('armL', 0xd8b04a), { x: HAND.L.x - 0.02, y: HAND.L.y - 0.78, z: 0.37, rx: -0.35 });
  },
  'bin-bag': (k) => k.add(sphere(k, 0.16), fixed('armR', 0x3a3a3a), { x: HAND.R.x + 0.02, y: HAND.R.y - 0.18, sy: 1.2 }),
  'peaked-cap': (k) => {
    k.add(cyl(k, 0.24, 0.2, 0.12), fixed('head', 0x23345a), { y: HEAD_Y + 0.17 });
    k.add(cyl(k, 0.24, 0.24, 0.02), fixed('head', 0x23345a), { y: HEAD_Y + 0.23 });
    k.add(cyl(k, 0.15, 0.15, 0.02, false), fixed('head', 0x1a1a1a), { y: HEAD_Y + 0.11, z: 0.13, sz: 0.7 });
    k.add(sphere(k, 0.035, 0.6, 0.6), fixed('head', 0xe8c040), { y: HEAD_Y + 0.18, z: 0.22, sz: 0.4 });
  },
  badge: (k) => {
    k.add(cone(k, 0.04, 0.02), fixed('body', 0xe8c040), { x: -0.09, y: 1.17, z: 0.17, rx: Math.PI / 2 });
    k.add(box(0.06, 0.12, 0.05), fixed('body', 0x1a1a1a), { x: 0.13, y: 1.22, z: 0.1, rz: 0.2 });
    k.add(box(0.36, 0.05, 0.3), fixed('body', 0x1a1a1a), { y: 0.86, sz: 0.85 });
  },
  'vet-coat': (k) => {
    k.add(cyl(k, 0.205, 0.255, 0.55, true), fixed('body', 0xf4f6f6), { y: 0.86, sz: 0.85 });
    k.add(capsule(k, 0.205, 0.22), fixed('body', 0xf4f6f6), { y: 1.07, sz: 0.84 });
    for (const s of [-1, 1]) k.add(capsule(k, 0.072, 0.3), fixed(s < 0 ? 'armL' : 'armR', 0xf4f6f6), { x: s * 0.27, y: 1.04, rz: s * 0.1 });
    k.add(box(0.08, 0.06, 0.02), fixed('body', 0x4aa8a0), { x: 0.1, y: 1.14, z: 0.17 });
  },
  stethoscope: (k) => {
    k.add(torus(k, 0.13, 0.014, Math.PI * 1.2), fixed('body', 0x3a4a5a), { y: 1.25, z: 0.03, rx: 1.2, rz: -0.95 });
    k.add(cyl(k, 0.03, 0.03, 0.02), fixed('body', 0xc8c8c8), { x: 0.02, y: 1.07, z: 0.18, rx: Math.PI / 2 });
  },
  'vet-bag': (k) => {
    k.add(box(0.32, 0.2, 0.14), fixed('armL', 0x6a4a32), { x: HAND.L.x - 0.03, y: HAND.L.y - 0.16 });
    k.add(box(0.1, 0.03, 0.02), fixed('armL', 0x4aa8a0), { x: HAND.L.x - 0.03, y: HAND.L.y - 0.15, z: 0.075 });
    k.add(box(0.03, 0.1, 0.02), fixed('armL', 0x4aa8a0), { x: HAND.L.x - 0.03, y: HAND.L.y - 0.15, z: 0.075 });
    k.add(torus(k, 0.06, 0.012, Math.PI), fixed('armL', 0x4a3424), { x: HAND.L.x - 0.03, y: HAND.L.y - 0.06 });
  },
  tie: (k) => {
    k.add(box(0.05, 0.2, 0.02), fixed('body', 0xc83a3a), { y: 1.18, z: 0.17 });
    k.add(cone(k, 0.035, 0.06), fixed('body', 0xc83a3a), { y: 1.06, z: 0.17, rx: Math.PI });
    for (const s of [-1, 1]) k.add(box(0.07, 0.1, 0.02), fixed('body', 0xf7f3ea), { x: s * 0.05, y: 1.3, z: 0.13, rz: -s * 0.6 });
  },
  clipboard: (k) => {
    k.add(box(0.2, 0.27, 0.02), fixed('armL', 0x8a6446), { x: HAND.L.x + 0.04, y: HAND.L.y + 0.04, z: 0.1, rx: -0.7 });
    k.add(box(0.17, 0.21, 0.01), fixed('armL', 0xf7f3ea), { x: HAND.L.x + 0.04, y: HAND.L.y + 0.03, z: 0.11, rx: -0.7 });
    k.add(box(0.07, 0.025, 0.02), fixed('armL', 0xc8c8c8), { x: HAND.L.x + 0.04, y: HAND.L.y + 0.14, z: 0.03, rx: -0.7 });
  },
  bowler: (k) => {
    k.add(cyl(k, 0.27, 0.27, 0.02), fixed('head', 0x3a3a40), { y: HEAD_Y + 0.12 });
    k.add(dome(k, 0.19), fixed('head', 0x3a3a40), { y: HEAD_Y + 0.12, sy: 1.25 });
    k.add(cyl(k, 0.19, 0.19, 0.035), fixed('head', 0x8a2a2a), { y: HEAD_Y + 0.15 });
  },
  lanyard: (k) => {
    k.add(torus(k, 0.12, 0.008, Math.PI), fixed('body', 0x2a8ad0), { y: 1.25, z: 0.06, rx: 1.3, rz: Math.PI });
    k.add(box(0.07, 0.09, 0.01), fixed('body', 0xf7f3ea), { x: 0.0, y: 1.12, z: 0.175 });
  },
};

export const ITEMS = Object.keys(ITEM_BUILDERS);

/** Builds the figure's or an item's geometry at a detail level (1 = high). */
export function personGeometry(item = null, detail = 1) {
  const k = createPartKit(Math.round(5 + 7 * detail));
  if (item) ITEM_BUILDERS[item](k);
  else figure(k);
  return k.geometry();
}

// ---- Looks ---------------------------------------------------------------------------------------------------------

/**
 * @typedef {{ skin: number, top: number, bottom: number, hair: number, shoes: number, accent: number }} PersonColors
 * @typedef {{ height: number, girth: number, head: number }} PersonShape
 * @typedef {{ colors: PersonColors, shape: PersonShape, items: string[], age?: string, role?: string }} PersonLook
 */

// ---- Material: colours per slot, limbs posed in the vertex shader ---------------------------------------------------

const VERTEX_HEAD = /* glsl */ `
attribute vec2 aPart;
attribute vec3 aShape;
attribute vec3 aPose;
attribute vec3 aColA;
attribute vec3 aColB;
uniform float uPeopleTime;
vec3 unpackRgb(float v) {
  return vec3(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0)) / 255.0;
}
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
vec3 personPos;
vec3 personNormal;
void posePerson(vec3 p, vec3 n) {
  float limb = aPart.x;
  float pose = aPose.x;
  float t = uPeopleTime * aPose.z + aPose.y;
  float girth = aShape.y;
  vec3 piv = vec3(0.0, 0.84, 0.0);
  float side = 0.0;
  if (limb < 0.5) {
    p.x *= girth; p.z *= mix(1.0, girth, 0.7);
  } else if (limb < 1.5) {
    piv = vec3(0.0, 1.3, 0.0);
    p = piv + (p - piv) * aShape.z;
  } else if (limb < 3.5) {
    // Legs and arms thicken a little with the body, around their own axis.
    side = limb < 2.5 ? -1.0 : 1.0;
    piv = vec3(side * 0.1, 0.84, 0.0);
    float k = mix(1.0, girth, 0.5);
    p.x = piv.x + (p.x - piv.x) * k + side * (girth - 1.0) * 0.08;
    p.z *= k;
    piv.x += side * (girth - 1.0) * 0.08;
  } else {
    side = limb < 4.5 ? -1.0 : 1.0;
    piv = vec3(side * 0.25, 1.24, 0.0);
    float k = mix(1.0, girth, 0.5);
    p.x = piv.x + (p.x - piv.x) * k + side * (girth - 1.0) * 0.2;
    p.z *= k;
    piv.x += side * (girth - 1.0) * 0.2;
  }
  mat3 r = mat3(1.0);
  float lift = 0.0;
  float headTurn = 0.0;
  if (pose > 0.5 && pose < 1.5) {
    // Walk: legs and arms swing, the body bobs.
    float a = sin(t * 7.0) * 0.55;
    if (limb > 1.5 && limb < 3.5) r = rotX(a * side);
    if (limb > 3.5) r = rotX(-a * side * 0.8);
    lift = abs(cos(t * 7.0)) * 0.035;
  } else if (pose > 1.5 && pose < 2.5) {
    // Sit: thighs forward, arms resting, the head looks around.
    if (limb > 1.5 && limb < 3.5) r = rotX(-1.45);
    if (limb > 3.5) r = rotX(-0.55);
    lift = -0.4;
    headTurn = sin(t * 0.6) * 0.3;
  } else if (pose > 2.5 && pose < 3.5) {
    // Cheer: both arms up and waving, a little hop.
    if (limb > 3.5) r = rotZ(side * (2.5 + sin(t * 9.0) * 0.25));
    lift = max(0.0, sin(t * 9.0)) * 0.05;
  } else if (pose > 3.5) {
    // Work: the right arm sweeps or scoops, the body leans in.
    if (limb > 4.5) r = rotX(-0.6 + sin(t * 4.0) * 0.45);
    if (limb > 3.5 && limb < 4.5) r = rotX(-0.35 + sin(t * 4.0 + 1.0) * 0.2);
    headTurn = 0.0;
    lift = sin(t * 8.0) * 0.008;
  } else {
    // Idle: breathing, a look around.
    lift = sin(t * 2.0) * 0.008;
    headTurn = sin(t * 0.5 + aPose.y) * 0.45;
  }
  if (limb > 0.5 && limb < 1.5) r = rotY(headTurn);
  p = piv + r * (p - piv);
  n = r * n;
  p.y += lift;
  personPos = p * aShape.x;
  personNormal = n;
}
`;

/**
 * Patches a material so it draws people. `colors` is the colour pass: it also turns the normals and picks the slot
 * colours; without it (the shadow pass) only the positions move.
 */
function patchPeople(material, { colors }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPeopleTime = CROWD_UNIFORMS.uPeopleTime;
    shader.vertexShader = VERTEX_HEAD + shader.vertexShader;
    if (colors) {
      shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', 'posePerson(position, normal);\nvec3 objectNormal = personNormal;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3( tangent.xyz );\n#endif');
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = personPos;');
    } else {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', 'posePerson(position, vec3(0.0, 1.0, 0.0));\nvec3 transformed = personPos;');
    }
    if (colors) {
      shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', /* glsl */ `#include <color_vertex>
{
  float s = aPart.y;
  vec3 c = vec3(1.0);
  if (s < 0.5) c = unpackRgb(aColA.x);
  else if (s < 1.5) c = unpackRgb(aColA.y);
  else if (s < 2.5) c = unpackRgb(aColA.z);
  else if (s < 3.5) c = unpackRgb(aColB.x);
  else if (s < 4.5) c = unpackRgb(aColB.y);
  else if (s < 5.5) c = unpackRgb(aColB.z);
  vColor.rgb *= c;
}`);
    }
  };
  material.customProgramCacheKey = () => `people:${colors ? 1 : 0}`;
  return material;
}

/** The crowd's materials: one for colour, one for the shadow pass. */
export function createCrowdMaterials() {
  const color = patchPeople(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), { colors: true });
  const depth = patchPeople(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), { colors: false });
  return {
    color,
    depth,
    dispose() {
      color.dispose();
      depth.dispose();
    },
  };
}

// ---- The crowd -----------------------------------------------------------------------------------------------------

const POSE_INDEX = Object.fromEntries(PERSON_POSES.map((p, i) => [p, i]));
const pack = (hex) => hex & 0xffffff;

/**
 * A crowd: up to `capacity` people sharing one figure mesh and one mesh per item kind. Add people with `add`, move
 * them with `place`, and call `update()` after changes. Geometry comes from `geometries` (one set per detail level,
 * shared between crowds; see `createPeopleGeometries`).
 * @param {{ capacity: number, geometries: ReturnType<typeof createPeopleGeometries>, materials: ReturnType<typeof createCrowdMaterials>, name?: string, shadows?: boolean }} opts
 */
export function createCrowd({ capacity, geometries, materials, name = 'crowd', shadows = true }) {
  const group = new THREE.Group();
  group.name = name;
  /** @type {{ look: PersonLook, x: number, y: number, z: number, yaw: number, pose: string, phase: number, speed: number }[]} */
  const people = [];
  /** mesh key ('figure' or an item) → { mesh, people: index[] } */
  const layers = new Map();

  function layer(key) {
    let l = layers.get(key);
    if (l) return l;
    const geo = key === 'figure' ? geometries.figure : geometries.item(key);
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(geo.attributes)) g.setAttribute(n, a);
    g.boundingSphere = geo.boundingSphere;
    const attrs = {
      aShape: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
      aPose: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
      aColA: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
      aColB: new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3),
    };
    for (const [n, a] of Object.entries(attrs)) g.setAttribute(n, a);
    const mesh = new THREE.InstancedMesh(g, materials.color, capacity);
    mesh.customDepthMaterial = materials.depth;
    mesh.name = `${name}:${key}`;
    mesh.count = 0;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    l = { mesh, attrs, people: [] };
    layers.set(key, l);
    group.add(mesh);
    return l;
  }

  const _mat = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3(1, 1, 1);
  const _up = new THREE.Vector3(0, 1, 0);

  function write(l, slot, i) {
    const p = people[i];
    _q.setFromAxisAngle(_up, p.yaw);
    _p.set(p.x, p.y, p.z);
    l.mesh.setMatrixAt(slot, _mat.compose(_p, _q, _s));
    const { colors: c, shape } = p.look;
    l.attrs.aShape.setXYZ(slot, shape.height, shape.girth, shape.head);
    l.attrs.aPose.setXYZ(slot, POSE_INDEX[p.pose] ?? 0, p.phase, p.speed);
    l.attrs.aColA.setXYZ(slot, pack(c.skin), pack(c.top), pack(c.bottom));
    l.attrs.aColB.setXYZ(slot, pack(c.hair), pack(c.shoes), pack(c.accent));
  }

  let dirty = true;
  const crowd = {
    group,
    people,
    /**
     * Adds a person; returns their index.
     * @param {PersonLook} look
     */
    add(look, { x = 0, y = 0, z = 0, yaw = 0, pose = 'idle', phase = 0, speed = 1 } = {}) {
      if (people.length >= capacity) return -1;
      const i = people.length;
      people.push({ look, x, y, z, yaw, pose, phase, speed });
      for (const key of ['figure', ...look.items]) layer(key).people.push(i);
      dirty = true;
      return i;
    },
    /** Moves or re-poses a person; `hidden: true` takes them out of the drawing until shown again. */
    place(i, at) {
      Object.assign(people[i], at);
      dirty = true;
    },
    /** Writes changed people to the GPU buffers. */
    update() {
      if (!dirty) return;
      dirty = false;
      for (const l of layers.values()) {
        // Hidden people (`place(i, { hidden: true })`) take no slot, so a crowd can show fewer than it holds.
        let slot = 0;
        for (const i of l.people) if (!people[i].hidden) write(l, slot++, i);
        l.mesh.count = slot;
        l.mesh.instanceMatrix.needsUpdate = true;
        for (const a of Object.values(l.attrs)) a.needsUpdate = true;
        // Culling: a sphere around everyone in the layer, padded for raised arms and hats.
        if (slot) {
          l.mesh.computeBoundingSphere();
          if (l.mesh.boundingSphere) l.mesh.boundingSphere.radius += 2.5;
        }
      }
    },
    /** Draw calls: one per layer in use. */
    get layers() {
      return [...layers.keys()];
    },
    dispose() {
      // The shared figure and item buffers are freed with the geometries (createPeopleGeometries); disposing a layer
      // frees its instance buffers.
      for (const l of layers.values()) {
        l.mesh.geometry.dispose();
        l.mesh.dispose();
      }
      layers.clear();
    },
  };
  return crowd;
}

/**
 * The figure and item geometries at one detail level, built once and shared by every crowd. `dispose()` frees them.
 */
export function createPeopleGeometries(detail = 1) {
  const figureGeo = personGeometry(null, detail);
  const items = new Map();
  return {
    figure: figureGeo,
    item(key) {
      if (!ITEM_BUILDERS[key]) throw new Error(`Unknown person item: ${key}`);
      if (!items.has(key)) items.set(key, personGeometry(key, detail));
      return items.get(key);
    },
    dispose() {
      figureGeo.dispose();
      for (const g of items.values()) g.dispose();
      items.clear();
    },
  };
}
