// Stand-ins (PRD §17.1): animals further away, still on screen, drawn as one instanced mesh per species. Each is the
// animal builder's own Low-detail model, posed standing and frozen (statues.js), thinned to the tier's
// `standinTriangles`, in the animal material's instanced version: a gentle idle bob, the coat's seed per instance,
// and a fade per instance so they dissolve in and out instead of popping.
//
// Pure scene building: plain THREE objects, no WebGL. Await `statuesReady` (statues.js) before the first `set`.

import * as THREE from 'three';
import { statueGeometry, statuesReady } from '../world/statues.js';
import { createAnimalMaterial } from './material.js';
import { seedOffset } from './index.js';

export { statuesReady };

/** Stand-ins are thinned by the statues' simplifier; until it has loaded, none are drawn. */
let ready = false;
statuesReady.then(() => {
  ready = true;
});

/**
 * @param {{ triangles: number, shadows?: boolean }} opts
 */
export function createStandins({ triangles, shadows = false }) {
  const group = new THREE.Group();
  group.name = 'standins';
  const material = createAnimalMaterial({ standin: true });
  /** Per species: the instanced mesh, its capacity and attributes. */
  const layers = new Map();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();

  function layer(species, need) {
    let l = layers.get(species);
    if (l && l.capacity >= need) return l;
    const capacity = Math.max(8, 2 ** Math.ceil(Math.log2(Math.max(need, 1))));
    if (l) {
      group.remove(l.mesh);
      l.mesh.dispose();
    }
    const mesh = new THREE.InstancedMesh(statueGeometry(species, triangles), material, capacity);
    mesh.name = `standin:${species}`;
    const fade = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    const seed = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    // The geometry is shared (statues cache it), so the per-instance attributes go on a light wrapper.
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(mesh.geometry.attributes)) g.setAttribute(name, attr);
    g.setIndex(mesh.geometry.index);
    g.boundingSphere = mesh.geometry.boundingSphere;
    g.setAttribute('aFade', fade);
    g.setAttribute('aSeed', seed);
    mesh.geometry = g;
    mesh.count = 0;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    // Stand-ins spread over the whole zoo; the draw selection already keeps them to the screen.
    mesh.frustumCulled = false;
    l = { mesh, capacity, fade, seed };
    layers.set(species, l);
    group.add(mesh);
    return l;
  }

  return {
    group,
    /**
     * Draws these stand-ins this frame (all others are hidden).
     * @param {{ species: string, x: number, y: number, z: number, yaw: number, scale: number, fade: number, seed: number }[]} list
     */
    set(list) {
      if (!ready) return;
      const by = new Map();
      for (const s of list) {
        const arr = by.get(s.species) ?? [];
        arr.push(s);
        by.set(s.species, arr);
      }
      for (const [species, l] of layers) if (!by.has(species)) l.mesh.count = 0;
      for (const [species, arr] of by) {
        const l = layer(species, arr.length);
        arr.forEach((s, i) => {
          q.setFromAxisAngle(up, s.yaw);
          m.compose(p.set(s.x, s.y, s.z), q, sc.setScalar(s.scale));
          l.mesh.setMatrixAt(i, m);
          l.fade.array[i] = s.fade;
          const [a, b, c] = seedOffset(s.seed);
          l.seed.array[i * 3] = a;
          l.seed.array[i * 3 + 1] = b;
          l.seed.array[i * 3 + 2] = c;
        });
        l.mesh.count = arr.length;
        l.mesh.instanceMatrix.needsUpdate = true;
        l.fade.needsUpdate = true;
        l.seed.needsUpdate = true;
      }
    },
    /** Stand-ins drawn now. */
    get count() {
      let n = 0;
      for (const l of layers.values()) n += l.mesh.count;
      return n;
    },
    /** Species with a stand-in mesh (one draw call each while any is shown). */
    get species() {
      return [...layers.keys()];
    },
    dispose() {
      for (const l of layers.values()) {
        l.mesh.geometry.dispose();
        l.mesh.dispose();
      }
      layers.clear();
      material.dispose();
    },
  };
}
