// Post-processing for the High tier (PRD §17: "Swaying foliage and post-processing are high tier only"), on review:
// a light bloom that only the brightest things reach (lamps, lit windows, the light arch at night, the sun's glint on
// water) and a soft vignette. Shown on the world mockup with `post=1`; it goes into the game once approved
// (docs/v1-checklist.md → Problems, "Post-processing on High").

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** The look on review: bloom only above `threshold` (linear, before tone mapping), a vignette of `vignette` strength. */
export const POST = { threshold: 0.92, strength: 0.32, radius: 0.35, vignette: 0.28 };

const VignetteShader = {
  uniforms: { tDiffuse: { value: null }, uAmount: { value: POST.vignette } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.25, length(d * vec2(1.0, 0.8)));
      c.rgb *= mix(1.0 - uAmount, 1.0, v);
      gl_FragColor = c;
    }`,
};

/**
 * A composer for one renderer, scene and camera. `render()` draws the frame through it; `dispose()` frees its
 * targets. It follows the renderer's size and pixel ratio by itself.
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 */
export function createPost(renderer, scene, camera, look = POST) {
  const size = new THREE.Vector2();
  renderer.getSize(size);
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(size.clone(), look.strength, look.radius, look.threshold);
  composer.addPass(bloom);
  const vignette = new ShaderPass(VignetteShader);
  vignette.uniforms.uAmount.value = look.vignette;
  composer.addPass(vignette);
  composer.addPass(new OutputPass());
  let w = 0;
  let h = 0;
  let dpr = 0;
  return {
    render() {
      renderer.getSize(size);
      const r = renderer.getPixelRatio();
      if (size.x !== w || size.y !== h || r !== dpr) {
        w = size.x;
        h = size.y;
        dpr = r;
        composer.setPixelRatio(r);
        composer.setSize(w, h);
      }
      composer.render();
    },
    dispose() {
      bloom.dispose();
      vignette.material.dispose();
      composer.dispose();
    },
  };
}
