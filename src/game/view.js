// The game's 3D view of a session: the world scene (approved in milestone 2) built from the world state, the
// atmosphere following the clock, the keeper, the animals, and build mode's overlays (the ghost, the selection, the
// land for sale). Rebuilds what changed when the session's world changes, and frees the GPU memory of what it drops.

import * as THREE from 'three';
import { footprintRect } from '../core/paths.js';
import { plotCoords } from '../core/plots.js';
import { hourOf } from '../core/time.js';
import { PLOT_SIZE } from '../data/world.js';
import { QUALITY } from '../data/quality.js';
import { animate, buildAnimal, createAnimalMaterial } from '../scene/animals/index.js';
import { createAtmosphere } from '../scene/world/atmosphere.js';
import { buildWorldScene, groundY, TILE } from '../scene/world/index.js';
import { createWorldMaterials } from '../scene/world/kit.js';
import { animateKeeper, buildKeeper } from '../scene/world/people.js';
import { paintSignTexture } from '../scene/world/sign.js';
import { buildTerrain } from '../scene/world/terrain.js';

/** Placements as the world scene draws them: each enclosure with the animals living in it. */
export function sceneLooks(state) {
  return state.placements.map((p) => {
    if (p.kind !== 'enclosure') return p;
    const residents = state.animals.filter((a) => a.enclosure === p.id).map((a) => ({ species: a.species, sex: a.sex, age: 'adult', id: a.id, seed: a.seed }));
    return { ...p, residents };
  });
}

const GHOST_OK = 0x4cc76a;
const GHOST_BAD = 0xe2513c;
const SELECTED = 0x8fd3ff;

/**
 * @param {THREE.Scene} scene
 * @param {ReturnType<typeof import('../core/session.js').createSession>} session
 * @param {{ quality: keyof typeof QUALITY, reduced?: boolean, sign?: (name: string) => THREE.Texture | null }} opts
 *   `sign` paints the gate's name board (a canvas, so tests pass one that returns null)
 */
