// The ground of the world: terrain chunks from the map's corner heights, the water surface, the land beyond the map,
// the automatic paths, and the trees and rocks. The terrain shader draws the grid, plot borders and locked land.
// Pure scene building: plain Object3D trees, no WebGL.

import * as THREE from 'three';
import { MAX_BUILD_SLOPE, WATER_LEVEL, cornerHeight, heightAt as tileHeightAt, tileSlope } from '../../core/map.js';
import { footprintRect } from '../../core/paths.js';
import { createRng } from '../../core/rng.js';
import { PLOT_SIZE, PLOTS_ACROSS } from '../../data/world.js';
import { PALETTE } from '../../data/palette.js';
import { TILE, createKit, mixHex, shadeHex, withWeather } from './kit.js';

/** Terrain chunks are this many tiles across, so the camera's frustum culls what it can't see. */
const CHUNK = 48;

/** Height of the map surface in metres at a point in metres. */
export function groundY(map, x, z) {
  return tileHeightAt(map, x / TILE, z / TILE) * TILE;
}

/**
 * How far above the terrain the drawn surfaces lie (metres): paths, and an enclosure's ground. They're lifted so the
 * layers don't flicker from far away, so anything standing on them stands this much higher.
 */
export const SURFACE_LIFT = { path: 0.05, floor: 0.1 };

/**
 * The height feet stand at, tile by tile: the terrain, plus the lift of a path or an enclosure's ground.
 * `set(placements, path)` after the paths or enclosures change (houses keep their own floors and their animals'
 * spots); `y(x, z)` in metres.
 * @param {import('../../core/map.js').GameMap} map
 * @param {(p: object) => boolean} hasFloor which placements draw the lifted enclosure ground
 */
export function createSurface(map, hasFloor) {
  const n = map.size;
  const lift = new Float32Array(n * n);
  return {
    set(placements, path) {
      lift.fill(0);
      if (path) for (let i = 0; i < lift.length; i++) if (path[i]) lift[i] = SURFACE_LIFT.path;
      for (const p of placements) {
        if (!hasFloor(p)) continue;
        const r = footprintRect(p);
        for (let z = Math.max(0, r.z0); z < Math.min(n, r.z1); z++) for (let x = Math.max(0, r.x0); x < Math.min(n, r.x1); x++) lift[z * n + x] = SURFACE_LIFT.floor;
      }
    },
    y(x, z) {
      const tx = Math.floor(x / TILE);
      const tz = Math.floor(z / TILE);
      const l = tx >= 0 && tz >= 0 && tx < n && tz < n ? lift[tz * n + tx] : 0;
      return groundY(map, x, z) + l;
    },
  };
}

/** Cheap, smooth colour noise in [0, 1] for terrain shading (not gameplay, so no seeded generator needed). */
function shadeNoise(x, z) {
  return (Math.sin(x * 0.21) * Math.cos(z * 0.17) + Math.sin((x + z) * 0.083) + Math.sin(x * 0.047 - z * 0.061)) / 6 + 0.5;
}

/** Corner colour: grass, sandy banks, wet river bed, and earthy steep slopes. */
function cornerColor(map, x, z) {
  const h = cornerHeight(map, x, z);
  const n = shadeNoise(x, z);
  let c = mixHex(PALETTE.grassDark, PALETTE.grassLight, n * 0.8);
  if (h > 2) c = mixHex(c, PALETTE.grassHigh, Math.min(1, (h - 2) / 4));
  const tx = Math.min(map.size - 1, x);
  const tz = Math.min(map.size - 1, z);
  const slope = tileSlope(map, tx, tz);
  if (slope > MAX_BUILD_SLOPE * 0.8) c = mixHex(c, PALETTE.earth, Math.min(1, (slope - MAX_BUILD_SLOPE * 0.8) * 1.6));
  if (h < 0) c = mixHex(c, PALETTE.sand, Math.min(1, -h / 0.12));
  if (h < WATER_LEVEL) c = mixHex(PALETTE.sand, PALETTE.riverBed, Math.min(1, (WATER_LEVEL - h) / 0.5));
  return c;
}

