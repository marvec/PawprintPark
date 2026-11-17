// Art-direction mockup of people and buildings (PRD §9, §10, §11.5, §11.9, §12.4, §13.5, §17): seeded visitors of
// every age with their emotion icons and holiday outfits, the four staff uniforms and the welfare inspector, walking,
// standing and sitting; the facilities, decorations, 18 landmarks, the conservation wall, the award trophies and
// their shelf by the gate, Halloween and Christmas decorations, litter, and a crowd at each tier's visitor cap.
// Dev-only page: http://localhost:5427/mockups/people/
//
// URL parameters for screenshots:
//   focus=overview|entrance|trophies|wall|visitors|emotions|holidays|staff|poses|crowd|food|facilities|fun|
//         decorations|landmarks|halloween|christmas|litter
//   landmark=<id>  facility=<id>  piece=<kind>:<id> (any piece: shelf:shelf, trophy:welfare:2, seasonal:snowman)
//   holiday=none|halloween|christmas (the crowd's outfits)  crowd=<n> (walkers; default
//   the tier's cap)  time=dawn|day|dusk|night  weather=sun|rain|snow|heat  quality=low|medium|high  rot=0-3
//   zoom=2  labels=0  ui=0  still=1 (frozen poses)
// No game systems run here: nobody gets hungry, nothing is bought; the page only shows how things look.

import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { createStrings } from '../../core/strings.js';
import { ECONOMY } from '../../data/economy.js';
import { QUALITY, QUALITY_NAMES, defaultQuality } from '../../data/quality.js';
import { initPlatform, isTouch, reducedMotion } from '../../engine/platform.js';
import { createRenderer } from '../../engine/renderer.js';
import { animate, buildAnimal } from '../../scene/animals/index.js';
import { TIMES, WEATHERS, createAtmosphere } from '../../scene/world/atmosphere.js';
import { CROWD_UNIFORMS, createCrowd, createCrowdMaterials, createPeopleGeometries } from '../../scene/world/crowd.js';
import { createEmotionIcons, paintEmotionAtlas } from '../../scene/world/emotions.js';
import { FACILITY_SIZES } from '../../scene/world/facilities.js';
import { buildWorldScene, TILE } from '../../scene/world/index.js';
import { createWorldMaterials } from '../../scene/world/kit.js';
import { LANDMARKS, buildPiece, createPieceMaterials } from '../../scene/world/landmarks.js';
import { HOLIDAYS, staffLook, visitorLook } from '../../scene/world/people-looks.js';
import { paintSignTexture } from '../../scene/world/sign.js';
import { paintConservationWall } from '../../scene/world/wall-paint.js';
import { BENCHES, GATE, PIECES, SECTIONS, alongRoute, crowdWalkers, pathTiles, pieceRect, plazaPeople, showcaseMap, showcasePlots } from './layout.js';

