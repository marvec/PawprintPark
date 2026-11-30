// The zoo's pieces in the game (milestone 8): every facility, decoration and landmark placed in the world state, and
// the entrance's trophy shelf and conservation wall, each built with `buildPiece` (the approved M7/M7b visuals) at the
// tier's detail. The world scene only takes their footprints; this layer draws them on the ground, facing their door.
//
// Statues are thinned by a WebAssembly simplifier that loads asynchronously (`statuesReady`): until it has loaded,
// pieces are built without them, and they're rebuilt once it has, so building stays synchronous.

import * as THREE from 'three';
import { footprintRect } from '../../core/paths.js';
import { FOOTPRINTS } from '../../data/world.js';
import { buildPiece, createPieceMaterials } from './landmarks.js';
import { groundY } from './index.js';
import { placementFrame } from './kit.js';
import { statuesReady } from './statues.js';

/** The footprint groups this layer draws (the world scene draws the gate and the storehouse). */
const GROUPS = new Set(['facility', 'decoration', 'seasonal', 'landmark']);
/** The shelf holds 12 trophies; past that it shows the newest. */
export const SHELF_SIZE = 12;

/** Whether a placement is a piece this layer draws. */
export const isDrawnPiece = (p) => (GROUPS.has(FOOTPRINTS[p.kind]?.group) && p.kind !== 'storehouse') || p.kind === 'trophy-shelf' || p.kind === 'conservation-wall';

/** The buildPiece kind for a placement. */
const pieceKind = (p) => (p.kind === 'trophy-shelf' ? 'shelf' : p.kind === 'conservation-wall' ? 'wall' : FOOTPRINTS[p.kind].group);

/** The awards on the shelf, oldest first: the 12 newest of those won (PRD §12.4). */
export const shelfAwards = (state) => (state.progress?.awards ?? []).slice(-SHELF_SIZE).map((a) => ({ award: a.id, grade: a.grade }));

/** The projects on the wall: one pin and one plaque per project funded at least once. */
export const wallProjects = (state) => Object.entries(state.progress?.projects ?? {}).filter(([, n]) => n > 0).map(([id]) => id);

/** A piece's frame: where it stands (metres) and which way it faces, like the world scene places the gate. */
export function pieceFrame(map, p) {
  const f = placementFrame(footprintRect(p), p.rot);
  const y = Math.max(groundY(map, ...f.toWorld(-f.W / 2, -f.D / 2)), groundY(map, ...f.toWorld(f.W / 2, f.D / 2)), groundY(map, f.cx, f.cz));
  return { x: f.cx, y, z: f.cz, yaw: f.theta, w: f.W, d: f.D };
}

/**
 * @param {{ map: import('../../core/map.js').GameMap, materials: ReturnType<typeof import('./kit.js').createWorldMaterials>,
 *   detail: number, wall?: (projects: string[]) => THREE.Texture | null }} opts `wall` paints the conservation wall's
 *   face (a canvas; tests pass nothing)
 */
export function createZooPieces({ map, materials, detail, wall = () => null, wallKey = () => '' }) {
  const group = new THREE.Group();
  group.name = 'pieces';
  const pieceMaterials = createPieceMaterials(materials);
  const finishes = new Set(Object.values(pieceMaterials.finish));
  let statues = false;
  let statuesChanged = false;
  let disposed = false;
  statuesReady.then(() => {
    if (disposed) return;
    statues = true;
    statuesChanged = true;
  });
  /** Built pieces by placement id: the group and what it was built from. */
  const built = new Map();
  let wallTexture = null;

  /**
   * Frees a piece's own geometry. Statues share cached geometry and their finish (or the shared coat), so they stay;
   * the wall's face has its own material.
   */
  function free(g) {
    g.traverse((o) => {
      if (!o.isMesh || o.userData.statue) return;
      o.geometry.dispose();
      if (o.name === 'wall-face') o.material.dispose();
    });
  }

  /** What a piece is built from: when it changes, the piece is rebuilt. */
  function keyOf(state, p) {
    const base = `${p.kind}:${p.x}:${p.z}:${p.rot}:${statues}`;
    if (p.kind === 'trophy-shelf') return `${base}:${shelfAwards(state).map((a) => `${a.award}${a.grade}`).join(',')}`;
    if (p.kind === 'conservation-wall') return `${base}:${wallProjects(state).join(',')}:${wallKey()}`;
    return base;
  }

  function build(state, p) {
    const kind = pieceKind(p);
    const ctx = { materials: pieceMaterials, detail, statues, seed: p.id * 31 + p.x };
    if (kind === 'shelf') ctx.awards = shelfAwards(state);
    if (kind === 'wall') {
      ctx.projects = wallProjects(state);
      wallTexture?.dispose();
      wallTexture = wall(ctx.projects);
      ctx.wallTexture = wallTexture;
    }
    const g = buildPiece(kind, kind === 'shelf' || kind === 'wall' ? kind : p.kind, ctx);
    const f = pieceFrame(map, p);
    g.position.set(f.x, f.y, f.z);
    g.rotation.y = f.yaw;
    g.userData.placement = p.id;
    return g;
  }

  return {
    group,
    materials: pieceMaterials,
    /** Builds pieces that are new or changed and drops those gone. Cheap when nothing changed. */
    sync(state) {
      const live = new Set();
      for (const p of state.placements) {
        if (!isDrawnPiece(p)) continue;
        live.add(p.id);
        const key = keyOf(state, p);
        const cur = built.get(p.id);
        if (cur && cur.key === key) continue;
        if (cur) {
          group.remove(cur.group);
          free(cur.group);
        }
        const g = build(state, p);
        group.add(g);
        built.set(p.id, { key, group: g });
      }
      for (const [id, cur] of [...built]) {
        if (live.has(id)) continue;
        group.remove(cur.group);
        free(cur.group);
        built.delete(id);
      }
      statuesChanged = false;
    },
    /** Whether the statues just became available (the caller syncs again). */
    get stale() {
      return statuesChanged;
    },
    /** A piece's group by placement id. */
    pieceOf: (id) => built.get(id)?.group ?? null,
    get count() {
      return built.size;
    },
    /** A piece built on its own, for build mode's ghost (no statues; the caller frees it with `free`). */
    preview(kind) {
      return buildPiece(FOOTPRINTS[kind].group, kind, { materials: pieceMaterials, detail, statues: false });
    },
    free,
    dispose() {
      disposed = true;
      for (const cur of built.values()) free(cur.group);
      built.clear();
      wallTexture?.dispose();
      wallTexture = null;
      // The world's materials belong to the view; only the pieces' own go here.
      for (const m of [pieceMaterials.metal, pieceMaterials.glow, pieceMaterials.beam, ...finishes]) m.dispose();
    },
  };
}
