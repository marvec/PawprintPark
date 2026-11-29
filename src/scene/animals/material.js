// One shared material for every animal. The coat is a procedural texture evaluated per pixel:
//
// - `stripe` (float) with the rest-pose `position`: S, a stripe coordinate that runs along the spine, down each leg
//   and along the tail. It is a smooth field on one connected surface, so stripes never meet a seam. For cell patterns
//   it holds the local pattern scale instead (smaller patches on the neck, head and legs).
// - `pat` (vec4): pattern kind and parameters (stripes, patches, spots), constant per species.
// - `color` / `color2`: base and pattern colours. `color3` + `mark`: a marking colour (hooves, muzzle, mane, belly,
//   eyes…) and its signed field; the edge is drawn where the field crosses zero, one pixel wide.
//
// Individuals differ by a seed that shifts the pattern. The geometry is shared per species, sex and age, so the seed
// travels in the skeleton instead: bone 0 is a "seed bone" that no vertex is weighted to, and its offset from rest is
// read from the bone texture (which three.js uploads per skinned mesh anyway). One material, no per-object uniforms.

import * as THREE from 'three';

export const PAT_NONE = 0;
export const PAT_STRIPES = 1;
export const PAT_PATCHES = 2;
export const PAT_SPOTS = 3;

const NOISE = /* glsl */ `
vec3 cellHash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453123);
}
float cellId(vec3 p) { return fract(sin(dot(p, vec3(7.1, 157.3, 113.9))) * 43758.5453); }
vec3 neighbour(int k) { return vec3(float(k % 3) - 1.0, float((k / 3) % 3) - 1.0, float(k / 9) - 1.0); }
// x = distance to the border between the two nearest cells, y = distance to the nearest point, z = its cell id.
vec3 cellular(vec3 x) {
  vec3 n = floor(x);
  vec3 f = x - n;
  vec3 r1 = vec3(0.0); vec3 r2 = vec3(0.0); vec3 g1 = vec3(0.0);
  float d1 = 8.0; float d2 = 8.0;
  for (int k = 0; k < 27; k++) {
    vec3 g = neighbour(k);
    vec3 r = g + cellHash3(n + g) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; g1 = g; }
    else if (d < d2) { d2 = d; r2 = r; }
  }
  return vec3(dot(0.5 * (r1 + r2), normalize(r2 - r1)), sqrt(d1), cellId(n + g1));
}
float spotField(vec3 x, float radius, float density) {
  vec3 n = floor(x);
  vec3 f = x - n;
  float best = -1.0;
  for (int k = 0; k < 27; k++) {
    vec3 g = neighbour(k);
    if (cellId(n + g) < density) best = max(best, radius - length(g + cellHash3(n + g) - f));
  }
  return best;
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(cellId(i), cellId(i + vec3(1, 0, 0)), f.x), mix(cellId(i + vec3(0, 1, 0)), cellId(i + vec3(1, 1, 0)), f.x), f.y);
  float b = mix(mix(cellId(i + vec3(0, 0, 1)), cellId(i + vec3(1, 0, 1)), f.x), mix(cellId(i + vec3(0, 1, 1)), cellId(i + vec3(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z) * 2.0 - 1.0;
}
`;

const VARYINGS = 'varying vec3 vColor2;\nvarying vec3 vColor3;\nvarying float vMark;\nvarying vec4 vCoat;\nvarying vec4 vPat;\nvarying vec3 vSeed;';

const PAINT = /* glsl */ `
// Colours are stored as sRGB bytes (compact, exact for flat colours); light in linear space.
#define LIN(c) sRGBTransferEOTF(vec4(c, 1.0)).rgb
vec3 coatColor = LIN(vColor.rgb);
vec3 patColor = LIN(vColor2);
vec3 markColor = LIN(vColor3);
vec3 seedOff = vSeed * 17.0;
if (vPat.x > 2.5) {
  // Spots: size, radius (cell units), density.
  float f = spotField(vCoat.xyz / (vPat.y * vCoat.w) + seedOff, vPat.z, vPat.w);
  float e = max(fwidth(f), 1e-5);
  coatColor = mix(coatColor, patColor, smoothstep(-e, e, f));
} else if (vPat.x > 1.5) {
  // Patches with lines between them (giraffe): size, line width (cell units), tint.
  vec3 q = vCoat.xyz / (vPat.y * vCoat.w) + seedOff;
  q += 0.07 * vec3(vnoise(q * 1.7), vnoise(q * 1.7 + 5.2), vnoise(q * 1.7 + 9.4));
  vec3 c = cellular(q);
  float f = vPat.z * 0.5 - c.x;
  float e = max(fwidth(f), 1e-5);
  coatColor = mix(coatColor * (1.0 - c.z * vPat.w), patColor, smoothstep(-e, e, f));
} else if (vPat.x > 0.5) {
  // Stripes across S: stripes per metre, share striped, wobble. Width and position wander with the seed.
  vec3 q = vCoat.xyz * 2.2 + seedOff;
  float s = vCoat.w * vPat.y + vnoise(q) * vPat.w + vSeed.x * 3.0;
  float d = abs(fract(s) - 0.5);
  float half_ = vPat.z * 0.5 * (1.0 + 0.45 * vnoise(q * 0.7 + 3.1));
  float f = half_ - d;
  float e = max(fwidth(f), 1e-5);
  coatColor = mix(coatColor, patColor, smoothstep(-e, e, f));
}
float me = max(fwidth(vMark), 1e-5);
diffuseColor.rgb *= mix(coatColor, markColor, smoothstep(-me, me, vMark));
`;

