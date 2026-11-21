// Facilities, decorations, holiday decorations and litter (PRD §10.2, §11.5, §13.5): faceted, toy-like buildings and
// props in the world's style. Each `add…(kits, …)` builds at the origin, facing +z (the path side), in metres, like
// props.js; callers place them with `withinAll`. Stands wear a giant sign of what they sell, so they read without
// text. `kits` adds `glow` to props.js's kits: unlit parts that shine at night (lights, lanterns).
//
// Pure scene building: no WebGL until a renderer draws it.

import * as THREE from 'three';
import { createRng } from '../../core/rng.js';
import { addBench, addBoulder, addBush, addFlowers, addStorehouse, addTree, PROP_COLORS } from './props.js';

/** @typedef {import('./props.js').Kits & { glow: ReturnType<typeof import('./kit.js').createKit> }} FacilityKits */

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const sph = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
const S = { smooth: true };

/** Facility footprints in tiles (w across the front, d deep). */
export const FACILITY_SIZES = {
  bin: { w: 1, d: 1 },
  bench: { w: 1, d: 1 },
  toilet: { w: 3, d: 2 },
  drinks: { w: 2, d: 2 },
  coffee: { w: 2, d: 2 },
  'ice-cream': { w: 2, d: 2 },
  hotdog: { w: 2, d: 2 },
  restaurant: { w: 5, d: 4 },
  playground: { w: 5, d: 4 },
  carousel: { w: 4, d: 4 },
  souvenir: { w: 3, d: 3 },
  quarters: { w: 4, d: 3 },
  'show-arena': { w: 9, d: 8 },
  storehouse: { w: 4, d: 4 },
};
export const FACILITIES = Object.keys(FACILITY_SIZES);

/** A striped awning over a counter, `w` wide, sloping out to the front. */
function awning(kits, w, y, z, colors, depth = 1.1) {
  const n = Math.max(3, Math.round(w / 0.42));
  const sw = w / n;
  for (let i = 0; i < n; i++) {
    kits.solid.add(box(sw, 0.06, depth), colors[i % 2], { x: -w / 2 + sw * (i + 0.5), y, z: z + depth / 2 - 0.05, rx: 0.32 });
    // Scalloped edge.
    kits.smooth.add(sph(sw / 2, 8, 4), colors[i % 2], { x: -w / 2 + sw * (i + 0.5), y: y - 0.36, z: z + depth - 0.02, sy: 0.6, sz: 0.25 }, S);
  }
}

/** A kiosk: a small hut with a counter on the front and a flat roof, ready for an awning and a giant sign. */
function kiosk(kits, { w = 3, d = 2.6, h = 2.5, wall = PROP_COLORS.cream, trim = PROP_COLORS.woodDark, roof = 0x7a5a48 } = {}) {
  const k = kits.solid;
  k.add(box(w + 0.3, 0.16, d + 0.3), PROP_COLORS.stoneDark, { y: 0.08 });
  k.add(box(w, h, d), wall, { y: 0.16 + h / 2 });
  k.add(box(w + 0.4, 0.2, d + 0.4), roof, { y: h + 0.26 });
  k.add(box(w - 0.6, 0.9, 0.08), 0x5a4436, { y: 1.6, z: d / 2 + 0.01 });
  k.add(box(w + 0.1, 0.1, 0.5), trim, { y: 1.08, z: d / 2 + 0.2 });
  return { top: h + 0.36, front: d / 2 };
}

// ---- Food and drink ------------------------------------------------------------------------------------------------

/** Coffee stand: a wooden hut with a brown awning and a giant steaming cup on the roof. */
export function addCoffeeStand(kits) {
  const { top, front } = kiosk(kits, { wall: PROP_COLORS.woodLight, roof: 0x6a4a32 });
  awning(kits, 3, 2.35, front, [0x8a5a3a, 0xf4e8cf]);
  const sm = kits.smooth;
  sm.add(cyl(0.5, 0.36, 0.7, 14), PROP_COLORS.white, { y: top + 0.45 }, S);
  sm.add(cyl(0.44, 0.44, 0.04, 14), 0x6a3a1e, { y: top + 0.81 }, S);
  sm.add(new THREE.TorusGeometry(0.2, 0.06, 6, 12), PROP_COLORS.white, { x: 0.52, y: top + 0.45, rz: 0 }, S);
  sm.add(cyl(0.7, 0.7, 0.06, 16), PROP_COLORS.white, { y: top + 0.1 }, S);
  for (const [x, y] of [[-0.12, 1.05], [0.12, 1.3], [-0.05, 1.55]]) sm.add(sph(0.12, 8, 6), 0xf7f7f7, { x, y: top + y, sz: 0.5 }, S);
  // Cups on the counter.
  for (const x of [-0.8, -0.5]) sm.add(cyl(0.07, 0.05, 0.14, 8), PROP_COLORS.white, { x, y: 1.2, z: front + 0.25 }, S);
}

/** Hotdog stand: a red-and-yellow striped cart with a giant hotdog on the roof. */
export function addHotdogStand(kits) {
  const { top, front } = kiosk(kits, { wall: 0xf4d86a, roof: 0xc83a2c });
  awning(kits, 3, 2.35, front, [0xd8402c, 0xf7e8a0]);
  const sm = kits.smooth;
  sm.add(new THREE.CapsuleGeometry(0.32, 1.3, 4, 12), 0xe8b46a, { y: top + 0.3, rz: Math.PI / 2, sy: 1, sz: 0.85 }, S);
  sm.add(new THREE.CapsuleGeometry(0.2, 1.6, 4, 10), 0xb8442c, { y: top + 0.5, rz: Math.PI / 2 }, S);
  for (let i = 0; i < 6; i++) sm.add(sph(0.06, 6, 4), 0xf2c81c, { x: -0.7 + i * 0.28, y: top + 0.7, z: i % 2 ? 0.05 : -0.05 }, S);
}

/** Drinks stand: a blue-and-white cart with lemonade jars and a giant cup with a straw. */
export function addDrinksStand(kits) {
  const { top, front } = kiosk(kits, { wall: 0xd8eef4, roof: 0x3a8ac8 });
  awning(kits, 3, 2.35, front, [0x4a9ad8, 0xf7f3ea]);
  const sm = kits.smooth;
  sm.add(cyl(0.48, 0.34, 1.0, 14), 0xf2d04a, { y: top + 0.55 }, S);
  sm.add(cyl(0.5, 0.5, 0.08, 14), PROP_COLORS.white, { y: top + 1.06 }, S);
  sm.add(cyl(0.05, 0.05, 0.9, 6), 0xe8402c, { x: 0.15, y: top + 1.4, rz: -0.25 }, S);
  sm.add(sph(0.16, 8, 6), 0xf2e86a, { x: -0.38, y: top + 1.1, z: 0.25, sz: 0.3 }, S);
  for (const [x, c] of [[-0.9, 0xf2d04a], [-0.45, 0xf08aa0]]) {
    kits.glass.add(cyl(0.16, 0.16, 0.4, 10), 0xffffff, { x, y: 1.35, z: front + 0.22 });
    sm.add(cyl(0.14, 0.14, 0.28, 10), c, { x, y: 1.28, z: front + 0.22 }, S);
  }
}

