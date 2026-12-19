// Entry point: the playable world (milestone 4). Boots the game controller (src/game/game.js) on the canvas and
// the HUD layer, and drives it from the render loop, which stops in the background so time stands still there.
//
// URL parameters: quality=low|medium|high (overrides the settings), touch=0|1 (touch controls; default: touch devices
// and narrow screens), long=1 (pseudo-Czech text), lang=en|cs (overrides the settings' language), seed=<n> (start
// naming a new zoo on that seed instead of continuing the last one).
//
// Settings (PRD §19) belong to the device (core/settings.js): the quality tier (picked for the device unless the
// player chose one), music and sound volume, mute, language and reduced motion. The audio (PRD §16) starts on the
// first tap or key press (engine/audio.js).

import * as THREE from 'three';
import { createSettingsStore, qualityOf } from './core/settings.js';
import { defaultQuality, QUALITY_NAMES } from './data/quality.js';
import { LANGUAGES } from './data/strings.js';
import { createAudio } from './engine/audio.js';
import { createMirror, nativeFiles } from './engine/mirror.js';
import { initPlatform, isNative, isTouch, onAppState, plugin, reducedMotion } from './engine/platform.js';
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
/** localStorage, or nothing when the browser blocks site data (the settings then last until the page closes). */
const storage = (() => {
  try {
    return globalThis.localStorage;
  } catch {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  }
})();
// In the apps, the saves are mirrored to files, since iOS may clear the WebView's localStorage (handbook §8). They
// come back before anything reads them.
const mirrorFiles = isNative() ? nativeFiles(plugin('Filesystem')) : null;
const mirror = mirrorFiles && createMirror(storage, mirrorFiles);
if (mirror) await mirror.restore().catch(() => {});
const settings = createSettingsStore(storage, navigator.languages ?? [navigator.language]);
if (LANGUAGES.includes(/** @type {any} */ (params.get('lang')))) settings.set({ language: params.get('lang') });
document.documentElement.lang = settings.get().language;
const autoQuality = defaultQuality(isTouch());
const quality = QUALITY_NAMES.includes(/** @type {any} */ (params.get('quality'))) ? params.get('quality') : qualityOf(settings.get(), autoQuality);
const audio = createAudio();
audio.attach(globalThis);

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
  settings,
  autoQuality,
  setQuality: (q) => view.setQuality(q),
  audio,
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
  if (!active) {
    game.save();
    mirror?.sync();
  }
  audio.background(!active);
});
addEventListener('pagehide', () => {
  game.save();
  mirror?.sync();
});
// The autosave runs every in-game day; the mirror catches up with it (and with settings and photos) every 20 s.
if (mirror) setInterval(() => mirror.sync(), 20_000);
addEventListener('resize', () => game.render());

game.boot({ seed: params.has('seed') ? Number(params.get('seed')) >>> 0 : null });
document.getElementById('loading')?.remove();

globalThis.__step = (n = 1) => view.step(n);

if (typeof __DEV__ === 'undefined' || __DEV__) import('./debug.js').then((m) => m.attach({ game, renderer: view, scene, camera }));