const params = new URLSearchParams(location.search);
const { t } = createStrings('en');
const SECTION_NAMES = {
  overview: 'Overview', entrance: 'Entrance', trophies: 'Trophies', wall: 'Conservation wall', visitors: 'Visitors',
  emotions: 'Emotions', holidays: 'Outfits', staff: 'Staff', poses: 'Poses', crowd: 'Crowd', food: 'Food & drink',
  facilities: 'Facilities', fun: 'Fun', decorations: 'Decorations', landmarks: 'Landmarks', halloween: 'Halloween',
  christmas: 'Christmas', litter: 'Litter',
};
const TIME_NAMES = { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' };
const HOLIDAY_NAMES = { none: 'Everyday', halloween: t('holiday.halloween'), christmas: t('holiday.christmas') };

const pick = (value, list, fallback) => (list.includes(value) ? value : fallback);
const state = {
  quality: pick(params.get('quality'), QUALITY_NAMES, defaultQuality(isTouch())),
  time: pick(params.get('time'), TIMES, 'day'),
  weather: pick(params.get('weather'), WEATHERS, 'sun'),
  holiday: pick(params.get('holiday'), HOLIDAYS, 'none'),
  labels: params.get('labels') !== '0',
  crowd: params.has('crowd') ? Math.max(0, Number(params.get('crowd')) || 0) : null,
  focus: 'overview',
  landmark: null,
  facility: null,
};
const reduced = reducedMotion();
const still = params.get('still') === '1';

initPlatform();

// ---- Scene ---------------------------------------------------------------------------------------------------------

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 5000);
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('view'));
const labelLayer = new CSS2DRenderer();
Object.assign(labelLayer.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
document.body.appendChild(labelLayer.domElement);

const map = showcaseMap();
const plots = showcasePlots();
const network = { path: pathTiles() };
const PROJECTS = ECONOMY.projects.map((p) => p.id);
/** The shelf holds the awards of a few good years. */
const SHELF = [
  { award: 'welfare', grade: 0 }, { award: 'visitors', grade: 0 }, { award: 'clean', grade: 1 },
  { award: 'welfare', grade: 1 }, { award: 'conservation', grade: 0 }, { award: 'visitors', grade: 1 },
  { award: 'clean', grade: 2 }, { award: 'welfare', grade: 2 }, { award: 'conservation', grade: 2 },
  { award: 'visitors', grade: 2 },
];
const m = (tiles) => tiles * TILE;

/** Everything built for the current quality tier; rebuilt when the tier changes. */
let built = null;

function build() {
  const tier = QUALITY[state.quality];
  const worldMaterials = createWorldMaterials();
  const world = buildWorldScene({ map, plots, placements: [GATE], network, name: 'Pawprint Park', materials: worldMaterials, detail: tier.detail, sign: paintSignTexture });
  // Lamps follow the game's own placement rules, which don't know the new pieces yet: hidden here.
  world.lamps.group.visible = false;
  const materials = createPieceMaterials(worldMaterials);
  const atmosphere = createAtmosphere(scene, { ...tier, particles: { low: 1500, medium: 3000, high: 5000 }[state.quality] });
  const wallTexture = paintConservationWall(PROJECTS, t);
  const statue = (species, { material }) => {
    const a = buildAnimal(species, { detail: tier.detail, cache: true, seed: 3, material });
    animate(a.rig, 'idle', 1.3, { blink: false });
    a.group.updateMatrixWorld(true);
    // A statue never moves, so unlike a live animal it can be culled by its posed bounds.
    a.rig.mesh.computeBoundingSphere();
    a.rig.mesh.frustumCulled = true;
    return a.group;
  };
  const pieces = new THREE.Group();
  pieces.name = 'pieces';
  const labels = new THREE.Group();
  const entries = [];
  for (const p of PIECES) {
    const g = buildPiece(p.kind, p.id, { materials, statue, wallTexture, awards: SHELF, projects: PROJECTS, seed: Math.round(p.x * 7 + p.z) });
    g.position.set(m(p.x), 0, m(p.z));
    g.rotation.y = p.yaw;
    pieces.add(g);
    entries.push({ piece: p, group: g });
    const text = pieceLabel(p);
    if (text) {
      const r = pieceRect(p);
      const l = tag(text, p.kind === 'trophy' ? 'tag small' : 'tag');
      const h = p.kind === 'landmark' ? Math.max(8, r.w * 2.2) : p.kind === 'trophy' ? 1.8 : 4.6;
      l.position.set(m(p.x), h, m(p.z));
      l.userData.near = p.kind === 'landmark' ? 150 : p.kind === 'trophy' ? 16 : 60;
      if (p.kind !== 'trophy' || p.id.endsWith(':1')) labels.add(l);
    }
  }
  for (const b of BENCHES) {
    const g = buildPiece('facility', 'bench', { materials });
    g.position.set(m(b.x), 0, m(b.z));
    g.rotation.y = Math.PI;
    pieces.add(g);
  }

  // People: the plaza's rows, and the crowd at the tier's cap.
  const geometries = createPeopleGeometries(tier.detail);
  const crowdMaterials = createCrowdMaterials();
  const atlas = paintEmotionAtlas();
  const plazaList = plazaPeople();
  const plaza = createCrowd({ capacity: plazaList.length, geometries, materials: crowdMaterials, name: 'plaza', shadows: tier.shadows });
  const plazaIcons = createEmotionIcons({ capacity: plazaList.length, atlas });
  plazaList.forEach((p) => {
    const look = p.who === 'staff' ? staffLook(p.role, p.seed) : visitorLook(p.seed, { holiday: p.holiday, age: p.age });
    p.look = look;
    p.index = plaza.add(look, { x: m(p.x), z: m(p.z), yaw: p.yaw ?? 0, pose: p.pose, phase: p.seed * 0.37 });
    if (p.emotion) plazaIcons.show(p.index, m(p.x), headTop(look, p.pose), m(p.z), p.emotion);
  });
  plaza.update();
  plazaIcons.update();
  for (const l of plazaLabels(plazaList)) labels.add(l);
  const count = state.crowd ?? tier.visitorCap;
  const walkers = crowdWalkers(count);
  const crowd = createCrowd({ capacity: Math.max(1, count), geometries, materials: crowdMaterials, name: 'crowd', shadows: tier.shadows });
  const crowdIcons = createEmotionIcons({ capacity: Math.max(1, count), atlas });
  for (const w of walkers) {
    w.look = visitorLook(w.seed, { holiday: state.holiday });
    w.index = crowd.add(w.look, { pose: 'walk', phase: w.seed * 0.53, speed: w.speed * 1.4 });
  }
  // Section names for the zoomed-out view.
  for (const section of SECTIONS) {
    if (section === 'overview') continue;
    const bx = sectionBox(section);
    const l = tag(SECTION_NAMES[section], 'sign');
    l.position.set(bx.x, 6, bx.z);
    l.userData.far = true;
    labels.add(l);
  }
  const crowdLabel = tag(t('crowd.title', { count }), 'tag');
  crowdLabel.position.set(m(117), 7, m(197));
  crowdLabel.userData.near = 140;
  labels.add(crowdLabel);

  world.group.add(pieces, plaza.group, plazaIcons.mesh, crowd.group, crowdIcons.mesh);
  scene.add(world.group, atmosphere.group, labels);
  built = { tier, world, materials, atmosphere, labels, pieces, entries, plaza, plazaList, plazaIcons, crowd, crowdIcons, walkers, geometries, crowdMaterials, atlas, wallTexture };
  applyLook();
}

function dispose() {
  if (!built) return;
  const b = built;
  b.labels.traverse((o) => o.isCSS2DObject && o.element.remove());
  scene.remove(b.world.group, b.atmosphere.group, b.labels);
  const finishes = Object.values(b.materials.finish);
  b.pieces.traverse((o) => {
    if (o.isSkinnedMesh) {
      // Statues share the cached animal geometry; a live animal (the sea lion) has its own coat material.
      if (!finishes.includes(o.material)) o.material.dispose();
    } else if (o.isMesh) {
      o.geometry.dispose();
      if (o.name === 'wall-face') o.material.dispose();
    }
  });
  b.plaza.dispose();
  b.crowd.dispose();
  b.plazaIcons.dispose();
  b.crowdIcons.dispose();
  b.geometries.dispose();
  b.crowdMaterials.dispose();
  b.atlas.dispose();
  b.wallTexture.dispose();
  b.world.dispose();
  b.atmosphere.dispose();
  b.materials.dispose();
  built = null;
}

/** The top of a person's head in metres, for their emotion icon. */
function headTop(look, pose) {
  const top = (1.3 + (0.2 + 0.2) * look.shape.head) * look.shape.height;
  return top - (pose === 'sit' ? 0.4 * look.shape.height : 0) + (look.items.some((i) => /hat|antlers|balloon/.test(i)) ? 0.25 : 0);
}

function tag(html, cls = 'tag') {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  return new CSS2DObject(el);
}

function pieceLabel(p) {
  if (p.kind === 'facility') return t(`facility.${p.id}`);
  if (p.kind === 'landmark') return `${t(`landmark.${p.id}`)} <small>${(ECONOMY.landmarks.find((l) => l.id === p.id)?.price ?? 0).toLocaleString('en')} Z</small>`;
  if (p.kind === 'decoration' || p.kind === 'seasonal') return t(`decoration.${p.id}`);
  if (p.kind === 'wall') return t('conservation.wall');
  if (p.kind === 'shelf') return t('trophy.shelf');
  if (p.kind === 'litter') return t('litter.title');
  if (p.kind === 'trophy') return t(`award.${p.id.split(':')[0]}`);
  return '';
}

/** Labels over the plaza's rows: ages, emotions, outfits, roles, poses. */
function plazaLabels(list) {
  const out = [];
  const at = (text, x, z, y = 2.6, near = 34) => {
    const l = tag(text, 'tag small');
    l.position.set(m(x), y, m(z));
    l.userData.near = near;
    l.userData.small = true;
    out.push(l);
  };
  const groups = new Map();
  for (const p of list) {
    let key = null;
    if (p.section === 'visitors' && p.age && p.z < 204) key = t(`person.${p.age}`);
    else if (p.section === 'emotions') key = t(`emotion.${p.emotion}`);
    else if (p.section === 'holidays') key = t(`holiday.${p.holiday}`);
    else if (p.section === 'staff') key = t(`person.${p.role}`);
    else if (p.section === 'poses') key = t(`pose.${p.pose}`);
    if (!key) continue;
    const g = groups.get(key) ?? { xs: [], z: p.z, y: p.section === 'emotions' ? 3.1 : 2.5 };
    g.xs.push(p.walk ? 132 : p.x);
    groups.set(key, g);
  }
  for (const [text, g] of groups) at(text, (Math.min(...g.xs) + Math.max(...g.xs)) / 2, g.z + 0.2, g.y);
  return out;
}

/** Applies time of day and weather to the atmosphere, and the glow of lights. */
function applyLook() {
  const s = built.atmosphere.set({ time: state.time, weather: state.weather });
  scene.environmentIntensity = s.env;
  syncButtons();
}

// ---- Camera: the world mockup's 3/4 view ---------------------------------------------------------------------------

const rig = {
  target: new THREE.Vector3(),
  dist: 300,
  yaw: Math.PI / 4,
  step: Number(params.get('rot')) % 4 || 0,
  goal: { target: new THREE.Vector3(), dist: 300 },
};
const MIN_DIST = 3;
const MAX_DIST = 520;
const yawOf = (step) => Math.PI / 4 + (step * Math.PI) / 2;
const pitchFor = (d) => THREE.MathUtils.lerp(0.5, 1.08, THREE.MathUtils.smoothstep(d, 12, 420));
rig.yaw = yawOf(rig.step);

function placeCamera() {
  const p = pitchFor(rig.dist);
  camera.position.set(
    rig.target.x + Math.sin(rig.yaw) * Math.cos(p) * rig.dist,
    rig.target.y + Math.sin(p) * rig.dist,
    rig.target.z + Math.cos(rig.yaw) * Math.cos(p) * rig.dist,
  );
  camera.lookAt(rig.target);
  const near = THREE.MathUtils.clamp(rig.dist * 0.03, 0.1, 20);
  if (camera.near !== near) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
}

function flyTo(x, z, dist, now = false, y = 0) {
  const zoom = Number(params.get('zoom')) || 1;
  rig.goal.target.set(x, y, z);
  rig.goal.dist = THREE.MathUtils.clamp(dist / zoom, MIN_DIST, MAX_DIST);
  if (now) {
    rig.target.copy(rig.goal.target);
    rig.dist = rig.goal.dist;
  }
}

/** A section's centre and size in metres, from its pieces and people. */
function sectionBox(section) {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  const grow = (a, b, c, d) => {
    x0 = Math.min(x0, a);
    z0 = Math.min(z0, b);
    x1 = Math.max(x1, c);
    z1 = Math.max(z1, d);
  };
  for (const p of PIECES) if (p.section === section || (section === 'entrance' && ['wall', 'trophies'].includes(p.section))) {
    const r = pieceRect(p);
    grow(r.x0, r.z0, r.x1, r.z1);
  }
  for (const p of plazaPeople()) if (p.section === section) grow(p.x - 0.5, p.z - 0.5, p.x + 0.5, p.z + 0.5);
  if (section === 'entrance') grow(GATE.x, GATE.z, GATE.x + 6, GATE.z + 2);
  if (section === 'crowd') grow(96, 190, 140, 214);
  return { x: m((x0 + x1) / 2), z: m((z0 + z1) / 2), r: m(Math.max(x1 - x0, z1 - z0)) / 2 };
}

/** Focuses a section by name. */
function focusOn(section, now = false) {
  state.focus = section;
  state.landmark = state.facility = null;
  if (section === 'overview') flyTo(m(116), m(194), 235, now);
  else {
    const b = sectionBox(section);
    const k = { emotions: 1.7, staff: 1.7, poses: 1.6, trophies: 2.0, wall: 2.0, litter: 2.6, holidays: 1.5, visitors: 1.45, halloween: 1.25, christmas: 1.25, decorations: 1.3 }[section] ?? 2.15;
    flyTo(b.x, b.z, b.r * k + 8, now, section === 'trophies' ? 1 : 0);
  }
  syncButtons();
}

function focusPiece(kind, id, now = false) {
  const p = PIECES.find((q) => q.kind === kind && q.id === id);
  if (!p) return;
  const r = pieceRect(p);
  const size = Math.max(r.w, r.d) * TILE;
  flyTo(m(p.x), m(p.z), size * 1.9 + (kind === 'landmark' ? 14 : kind === 'trophy' ? 2 : 8), now, kind === 'landmark' ? 3 : 1);
  state.focus = p.section;
  state.landmark = kind === 'landmark' ? id : null;
  state.facility = kind === 'facility' ? id : null;
  syncButtons();
}

const rotate = (delta) => (rig.step = (rig.step + delta + 4) % 4);
const zoomBy = (k) => (rig.goal.dist = THREE.MathUtils.clamp(rig.goal.dist * k, MIN_DIST, MAX_DIST));

function panBy(dx, dy) {
  const k = (rig.dist * 1.6) / innerHeight;
  const fx = -Math.sin(rig.yaw);
  const fz = -Math.cos(rig.yaw);
  const rx = Math.cos(rig.yaw);
  const rz = -Math.sin(rig.yaw);
  const sy = 1 / Math.sin(pitchFor(rig.dist));
  rig.goal.target.x = THREE.MathUtils.clamp(rig.goal.target.x + (-dx * rx + dy * fx * sy) * k, 0, m(map.size));
  rig.goal.target.z = THREE.MathUtils.clamp(rig.goal.target.z + (-dx * rz + dy * fz * sy) * k, 0, m(map.size));
}

// ---- Input: mouse, touch, keyboard ---------------------------------------------------------------------------------

const pointers = new Map();
let pinch = 0;
let moved = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  moved = 0;
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinch = Math.hypot(a.x - b.x, a.y - b.y);
  }
});
canvas.addEventListener('pointermove', (e) => {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  prev.x = e.clientX;
  prev.y = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  if (pointers.size === 1) panBy(dx, dy);
  else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch > 0) zoomBy(pinch / d);
    pinch = d;
  }
});
const release = (e) => {
  const wasTap = pointers.size === 1 && moved < 8;
  pointers.delete(e.pointerId);
  pinch = 0;
  if (wasTap && e.type === 'pointerup') pickAt(e.clientX, e.clientY);
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  zoomBy(Math.exp(e.deltaY * 0.0015));
}, { passive: false });