/** Ice cream stand: a pastel cart with a giant cone of three scoops. */
export function addIceCreamStand(kits) {
  const { top, front } = kiosk(kits, { wall: 0xf8e0ea, roof: 0xe88ab0 });
  awning(kits, 3, 2.35, front, [0xf08ab0, 0xf7f3ea]);
  const sm = kits.smooth;
  sm.add(new THREE.ConeGeometry(0.4, 1.1, 12), 0xd8a05a, { y: top + 0.6, rx: Math.PI }, S);
  for (const [y, c, x] of [[1.2, 0xf7e8c8, 0], [1.5, 0xf08aa0, 0.06], [1.78, 0x8a5a3a, -0.04]]) sm.add(sph(0.38, 12, 8), c, { x, y: top + y }, S);
  sm.add(sph(0.08, 6, 4), 0xd8302c, { y: top + 2.12 }, S);
}

/** The restaurant: a long cottage with big windows, a terrace of tables under parasols, and a plate sign. */
export function addRestaurant(kits, rng = createRng(7)) {
  const k = kits.solid;
  const w = 9.5;
  const d = 4.6;
  const z0 = -1.4;
  k.add(box(w + 0.4, 0.2, d + 0.4), PROP_COLORS.stoneDark, { y: 0.1, z: z0 });
  k.add(box(w, 3, d), PROP_COLORS.cream, { y: 1.7, z: z0 });
  // A pitched roof: two slopes and the gables.
  const slope = 0.5;
  for (const s of [-1, 1]) k.add(box(w + 0.6, 0.18, d / 2 / Math.cos(slope) + 0.5), 0xc8644a, { y: 3.2 + (d / 4) * Math.tan(slope), z: z0 + s * (d / 4), rx: s * slope });
  for (const x of [-w / 2, w / 2]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -d / 2, 0, 0, d / 2, 0, (d / 2) * Math.tan(slope), 0], 3));
    k.add(g, PROP_COLORS.cream, { x: x * 0.999, y: 3.2, z: z0, ry: x < 0 ? Math.PI : 0 });
  }
  k.add(box(0.5, 1.4, 0.5), 0xa89a8a, { x: w / 2 - 1.4, y: 4.4, z: z0 - 0.6 });
  // Windows and the door on the front.
  for (const x of [-3.4, -1.7, 1.7, 3.4]) {
    k.add(box(1.3, 1.3, 0.08), 0xffffff, { x, y: 1.8, z: z0 + d / 2 + 0.02 });
    kits.glass.add(box(1.1, 1.1, 0.05), 0xffffff, { x, y: 1.8, z: z0 + d / 2 + 0.06 });
    k.add(box(1.5, 0.3, 0.35), 0x4a8a5a, { x, y: 2.6, z: z0 + d / 2 + 0.2 });
  }
  k.add(box(1.1, 2.1, 0.1), 0x6a4a32, { y: 1.25, z: z0 + d / 2 + 0.03 });
  // The sign: a plate with a fork and a knife.
  kits.smooth.add(cyl(0.7, 0.7, 0.1, 18), PROP_COLORS.white, { y: 3.9, z: z0 + d / 2 + 0.25, rx: Math.PI / 2 }, S);
  kits.smooth.add(cyl(0.48, 0.48, 0.12, 18), 0xf2d04a, { y: 3.9, z: z0 + d / 2 + 0.27, rx: Math.PI / 2 }, S);
  k.add(box(0.08, 1.1, 0.06), 0x8a8a92, { x: -0.95, y: 3.9, z: z0 + d / 2 + 0.3 });
  k.add(box(0.12, 1.1, 0.06), 0x8a8a92, { x: 0.95, y: 3.9, z: z0 + d / 2 + 0.3 });
  // The terrace: decking, tables, chairs, parasols.
  k.add(box(w, 0.12, 3.2), PROP_COLORS.woodLight, { y: 0.06, z: z0 + d / 2 + 1.6 });
  const umbrellas = [0xe8665a, 0x4aa8c8, 0xf2c23c];
  [-3, 0, 3].forEach((x, i) => {
    const z = z0 + d / 2 + 1.7;
    k.add(cyl(0.55, 0.55, 0.06, 10), PROP_COLORS.white, { x, y: 0.8, z });
    k.add(cyl(0.05, 0.05, 0.75, 6), PROP_COLORS.metal, { x, y: 0.42, z });
    k.add(cyl(0.035, 0.035, 2.3, 5), PROP_COLORS.metal, { x, y: 1.3, z });
    k.add(new THREE.ConeGeometry(1.25, 0.5, 8), umbrellas[i], { x, y: 2.4, z });
    for (const s of [-1, 1]) {
      k.add(box(0.42, 0.06, 0.42), PROP_COLORS.wood, { x: x + s * 0.85, y: 0.48, z });
      k.add(box(0.42, 0.45, 0.06), PROP_COLORS.wood, { x: x + s * 0.85, y: 0.72, z: z - 0.2 });
      for (const lx of [-0.17, 0.17]) k.add(box(0.05, 0.46, 0.05), PROP_COLORS.woodDark, { x: x + s * 0.85 + lx, y: 0.23, z });
    }
    if (rng.next() < 0.7) kits.smooth.add(cyl(0.18, 0.18, 0.04, 10), 0xf7f3ea, { x: x + 0.2, y: 0.85, z }, S);
  });
  for (const x of [-w / 2 + 0.4, w / 2 - 0.4]) addFlowersAt(kits, rng, x, z0 + d / 2 + 2.9);
}

function addFlowersAt(kits, rng, x, z) {
  kits.solid.within({ x, z }, () => kits.smooth.within({ x, z }, () => addFlowers(kits, rng, 0.9)));
}

// ---- Fun -----------------------------------------------------------------------------------------------------------

