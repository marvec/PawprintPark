// Statues (landmarks, the show arena's sea lion): the animal builder's own model at Low detail, posed once, then frozen
// into a plain static mesh and thinned to a triangle budget. A statue has no skeleton and no skinning: it is drawn
// and culled like any mesh, and its geometry is cached per species and budget, so repeated statues share it.
//
// Thinning uses meshoptimizer's simplifier, which ships with three (examples/jsm/libs), so there is no new dependency.
// Its WebAssembly loads asynchronously: await `statuesReady` once before building pieces; building stays synchronous.
//
// Pure scene building: no WebGL.

import * as THREE from 'three';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { animate, buildAnimal, createAnimalMaterial } from '../animals/index.js';

let ready = false;
/** Resolves when statues can be built (the simplifier's WebAssembly is loaded). */
export const statuesReady = MeshoptSimplifier.ready.then(() => {
  ready = true;
});

/** The animal builder's detail statues are built from (QUALITY.low.detail). */
export const STATUE_DETAIL = 0.6;

/** Frozen geometry by `species|triangles`. */
const frozen = new Map();
/** The posed, unthinned geometry by species. */
const posed = new Map();

/** The animal posed standing, its pose baked into the vertices; skin attributes dropped. */
function posedGeometry(species) {
  let g = posed.get(species);
  if (g) return g;
  const a = buildAnimal(species, { detail: STATUE_DETAIL, cache: true, seed: 3 });
  animate(a.rig, 'idle', 1.3, { blink: false });
  a.group.updateMatrixWorld(true);
  const mesh = a.rig.mesh;
  const src = mesh.geometry;
  g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    if (name === 'skinIndex' || name === 'skinWeight' || name === 'normal') continue;
    g.setAttribute(name, attr.clone());
  }
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    mesh.applyBoneTransform(i, v.fromBufferAttribute(src.getAttribute('position'), i));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.setIndex(src.index ? src.index.clone() : null);
  if (!g.index) g.setIndex([...Array(pos.count).keys()]);
  posed.set(species, g);
  return g;
}

/** Triangles in the posed Low-detail model, before thinning. */
export const statueFullTriangles = (species) => posedGeometry(species).index.count / 3;

/**
 * A statue's static geometry: the posed Low-detail model thinned to at most `triangles` (no thinning when it already
 * fits). Shared: don't dispose it per mesh.
 */
export function statueGeometry(species, triangles) {
  const full = posedGeometry(species);
  const target = Math.min(triangles, full.index.count / 3);
  const key = `${species}|${target}`;
  let g = frozen.get(key);
  if (g) return g;
  let index = full.index.array;
  if (target < full.index.count / 3) {
    if (!ready) throw new Error('Statues need the simplifier: await statuesReady before building pieces');
    const positions = new Float32Array(full.getAttribute('position').array);
    [index] = MeshoptSimplifier.simplify(new Uint32Array(index), positions, 3, target * 3, 1, []);
  }
  // Keep only the vertices the thinned index still uses.
  const remap = new Int32Array(full.getAttribute('position').count).fill(-1);
  let used = 0;
  for (const i of index) if (remap[i] < 0) remap[i] = used++;
  g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(full.attributes)) {
    const out = new attr.array.constructor(used * attr.itemSize);
    for (let i = 0; i < remap.length; i++) {
      if (remap[i] < 0) continue;
      for (let k = 0; k < attr.itemSize; k++) out[remap[i] * attr.itemSize + k] = attr.array[i * attr.itemSize + k];
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, attr.itemSize, attr.normalized));
  }
  g.setIndex(Array.from(index, (i) => remap[i]));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  frozen.set(key, g);
  return g;
}

let coat = null;
/** The animal material without skinning, for statues that keep the animal's own coat (the panda, the sea lion). */
export function statueCoatMaterial() {
  coat ??= createAnimalMaterial();
  return coat;
}

/**
 * A statue mesh of `species` thinned to `triangles`, in `material` (a finish), or in the animal's own coat when
 * `material` is missing. Casts shadows; frustum-culled by its bounds.
 */
export function buildStatue(species, { triangles, material }) {
  const mesh = new THREE.Mesh(statueGeometry(species, triangles), material ?? statueCoatMaterial());
  mesh.name = `statue:${species}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.statue = species;
  return mesh;
}

/** A statue's triangles at a tier's `detail`, from its count on Low: High doubles it, Medium adds half. */
export const statueTriangles = (low, detail = 1) => Math.round(low * (detail >= 0.9 ? 2 : detail >= 0.7 ? 1.5 : 1));
