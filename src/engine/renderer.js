// The WebGL renderer: quality tiers, resizing, context loss, and pausing in the background.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { QUALITY } from '../data/quality.js';
import { onAppState } from './platform.js';

/** Whether a WebGLRenderer's context is lost right now (nothing drawn or read back then is real). */
export function isLost(renderer) {
  return !!renderer?.getContext?.().isContextLost?.();
}

/**
 * One WebGLRenderer for the page's whole life: a quality change only changes its shadows and pixel ratio, and three
 * restores itself after a context loss (its resources upload again on the next draw). Antialiasing belongs to the
 * WebGL context, so it stays what the first tier asked for (a decision: switching tiers keeps it).
 * @param {HTMLCanvasElement} canvas
 * @param {{ quality: keyof typeof QUALITY, onFrame: (dt: number, t: number) => void, render: () => void,
 *   camera: THREE.PerspectiveCamera, scene: THREE.Scene, preserveDrawingBuffer?: boolean }} opts
 */
export function createRenderer(canvas, opts) {
  let tier = QUALITY[opts.quality];
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: tier.antialias,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: !!opts.preserveDrawingBuffer,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.type = THREE.PCFShadowMap; // three 0.186 removed PCFSoftShadowMap (it fell back to this with a warning).
  // The view sets the environment's intensity by the hour; it starts here and is never reset.
  opts.scene.environmentIntensity = 0.35;
  /** @type {THREE.WebGLRenderTarget | null} */
  let envTarget = null;
  let running = true;
  let lost = false;
  let last = performance.now();
  let t = 0;
  let raf = 0;
  /** @type {((r: THREE.WebGLRenderer) => void)[]} */
  const rebuilt = [];

  /** Soft image-based fill light without an HDR file; made again after a context loss (a render target's pixels are gone). */
  function makeEnvironment() {
    envTarget?.dispose();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    envTarget = pmrem.fromScene(room, 0.04);
    opts.scene.environment = envTarget.texture;
    room.dispose();
    pmrem.dispose();
  }

  function applyTier() {
    renderer.shadowMap.enabled = tier.shadows;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, tier.maxDpr));
  }

  function resize() {
    const w = canvas.clientWidth || globalThis.innerWidth;
    const h = canvas.clientHeight || globalThis.innerHeight;
    renderer.setSize(w, h, false);
    opts.camera.aspect = w / h;
    opts.camera.updateProjectionMatrix();
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    // Clamp dt: the first timestamp can precede performance.now(), and a long stall must not teleport anything.
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!running || lost) return;
    step(dt);
  }

  function step(dt) {
    t += dt;
    opts.onFrame(dt, t);
    opts.render(renderer);
  }

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
  });
  // three's own listener (added by the WebGLRenderer above, so it runs first) has set its GL state up again.
  canvas.addEventListener('webglcontextrestored', () => {
    makeEnvironment();
    resize();
    lost = false;
    for (const fn of rebuilt) fn(renderer);
  });
  globalThis.addEventListener('resize', resize);
  onAppState((active) => {
    running = active;
    last = performance.now();
  });

  applyTier();
  makeEnvironment();
  resize();
  raf = requestAnimationFrame(frame);

  return {
    get renderer() {
      return renderer;
    },
    get tier() {
      return tier;
    },
    /** Switches quality on the same renderer: shadows and pixel ratio (the caller rebuilds its materials and scene). */
    setQuality(name) {
      const shadows = renderer.shadowMap.enabled;
      tier = QUALITY[name];
      applyTier();
      resize();
      // A material keeps its compiled program until told: shadows on or off need the program built again.
      if (shadows !== tier.shadows) {
        opts.scene.traverse((o) => {
          for (const m of [o.material].flat()) if (m) m.needsUpdate = true;
        });
      }
    },
    /** Calls fn with the renderer after the WebGL context comes back. */
    onRebuild(fn) {
      rebuilt.push(fn);
    },
    /** Whether the WebGL context is lost right now (frames are skipped until it comes back). */
    get lost() {
      return lost || isLost(renderer);
    },
    /** Advances by hand (background tabs pause requestAnimationFrame; agents drive the page this way). */
    step(frames = 1) {
      for (let i = 0; i < frames; i++) step(1 / 60);
    },
    stop() {
      cancelAnimationFrame(raf);
      envTarget?.dispose();
      renderer.dispose();
    },
  };
}