/** The playground: a sand pit with a slide, swings, a seesaw, a climbing dome and a spring rider. */
export function addPlayground(kits) {
  const k = kits.solid;
  const sm = kits.smooth;
  k.add(box(9.4, 0.1, 7.4), 0xe8d4a0, { y: 0.05 });
  for (const [x, z, w, d] of [[0, -3.75, 9.6, 0.2], [0, 3.75, 9.6, 0.2], [-4.75, 0, 0.2, 7.5], [4.75, 0, 0.2, 7.5]]) k.add(box(w, 0.3, d), PROP_COLORS.wood, { x, y: 0.15, z });
  // The slide: a tower with a roof, a ladder and a chute.
  k.add(box(1.4, 0.12, 1.4), PROP_COLORS.woodLight, { x: -2.6, y: 1.6, z: -1.6 });
  for (const x of [-3.2, -2.0]) for (const z of [-2.2, -1.0]) k.add(box(0.12, 2.9, 0.12), 0x3a8ac8, { x, y: 1.45, z });
  k.add(new THREE.ConeGeometry(1.1, 0.8, 4), 0xe8402c, { x: -2.6, y: 3.3, z: -1.6, ry: Math.PI / 4 });
  for (let i = 0; i < 5; i++) k.add(box(0.7, 0.06, 0.1), PROP_COLORS.woodDark, { x: -2.6, y: 0.3 + i * 0.3, z: -2.5 - i * 0.02 });
  k.add(box(0.06, 1.7, 0.06), PROP_COLORS.metal, { x: -2.95, y: 0.85, z: -2.5 });
  k.add(box(0.06, 1.7, 0.06), PROP_COLORS.metal, { x: -2.25, y: 0.85, z: -2.5 });
  k.add(box(0.8, 0.08, 2.6), 0xf2c23c, { x: -2.6, y: 0.95, z: 0.15, rx: 0.62 });
  for (const s of [-1, 1]) k.add(box(0.08, 0.2, 2.6), 0xf2c23c, { x: -2.6 + s * 0.4, y: 1.05, z: 0.15, rx: 0.62 });
  // Swings: an A-frame with two seats on chains.
  for (const x of [0.6, 3.4]) for (const s of [-1, 1]) k.add(box(0.12, 2.6, 0.12), 0x4ab06a, { x, y: 1.25, z: -2.3 + s * 0.5, rx: s * 0.2 });
  k.add(cyl(0.07, 0.07, 3.0, 6), 0x4ab06a, { x: 2, y: 2.5, z: -2.3, rz: Math.PI / 2 });
  for (const x of [1.4, 2.6]) {
    for (const s of [-1, 1]) k.add(box(0.025, 1.9, 0.025), PROP_COLORS.metal, { x: x + s * 0.22, y: 1.55, z: -2.3 });
    k.add(box(0.55, 0.06, 0.25), 0xe8402c, { x, y: 0.6, z: -2.3 });
  }
  // The seesaw.
  k.add(box(0.3, 0.45, 0.3), 0x8a6446, { x: 2.2, y: 0.22, z: 1.3 });
  k.add(box(3.0, 0.1, 0.3), 0xf28a2c, { x: 2.2, y: 0.5, z: 1.3, rz: 0.18 });
  for (const s of [-1, 1]) k.add(cyl(0.04, 0.04, 0.35, 5), 0x3a8ac8, { x: 2.2 + s * 1.2, y: 0.75 + s * 0.22, z: 1.3, rz: Math.PI / 2 });
  // A climbing dome of bars.
  sm.add(new THREE.SphereGeometry(1.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xf07a5a, { x: -1.6, y: 0.05, z: 2.2 }, S);
  kits.solid.add(new THREE.IcosahedronGeometry(1.22, 1), 0xf2a03c, { x: -1.6, y: 0.05, z: 2.2, sy: 0.98 });
  // A spring rider: a little green frog.
  k.add(cyl(0.06, 0.06, 0.4, 5), PROP_COLORS.metal, { x: 0.6, y: 0.25, z: 2.4 });
  sm.add(sph(0.35), 0x5ab84a, { x: 0.6, y: 0.65, z: 2.4, sx: 0.8, sz: 1.2 }, S);
  sm.add(sph(0.22), 0x5ab84a, { x: 0.6, y: 0.9, z: 2.75 }, S);
  for (const s of [-1, 1]) sm.add(sph(0.07, 6, 4), PROP_COLORS.white, { x: 0.6 + s * 0.1, y: 1.08, z: 2.8 }, S);
  addBench(kits);
}

/** The carousel (a kids' attraction): a striped round roof on a pole, with little animals on poles. */
export function addCarousel(kits) {
  const k = kits.solid;
  const sm = kits.smooth;
  k.add(cyl(3.2, 3.4, 0.35, 20), PROP_COLORS.stoneDark, { y: 0.17 });
  k.add(cyl(3.0, 3.0, 0.15, 20), 0xf4e8cf, { y: 0.42 });
  k.add(cyl(0.35, 0.35, 3.4, 10), 0xf2c23c, { y: 2.0 });
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c = i % 2 ? 0xe8402c : 0xf7f3ea;
    k.add(new THREE.CylinderGeometry(0.05, 3.5, 1.3, 3, 1, false, a, (Math.PI * 2) / n), c, { y: 4.3 });
    sm.add(sph(0.22, 8, 5), i % 2 ? 0xf2c23c : 0x4aa8c8, { x: Math.sin(a + Math.PI / n) * 3.4, y: 3.55, z: Math.cos(a + Math.PI / n) * 3.4, sy: 1.3 }, S);
  }
  k.add(cyl(3.5, 3.5, 0.3, n), 0x3a8ac8, { y: 3.65 });
  sm.add(sph(0.3), 0xf2c23c, { y: 5.1 }, S);
  kits.glow.add(sph(0.08, 6, 4), 0xfff4c0, { y: 3.65, z: 3.52 });
  // The ride animals: horses, a zebra, a giraffe and a lion as soft capsules, on brass poles.
  const animals = [0xf7f3ea, 0x3a3a3a, 0xf2c23c, 0xc87a3a, 0xf08aa0, 0x8ac8e8];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    const x = Math.sin(a) * 2.2;
    const z = Math.cos(a) * 2.2;
    const y = 1.2 + (i % 2) * 0.35;
    k.add(cyl(0.04, 0.04, 3.2, 5), 0xe8c86a, { x, y: 2.05, z });
    sm.add(new THREE.CapsuleGeometry(0.22, 0.55, 3, 8), animals[i], { x, y, z, ry: a + Math.PI / 2, rz: Math.PI / 2 }, S);
    sm.add(sph(0.2, 8, 6), animals[i], { x: x + Math.cos(a) * 0.45, y: y + 0.35, z: z - Math.sin(a) * 0.45 }, S);
    sm.add(box(0.3, 0.06, 0.25), 0xd8402c, { x, y: y + 0.24, z, ry: a }, S);
    for (const s of [-1, 1]) sm.add(cyl(0.05, 0.04, 0.5, 5), animals[i], { x: x + Math.cos(a) * s * 0.25, y: y - 0.35, z: z - Math.sin(a) * s * 0.25, rx: s * 0.4 }, S);
  }
}

