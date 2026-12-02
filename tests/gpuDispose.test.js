// Freeing GPU memory without freeing what's shared: three deletes the buffer of every attribute (and the index) a
// disposed geometry holds, so a layer's light wrapper must let go of the shared figure or statue attributes first.

import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { createStandins, statuesReady } from '../src/scene/animals/standins.js';
import { createCrowd, createCrowdMaterials, createPeopleGeometries } from '../src/scene/world/crowd.js';
import { createEmotionIcons } from '../src/scene/world/emotions.js';
import { disposeWrapper, wrapGeometry } from '../src/scene/world/kit.js';
import { visitorLook } from '../src/scene/world/people-looks.js';
import { statueGeometry } from '../src/scene/world/statues.js';

/** What three would free for each geometry disposed under `root`: its attributes and index at dispose time. */
function watchFrees(root) {
  const freed = new Set();
  root.traverse((o) => {
    if (!o.geometry) return;
    o.geometry.addEventListener('dispose', (e) => {
      const g = e.target;
      for (const a of Object.values(g.attributes)) freed.add(a);
      if (g.index) freed.add(g.index);
    });
  });
  return freed;
}

const sharedOf = (geo) => [...Object.values(geo.attributes), ...(geo.index ? [geo.index] : [])];

describe('freeing layers that share geometry', () => {
  test('a wrapper frees only its own attributes, and the shared geometry keeps all of its own', () => {
    const shared = new THREE.BoxGeometry(1, 1, 1);
    const own = { aFade: new THREE.InstancedBufferAttribute(new Float32Array(4), 1) };
    const g = wrapGeometry(shared, own);
    expect(g.index).toBe(shared.index);
    expect(g.getAttribute('position')).toBe(shared.getAttribute('position'));
    const freed = new Set();
    g.addEventListener('dispose', () => {
      for (const a of Object.values(g.attributes)) freed.add(a);
      if (g.index) freed.add(g.index);
    });
    disposeWrapper(g);
    expect([...freed]).toEqual([own.aFade]);
    expect(Object.keys(shared.attributes).sort()).toEqual(['normal', 'position', 'uv']);
  });

  test('disposing one crowd leaves the figure and item buffers another crowd draws with', () => {
    const geometries = createPeopleGeometries(0.6);
    const materials = createCrowdMaterials();
    const a = createCrowd({ capacity: 20, geometries, materials, name: 'a' });
    const b = createCrowd({ capacity: 20, geometries, materials, name: 'b' });
    const looks = Array.from({ length: 20 }, (_, i) => visitorLook(i));
    for (const c of [a, b]) looks.forEach((l, i) => c.add(l, { x: i }));
    a.update();
    b.update();
    const kinds = new Set(looks.flatMap((l) => l.items));
    const shared = [...sharedOf(geometries.figure), ...[...kinds].flatMap((k) => sharedOf(geometries.item(k)))];
    const freed = watchFrees(a.group);
    const instanced = [];
    a.group.traverse((o) => o.isInstancedMesh && instanced.push(o));
    let meshes = 0;
    for (const m of instanced) m.addEventListener('dispose', () => meshes++);
    a.dispose();
    expect(freed.size).toBe(instanced.length * 4);
    for (const attr of shared) expect(freed.has(attr)).toBe(false);
    expect(meshes).toBe(instanced.length);
    // The other crowd still holds the shared attributes.
    b.group.traverse((o) => o.isInstancedMesh && expect(o.geometry.getAttribute('position')).toBeDefined());
  });

  test('stand-ins free their per-instance attributes, not the cached statue geometry, when they grow or go', async () => {
    await statuesReady;
    const standins = createStandins({ triangles: 160 });
    const at = (n) => Array.from({ length: n }, (_, i) => ({ species: 'plains-zebra', x: i, y: 0, z: 0, yaw: 0, scale: 1, fade: 1, seed: i }));
    standins.set(at(2));
    const first = standins.group.children[0];
    const statue = sharedOf(statueGeometry('plains-zebra', 160));
    expect(first.geometry.getAttribute('position')).toBe(statueGeometry('plains-zebra', 160).getAttribute('position'));
    const freed = watchFrees(standins.group);
    // Growing past the layer's capacity builds a bigger one and frees the old wrapper.
    standins.set(at(20));
    expect(standins.group.children[0]).not.toBe(first);
    expect(freed.size).toBe(2);
    for (const a of statue) expect(freed.has(a)).toBe(false);
    const again = watchFrees(standins.group);
    standins.dispose();
    expect(again.size).toBe(2);
    for (const a of statue) expect(again.has(a)).toBe(false);
  });

  test('disposing the emotion icons frees the instanced mesh', () => {
    const icons = createEmotionIcons({ capacity: 8, atlas: null });
    let freed = 0;
    icons.mesh.addEventListener('dispose', () => freed++);
    icons.dispose();
    expect(freed).toBe(1);
  });
});