const raycaster = new THREE.Raycaster();
/** Clicking or tapping a facility or landmark focuses it. */
function pickAt(x, y) {
  raycaster.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
  const hit = raycaster.intersectObjects(built.entries.map((e) => e.group), true)[0];
  if (!hit) return;
  const e = built.entries.find((en) => {
    let o = hit.object;
    while (o && o !== en.group) o = o.parent;
    return !!o;
  });
  if (e && (e.piece.kind === 'landmark' || e.piece.kind === 'facility')) focusPiece(e.piece.kind, e.piece.id);
  else if (e) focusOn(e.piece.section);
}

const held = new Set();
const cycle = (list, v) => list[(list.indexOf(v) + 1) % list.length];
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd'].includes(k)) held.add(k);
  else if (k === 'arrowright') focusOn(cycle([...SECTIONS], state.focus));
  else if (k === 'arrowleft') focusOn(SECTIONS[(SECTIONS.indexOf(state.focus) + SECTIONS.length - 1) % SECTIONS.length]);
  else if (k === 'arrowup' || k === '+' || k === '=') zoomBy(0.8);
  else if (k === 'arrowdown' || k === '-') zoomBy(1.25);
  else if (k === '0') focusOn('overview');
  else if (k === 'q') rotate(-1);
  else if (k === 'e') rotate(1);
  else if (k === 'k') focusPiece('landmark', cycle(LANDMARKS, state.landmark));
  else if (k === 'f') focusPiece('facility', cycle(Object.keys(FACILITY_SIZES).filter((id) => PIECES.some((p) => p.id === id)), state.facility));
  else if (k === 'o') setHoliday(cycle([...HOLIDAYS], state.holiday));
  else if (k === 't') setTime(cycle([...TIMES], state.time));
  else if (k === 'y') setWeather(cycle([...WEATHERS], state.weather));
  else if (k === 'l') toggleLabels();
  else if (k === 'x') setQuality(cycle([...QUALITY_NAMES], state.quality));
  else if (k === 'h') togglePanel();
  else return;
  e.preventDefault();
});
addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
addEventListener('blur', () => held.clear());