/** The show arena: a pool stage (a sea lion show) with a curved stand of benches and a striped canopy. */
export function addShowArena(kits) {
  const k = kits.solid;
  const r0 = 5.2;
  // The pool and its stage at the back; the curved stand opens to the front so visitors come in from the path.
  k.add(cyl(4.2, 4.4, 0.6, 24), 0xd8e6ea, { y: 0.3, z: -3.6, sz: 0.65 });
  kits.water.add(cyl(3.8, 3.8, 0.06, 24), PROP_COLORS.water, { y: 0.63, z: -3.6, sz: 0.62 });
  k.add(box(5.4, 0.8, 1.6), 0xf7f3ea, { y: 0.4, z: -6.4 });
  k.add(box(5.6, 3.2, 0.4), 0x3a8ac8, { y: 2.2, z: -7.3 });
  k.add(cyl(0.12, 0.12, 0.7, 6), 0xf2c23c, { x: -1.5, y: 1.15, z: -6.2 });
  kits.smooth.add(sph(0.3, 10, 8), 0xe8402c, { x: -1.5, y: 1.6, z: -6.2 }, S);
  kits.smooth.add(new THREE.TorusGeometry(0.35, 0.08, 6, 14), 0xf28a2c, { x: 1.5, y: 1.4, z: -6.2 }, S);
  // A ball on the wall's top, a fish-shaped sign.
  kits.smooth.add(sph(0.7, 12, 8), 0x4aa8c8, { y: 4.1, z: -7.3, sz: 0.3, sx: 1.6 }, S);
  kits.smooth.add(new THREE.ConeGeometry(0.5, 0.7, 3), 0x4aa8c8, { x: 1.3, y: 4.1, z: -7.3, rz: Math.PI / 2, sz: 0.3 }, S);
  // Three tiers of benches in an arc.
  for (let row = 0; row < 3; row++) {
    const r = r0 + row * 1.2;
    const y = 0.35 + row * 0.5;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = -1.1 + (i / (n - 1)) * 2.2;
      const x = Math.sin(a) * r;
      const z = -3.6 + Math.cos(a) * r * 0.82;
      k.add(box(1.5, y * 2, 1.0), PROP_COLORS.stone, { x, y: y / 2, z, ry: a });
      k.add(box(1.4, 0.1, 0.5), [0xe8665a, 0xf2c23c, 0x4aa8c8][row], { x, y: y + 0.04, z, ry: a });
    }
  }
  // Flags on poles at the ends of the stand.
  for (const a of [-1.15, 1.15]) {
    k.add(cyl(0.08, 0.08, 4.6, 6), PROP_COLORS.metal, { x: Math.sin(a) * 8.2, y: 2.3, z: -3.6 + Math.cos(a) * 6.8 });
    k.add(box(1.0, 0.6, 0.04), a < 0 ? 0xe8402c : 0xf2c23c, { x: Math.sin(a) * 8.2 + 0.5, y: 4.3, z: -3.6 + Math.cos(a) * 6.8 });
  }
}

// ---- Shops and staff -----------------------------------------------------------------------------------------------

/** The souvenir shop: a toy-box cottage with a big plush panda on the roof and a window of plushies. */
export function addSouvenirShop(kits) {
  const k = kits.solid;
  const sm = kits.smooth;
  k.add(box(5.6, 0.2, 5), PROP_COLORS.stoneDark, { y: 0.1, z: -0.4 });
  k.add(box(5.2, 3, 4.4), 0xa8d8e8, { y: 1.7, z: -0.4 });
  k.add(box(5.6, 0.3, 4.8), 0xf28a2c, { y: 3.35, z: -0.4 });
  k.add(box(5.0, 0.25, 4.2), 0xf7f3ea, { y: 3.6, z: -0.4 });
  awning(kits, 5, 2.85, 1.8, [0xf28a2c, 0xf7f3ea], 0.9);
  k.add(box(1.0, 2.0, 0.08), 0x6a4a32, { x: -1.4, y: 1.2, z: 1.82 });
  k.add(box(2.4, 1.3, 0.08), 0xffffff, { x: 0.9, y: 1.6, z: 1.82 });
  kits.glass.add(box(2.2, 1.1, 0.05), 0xffffff, { x: 0.9, y: 1.6, z: 1.87 });
  // Plushies in the window.
  for (const [x, c] of [[0.2, 0xf7f3ea], [0.85, 0xc87a3a], [1.5, 0xf08aa0]]) {
    sm.add(sph(0.22), c, { x, y: 1.3, z: 1.6 }, S);
    sm.add(sph(0.16), c, { x, y: 1.6, z: 1.6 }, S);
  }
  // A giant plush panda on the roof.
  const W = 0xf7f3ea;
  const B = 0x2e2a28;
  sm.add(sph(0.85, 14, 10), W, { y: 4.6, z: -0.4, sy: 0.9 }, S);
  sm.add(sph(0.62, 14, 10), W, { y: 5.6, z: -0.2 }, S);
  for (const s of [-1, 1]) {
    sm.add(sph(0.2), B, { x: s * 0.45, y: 6.1, z: -0.3 }, S);
    sm.add(sph(0.15), B, { x: s * 0.22, y: 5.7, z: 0.33, sx: 0.8, sy: 1.1, sz: 0.4 }, S);
    sm.add(sph(0.3), B, { x: s * 0.75, y: 4.6, z: 0.05 }, S);
    sm.add(sph(0.3), B, { x: s * 0.5, y: 3.95, z: 0.25 }, S);
  }
  sm.add(sph(0.08), B, { y: 5.5, z: 0.4 }, S);
}

/** Staff quarters: a tidy block with bunk-room windows, a door, a bike rack and a staff-only sign. */
export function addStaffQuarters(kits) {
  const k = kits.solid;
  k.add(box(7.4, 0.2, 5.2), PROP_COLORS.stoneDark, { y: 0.1, z: -0.3 });
  k.add(box(7, 3.4, 4.6), 0xe8dcc0, { y: 1.9, z: -0.3 });
  k.add(box(7.4, 0.25, 5), 0x5a6a5a, { y: 3.7, z: -0.3 });
  k.add(box(1.6, 0.6, 1.2), 0x5a6a5a, { x: 2.2, y: 4.1, z: -0.8 });
  for (const x of [-2.3, 0.3, 2.3]) {
    k.add(box(1.1, 1.0, 0.08), 0xffffff, { x, y: 2.2, z: 2.02 });
    kits.glass.add(box(0.9, 0.8, 0.05), 0xffffff, { x, y: 2.2, z: 2.06 });
    k.add(box(1.2, 0.1, 0.3), 0x5a6a5a, { x, y: 2.75, z: 2.1 });
  }
  k.add(box(1.0, 2.1, 0.1), 0x3f6e48, { x: -1.0, y: 1.25, z: 2.03 });
  k.add(box(1.5, 0.12, 1.0), 0x5a6a5a, { x: -1.0, y: 2.5, z: 2.4 });
  // A staff-only sign: a green board with a white figure and a key.
  k.add(box(0.06, 1.4, 0.06), PROP_COLORS.metal, { x: -2.6, y: 0.7, z: 3.0 });
  k.add(box(0.7, 0.5, 0.05), 0x3f6e48, { x: -2.6, y: 1.5, z: 3.0 });
  kits.smooth.add(sph(0.07, 6, 4), PROP_COLORS.white, { x: -2.75, y: 1.58, z: 3.04 }, S);
  k.add(box(0.12, 0.18, 0.02), PROP_COLORS.white, { x: -2.75, y: 1.42, z: 3.04 });
  kits.smooth.add(new THREE.TorusGeometry(0.06, 0.02, 4, 8), 0xf2c23c, { x: -2.45, y: 1.55, z: 3.04 }, S);
  k.add(box(0.03, 0.15, 0.02), 0xf2c23c, { x: -2.45, y: 1.43, z: 3.04 });
  // A bike rack with two bikes.
  k.add(box(1.8, 0.08, 0.08), PROP_COLORS.metal, { x: 2.0, y: 0.5, z: 2.7 });
  for (const [x, c] of [[1.5, 0xe8402c], [2.5, 0x3a8ac8]]) {
    for (const z of [2.35, 3.05]) kits.smooth.add(new THREE.TorusGeometry(0.28, 0.04, 5, 12), 0x2e2a28, { x, y: 0.3, z, ry: Math.PI / 2 }, S);
    k.add(box(0.05, 0.05, 0.75), c, { x, y: 0.5, z: 2.7 });
    k.add(box(0.05, 0.4, 0.05), c, { x, y: 0.55, z: 2.55, rx: 0.3 });
  }
}