export function createWorldView(scene, session, { quality, reduced = false, sign = paintSignTexture }) {
  const { map, state } = session;
  let tier = QUALITY[quality];
  let materials = createWorldMaterials();
  // One material for every animal (each one's coat comes from its seed in the skeleton), so rebuilds don't make more.
  let animalMaterial = createAnimalMaterial();
  let terrain = buildTerrain(map, { plots: state.plots });
  let atmosphere = createAtmosphere(scene, { ...tier, particles: { low: 1500, medium: 3000, high: 5000 }[quality] });
  scene.add(atmosphere.group);
  /** @type {ReturnType<typeof buildWorldScene> | null} */
  let world = null;
  /** @type {{ group: THREE.Group, rig: any, offset: number, pose: string }[]} */
  let animals = [];
  let keeper = buildKeeper(materials);
  scene.add(keeper.group);
  let builtRev = -1;
  let builtPlots = -1;
  let builtName = '';
  let lastHour = -1;
  let walkT = 0;

  const overlay = new THREE.Group();
  overlay.name = 'overlay';
  scene.add(overlay);
  /** Named overlay parts, each a group of meshes; cleared one by one. */
  const parts = { ghost: null, selected: null, plots: null };
  /** World positions of anchors for the DOM layer. */
  const anchors = {};

  function buildWorld() {
    const old = world;
    world = buildWorldScene({
      map,
      plots: state.plots,
      placements: sceneLooks(state),
      network: session.network,
      name: state.name,
      materials,
      detail: tier.detail,
      sign,
      terrain,
    });
    if (old) {
      scene.remove(old.group);
      disposeAnimals();
      old.dispose();
    }
    scene.add(world.group);
    // The animals stand on their enclosures' spots. Geometry is cached per species, so rebuilding is cheap.
    animals = [];
    for (const e of world.enclosures) {
      (e.placement.residents ?? []).forEach((r, i) => {
        const spot = e.spots[i];
        if (!spot) return;
        const a = buildAnimal(r.species, { sex: r.sex, age: r.age, detail: tier.detail, cache: true, seed: r.seed, material: animalMaterial });
        a.group.position.set(spot.x, spot.y, spot.z);
        a.group.rotation.y = spot.yaw;
        world.group.add(a.group);
        animals.push({ group: a.group, rig: a.rig, offset: (r.id % 7) * 1.3, pose: 'idle' });
      });
    }
    builtRev = session.rev;
    builtName = state.name;
    lastHour = -1;
  }

  /** Each skinned animal's skeleton holds its own bone texture; the geometry is cached and stays. */
  function disposeAnimals() {
    for (const a of animals) a.group.traverse((o) => o.isSkinnedMesh && o.skeleton.dispose());
    animals = [];
  }

  function sync() {
    if (session.plotsRev !== builtPlots) {
      terrain.setPlots(state.plots);
      builtPlots = session.plotsRev;
    }
    if (session.rev !== builtRev || state.name !== builtName) buildWorld();
  }

  // ---- Overlays -------------------------------------------------------------------------------------------------

  function clearPart(name) {
    const g = parts[name];
    if (!g) return;
    overlay.remove(g);
    g.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    parts[name] = null;
    delete anchors[name];
  }

  /** A translucent slab with an outline over a footprint (the approved ghost look). */
  function slab(rect, color, { height = 2.2, opacity = 0.45 } = {}) {
    const w = (rect.x1 - rect.x0) * TILE;
    const d = (rect.z1 - rect.z0) * TILE;
    const cx = ((rect.x0 + rect.x1) / 2) * TILE;
    const cz = ((rect.z0 + rect.z1) / 2) * TILE;
    let y = -Infinity;
    for (const [x, z] of [[rect.x0, rect.z0], [rect.x1, rect.z0], [rect.x0, rect.z1], [rect.x1, rect.z1], [(rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2]]) y = Math.max(y, groundY(map, x * TILE, z * TILE));
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(w, height, d);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    mesh.position.set(cx, y + height / 2 + 0.12, cz);
    mesh.renderOrder = 2;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color }));
    edges.position.copy(mesh.position);
    g.add(mesh, edges);
    return { group: g, top: new THREE.Vector3(cx, y + height + 1, cz) };
  }

  /** Shows the ghost of a placement (`ok` colours it) or hides it with null. */
  function setGhost(candidate, ok) {
    clearPart('ghost');
    if (!candidate) return;
    const s = slab(footprintRect(candidate), ok ? GHOST_OK : GHOST_BAD);
    // The front (where the path joins) is marked with a small arrow-like bar.
    parts.ghost = s.group;
    overlay.add(s.group);
    anchors.ghost = s.top;
  }

  function setSelected(p) {
    clearPart('selected');
    if (!p) return;
    const s = slab(footprintRect(p), SELECTED, { height: 2.4, opacity: 0.4 });
    parts.selected = s.group;
    overlay.add(s.group);
    anchors.selected = s.top;
  }

  /** Outlines the plots for sale, following the ground. */
  function setPlots(list) {
    clearPart('plots');
    for (const k of Object.keys(anchors)) if (k.startsWith('plot:')) delete anchors[k];
    if (!list?.length) return;
    const g = new THREE.Group();
    const pts = [];
    for (const { index } of list) {
      const { px, pz } = plotCoords(index);
      const x0 = px * PLOT_SIZE;
      const z0 = pz * PLOT_SIZE;
      const ring = [];
      for (let i = 0; i <= PLOT_SIZE; i++) ring.push([x0 + i, z0]);
      for (let i = 1; i <= PLOT_SIZE; i++) ring.push([x0 + PLOT_SIZE, z0 + i]);
      for (let i = 1; i <= PLOT_SIZE; i++) ring.push([x0 + PLOT_SIZE - i, z0 + PLOT_SIZE]);
      for (let i = 1; i <= PLOT_SIZE; i++) ring.push([x0, z0 + PLOT_SIZE - i]);
      for (let i = 0; i < ring.length - 1; i++) {
        for (const [x, z] of [ring[i], ring[i + 1]]) pts.push(x * TILE, groundY(map, x * TILE, z * TILE) + 0.6, z * TILE);
      }
      const cx = (x0 + PLOT_SIZE / 2) * TILE;
      const cz = (z0 + PLOT_SIZE / 2) * TILE;
      anchors[`plot:${index}`] = new THREE.Vector3(cx, groundY(map, cx, cz) + 3, cz);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffd25a })));
    parts.plots = g;
    overlay.add(g);
  }

  // ---- Per frame ------------------------------------------------------------------------------------------------

  const frustum = new THREE.Frustum();
  const projView = new THREE.Matrix4();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 4);

  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {{ target: THREE.Vector3, dist: number }} rig
   * @param {number} t seconds since start (animation time)
   * @param {{ walking: boolean, dt: number, grid?: boolean, plotLines?: boolean }} f
   */
  function update(camera, rig, t, f) {
    sync();
    const k = state.keeper;
    const kx = k.x * TILE;
    const kz = k.z * TILE;
    keeper.group.position.set(kx, groundY(map, kx, kz), kz);
    keeper.group.rotation.y = k.facing;
    if (f.walking) walkT += f.dt;
    animateKeeper(keeper.rig, f.walking ? 'walk' : 'idle', f.walking ? walkT : t);
    // The light follows the clock.
    const hour = hourOf(state.clock.minute);
    if (Math.abs(hour - lastHour) > 0.01) {
      const s = atmosphere.set({ hour, weather: 'sun' });
      world.lamps.setLevel(s.lamps);
      scene.environmentIntensity = s.env;
      lastHour = hour;
    }
    atmosphere.update(camera, rig.target, rig.dist, t);
    world.terrain.uniforms.uPlotLines.value = f.plotLines ? 1 : THREE.MathUtils.smoothstep(rig.dist, 180, 380);
    world.terrain.uniforms.uGrid.value = f.grid ? 1 : 0;
    world.setRoofs(rig.dist > 110);
    // No animal models in the overview (PRD §17.1), and none outside the view (skinned meshes skip three's culling).
    frustum.setFromProjectionMatrix(projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const near = rig.dist < 260;
    for (const a of animals) {
      sphere.center.copy(a.group.position);
      a.group.visible = near && frustum.intersectsSphere(sphere);
      if (a.group.visible) animate(a.rig, Math.floor((t + a.offset) / 7) % 3 === 1 ? 'eat' : 'idle', t + a.offset, { reduced });
    }
  }

  /** Screen anchors for the DOM: the keeper, the ghost, the selection, plots for sale. */
  function anchorAt(name) {
    if (name === 'keeper') return keeper.group.position.clone().add(new THREE.Vector3(0, 2.6, 0));
    return anchors[name] ?? null;
  }

  function disposeAll() {
    for (const name of Object.keys(parts)) clearPart(name);
    if (world) {
      scene.remove(world.group);
      disposeAnimals();
      world.dispose();
      world = null;
    }
    terrain.dispose();
    scene.remove(atmosphere.group, keeper.group);
    atmosphere.dispose();
    keeper.group.traverse((o) => o.isMesh && o.geometry.dispose());
    materials.dispose();
    animalMaterial.dispose();
  }

  buildWorld();
  builtPlots = session.plotsRev;

  return {
    get world() {
      return world;
    },
    get terrain() {
      return terrain;
    },
    get animals() {
      return animals;
    },
    keeper: () => keeper,
    update,
    setGhost,
    setSelected,
    setPlots,
    anchorAt,
    /** Rebuilds everything for another quality tier. */
    setQuality(q) {
      disposeAll();
      quality = q;
      tier = QUALITY[q];
      materials = createWorldMaterials();
      animalMaterial = createAnimalMaterial();
      terrain = buildTerrain(map, { plots: state.plots });
      atmosphere = createAtmosphere(scene, { ...tier, particles: { low: 1500, medium: 3000, high: 5000 }[q] });
      scene.add(atmosphere.group);
      keeper = buildKeeper(materials);
      scene.add(keeper.group);
      scene.add(overlay);
      buildWorld();
      builtPlots = session.plotsRev;
    },
    dispose() {
      disposeAll();
      scene.remove(overlay);
    },
  };
}
