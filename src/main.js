// Entry point: the playable world (milestone 4). Boots the game controller (src/game/game.js) on the canvas and
// the HUD layer, and drives it from the render loop, which stops in the background so time stands still there.
//
// URL parameters: quality=low|medium|high, touch=0|1 (touch controls; default: touch devices and narrow screens),
// long=1 (pseudo-Czech text), seed=<n> (start naming a new zoo on that seed instead of continuing the last one).

import * as THREE from 'three';
import { defaultQuality, QUALITY_NAMES } from './data/quality.js';
import { initPlatform, isTouch, onAppState, reducedMotion } from './engine/platform.js';
import { createRenderer } from './engine/renderer.js';
import { createGame } from './game/game.js';

// Bun's HTML bundler rewrites <link> tags, so the icon and manifest are injected at runtime (handbook §11).
for (const [rel, href] of [['icon', './icon.svg'], ['manifest', './manifest.webmanifest'], ['apple-touch-icon', './icon.svg']]) {
  const link = document.createElement('link');
  link.rel = rel;
  link.href = href;
  document.head.appendChild(link);
}

initPlatform();
const params = new URLSearchParams(location.search);
const quality = QUALITY_NAMES.includes(/** @type {any} */ (params.get('quality'))) ? params.get('quality') : defaultQuality(isTouch());

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));

const game = createGame({
  stage: document.getElementById('stage'),
  ui: document.getElementById('ui'),
  canvas,
  scene,
  camera,
  quality,
  touch: { 0: 'off', 1: 'on' }[params.get('touch')] ?? 'auto',
  long: params.get('long') === '1',
  // `holiday=halloween|christmas|none` tries a real-world holiday out (PRD §13.5); by default the device's date picks it.
  holiday: params.has('holiday') ? (['halloween', 'christmas'].includes(params.get('holiday')) ? params.get('holiday') : null) : undefined,
  reduced: reducedMotion(),
  isTouchDevice: isTouch(),
});

const view = createRenderer(canvas, {
  quality: /** @type {any} */ (quality),
  scene,
  camera,
  onFrame: (dt, t) => game.frame(dt, t),
  render(renderer) {
    renderer.render(scene, camera);
  },
});
game.attach(view.renderer);
view.onRebuild?.((r) => game.attach(r));

// Autosave when the app goes to the background or the page closes (PRD §18).
onAppState((active) => {
  if (!active) game.save();
});
addEventListener('pagehide', () => game.save());
addEventListener('resize', () => game.render());

game.boot({ seed: params.has('seed') ? Number(params.get('seed')) >>> 0 : null });
document.getElementById('loading')?.remove();

globalThis.__step = (n = 1) => view.step(n);

if (typeof __DEV__ === 'undefined' || __DEV__) import('./debug.js').then((m) => m.attach({ game, renderer: view, scene, camera }));