/** Terrain fragment code: locked plots muted, then grid lines and plot borders. */
const TERRAIN_FRAGMENT_HEAD = /* glsl */ `
uniform sampler2D uPlotMask;
uniform float uGrid;
uniform float uPlotLines;
uniform float uTile;
uniform float uPlotMetres;
uniform float uPlotsAcross;
`;
const TERRAIN_FRAGMENT_BODY = /* glsl */ `
{
  vec2 plot = vWPos.xz / uPlotMetres;
  float unlocked = texture2D(uPlotMask, (floor(plot) + 0.5) / uPlotsAcross).r;
  if (plot.x < 0.0 || plot.y < 0.0 || plot.x >= uPlotsAcross || plot.y >= uPlotsAcross) unlocked = 0.0;
  float grey = dot(diffuseColor.rgb, vec3(0.35, 0.45, 0.2));
  vec3 muted = mix(diffuseColor.rgb, vec3(grey) * vec3(1.0, 0.97, 0.9), 0.55) * 0.86;
  diffuseColor.rgb = mix(diffuseColor.rgb, muted, 1.0 - unlocked);
  vec2 t = vWPos.xz / uTile;
  vec2 g = abs(fract(t - 0.5) - 0.5) / fwidth(t);
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.99, 0.92), line * 0.22 * uGrid * unlocked);
  vec2 p = abs(fract(plot - 0.5) - 0.5) / fwidth(plot);
  float border = 1.0 - min(min(p.x, p.y) / 1.6, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.93, 0.74), border * mix(0.22, 0.6, unlocked) * uPlotLines);
}
`;