/** Toilets: a small block with two doors (figures on them), a hand-wash basin and a vent. */
export function addToilets(kits) {
  const k = kits.solid;
  const sm = kits.smooth;
  k.add(box(5.4, 0.2, 3.4), PROP_COLORS.stoneDark, { y: 0.1 });
  k.add(box(5, 2.7, 3), 0xe8eef0, { y: 1.55 });
  k.add(box(5.4, 0.22, 3.4), 0x4a8ab8, { y: 3.0, rx: 0.06 });
  for (const [x, c] of [[-1.2, 0x4a8ab8], [1.2, 0xd86a7a]]) {
    k.add(box(1.0, 2.0, 0.08), c, { x, y: 1.2, z: 1.52 });
    // A figure: a round head and a body (trousers or a dress).
    sm.add(sph(0.11, 8, 6), PROP_COLORS.white, { x, y: 1.75, z: 1.58, sz: 0.4 }, S);
    if (c === 0x4a8ab8) k.add(box(0.22, 0.42, 0.03), PROP_COLORS.white, { x, y: 1.4, z: 1.58 });
    else k.add(new THREE.ConeGeometry(0.2, 0.42, 3), PROP_COLORS.white, { x, y: 1.4, z: 1.58, sz: 0.15 });
  }
  // A basin between the doors, and a vent on the roof.
  k.add(box(0.7, 0.8, 0.4), PROP_COLORS.white, { y: 0.5, z: 1.7 });
  sm.add(cyl(0.22, 0.15, 0.12, 10), 0xd8e6ea, { y: 0.95, z: 1.7 }, S);
  k.add(box(0.05, 0.25, 0.05), PROP_COLORS.metal, { y: 1.1, z: 1.55 });
  k.add(cyl(0.18, 0.18, 0.6, 8), PROP_COLORS.metal, { x: 1.6, y: 3.4, z: -0.6 });
}

/** A litter bin: a green barrel with a lid; `full` piles rubbish over the top. */
export function addBin(kits, { full = false, rng = createRng(3) } = {}) {
  kits.solid.add(cyl(0.3, 0.26, 0.85, 9), 0x3f7a4a, { y: 0.43 });
  kits.solid.add(cyl(0.33, 0.33, 0.08, 9), 0x2f5a38, { y: 0.88 });
  kits.solid.add(box(0.22, 0.14, 0.02), 0xf7f3ea, { y: 0.55, z: 0.29 });
  if (full) {
    for (let i = 0; i < 6; i++) addLitterBit(kits, rng, { x: rng.range(-0.18, 0.18), y: 0.95 + rng.range(0, 0.15), z: rng.range(-0.18, 0.18) });
    for (let i = 0; i < 4; i++) addLitterBit(kits, rng, { x: rng.range(-0.7, 0.7), y: 0.02, z: rng.range(-0.1, 0.8) });
  }
}

// ---- Decorations ---------------------------------------------------------------------------------------------------

export const DECORATIONS = /** @type {const} */ (['flowers', 'bush', 'tree', 'planter', 'hedge', 'rock', 'fountain', 'statue-lion', 'statue-elephant', 'bird-bath']);

/** Adds one decoration (PRD §11.5): plants, rocks, fountains, statues. Statues are carved shapes in stone. */
export function addDecoration(kits, id, rng = createRng(11)) {
  const k = kits.solid;
  const sm = kits.smooth;
  if (id === 'flowers') addFlowers(kits, rng, 1.6);
  else if (id === 'bush') addBush(kits, rng, 0x6fa04a, 1.2);
  else if (id === 'tree') addTree(kits, rng, { h: 4.5, color: 0x7ab04a });
  else if (id === 'planter') {
    k.add(cyl(0.5, 0.38, 0.6, 8), 0xc8704a, { y: 0.3 });
    k.add(cyl(0.45, 0.45, 0.06, 8), 0x6a4a32, { y: 0.6 });
    addBush(kits, rng, 0x5a9a4a, 0.6);
    for (let i = 0; i < 5; i++) k.add(new THREE.IcosahedronGeometry(0.09, 0), PROP_COLORS.flowers[i], { x: Math.sin(i * 1.3) * 0.3, y: 1.0 + (i % 2) * 0.12, z: Math.cos(i * 1.3) * 0.3 });
  } else if (id === 'hedge') {
    for (let i = 0; i < 4; i++) k.add(new THREE.IcosahedronGeometry(0.55, 1), 0x5a8a3a, { x: -1.2 + i * 0.8, y: 0.5, sy: 0.95, sz: 0.75 });
  } else if (id === 'rock') {
    addBoulder(kits, rng, 1.2);
    k.within({ x: 0.9, z: 0.4 }, () => addBoulder(kits, rng, 0.6));
  } else if (id === 'fountain') addFountain(kits, { r: 1.5 });
  else if (id === 'bird-bath') {
    k.add(cyl(0.15, 0.25, 0.9, 8), PROP_COLORS.stone, { y: 0.45 });
    k.add(cyl(0.5, 0.25, 0.2, 10), PROP_COLORS.stone, { y: 1.0 });
    kits.water.add(cyl(0.42, 0.42, 0.04, 10), PROP_COLORS.water, { y: 1.12 });
    sm.add(sph(0.08, 8, 6), 0x5a8ad0, { x: 0.35, y: 1.2, sz: 1.3 }, S);
  } else if (id === 'statue-lion') {
    plinth(k, 1.2);
    const C = 0xd8ccb8;
    sm.add(sph(0.6, 10, 8), C, { y: 2.0, z: -0.15, sz: 1.5, sy: 0.8 }, S);
    sm.add(sph(0.55, 10, 8), 0xc8b89a, { y: 2.45, z: 0.55 }, S);
    sm.add(sph(0.33, 10, 8), C, { y: 2.45, z: 0.85 }, S);
    for (const s of [-1, 1]) {
      sm.add(new THREE.CapsuleGeometry(0.14, 0.5, 3, 8), C, { x: s * 0.3, y: 1.6, z: 0.45 }, S);
      sm.add(sph(0.1, 6, 4), C, { x: s * 0.2, y: 2.75, z: 0.8 }, S);
    }
  } else if (id === 'statue-elephant') {
    plinth(k, 1.4);
    const C = 0xb8b4ac;
    sm.add(sph(0.75, 10, 8), C, { y: 2.3, sz: 1.3 }, S);
    sm.add(sph(0.48, 10, 8), C, { y: 2.6, z: 0.9 }, S);
    sm.add(new THREE.CapsuleGeometry(0.12, 0.7, 3, 8), C, { y: 2.0, z: 1.35, rx: 0.3 }, S);
    for (const s of [-1, 1]) {
      sm.add(sph(0.38, 8, 6), C, { x: s * 0.5, y: 2.7, z: 0.8, sx: 0.3 }, S);
      for (const z of [-0.45, 0.45]) sm.add(cyl(0.2, 0.22, 0.75, 8), C, { x: s * 0.4, y: 1.75, z }, S);
    }
  }
}