/**
 * Fading in and out without transparency (PRD §17.1, "no popping"): a 4×4 ordered dither drops more of the model's
 * pixels as its fade goes from 1 to 0, so models never need sorting.
 */
const DITHER = /* glsl */ `
float animalDither(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  float i = q.x + q.y * 4.0;
  // The 4×4 Bayer matrix, row by row.
  float b = i < 1.0 ? 0.0 : i < 2.0 ? 8.0 : i < 3.0 ? 2.0 : i < 4.0 ? 10.0 : i < 5.0 ? 12.0 : i < 6.0 ? 4.0 : i < 7.0 ? 14.0 : i < 8.0 ? 6.0
    : i < 9.0 ? 3.0 : i < 10.0 ? 11.0 : i < 11.0 ? 1.0 : i < 12.0 ? 9.0 : i < 13.0 ? 15.0 : i < 14.0 ? 7.0 : i < 15.0 ? 13.0 : 5.0;
  return (b + 0.5) / 16.0;
}
`;

/**
 * The layer only the shadow camera sees: an animal's coarse shadow mesh lives there (the sun's shadow camera enables
 * it; the view's camera doesn't), PRD §17.1.
 */
export const SHADOW_LAYER = 1;

/** Uniforms every stand-in shares: the clock for the idle bob. */
export const STANDIN_UNIFORMS = { uBobTime: { value: 0 } };

/**
 * The shared animal material (vertex colours, procedural coat, skinning). Each skinned model sets its own fade
 * (`setAnimalFade`). With `standin: true` it is the stand-ins' instanced version (PRD §17.1): no skinning, a gentle
 * idle bob from the shared clock, and the fade and the coat's seed per instance (`aFade`, `aSeed`).
 */
export function createAnimalMaterial({ flat = false, standin = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, flatShading: flat });
  const fade = { value: 1 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms ??= {};
    shader.uniforms.uFade = fade;
    if (standin) Object.assign(shader.uniforms, STANDIN_UNIFORMS);
    const head = standin ? 'attribute float aFade;\nattribute vec3 aSeed;\nvarying float vFade;\nuniform float uBobTime;\n' : 'varying float vFade;\nuniform float uFade;\n';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 color2;\nattribute vec3 color3;\nattribute float mark;\nattribute float stripe;\nattribute vec4 pat;\n${VARYINGS}\n${head}`)
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
vColor2 = color2; vColor3 = color3; vMark = mark; vCoat = vec4(position, stripe); vPat = pat;
#ifdef USE_SKINNING
vSeed = (bindMatrixInverse * getBoneMatrix(0.0) * bindMatrix)[3].xyz;
#else
vSeed = vec3(0.0);
#endif
${standin ? 'vSeed = aSeed; vFade = aFade;' : 'vFade = uFade;'}`,
      );
    if (standin) {
      // The idle bob: a slow rise and fall, out of step from one animal to the next.
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#ifdef USE_INSTANCING
float bobPhase = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61;
transformed.y += (0.5 + 0.5 * sin(uBobTime * 1.6 + bobPhase)) * 0.035 * max(position.y, 0.0);
#endif`,
      );
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${VARYINGS}\nvarying float vFade;\n${NOISE}\n${DITHER}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vFade < 0.999 && animalDither(gl_FragCoord.xy) >= vFade) discard;')
      .replace('#include <color_fragment>', PAINT);
  };
  m.customProgramCacheKey = () => (standin ? 'animal-standin' : 'animal');
  m.userData.fade = fade;
  return m;
}

/**
 * Sets one skinned model's fade (0–1) on the shared material: the value is uploaded just before that model is drawn.
 * @param {THREE.Mesh} mesh
 */
export function setAnimalFade(mesh, value) {
  mesh.userData.fade = value;
  if (mesh.userData.fadeHooked) return;
  mesh.userData.fadeHooked = true;
  mesh.onBeforeRender = (renderer, scene, camera, geometry, material) => {
    const u = material.userData.fade;
    if (!u) return;
    const v = mesh.userData.fade ?? 1;
    if (u.value !== v) {
      u.value = v;
      material.uniformsNeedUpdate = true;
    }
  };
}