/** A 10×10 texture of unlocked plots (red = 255 when unlocked). */
function plotTexture(plots) {
  const data = new Uint8Array(PLOTS_ACROSS * PLOTS_ACROSS * 4);
  for (const i of plots) data.set([255, 255, 255, 255], i * 4);
  const tex = new THREE.DataTexture(data, PLOTS_ACROSS, PLOTS_ACROSS);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * The terrain: chunked meshes over the whole map, plus the water surface and the land around the map.
 * @param {import('../../core/map.js').GameMap} map
 * @param {{ plots: number[] }} opts
 */
export function buildTerrain(map, { plots }) {
  const group = new THREE.Group();
  group.name = 'terrain';
  const uniforms = {
    uPlotMask: { value: plotTexture(plots) },
    uGrid: { value: 0 },
    uPlotLines: { value: 0 },
    uTile: { value: TILE },
    uPlotMetres: { value: PLOT_SIZE * TILE },
    uPlotsAcross: { value: PLOTS_ACROSS },
  };
  const material = withWeather(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), {
    uniforms,
    fragmentHead: TERRAIN_FRAGMENT_HEAD,
    fragmentBody: TERRAIN_FRAGMENT_BODY,
    key: 'terrain',
  });

  const n = map.size;
  const H = (x, z) => cornerHeight(map, Math.max(0, Math.min(n, x)), Math.max(0, Math.min(n, z))) * TILE;
  const color = new THREE.Color();
  for (let cz = 0; cz < n; cz += CHUNK) {
    for (let cx = 0; cx < n; cx += CHUNK) {
      const w = Math.min(CHUNK, n - cx);
      const d = Math.min(CHUNK, n - cz);
      const verts = (w + 1) * (d + 1);
      const pos = new Float32Array(verts * 3);
      const nor = new Float32Array(verts * 3);
      const col = new Float32Array(verts * 3);
      let v = 0;
      for (let z = cz; z <= cz + d; z++) {
        for (let x = cx; x <= cx + w; x++, v++) {
          pos.set([x * TILE, H(x, z), z * TILE], v * 3);
          // Normals from the whole map's heights, so chunk seams don't show.
          const nx = -(H(x + 1, z) - H(x - 1, z)) / (2 * TILE);
          const nz = -(H(x, z + 1) - H(x, z - 1)) / (2 * TILE);
          const len = Math.hypot(nx, 1, nz);
          nor.set([nx / len, 1 / len, nz / len], v * 3);
          color.setHex(cornerColor(map, x, z));
          col.set([color.r, color.g, color.b], v * 3);
        }
      }
      const index = [];
      for (let z = 0; z < d; z++) {
        for (let x = 0; x < w; x++) {
          const a = z * (w + 1) + x;
          const b = a + 1;
          const c = a + (w + 1);
          const e = c + 1;
          index.push(a, c, b, b, c, e);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setIndex(index);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material);
      mesh.name = 'terrain-chunk';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  // Where the map's edge stands above the land outside, a grassy slope runs down to it; where it dips below (a river
  // leaving the map), a wall goes down to the bed. Upright walls on raised edges showed from the overview as a
  // speckled dark seam (seen almost edge-on).
  const edge = createKit();
  const metres = n * TILE;
  const outerColor = mixHex(PALETTE.grassDark, PALETTE.grassLight, 0.4);
  const APRON = 40;
  const wall = (x0, z0, x1, z1, h0, h1, ox, oz) => {
    if (Math.abs(h0) < 0.05 && Math.abs(h1) < 0.05) return;
    const g = new THREE.BufferGeometry();
    if (Math.max(h0, h1) > 0) {
      // The slope ends just under the land outside, so the two meet in a clean line instead of flickering.
      const lo = -0.3;
      const [a0, a1] = [Math.max(h0, 0), Math.max(h1, 0)];
      const [fx0, fz0, fx1, fz1] = [x0 + ox * APRON, z0 + oz * APRON, x1 + ox * APRON, z1 + oz * APRON];
      // Both windings, so it shows whichever way the edge runs.
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        x0, a0, z0, x1, a1, z1, fx0, lo, fz0, x1, a1, z1, fx1, lo, fz1, fx0, lo, fz0,
        x0, a0, z0, fx0, lo, fz0, x1, a1, z1, x1, a1, z1, fx0, lo, fz0, fx1, lo, fz1,
      ], 3));
      // Lit as flat ground, so the slope's facets don't show as stripes.
      g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: 12 }, () => [0, 1, 0]).flat(), 3));
      edge.add(g, outerColor, undefined, { smooth: true });
      return;
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      x0, h0, z0, x1, h1, z1, x0, -4, z0, x1, h1, z1, x1, -4, z1, x0, -4, z0,
      x0, h0, z0, x0, -4, z0, x1, h1, z1, x1, h1, z1, x0, -4, z0, x1, -4, z1,
    ], 3));
    edge.add(g, PALETTE.earth);
  };
  for (let i = 0; i < n; i++) {
    wall(i * TILE, 0, (i + 1) * TILE, 0, H(i, 0), H(i + 1, 0), 0, -1);
    wall((i + 1) * TILE, metres, i * TILE, metres, H(i + 1, n), H(i, n), 0, 1);
    wall(0, (i + 1) * TILE, 0, i * TILE, H(0, i + 1), H(0, i), -1, 0);
    wall(metres, i * TILE, metres, (i + 1) * TILE, H(n, i), H(n, i + 1), 1, 0);
  }
  // The edge takes no shadows: seen edge-on from far away, shadow acne turns it into a jagged dark line.
  const edgeMesh = edge.mesh(material, { name: 'map-edge', shadows: false, receive: false });
  if (edgeMesh) group.add(edgeMesh);
  const far = 3000;
  const outer = createKit();
  for (const [x, z, w, d] of [
    [-far, -far, 2 * far + metres, far],
    [-far, metres, 2 * far + metres, far],
    [-far, 0, far, metres],
    [metres, 0, far, metres],
  ]) {
    outer.add(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), outerColor, { x: x + w / 2, y: -0.02, z: z + d / 2 });
  }
  const outerMesh = outer.mesh(material, { name: 'outer-land', shadows: false });
  group.add(outerMesh);

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(metres, metres).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: PALETTE.water, roughness: 0.1, metalness: 0.05, transparent: true, opacity: 0.85 }),
  );
  water.name = 'water';
  water.position.set(metres / 2, WATER_LEVEL * TILE, metres / 2);
  water.receiveShadow = true;
  group.add(water);

  return {
    group,
    uniforms,
    material,
    water,
    /** Updates which plots are unlocked (muted land follows). */
    setPlots(list) {
      uniforms.uPlotMask.value.dispose();
      uniforms.uPlotMask.value = plotTexture(list);
    },
    dispose() {
      group.traverse((o) => o.isMesh && o.geometry.dispose());
      material.dispose();
      water.material.dispose();
      uniforms.uPlotMask.value.dispose();
    },
  };
}

/**
 * The automatic paths: a sandy surface on every path tile, with a low kerb where the path ends.
 * @param {import('../../core/map.js').GameMap} map
 * @param {Uint8Array} path tiles from buildPathNetwork
 */
