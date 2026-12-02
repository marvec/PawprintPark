// Visitor emotion icons (PRD §10.1): a speech bubble over a visitor's head saying how they feel. Each emotion differs
// in its glyph as well as its colour, so it reads without colour (PRD §19), like the warning icons in src/ui/icons.js.
// All the icons a crowd shows are one instanced mesh of camera-facing quads over one painted atlas.
//
// `createEmotionIcons` is pure scene building; `paintEmotionAtlas` paints the atlas on a canvas (browser only).

import * as THREE from 'three';

/** The emotions, in atlas order. */
export const EMOTIONS = /** @type {const} */ (['happy', 'wowed', 'hungry', 'thirsty', 'toilet', 'tired', 'bored', 'disgusted']);

/** Bubble colours: warm for good feelings, cool and grey for needs and bad ones. */
export const EMOTION_COLORS = {
  happy: '#ffd45e',
  wowed: '#ff9cc8',
  hungry: '#ffb36b',
  thirsty: '#8fd2f5',
  toilet: '#c8b4f2',
  tired: '#aab8d8',
  bored: '#d2cec6',
  disgusted: '#a8d68a',
};

const FACE = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z';
/** Glyphs on a 24-unit grid, drawn with round strokes (and `fill` parts filled). */
const GLYPHS = {
  happy: { stroke: [FACE, 'M8 14c1.2 1.8 2.5 2.5 4 2.5s2.8-.7 4-2.5'], fill: ['M9 10.2a1.1 1.1 0 1 0 0-.01z', 'M15 10.2a1.1 1.1 0 1 0 0-.01z'] },
  wowed: { stroke: [FACE], fill: ['M12 18.2a2 2.4 0 1 0 0-4.8 2 2.4 0 1 0 0 4.8z', 'M8.8 7.4l.8 1.8 1.8.4-1.4 1.2.4 1.8-1.6-1-1.6 1 .4-1.8-1.4-1.2 1.8-.4z', 'M15.2 7.4l.8 1.8 1.8.4-1.4 1.2.4 1.8-1.6-1-1.6 1 .4-1.8-1.4-1.2 1.8-.4z'] },
  hungry: { stroke: ['M4 12h16a8 8 0 0 1-16 0z', 'M8 4.5c0 2 1.5 2 1.5 4M12 4c0 2 1.5 2 1.5 4M16 4.5c0 2 1.5 2 1.5 4'] },
  thirsty: { stroke: ['M12 3.5s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z', 'M9.5 15a2.5 2.5 0 0 0 2.5 2.5'] },
  toilet: { text: 'WC' },
  tired: { stroke: ['M15 15.5A6.5 6.5 0 0 1 7 7.5a6.5 6.5 0 1 0 8 8z'], text: 'z', textAt: [17.5, 8.5], textSize: 8 },
  bored: { stroke: [FACE, 'M8.5 15.5h7', 'M7.5 9.5h3M13.5 9.5h3'] },
  disgusted: { stroke: [FACE, 'M7.5 16c1-1 2-1 3 0s2 1 3 0 2-1 3 0', 'M7.5 8.5l2.5 1.5M16.5 8.5l-2.5 1.5'] },
};

const CELL = 128;

/**
 * Paints the atlas: one bubble per emotion, side by side. Browser only.
 * @returns {THREE.CanvasTexture}
 */
export function paintEmotionAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = CELL * EMOTIONS.length;
  canvas.height = CELL;
  const g = canvas.getContext('2d');
  EMOTIONS.forEach((id, i) => {
    const x0 = i * CELL;
    g.save();
    g.translate(x0, 0);
    // The bubble: a round body with a tail pointing down at the head, a dark outline for contrast on any ground.
    g.beginPath();
    g.arc(64, 54, 46, 0.62 * Math.PI, 0.38 * Math.PI);
    g.lineTo(64, 120);
    g.closePath();
    g.fillStyle = EMOTION_COLORS[id];
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#3b2f25';
    g.stroke();
    // The glyph.
    const glyph = GLYPHS[id];
    g.translate(64 - 36, 54 - 36);
    g.scale(3, 3);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 2;
    g.strokeStyle = '#3b2f25';
    g.fillStyle = '#3b2f25';
    for (const d of glyph.stroke ?? []) g.stroke(new Path2D(d));
    for (const d of glyph.fill ?? []) g.fill(new Path2D(d));
    if (glyph.text) {
      const size = glyph.textSize ?? 11;
      g.font = `800 ${size}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const [tx, ty] = glyph.textAt ?? [12, 12.5];
      g.fillText(glyph.text, tx, ty);
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const VERTEX = /* glsl */ `
attribute float aIcon;
uniform float uTime;
uniform float uSize;
varying vec2 vUv;
void main() {
  vec4 centre = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  // The icon's own size (it pops up and fades by scaling), carried in the instance matrix's scale.
  float pop = length(instanceMatrix[0].xyz);
  // A gentle bob, each icon on its own beat.
  centre.y += sin(uTime * 2.4 + aIcon * 1.7 + instanceMatrix[3].x) * 0.05;
  // Bigger further away, so a bubble stays readable over a crowd.
  centre.xy += position.xy * uSize * pop * clamp(-centre.z / 22.0, 1.0, 3.2);
  gl_Position = projectionMatrix * centre;
  vUv = vec2((uv.x + aIcon) / ${EMOTIONS.length.toFixed(1)}, uv.y);
}
`;
const FRAGMENT = /* glsl */ `
uniform sampler2D uAtlas;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uAtlas, vUv);
  if (c.a < 0.4) discard;
  gl_FragColor = c;
  #include <colorspace_fragment>
}
`;

/**
 * Emotion icons for up to `capacity` people: `show(i, x, y, z, emotion, size)` puts one over a point (metres; y is the
 * top of the head; `size` 0–1 scales it, for popping up), `hide(i)` removes it. Call `update()` after changes.
 * @param {{ capacity: number, atlas: THREE.Texture | null, size?: number }} opts
 */
export function createEmotionIcons({ capacity, atlas, size = 0.62 }) {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  const icon = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
  geo.setAttribute('aIcon', icon);
  const material = new THREE.ShaderMaterial({
    uniforms: { uAtlas: { value: atlas }, uTime: { value: 0 }, uSize: { value: size } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  const mesh = new THREE.InstancedMesh(geo, material, capacity);
  mesh.name = 'emotions';
  mesh.count = 0;
  mesh.frustumCulled = false;
  /** @type {({ x: number, y: number, z: number, emotion: string, size: number } | null)[]} */
  const shown = [];
  const _m = new THREE.Matrix4();
  const _s = new THREE.Vector3();
  return {
    mesh,
    uniforms: material.uniforms,
    show(i, x, y, z, emotion, size = 1) {
      shown[i] = { x, y: y + 0.12, z, emotion, size: Math.max(0.001, size) };
    },
    /** Whether person `i` shows an icon. */
    shows: (i) => !!shown[i],
    hide(i) {
      shown[i] = null;
    },
    update() {
      let n = 0;
      for (const s of shown) {
        if (!s) continue;
        mesh.setMatrixAt(n, _m.makeScale(s.size, s.size, s.size).setPosition(s.x, s.y, s.z));
        icon.setX(n, EMOTIONS.indexOf(/** @type {any} */ (s.emotion)));
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      icon.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mesh.dispose();
      material.dispose();
    },
  };
}