function plinth(k, w) {
  k.add(box(w + 0.3, 0.3, w + 0.3), PROP_COLORS.stoneDark, { y: 0.15 });
  k.add(box(w, 1.0, w), PROP_COLORS.stone, { y: 0.8 });
  k.add(box(w + 0.15, 0.15, w + 0.15), PROP_COLORS.stoneDark, { y: 1.35 });
}

/** A round fountain: a stone basin, a bowl on a column, and water falling. */
export function addFountain(kits, { r = 1.5 } = {}) {
  const k = kits.solid;
  k.add(cyl(r, r + 0.1, 0.5, 14), PROP_COLORS.stone, { y: 0.25 });
  kits.water.add(cyl(r - 0.15, r - 0.15, 0.06, 14), PROP_COLORS.water, { y: 0.53 });
  k.add(cyl(0.18, 0.25, 1.3, 8), PROP_COLORS.stone, { y: 0.9 });
  k.add(cyl(r * 0.45, r * 0.2, 0.25, 12), PROP_COLORS.stone, { y: 1.55 });
  kits.water.add(cyl(r * 0.4, r * 0.4, 0.05, 12), PROP_COLORS.water, { y: 1.7 });
  kits.water.add(cyl(0.06, 0.16, 0.7, 8), 0xc8eef4, { y: 2.0 });
  kits.water.add(cyl(r * 0.45, r * 0.55, 1.1, 14, 1), 0xc8eef4, { y: 1.1 });
}

// ---- Holiday decorations (PRD §13.5) ------------------------------------------------------------------------------

export const SEASONAL = {
  halloween: /** @type {const} */ (['pumpkins', 'lantern', 'scarecrow', 'gravestones', 'spooky-tree', 'bat-arch']),
  christmas: /** @type {const} */ (['christmas-tree', 'snowman', 'presents', 'candy-canes', 'light-arch', 'reindeer']),
};