export function buildPaths(map, path, material) {
  const kit = createKit();
  const n = map.size;
  const lift = SURFACE_LIFT.path;
  const isPath = (x, z) => x >= 0 && z >= 0 && x < n && z < n && path[z * n + x] === 1;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      if (!isPath(x, z)) continue;
      const y = (cx, cz) => cornerHeight(map, cx, cz) * TILE + lift;
      const x0 = x * TILE;
      const z0 = z * TILE;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        x0, y(x, z), z0, x0, y(x, z + 1), z0 + TILE, x0 + TILE, y(x + 1, z), z0,
        x0 + TILE, y(x + 1, z), z0, x0, y(x, z + 1), z0 + TILE, x0 + TILE, y(x + 1, z + 1), z0 + TILE,
      ], 3));
      const tint = ((x * 7 + z * 13) % 5) / 40;
      kit.add(g, mixHex(PALETTE.path, PALETTE.pathDark, tint));
      // Kerbs on sides that don't continue as path.
      const kerb = (cx0, cz0, cx1, cz1) => {
        const ax = cx0 * TILE;
        const az = cz0 * TILE;
        const bx = cx1 * TILE;
        const bz = cz1 * TILE;
        const len = Math.hypot(bx - ax, bz - az);
        const ym = (y(cx0, cz0) + y(cx1, cz1)) / 2;
        const ang = Math.atan2(bz - az, bx - ax);
        kit.add(new THREE.BoxGeometry(len + 0.12, 0.16, 0.16), PALETTE.kerb, { x: (ax + bx) / 2, y: ym + 0.03, z: (az + bz) / 2, ry: -ang });
      };
      if (!isPath(x, z - 1)) kerb(x, z, x + 1, z);
      if (!isPath(x, z + 1)) kerb(x, z + 1, x + 1, z + 1);
      if (!isPath(x - 1, z)) kerb(x, z, x, z + 1);
      if (!isPath(x + 1, z)) kerb(x + 1, z, x + 1, z + 1);
    }
  }
  return kit.mesh(material, { name: 'paths', shadows: false });
}

