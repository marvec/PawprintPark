// Species portraits for the panels, from the real animal models (the approved M3 decision), rendered with the game's
// own renderer into a small target, so the game keeps a single WebGL context. Cached per species, size and look.
// Locked species show as silhouettes; species not built yet borrow a built one with the same body plan, as a
// silhouette only (PRD §8, as in the UI mockup).

import * as THREE from 'three';
import { animate, buildAnimal, LOOKS } from '../scene/animals/index.js';
import { SPECIES } from '../data/species.js';
import { isLost } from '../engine/renderer.js';

const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
/** For species not built yet: a built species with the same body plan. */
const PLAN_STAND_IN = {};
for (const id of Object.keys(LOOKS)) if (SPECIES_BY_ID[id]) PLAN_STAND_IN[SPECIES_BY_ID[id].plan] ??= id;

const PAW = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#b5a48c" d="M12 13c3 0 6 3.5 6 6 0 1.6-1.4 2.2-3 1.6-1.1-.4-2-.6-3-.6s-1.9.2-3 .6c-1.6.6-3 0-3-1.6 0-2.5 3-6 6-6zM5.5 8a2 2.4 0 1 1 0 4.8 2 2.4 0 0 1 0-4.8zM18.5 8a2 2.4 0 1 1 0 4.8 2 2.4 0 0 1 0-4.8zM9 3.2a2.1 2.6 0 1 1 0 5.2 2.1 2.6 0 0 1 0-5.2zM15 3.2a2.1 2.6 0 1 1 0 5.2 2.1 2.6 0 0 1 0-5.2z"/></svg>')}`;

export function createPortraits() {
  const cache = new Map();
  let kit = null;

  /** @param {THREE.WebGLRenderer} renderer */
  function portrait(renderer, id, size, silhouette = false) {
    const built = LOOKS[id] ? id : silhouette ? PLAN_STAND_IN[SPECIES_BY_ID[id]?.plan] : null;
    // Species not built yet share their body plan's silhouette (the Zoopedia shows 203 of them).
    const key = `${built ?? id}|${size}|${silhouette}`;
    if (cache.has(key)) return cache.get(key);
    if (!renderer || !built) return PAW;
    // With the WebGL context lost the render would read back blank: the paw for now, not cached, so it's tried again.
    if (isLost(renderer)) return PAW;
    if (!kit) {
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff1d8, 0x9a8a60, 2.2));
      const sun = new THREE.DirectionalLight(0xffe6c0, 2.2);
      sun.position.set(3, 5, 4);
      scene.add(sun);
      kit = { scene, camera: new THREE.PerspectiveCamera(30, 1, 0.05, 100), dark: new THREE.MeshBasicMaterial({ color: 0x6b5a48 }) };
    }
    const target = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace });
    const a = buildAnimal(built, { detail: 0.8, cache: true, seed: 7 });
    animate(a.rig, 'idle', 2, { blink: false });
    a.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(a.group, true);
    const centre = box.getCenter(new THREE.Vector3());
    const extent = box.getSize(new THREE.Vector3());
    const radius = Math.max(extent.x, extent.y, extent.z) * 0.62;
    const cam = kit.camera;
    // Three-quarter front view, a little from above: how the game sees animals.
    const dir = new THREE.Vector3(0.62, 0.32, 1).normalize();
    cam.position.copy(centre).addScaledVector(dir, radius / Math.tan(THREE.MathUtils.degToRad(15)));
    cam.lookAt(centre);
    cam.near = radius * 0.1;
    cam.far = radius * 20;
    cam.updateProjectionMatrix();
    kit.scene.add(a.group);
    const before = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadows: renderer.shadowMap.enabled };
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    kit.scene.overrideMaterial = silhouette ? kit.dark : null;
    renderer.render(kit.scene, cam);
    kit.scene.overrideMaterial = null;
    const px = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, px);
    renderer.setRenderTarget(before.target);
    renderer.setClearColor(before.color, before.alpha);
    kit.scene.remove(a.group);
    a.group.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose());
    target.dispose();
    // Rows come bottom-up from WebGL.
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const img = c.getContext('2d').createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    c.getContext('2d').putImageData(img, 0, 0);
    const url = c.toDataURL('image/png');
    cache.set(key, url);
    return url;
  }

  /** Fills every portrait image in an element. */
  function fill(renderer, root) {
    for (const img of root.querySelectorAll('img[data-portrait]')) {
      if (img.getAttribute('src') && !img.dataset.pending) continue;
      const size = Number(img.getAttribute('width')) > 48 ? 128 : 64;
      const src = portrait(renderer, img.dataset.portrait, size, img.dataset.silhouette === '1');
      img.src = src;
      // The paw stands in while the context is lost; the next fill tries again.
      if (src === PAW && isLost(renderer)) img.dataset.pending = '1';
      else delete img.dataset.pending;
    }
  }

  return { portrait, fill };
}