/** Adds one Halloween or Christmas decoration. */
export function addSeasonal(kits, id, rng = createRng(5)) {
  const k = kits.solid;
  const sm = kits.smooth;
  const g = kits.glow;
  const pumpkin = (x, z, s = 1, lit = true) => {
    sm.add(sph(0.35 * s, 12, 8), 0xf08a24, { x, y: 0.28 * s, z, sy: 0.8 }, S);
    k.add(cyl(0.04 * s, 0.05 * s, 0.14 * s, 5), 0x4f7a3a, { x, y: 0.58 * s, z });
    if (lit) {
      for (const sx of [-1, 1]) g.add(new THREE.ConeGeometry(0.06 * s, 0.08 * s, 3), 0xffd040, { x: x + sx * 0.12 * s, y: 0.35 * s, z: z + 0.3 * s, rx: Math.PI / 2 });
      g.add(box(0.2 * s, 0.05 * s, 0.03), 0xffd040, { x, y: 0.2 * s, z: z + 0.32 * s });
    }
  };
  if (id === 'pumpkins') {
    pumpkin(0, 0, 1.3);
    pumpkin(0.65, 0.25, 0.9);
    pumpkin(-0.6, 0.3, 0.8, false);
    k.add(box(0.9, 0.5, 0.7), PROP_COLORS.hay, { x: 0.1, y: 0.25, z: -0.6 });
    pumpkin(0.1, -0.6, 0.7);
    for (let i = 0; i < 2; i++) sm.add(sph(0.12, 6, 4), 0x5a8a3a, { x: -0.3 + i * 0.6, y: 0.08, z: 0.6, sy: 0.4 }, S);
  } else if (id === 'lantern') {
    k.add(cyl(0.05, 0.07, 1.6, 6), 0x2e2a28, { y: 0.8 });
    k.add(box(0.7, 0.05, 0.05), 0x2e2a28, { x: 0.3, y: 1.55 });
    k.add(box(0.36, 0.42, 0.36), 0x2e2a28, { x: 0.6, y: 1.25 });
    g.add(box(0.28, 0.34, 0.38), 0xff9a2c, { x: 0.6, y: 1.25 });
    k.add(new THREE.ConeGeometry(0.28, 0.2, 4), 0x2e2a28, { x: 0.6, y: 1.55, ry: Math.PI / 4 });
  } else if (id === 'scarecrow') {
    k.add(cyl(0.05, 0.05, 2.2, 5), PROP_COLORS.woodDark, { y: 1.1 });
    k.add(cyl(0.04, 0.04, 1.5, 5), PROP_COLORS.woodDark, { y: 1.5, rz: Math.PI / 2 });
    k.add(box(0.55, 0.65, 0.3), 0x6a8ac8, { y: 1.35 });
    k.add(box(0.5, 0.12, 0.3), PROP_COLORS.hay, { y: 1.02 });
    for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.1, 0.3, 5), PROP_COLORS.hay, { x: s * 0.78, y: 1.5, rz: s * Math.PI / 2 });
    sm.add(sph(0.25, 10, 8), 0xe8d4a0, { y: 1.95 }, S);
    for (const s of [-1, 1]) sm.add(sph(0.04, 6, 4), 0x2e2a28, { x: s * 0.08, y: 2.0, z: 0.22 }, S);
    k.add(cyl(0.38, 0.38, 0.04, 10), 0x8a6a3a, { y: 2.12 });
    k.add(new THREE.ConeGeometry(0.2, 0.35, 8), 0x8a6a3a, { y: 2.3 });
    k.add(box(0.45, 0.12, 0.05), 0xd8402c, { x: 0.25, y: 1.62, z: 0.16 });
    sm.add(sph(0.12, 6, 4), 0x2e2a28, { x: 0.3, y: 2.45, z: 0.1, sx: 1.6, sy: 0.7 }, S);
  } else if (id === 'gravestones') {
    for (const [x, z, r, s] of [[-0.8, 0, -0.1, 1], [0.1, -0.25, 0.08, 1.2], [0.95, 0.1, 0.15, 0.9]]) {
      k.add(box(0.55 * s, 0.75 * s, 0.16), 0xa8a8a0, { x, y: 0.37 * s, z, rz: r });
      sm.add(cyl(0.275 * s, 0.275 * s, 0.16, 10, 1, false, -Math.PI / 2, Math.PI), 0xa8a8a0, { x: x - Math.sin(r) * 0.37 * s, y: 0.75 * s, z, rx: Math.PI / 2, rz: r }, S);
      k.add(box(0.06, 0.25, 0.02), 0x6a6a64, { x, y: 0.45 * s, z: z + 0.09 });
      k.add(box(0.18, 0.06, 0.02), 0x6a6a64, { x, y: 0.5 * s, z: z + 0.09 });
    }
    for (let i = 0; i < 3; i++) sm.add(sph(0.2, 8, 5), 0x7a6a5a, { x: -0.8 + i * 0.9, y: 0.03, z: 0.55, sy: 0.25, sx: 1.6 }, S);
    pumpkin(1.4, 0.6, 0.6);
  } else if (id === 'spooky-tree') {
    k.add(cyl(0.18, 0.32, 2.6, 6), 0x3a3030, { y: 1.3 });
    for (const [a, l, y] of [[0.6, 1.2, 2.2], [-0.8, 1.0, 2.0], [2.2, 1.1, 2.4], [3.6, 0.9, 1.8]]) {
      k.add(cyl(0.05, 0.1, l, 5), 0x3a3030, { x: Math.cos(a) * l * 0.4, y: y + 0.3, z: Math.sin(a) * l * 0.4, rz: -Math.cos(a) * 0.9, rx: Math.sin(a) * 0.9 });
    }
    for (const [x, y, z] of [[0.6, 2.5, 0.2], [-0.5, 2.35, -0.1]]) {
      sm.add(sph(0.08, 6, 4), 0x2a2228, { x, y, z }, S);
      for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.14, 0.22, 3), 0x2a2228, { x: x + s * 0.15, y: y + 0.02, z, rz: s * 1.6, sy: 0.5 });
    }
  } else if (id === 'bat-arch') {
    for (const s of [-1, 1]) {
      k.add(box(0.4, 3.4, 0.4), 0x4a3a5a, { x: s * 2.2, y: 1.7 });
      k.add(new THREE.ConeGeometry(0.4, 0.6, 4), 0xf08a24, { x: s * 2.2, y: 3.7, ry: Math.PI / 4 });
    }
    k.add(new THREE.TorusGeometry(2.2, 0.16, 6, 16, Math.PI), 0x4a3a5a, { y: 3.2 });
    for (let i = 0; i < 7; i++) {
      const a = (i + 0.5) / 7 * Math.PI;
      const x = Math.cos(a) * 2.2;
      const y = 3.2 + Math.sin(a) * 2.2;
      g.add(sph(0.12, 6, 4), i % 2 ? 0xffa030 : 0xb070ff, { x, y: y - 0.05, z: 0.2 });
    }
    for (const [x, y] of [[-0.7, 4.4], [0.6, 4.6], [0, 3.9]]) {
      sm.add(sph(0.1, 6, 4), 0x2a2228, { x, y, z: 0.2 }, S);
      for (const s of [-1, 1]) k.add(new THREE.ConeGeometry(0.16, 0.26, 3), 0x2a2228, { x: x + s * 0.18, y, z: 0.2, rz: s * 1.6, sy: 0.5 });
    }
  } else if (id === 'christmas-tree') {
    k.add(cyl(0.18, 0.22, 0.6, 6), PROP_COLORS.woodDark, { y: 0.3 });
    k.add(box(0.8, 0.4, 0.8), 0xd8302c, { y: 0.2 });
    for (const [r, y, h] of [[1.5, 1.4, 1.6], [1.15, 2.3, 1.4], [0.8, 3.1, 1.2]]) k.add(new THREE.ConeGeometry(r, h, 8), 0x3a7a4a, { y, ry: y });
    sm.add(new THREE.OctahedronGeometry(0.28, 0), 0xf2c23c, { y: 3.85 }, S);
    g.add(new THREE.OctahedronGeometry(0.2, 0), 0xfff0a0, { y: 3.85 });
    const colors = [0xe8402c, 0xf2c23c, 0x4aa8e8, 0xf7f3ea, 0xb070ff];
    for (let i = 0; i < 22; i++) {
      const y = 0.9 + (i / 22) * 2.6;
      const r = 1.45 * (1 - (y - 0.6) / 3.4) + 0.08;
      const a = i * 2.4;
      g.add(sph(0.07, 5, 4), colors[i % colors.length], { x: Math.sin(a) * r, y, z: Math.cos(a) * r });
    }
    for (let i = 0; i < 3; i++) sm.add(box(0.4, 0.3, 0.4), colors[i], { x: -0.9 + i * 0.9, y: 0.15, z: 1.2, ry: i }, S);
  } else if (id === 'snowman') {
    sm.add(sph(0.6, 12, 9), 0xf7f9fb, { y: 0.5 }, S);
    sm.add(sph(0.42, 12, 9), 0xf7f9fb, { y: 1.25 }, S);
    sm.add(sph(0.3, 12, 9), 0xf7f9fb, { y: 1.85 }, S);
    sm.add(new THREE.ConeGeometry(0.06, 0.3, 6), 0xf08a24, { y: 1.85, z: 0.38, rx: Math.PI / 2 }, S);
    for (const s of [-1, 1]) sm.add(sph(0.04, 6, 4), 0x2e2a28, { x: s * 0.1, y: 1.95, z: 0.26 }, S);
    for (const y of [1.1, 1.3, 1.5]) sm.add(sph(0.04, 6, 4), 0x2e2a28, { y: y - 0.15, z: 0.41 }, S);
    sm.add(new THREE.TorusGeometry(0.26, 0.07, 6, 12), 0xd8302c, { y: 1.6, rx: Math.PI / 2 }, S);
    k.add(box(0.12, 0.4, 0.06), 0xd8302c, { x: 0.15, y: 1.42, z: 0.3, rz: 0.2 });
    k.add(cyl(0.22, 0.22, 0.35, 10), 0x2e2a28, { y: 2.25 });
    k.add(cyl(0.34, 0.34, 0.04, 10), 0x2e2a28, { y: 2.08 });
    for (const s of [-1, 1]) k.add(cyl(0.025, 0.03, 0.8, 4), PROP_COLORS.woodDark, { x: s * 0.6, y: 1.4, rz: s * 1.0 });
  } else if (id === 'presents') {
    const colors = [[0xd8302c, 0xf2c23c], [0x3a8a4a, 0xf7f3ea], [0x4a8ad8, 0xf2c23c], [0xf2c23c, 0xd8302c], [0xb070ff, 0xf7f3ea]];
    [[0, 0, 0.7], [0.75, 0.15, 0.5], [-0.65, 0.2, 0.55], [0.15, 0.7, 0.4], [-0.15, -0.6, 0.45]].forEach(([x, z, s], i) => {
      const [c, r] = colors[i];
      const ry = rng.range(-0.5, 0.5);
      k.add(box(s, s * 0.8, s), c, { x, y: s * 0.4, z, ry });
      k.add(box(s * 1.02, s * 0.82, s * 0.16), r, { x, y: s * 0.4, z, ry });
      k.add(box(s * 0.16, s * 0.82, s * 1.02), r, { x, y: s * 0.4, z, ry });
      sm.add(sph(s * 0.14, 6, 4), r, { x, y: s * 0.85, z, sx: 1.6 }, S);
    });
  } else if (id === 'candy-canes') {
    for (const [x, z] of [[-0.8, 0], [0, 0.2], [0.8, 0]]) {
      for (let i = 0; i < 6; i++) k.add(cyl(0.08, 0.08, 0.3, 8), i % 2 ? 0xd8302c : 0xf7f3ea, { x, y: 0.15 + i * 0.3, z });
      sm.add(new THREE.TorusGeometry(0.22, 0.08, 6, 10, Math.PI), 0xd8302c, { x: x + 0.22, y: 1.8, z }, S);
    }
  } else if (id === 'light-arch') {
    for (const s of [-1, 1]) k.add(cyl(0.12, 0.14, 3.3, 6), 0x3a7a4a, { x: s * 2.3, y: 1.65 });
    k.add(new THREE.TorusGeometry(2.3, 0.16, 6, 18, Math.PI), 0x3a7a4a, { y: 3.3 });
    const colors = [0xe8402c, 0xf2c23c, 0x4aa8e8, 0x6ad86a, 0xf7f3ea];
    for (let i = 0; i < 15; i++) {
      const a = (i / 14) * Math.PI;
      g.add(sph(0.1, 5, 4), colors[i % 5], { x: Math.cos(a) * 2.3, y: 3.3 + Math.sin(a) * 2.3, z: 0.18 });
    }
    sm.add(sph(0.38, 10, 8), 0xd8302c, { y: 5.7, z: 0.2, sz: 0.4 }, S);
    for (const s of [-1, 1]) sm.add(new THREE.ConeGeometry(0.25, 0.6, 6), 0xd8302c, { x: s * 0.3, y: 5.3, z: 0.2, rz: s * 0.5 }, S);
  } else if (id === 'reindeer') {
    // A wicker reindeer with fairy lights.
    const C = 0xd8b07a;
    sm.add(new THREE.CapsuleGeometry(0.3, 0.8, 4, 10), C, { y: 1.1, rz: Math.PI / 2 }, S);
    sm.add(new THREE.CapsuleGeometry(0.12, 0.45, 3, 8), C, { x: 0.6, y: 1.5, rz: -0.6 }, S);
    sm.add(sph(0.2, 8, 6), C, { x: 0.85, y: 1.75, sx: 1.4 }, S);
    sm.add(sph(0.06, 6, 4), 0xd8302c, { x: 1.12, y: 1.72 }, S);
    for (const x of [-0.4, 0.4]) for (const z of [-0.15, 0.15]) k.add(cyl(0.05, 0.05, 0.9, 5), C, { x, y: 0.45, z });
    for (const s of [-1, 1]) {
      k.add(cyl(0.025, 0.03, 0.5, 4), 0x8a6446, { x: 0.8, y: 2.1, z: s * 0.15, rx: s * 0.4 });
      k.add(cyl(0.02, 0.02, 0.25, 4), 0x8a6446, { x: 0.9, y: 2.2, z: s * 0.3, rx: s * 1.2 });
    }
    for (let i = 0; i < 10; i++) g.add(sph(0.04, 4, 3), 0xfff0b0, { x: -0.5 + i * 0.11, y: 1.42 + Math.sin(i) * 0.05, z: 0.3 });
  }
}