// ---- Panel ---------------------------------------------------------------------------------------------------------

/** @type {Record<string, HTMLButtonElement[]>} */
const groups = {};
function buttons(containerId, items, onClick) {
  const el = document.getElementById(containerId);
  groups[containerId] = items.map(([key, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.key = String(key);
    b.addEventListener('click', () => onClick(key));
    el.appendChild(b);
    return b;
  });
}
const press = (id, isOn) => groups[id]?.forEach((b) => b.setAttribute('aria-pressed', String(isOn(b.dataset.key))));

function syncButtons() {
  press('focus', (k) => !state.landmark && !state.facility && k === state.focus);
  press('landmark', (k) => k === state.landmark);
  press('time', (k) => k === state.time);
  press('weather', (k) => k === state.weather);
  press('holiday', (k) => k === state.holiday);
  press('quality', (k) => k === state.quality);
  press('view-buttons', (k) => (k === 'labels' ? state.labels : false));
}

buttons('focus', SECTIONS.map((s) => [s, SECTION_NAMES[s]]), (s) => focusOn(s));
buttons('landmark', LANDMARKS.map((id) => [id, t(`landmark.${id}`)]), (id) => focusPiece('landmark', id));
buttons('holiday', HOLIDAYS.map((h) => [h, HOLIDAY_NAMES[h]]), (h) => setHoliday(h));
buttons('time', TIMES.map((x) => [x, TIME_NAMES[x]]), (x) => setTime(x));
buttons('weather', WEATHERS.map((w) => [w, t(`weather.${w}`)]), (w) => setWeather(w));
buttons('view-buttons', [['left', '⟲ Turn'], ['right', 'Turn ⟳'], ['in', 'Zoom +'], ['out', 'Zoom −'], ['labels', 'Labels']], (k) => {
  if (k === 'left') rotate(-1);
  else if (k === 'right') rotate(1);
  else if (k === 'in') zoomBy(0.75);
  else if (k === 'out') zoomBy(1.33);
  else toggleLabels();
});
buttons('quality', QUALITY_NAMES.map((q) => [q, q[0].toUpperCase() + q.slice(1)]), (q) => setQuality(q));

const panel = document.getElementById('panel');
const togglePanel = () => panel.classList.toggle('hidden');
document.getElementById('toggle').addEventListener('click', togglePanel);
if (params.get('ui') === '0') {
  panel.classList.add('hidden');
  document.getElementById('toggle').style.display = 'none';
  document.getElementById('stats').style.display = 'none';
}

function setTime(x) {
  state.time = x;
  applyLook();
}
function setWeather(w) {
  state.weather = w;
  applyLook();
}
function toggleLabels() {
  state.labels = !state.labels;
  syncButtons();
}
function setQuality(q) {
  state.quality = q;
  dispose();
  view.setQuality(q);
  build();
}
/** Dresses the crowd for a holiday (the plaza's outfit rows always show both). */
function setHoliday(h) {
  state.holiday = h;
  dispose();
  build();
}

// ---- Loop ----------------------------------------------------------------------------------------------------------

const stats = document.getElementById('stats');
let fpsT = 0;
let fpsN = 0;
const tmp = new THREE.Vector3();

const view = createRenderer(canvas, {
  quality: state.quality,
  scene,
  camera,
  preserveDrawingBuffer: params.has('capture'),
  onFrame(dt, time) {
    const tt = still ? 2 : time;
    const pan = 400 * dt;
    if (held.has('w')) panBy(0, pan);
    if (held.has('s')) panBy(0, -pan);
    if (held.has('a')) panBy(pan, 0);
    if (held.has('d')) panBy(-pan, 0);
    const ease = 1 - Math.pow(0.0015, dt);
    rig.target.lerp(rig.goal.target, ease);
    rig.dist = Math.exp(THREE.MathUtils.lerp(Math.log(rig.dist), Math.log(rig.goal.dist), ease));
    let dy = yawOf(rig.step) - rig.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    rig.yaw += dy * ease;
    placeCamera();
    const b = built;
    b.atmosphere.update(camera, rig.target, rig.dist, time);
    CROWD_UNIFORMS.uPeopleTime.value = reduced ? tt * 0.5 : tt;
    b.plazaIcons.uniforms.uTime.value = b.crowdIcons.uniforms.uTime.value = tt;
    // The plaza's walkers pace back and forth; the crowd walks its loops.
    for (const p of b.plazaList) {
      if (!p.walk) continue;
      const span = p.walk.to - p.walk.from;
      const ph = ((tt * p.walk.speed * 0.5) / span + p.walk.offset) % 2;
      const back = ph > 1;
      b.plaza.place(p.index, { x: m(p.walk.from + (back ? 2 - ph : ph) * span), yaw: back ? -Math.PI / 2 : Math.PI / 2 });
    }
    b.plaza.update();
    for (const w of b.walkers) {
      const at = alongRoute(w.route, w.start * 400 + tt * w.speed * 0.5);
      b.crowd.place(w.index, { x: m(at.x), z: m(at.z), yaw: at.yaw });
      if (w.emotion) b.crowdIcons.show(w.index, m(at.x), headTop(w.look, 'walk'), m(at.z), w.emotion);
    }
    b.crowd.update();
    b.crowdIcons.update();
    // Labels show near the camera only.
    // Up close, what each thing is; zoomed out, only the sections' names.
    const far = rig.dist > 170;
    b.labels.visible = state.labels;
    b.labels.children.forEach((l) => (l.visible = l.userData.far ? far : !far && camera.position.distanceTo(l.getWorldPosition(tmp)) < (l.userData.small ? l.userData.near : Math.max(l.userData.near, rig.dist * 1.5))));
    fpsN++;
    fpsT += dt;
    if (fpsT > 0.5) {
      const info = view.renderer.info.render;
      stats.textContent = `${Math.round(fpsN / fpsT)} fps · ${info.calls} draws · ${(info.triangles / 1000).toFixed(0)}k tris · ${state.quality}`;
      fpsT = 0;
      fpsN = 0;
    }
  },
  render(renderer) {
    renderer.render(scene, camera);
    labelLayer.render(scene, camera);
  },
});
addEventListener('resize', () => labelLayer.setSize(innerWidth, innerHeight));
labelLayer.setSize(innerWidth, innerHeight);

build();
if (params.has('piece')) {
  const [kind, ...id] = params.get('piece').split(':');
  focusPiece(kind, id.join(':'), true);
} else if (params.has('landmark')) focusPiece('landmark', params.get('landmark'), true);
else if (params.has('facility')) focusPiece('facility', params.get('facility'), true);
else focusOn(pick(params.get('focus'), SECTIONS, 'overview'), true);
rig.yaw = yawOf(rig.step);
placeCamera();

/**
 * What a frame costs, from renderer.info: draw calls and triangles per part (each hidden in turn), the shadow pass,
 * the crowd per visitor, GPU memory and programs, and milliseconds per frame (gl.finish; real browsers only).
 */
function perf(frames = 20) {
  const r = view.renderer;
  const gl = r.getContext();
  const b = built;
  const frame = () => {
    r.render(scene, camera);
    return { draws: r.info.render.calls, tris: r.info.render.triangles };
  };
  const byKind = (kind) => b.entries.filter((e) => e.piece.kind === kind).map((e) => e.group);
  const parts = {
    terrain: [b.world.terrain.group],
    'trees, paths': [b.world.scatter.group, b.world.paths].filter(Boolean),
    gate: [b.world.group.getObjectByName('placements')],
    facilities: [...byKind('facility'), ...b.pieces.children.filter((g) => g.name === 'facility:bench')],
    decorations: byKind('decoration'),
    seasonal: byKind('seasonal'),
    landmarks: byKind('landmark'),
    'wall, shelf, trophies': [...byKind('wall'), ...byKind('shelf'), ...byKind('trophy')],
    litter: byKind('litter'),
    'plaza people': [b.plaza.group, b.plazaIcons.mesh],
    crowd: [b.crowd.group],
    'crowd icons': [b.crowdIcons.mesh],
    'sky, weather': [b.atmosphere.sky, b.atmosphere.group.getObjectByName('stars'), b.atmosphere.group.getObjectByName('rain'), b.atmosphere.group.getObjectByName('snow')].filter(Boolean),
  };
  const total = frame();
  r.shadowMap.autoUpdate = false;
  const main = frame();
  r.shadowMap.autoUpdate = true;
  const breakdown = {};
  for (const [name, objs] of Object.entries(parts)) {
    const was = objs.map((o) => o.visible);
    objs.forEach((o) => (o.visible = false));
    const without = frame();
    objs.forEach((o, i) => (o.visible = was[i]));
    breakdown[name] = { draws: total.draws - without.draws, tris: total.tris - without.tris };
  }
  const time = (fn) => {
    fn();
    gl.finish();
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) fn();
    gl.finish();
    return +((performance.now() - t0) / frames).toFixed(2);
  };
  const ms = { render: time(() => r.render(scene, camera)) };
  const size = r.getDrawingBufferSize(new THREE.Vector2());
  const crowd = breakdown.crowd;
  return {
    quality: state.quality,
    focus: state.focus,
    distance: Math.round(rig.dist),
    canvas: `${size.x}×${size.y} (dpr ${r.getPixelRatio()})`,
    visitors: b.walkers.length,
    crowdLayers: b.crowd.layers.length,
    trianglesPerVisitor: b.walkers.length ? Math.round(crowd.tris / b.walkers.length / (b.tier.shadows ? 2 : 1)) : 0,
    total,
    mainPass: main,
    shadowPass: { draws: total.draws - main.draws, tris: total.tris - main.tris },
    breakdown,
    memory: { ...r.info.memory, programs: r.info.programs.length },
    ms,
  };
}

// Console helpers for agents and screenshots.
Object.assign(globalThis, {
  __step: (n = 1) => view.step(n),
  __people: {
    state,
    rig,
    focusOn,
    focusLandmark: (id, now) => focusPiece('landmark', id, now),
    focusFacility: (id, now) => focusPiece('facility', id, now),
    setTime,
    setWeather,
    setQuality,
    setHoliday,
    perf,
    built: () => built,
  },
});