/** A white-coloured geometry for instancing (instance colours tint it). */
function white(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  const c = new Float32Array(g.getAttribute('position').count * 3).fill(1);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/**
 * Trees and rocks from the map, as instanced meshes split into the terrain's chunks (CHUNK tiles across), so the
 * camera's frustum culls the ones it can't see (PRD §17.1; the M2 Problem "Trees are never culled"). Anything on a
 * blocked tile (a footprint or a path) is left out: building clears the land. `foliage` draws the crowns (the swaying
 * material on High); the trunks and rocks use `material`.
 * @param {import('../../core/map.js').GameMap} map
 * @param {{ material: THREE.Material, foliage?: THREE.Material, blocked: (tx: number, tz: number) => boolean, detail?: number }} opts
 */
export function buildScatter(map, { material, foliage = material, blocked, detail = 1 }) {
  const group = new THREE.Group();
  group.name = 'scatter';
  const leafy = [];
  const pines = [];
  for (const t of map.trees) {
    const tx = Math.floor(t.x);
    const tz = Math.floor(t.z);
    if (blocked(tx, tz) || blocked(tx + 1, tz) || blocked(tx - 1, tz) || blocked(tx, tz + 1) || blocked(tx, tz - 1)) continue;
    const h = tileHeightAt(map, t.x, t.z);
    (h > 2.2 || t.seed % 10 < 3 ? pines : leafy).push(t);
  }
  const rockList = map.rocks.filter((r) => !blocked(Math.floor(r.x), Math.floor(r.z)));
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  const up = (t) => groundY(map, t.x * TILE, t.z * TILE) - 0.15;

  // The shapes, shared by every chunk.
  const trunkGeo = white(new THREE.CylinderGeometry(0.2, 0.32, 2.6, 6).translate(0, 1.3, 0));
  // Rounder crowns on High only.
  const blobGeo = white(new THREE.IcosahedronGeometry(1, detail >= 0.95 ? 1 : 0));
  const coneGeo = white(new THREE.ConeGeometry(1, 1, 7));
  const rockGeo = white(new THREE.DodecahedronGeometry(1, 0));

  // Trees and rocks by chunk.
  const chunkOf = (t) => `${Math.floor(t.x / CHUNK)}:${Math.floor(t.z / CHUNK)}`;
  const chunks = new Map();
  const bucket = (t) => {
    const k = chunkOf(t);
    let b = chunks.get(k);
    if (!b) chunks.set(k, (b = { leafy: [], pines: [], rocks: [] }));
    return b;
  };
  for (const t of leafy) bucket(t).leafy.push(t);
  for (const t of pines) bucket(t).pines.push(t);
  for (const r of rockList) bucket(r).rocks.push(r);

  const finish = (mesh, name, key) => {
    mesh.name = `${name}:${key}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  for (const [key, b] of chunks) {
    const trees = b.leafy.length + b.pines.length;
    if (trees) {
      // Leafy trees: a trunk and three crown blobs each; pines a trunk and three cones.
      const trunks = new THREE.InstancedMesh(trunkGeo, material, trees);
      let ti = 0;
      if (b.leafy.length) {
        const blobs = new THREE.InstancedMesh(blobGeo, foliage, b.leafy.length * 3);
        let bi = 0;
        for (const t of b.leafy) {
          const rng = createRng(t.seed);
          const sc = t.scale * 1.15;
          const x = t.x * TILE;
          const z = t.z * TILE;
          const y = up(t);
          m.makeScale(sc, sc, sc).setPosition(x, y, z);
          trunks.setMatrixAt(ti, m);
          trunks.setColorAt(ti++, c.setHex(PALETTE.trunk));
          const base = rng.pick(PALETTE.leaves);
          for (let i = 0; i < 3; i++) {
            const r = rng.range(1.25, 1.7) * sc;
            m.makeRotationY(rng.range(0, 6.28));
            m.scale(new THREE.Vector3(r, r * 0.92, r));
            m.setPosition(x + rng.range(-0.7, 0.7) * sc, y + (2.9 + i * 0.75) * sc, z + rng.range(-0.7, 0.7) * sc);
            blobs.setMatrixAt(bi, m);
            blobs.setColorAt(bi++, c.setHex(i === 2 ? mixHex(base, 0xffffff, 0.12) : base));
          }
        }
        finish(blobs, 'crowns', key);
      }
      if (b.pines.length) {
        const cones = new THREE.InstancedMesh(coneGeo, foliage, b.pines.length * 3);
        let ci = 0;
        for (const t of b.pines) {
          const rng = createRng(t.seed);
          const sc = t.scale * 1.1;
          const x = t.x * TILE;
          const z = t.z * TILE;
          const y = up(t);
          m.makeScale(sc * 0.8, sc * 0.7, sc * 0.8).setPosition(x, y, z);
          trunks.setMatrixAt(ti, m);
          trunks.setColorAt(ti++, c.setHex(PALETTE.trunk));
          const tint = rng.pick(PALETTE.pines);
          for (let i = 0; i < 3; i++) {
            const r = (1.9 - i * 0.5) * sc;
            const hgt = (2.4 - i * 0.35) * sc;
            m.makeRotationY(rng.range(0, 6.28));
            m.scale(new THREE.Vector3(r, hgt, r));
            m.setPosition(x, y + (2.2 + i * 1.25) * sc, z);
            cones.setMatrixAt(ci, m);
            cones.setColorAt(ci++, c.setHex(mixHex(tint, 0xffffff, i * 0.06)));
          }
        }
        finish(cones, 'pines', key);
      }
      finish(trunks, 'trunks', key);
    }
    if (b.rocks.length) {
      // Rocks: squashed, turned dodecahedrons.
      const rocks = new THREE.InstancedMesh(rockGeo, material, b.rocks.length);
      b.rocks.forEach((r, i) => {
        const rng = createRng(r.seed);
        const sc = r.scale * 0.9;
        m.makeRotationFromEuler(new THREE.Euler(rng.range(0, 3), rng.range(0, 6), rng.range(0, 3)));
        m.scale(new THREE.Vector3(sc * rng.range(1, 1.5), sc * rng.range(0.55, 0.8), sc));
        m.setPosition(r.x * TILE, groundY(map, r.x * TILE, r.z * TILE) + sc * 0.2, r.z * TILE);
        rocks.setMatrixAt(i, m);
        rocks.setColorAt(i, c.setHex(mixHex(PALETTE.rock, PALETTE.rockDark, rng.next() * 0.6)));
      });
      finish(rocks, 'rocks', key);
    }
  }

  return {
    group,
    counts: { leafy: leafy.length, pines: pines.length, rocks: rockList.length, chunks: chunks.size },
    dispose() {
      // The shapes are shared by the chunks: each freed once.
      for (const g of [trunkGeo, blobGeo, coneGeo, rockGeo]) g.dispose();
      group.traverse((o) => o.isMesh && o.dispose?.());
    },
  };
}