// ---- Litter --------------------------------------------------------------------------------------------------------

const LITTER = [
  (k, t) => k.solid.add(box(0.22, 0.02, 0.14), 0xf2f0e8, t), // a napkin
  (k, t) => k.smooth.add(cyl(0.05, 0.04, 0.13, 8), 0xe8402c, { ...t, rz: Math.PI / 2, y: (t.y ?? 0) + 0.05 }, S), // a cup
  (k, t) => k.smooth.add(cyl(0.035, 0.035, 0.12, 8), 0x4aa8c8, { ...t, rz: Math.PI / 2, y: (t.y ?? 0) + 0.035 }, S), // a can
  (k, t) => k.solid.add(new THREE.IcosahedronGeometry(0.07, 0), 0xf7f3ea, { ...t, y: (t.y ?? 0) + 0.05 }), // a crumpled paper
  (k, t) => k.smooth.add(new THREE.TorusGeometry(0.08, 0.03, 4, 8, Math.PI * 1.3), 0xf2d04a, { ...t, rx: Math.PI / 2, y: (t.y ?? 0) + 0.03 }, S), // a banana peel
  (k, t) => k.solid.add(box(0.16, 0.02, 0.1), 0xf28a2c, t), // a wrapper
];

/** One piece of litter at `t`. */
export function addLitterBit(kits, rng, t) {
  // A little bigger than life, so it reads from the game's camera.
  LITTER[Math.floor(rng.next() * LITTER.length)](kits, { ...t, ry: rng.range(0, Math.PI * 2), s: 1.6 });
}

/** Litter scattered over an area `w` × `d` metres; `amount` from 0 (clean) to 1 (a mess). */
export function addLitter(kits, rng, { w = 4, d = 4, amount = 0.5 } = {}) {
  const n = Math.round(amount * w * d * 0.8);
  for (let i = 0; i < n; i++) addLitterBit(kits, rng, { x: rng.range(-w / 2, w / 2), y: 0.06, z: rng.range(-d / 2, d / 2) });
}

/** Builds a facility by id. */
export function addFacility(kits, id) {
  const builders = {
    bin: () => addBin(kits),
    bench: () => addBench(kits),
    toilet: () => addToilets(kits),
    drinks: () => addDrinksStand(kits),
    coffee: () => addCoffeeStand(kits),
    'ice-cream': () => addIceCreamStand(kits),
    hotdog: () => addHotdogStand(kits),
    restaurant: () => addRestaurant(kits),
    playground: () => addPlayground(kits),
    carousel: () => addCarousel(kits),
    souvenir: () => addSouvenirShop(kits),
    quarters: () => addStaffQuarters(kits),
    'show-arena': () => addShowArena(kits),
    storehouse: () => addStorehouse(kits, { w: 7.4, d: 7.4 }),
  };
  builders[id]();
}
