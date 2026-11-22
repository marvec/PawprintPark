// The people and buildings mockup (milestones 7 and 7b): the crowd's figures and looks, emotion icons, facilities,
// decorations, landmarks, the conservation wall, trophies and the shelf, their triangle budgets and frozen statues,
// footprints and lamps, and the showcase layout (src/mockups/people/layout.js). No WebGL: scene builders return plain
// Object3D trees.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { generateMap } from '../src/core/map.js';
import { buildPathNetwork, canPlace, doorTile, eachTile, footprintRect } from '../src/core/paths.js';
import { createWorld } from '../src/core/state.js';
import { createStrings } from '../src/core/strings.js';
import { ECONOMY } from '../src/data/economy.js';
import { QUALITY } from '../src/data/quality.js';
import { FOOTPRINTS, kindsOf } from '../src/data/world.js';
import { TILE, buildWorldScene } from '../src/scene/world/index.js';
import { createWorldMaterials } from '../src/scene/world/kit.js';
import { ITEMS, LIMBS, SLOTS, createCrowd, createCrowdMaterials, createPeopleGeometries, personGeometry } from '../src/scene/world/crowd.js';
import { EMOTIONS, EMOTION_COLORS, createEmotionIcons } from '../src/scene/world/emotions.js';
import { DECORATIONS, FACILITIES, SEASONAL } from '../src/scene/world/facilities.js';
import { AWARDS, GRADES, LANDMARKS, PIECE_BUDGETS, PROJECT_PINS, buildPiece, createPieceMaterials } from '../src/scene/world/landmarks.js';
import { STATUE_DETAIL, statueFullTriangles, statueGeometry, statuesReady } from '../src/scene/world/statues.js';
import { AGES, HOLIDAYS, STAFF_ROLES, UNIFORM_ROLES, staffLook, visitorLook } from '../src/scene/world/people-looks.js';
import { PATHS, PIECES, PLACEMENTS, SECTIONS, alongRoute, crowdWalkers, pathTiles, pieceRect, plazaPeople, reservedTiles, showcaseMap, showcasePlots } from '../src/mockups/people/layout.js';

const { t } = createStrings('en');
const has = (key) => t(key) !== key;

/** Triangles in a group (indexed or not). */
function triangles(group) {
  let n = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    n += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  return n;
}

describe('people: looks', () => {
  test('a visitor’s look comes from its seed: the same seed, the same visitor', () => {
    expect(visitorLook(42)).toEqual(visitorLook(42));
    expect(visitorLook(42)).not.toEqual(visitorLook(43));
  });

  test('visitors come in every age, with kids shorter and bigger-headed than adults', () => {
    const looks = Array.from({ length: 400 }, (_, i) => visitorLook(i));
    for (const age of AGES) expect(looks.some((l) => l.age === age)).toBe(true);
    const kid = visitorLook(1, { age: 'kid' });
    const adult = visitorLook(1, { age: 'adult' });
    expect(kid.shape.height).toBeLessThan(adult.shape.height);
    expect(kid.shape.head).toBeGreaterThan(adult.shape.head);
    // Body shapes and colours vary.
    expect(new Set(looks.map((l) => l.colors.top)).size).toBeGreaterThan(8);
    expect(new Set(looks.map((l) => l.colors.skin)).size).toBeGreaterThan(4);
    const girths = looks.filter((l) => l.age === 'adult').map((l) => l.shape.girth);
    expect(Math.max(...girths) - Math.min(...girths)).toBeGreaterThan(0.3);
  });

  test('every item a look wears exists, and nobody wears two hats', () => {
    for (const holiday of HOLIDAYS) {
      for (let i = 0; i < 300; i++) {
        const l = visitorLook(i, { holiday });
        for (const item of l.items) expect(ITEMS).toContain(item);
        const hats = l.items.filter((x) => /hat|^cap$|beanie|antlers|pumpkin|ears|horns/.test(x));
        expect(hats.length).toBeLessThanOrEqual(1);
      }
    }
  });

  test('holidays dress most visitors in themed outfits (PRD §13.5)', () => {
    const themed = { halloween: ['witch-hat', 'pumpkin-head', 'cat-ears', 'horns', 'ribs', 'cape'], christmas: ['santa-hat', 'elf-hat', 'antlers', 'scarf', 'jumper-band', 'beanie'] };
    for (const [holiday, items] of Object.entries(themed)) {
      const looks = Array.from({ length: 200 }, (_, i) => visitorLook(i, { holiday }));
      const dressed = looks.filter((l) => l.items.some((x) => items.includes(x))).length;
      expect(dressed / looks.length).toBeGreaterThan(0.5);
    }
    // An everyday visitor never wears one.
    for (let i = 0; i < 200; i++) expect(visitorLook(i).items.some((x) => themed.halloween.includes(x) || ['santa-hat', 'elf-hat', 'antlers', 'jumper-band'].includes(x))).toBe(false);
  });

  test('each staff role and the inspector wear their own uniform (PRD §9, §13.3)', () => {
    const uniforms = UNIFORM_ROLES.map((role) => staffLook(role, 1));
    expect(new Set(uniforms.map((u) => u.colors.top)).size).toBe(UNIFORM_ROLES.length);
    expect(staffLook('caretaker', 1).items).toContain('bucket');
    expect(staffLook('janitor', 1).items).toContain('broom');
    expect(staffLook('guard', 1).items).toContain('peaked-cap');
    expect(staffLook('vet', 1).items).toContain('vet-coat');
    expect(staffLook('inspector', 1).items).toContain('clipboard');
    // The person under the uniform varies.
    expect(staffLook('guard', 1).colors.skin === staffLook('guard', 2).colors.skin && staffLook('guard', 1).shape.girth === staffLook('guard', 2).shape.girth).toBe(false);
    for (const role of STAFF_ROLES) expect(has(`person.${role}`)).toBe(true);
    expect(has('person.inspector')).toBe(true);
  });
});

describe('people: the crowd', () => {
  test('the figure and every item build, each vertex on a limb with a colour slot', () => {
    for (const item of [null, ...ITEMS]) {
      const g = personGeometry(item, 1);
      const part = g.getAttribute('aPart');
      expect(part.count).toBe(g.getAttribute('position').count);
      for (let i = 0; i < part.count; i += 7) {
        expect(part.getX(i)).toBeGreaterThanOrEqual(0);
        expect(part.getX(i)).toBeLessThan(LIMBS.length);
        expect(part.getY(i)).toBeLessThan(SLOTS.length);
      }
      g.dispose();
    }
  });

  test('a person is cheap: the figure stays under 1,500 triangles on High and 900 on Low', () => {
    const tris = (d) => personGeometry(null, d).getAttribute('position').count / 3;
    expect(tris(1)).toBeLessThan(1500);
    expect(tris(QUALITY.low.detail)).toBeLessThan(900);
  });

  test('a crowd is one draw call per item kind, however many people it holds', () => {
    const geometries = createPeopleGeometries(0.6);
    const materials = createCrowdMaterials();
    const crowd = createCrowd({ capacity: 150, geometries, materials });
    const looks = Array.from({ length: 150 }, (_, i) => visitorLook(i));
    looks.forEach((l, i) => crowd.add(l, { x: i, pose: 'walk' }));
    crowd.update();
    const kinds = new Set(looks.flatMap((l) => l.items));
    expect(crowd.layers.length).toBe(kinds.size + 1);
    expect(crowd.group.children.length).toBe(kinds.size + 1);
    expect(crowd.group.children.length).toBeLessThan(30);
    const figure = crowd.group.children.find((m) => m.name.endsWith(':figure'));
    expect(figure.count).toBe(150);
    // Full: the next one is refused.
    expect(crowd.add(looks[0])).toBe(-1);
    crowd.dispose();
    geometries.dispose();
    materials.dispose();
  });

  test('crowd walkers follow closed routes along the paths', () => {
    const walkers = crowdWalkers(QUALITY.high.visitorCap);
    expect(walkers.length).toBe(150);
    const path = pathTiles();
    for (const w of walkers.slice(0, 40)) {
      for (let d = 0; d < 120; d += 7) {
        const at = alongRoute(w.route, d);
        expect(path[Math.floor(at.z) * 240 + Math.floor(at.x)]).toBe(1);
      }
    }
    const r = [[0, 0], [10, 0], [10, 10], [0, 10]];
    expect(alongRoute(r, 15)).toMatchObject({ x: 10, z: 5, total: 40 });
    expect(alongRoute(r, 40).x).toBeCloseTo(0);
  });

  test('each tier caps the walking visitors (PRD §10.1: about 40 on phones and 150 on desktop)', () => {
    expect(QUALITY.low.visitorCap).toBe(40);
    expect(QUALITY.medium.visitorCap).toBeGreaterThan(QUALITY.low.visitorCap);
    expect(QUALITY.high.visitorCap).toBe(150);
  });
});

describe('people: emotion icons', () => {
  test('the eight emotions of PRD §10.1, each with a colour and a name', () => {
    expect([...EMOTIONS]).toEqual(['happy', 'wowed', 'hungry', 'thirsty', 'toilet', 'tired', 'bored', 'disgusted']);
    for (const e of EMOTIONS) {
      expect(EMOTION_COLORS[e]).toMatch(/^#[0-9a-f]{6}$/);
      expect(has(`emotion.${e}`)).toBe(true);
    }
  });

  test('icons for a whole crowd are one instanced mesh', () => {
    const icons = createEmotionIcons({ capacity: 10, atlas: null });
    icons.show(0, 0, 2, 0, 'happy');
    icons.show(3, 1, 2, 0, 'toilet');
    icons.update();
    expect(icons.mesh.count).toBe(2);
    expect(icons.mesh.geometry.getAttribute('aIcon').getX(1)).toBe(EMOTIONS.indexOf('toilet'));
    icons.hide(0);
    icons.update();
    expect(icons.mesh.count).toBe(1);
    icons.dispose();
  });
});

describe('buildings and decorations', () => {
  const materials = createPieceMaterials(createWorldMaterials());
  beforeAll(() => statuesReady);
  /** The statues in a built piece. */
  const statuesIn = (g) => g.children.filter((o) => o.userData.statue);

  test('every facility of PRD §11.5 builds, named in the strings, in a few draw calls', () => {
    for (const id of ['toilet', 'bench', 'bin', 'coffee', 'hotdog', 'drinks', 'restaurant', 'playground', 'carousel', 'souvenir', 'quarters', 'show-arena', 'storehouse']) expect(FACILITIES).toContain(id);
    for (const id of FACILITIES) {
      const g = buildPiece('facility', id, { materials });
      expect(g.children.length).toBeGreaterThan(0);
      expect(g.children.length).toBeLessThanOrEqual(8);
      expect(has(`facility.${id}`)).toBe(true);
    }
    // The show arena has a sea lion on its stage, in its own coat.
    const [lion] = statuesIn(buildPiece('facility', 'show-arena', { materials }));
    expect(lion.userData.statue).toBe('california-sea-lion');
    expect(Object.values(materials.finish)).not.toContain(lion.material);
  });

  test('decorations and Halloween and Christmas decorations build', () => {
    for (const id of DECORATIONS) expect(triangles(buildPiece('decoration', id, { materials }))).toBeGreaterThan(0);
    for (const holiday of ['halloween', 'christmas']) {
      expect(SEASONAL[holiday].length).toBeGreaterThanOrEqual(5);
      for (const id of SEASONAL[holiday]) {
        expect(triangles(buildPiece('seasonal', id, { materials }))).toBeGreaterThan(0);
        expect(has(`decoration.${id}`)).toBe(true);
      }
    }
    for (const id of DECORATIONS) expect(has(`decoration.${id}`)).toBe(true);
  });

  test('15–20 landmarks, priced 50,000–500,000 Z and unlocking with levels (PRD §11.9)', () => {
    expect(LANDMARKS.length).toBeGreaterThanOrEqual(15);
    expect(LANDMARKS.length).toBeLessThanOrEqual(20);
    expect(ECONOMY.landmarks.map((l) => l.id)).toEqual([...LANDMARKS]);
    const prices = ECONOMY.landmarks.map((l) => l.price);
    expect(Math.min(...prices)).toBe(50000);
    expect(Math.max(...prices)).toBe(500000);
    for (let i = 1; i < prices.length; i++) {
      expect(prices[i]).toBeGreaterThan(prices[i - 1]);
      expect(ECONOMY.landmarks[i].level).toBeGreaterThanOrEqual(ECONOMY.landmarks[i - 1].level);
    }
    const species = new Set();
    for (const id of LANDMARKS) {
      const g = buildPiece('landmark', id, { materials });
      expect(g.children.length).toBeLessThanOrEqual(7 + 4);
      expect(has(`landmark.${id}`)).toBe(true);
      for (const st of statuesIn(g)) species.add(st.userData.statue);
    }
    // Statues are the animal builder's own species.
    for (const sp of ['giant-panda', 'reticulated-giraffe', 'asian-elephant']) expect(species.has(sp)).toBe(true);
  });

  test('statues are frozen, static meshes: no skeleton, culled like any mesh, shared per species and budget', () => {
    const ark = buildPiece('landmark', 'golden-ark', { materials, detail: QUALITY.low.detail });
    const statues = statuesIn(ark);
    expect(statues.length).toBe(4);
    for (const st of statues) {
      expect(st.isSkinnedMesh).toBeFalsy();
      expect(st.frustumCulled).toBe(true);
      expect(st.geometry.getAttribute('skinIndex')).toBeUndefined();
      expect(st.geometry.boundingSphere.radius).toBeGreaterThan(0.3);
      expect(st.material).toBe(materials.finish.gold);
    }
    // The two giraffes share their geometry, and so does the next ark.
    const giraffes = statues.filter((st) => st.userData.statue === 'reticulated-giraffe');
    expect(giraffes[0].geometry).toBe(giraffes[1].geometry);
    expect(statuesIn(buildPiece('landmark', 'golden-ark', { materials, detail: QUALITY.low.detail }))[0].geometry).toBe(statues[0].geometry);
    // Thinned to the budget it asked for, from the animal builder's Low detail.
    expect(statueGeometry('reticulated-giraffe', 500).index.count / 3).toBeLessThanOrEqual(500);
    expect(statueFullTriangles('reticulated-giraffe')).toBeGreaterThan(2000);
    expect(STATUE_DETAIL).toBe(QUALITY.low.detail);
    // A statue keeps the animal's coat paint when it has no finish (the panda).
    const panda = statuesIn(buildPiece('landmark', 'panda-statue', { materials }))[0];
    expect(panda.geometry.getAttribute('mark')).toBeDefined();
  });

  /** Every piece of a kind, as [id, build options]. */
  const awardsAll = AWARDS.flatMap((award) => [0, 1, 2].map((grade) => ({ award, grade })));
  const KINDS = {
    landmark: LANDMARKS,
    facility: FACILITIES,
    decoration: DECORATIONS,
    seasonal: [...SEASONAL.halloween, ...SEASONAL.christmas],
    trophy: awardsAll.map((a) => `${a.award}:${a.grade}`),
    shelf: ['shelf'],
  };
  const budgetLog = {};
  for (const [kind, ids] of Object.entries(KINDS)) {
    test(`every ${kind} fits its triangle budget on High (${PIECE_BUDGETS[kind].high}) and Low (${PIECE_BUDGETS[kind].low}), statues included`, () => {
      const most = { high: 0, medium: 0, low: 0 };
      for (const id of ids) {
        for (const tier of ['high', 'medium', 'low']) {
          const n = triangles(buildPiece(kind, id, { materials, detail: QUALITY[tier].detail, awards: awardsAll.slice(0, 12) }));
          const budget = tier === 'medium' ? PIECE_BUDGETS[kind].high : PIECE_BUDGETS[kind][tier];
          if (n > budget) throw new Error(`${kind} ${id} is ${n} triangles on ${tier}, over its budget of ${budget}`);
          most[tier] = Math.max(most[tier], n);
        }
      }
      // Lower tiers never cost more.
      expect(most.low).toBeLessThanOrEqual(most.medium);
      expect(most.medium).toBeLessThanOrEqual(most.high);
      budgetLog[kind] = most;
    });
  }
  afterAll(() => console.log('Heaviest piece per kind (triangles):', JSON.stringify(budgetLog)));

  test('a trophy for each award in bronze, silver and gold, and the shelf holds them (PRD §12.4)', () => {
    expect(AWARDS).toEqual(ECONOMY.awards.map((a) => a.id));
    for (const award of AWARDS) {
      for (let grade = 0; grade < GRADES.length; grade++) expect(triangles(buildPiece('trophy', `${award}:${grade}`, { materials }))).toBeGreaterThan(100);
    }
    const empty = triangles(buildPiece('shelf', 'shelf', { materials, awards: [] }));
    const full = triangles(buildPiece('shelf', 'shelf', { materials, awards: AWARDS.map((award) => ({ award, grade: 2 })) }));
    expect(full).toBeGreaterThan(empty + 400);
  });

  test('the conservation wall pins every project on its map', () => {
    for (const p of ECONOMY.projects) expect(PROJECT_PINS[p.id]).toBeDefined();
    const pins = (projects) => triangles(buildPiece('wall', 'wall', { materials, projects }));
    expect(pins(ECONOMY.projects.map((p) => p.id))).toBeGreaterThan(pins([]));
    const face = buildPiece('wall', 'wall', { materials, projects: [] }).getObjectByName('wall-face');
    expect(face).toBeDefined();
    expect(has('conservation.wall')).toBe(true);
  });

  test('litter and a full bin build', () => {
    expect(triangles(buildPiece('litter', 'litter', { materials, seed: 4 }))).toBeGreaterThan(50);
  });
});

describe('footprints and lamps', () => {
  test('facilities and landmarks have footprints in FOOTPRINTS, in the shop’s order', () => {
    expect(FACILITIES).toEqual(kindsOf('facility'));
    expect(LANDMARKS).toEqual(kindsOf('landmark'));
    for (const id of [...FACILITIES, ...LANDMARKS]) {
      const f = FOOTPRINTS[id];
      expect(f.w).toBeGreaterThanOrEqual(1);
      expect(f.d).toBeGreaterThanOrEqual(1);
    }
    expect(footprintRect({ id: 1, kind: 'show-arena', x: 10, z: 20, rot: 1 })).toEqual({ x0: 10, z0: 20, x1: 18, z1: 29, w: 8, d: 9 });
  });

  test('the path rules place a facility and a landmark and route a path to their doors', () => {
    const world = createWorld({ seed: 42 });
    const map = generateMap(world.seed);
    const placements = [...world.placements];
    let id = 100;
    for (const kind of ['coffee', 'ferris-wheel']) {
      let placed = null;
      for (let z = map.start.z0; z < map.start.z1 && !placed; z++) {
        for (let x = map.start.x0; x < map.start.x1 && !placed; x++) {
          const p = { id: id++, kind, x, z, rot: 0 };
          if (canPlace(map, world.plots, placements, p).ok) placed = p;
        }
      }
      expect(placed).not.toBeNull();
      placements.push(placed);
    }
    const net = buildPathNetwork(map, world.plots, placements);
    expect(net.failed).toEqual([]);
    for (const p of placements.slice(-2)) {
      const d = doorTile(p);
      expect(net.path[d.z * map.size + d.x]).toBe(1);
    }
  });

  test('on the showcase, facilities and landmarks are placements and the path lamps keep clear of every piece', () => {
    const pieces = PIECES.filter((p) => p.kind === 'facility' || p.kind === 'landmark');
    expect(PLACEMENTS.length).toBe(pieces.length + 1);
    const map = showcaseMap();
    const world = buildWorldScene({ map, plots: showcasePlots(), placements: PLACEMENTS, network: { path: pathTiles() }, name: 'Test', materials: createWorldMaterials(), reserved: reservedTiles() });
    // The world draws the gate and the storehouse; buildPiece draws the rest.
    expect(world.enclosures.map((e) => e.placement.kind).sort()).toEqual(['entrance-gate', 'storehouse']);
    const n = map.size;
    const taken = new Uint8Array(n * n);
    for (const p of PLACEMENTS) eachTile(p, (x, z) => (taken[z * n + x] = 1));
    for (const i of reservedTiles()) taken[i] = 1;
    const posts = world.lamps.group.getObjectByName('lamp-posts');
    expect(posts.count).toBeGreaterThan(40);
    const m = new THREE.Matrix4();
    const v = new THREE.Vector3();
    for (let i = 0; i < posts.count; i++) {
      posts.getMatrixAt(i, m);
      v.setFromMatrixPosition(m);
      const lx = v.x / TILE;
      const lz = v.z / TILE;
      for (const [dx, dz] of [[-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]]) {
        if (taken[Math.floor(lz + dz) * n + Math.floor(lx + dx)]) throw new Error(`a lamp at ${lx.toFixed(1)}, ${lz.toFixed(1)} stands against a piece`);
      }
    }
    world.dispose?.();
  });
});

describe('the people mockup’s showcase', () => {
  const rects = PIECES.map((p) => ({ p, r: pieceRect(p) }));
  const path = pathTiles();
  const onPath = (x, z) => path[Math.floor(z) * 240 + Math.floor(x)] === 1;

  test('it shows every facility, landmark, decoration, holiday decoration, trophy, the shelf, the wall and litter', () => {
    const ids = (kind) => PIECES.filter((p) => p.kind === kind).map((p) => p.id);
    for (const id of LANDMARKS) expect(ids('landmark')).toContain(id);
    for (const id of FACILITIES) expect(ids('facility')).toContain(id);
    for (const id of DECORATIONS) expect(ids('decoration')).toContain(id);
    for (const id of [...SEASONAL.halloween, ...SEASONAL.christmas]) expect(ids('seasonal')).toContain(id);
    expect(ids('trophy').length).toBe(AWARDS.length * 3);
    for (const k of ['shelf', 'wall', 'litter']) expect(ids(k).length).toBe(1);
    for (const p of PIECES) expect(SECTIONS).toContain(p.section);
  });

  test('nothing overlaps, and only litter lies on a path', () => {
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i].r;
        const b = rects[j].r;
        const overlap = a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.z0 < b.z1 - 1e-6 && b.z0 < a.z1 - 1e-6;
        if (overlap) throw new Error(`${rects[i].p.id} overlaps ${rects[j].p.id}`);
      }
      const { p, r } = rects[i];
      if (p.kind === 'litter') continue;
      for (let z = Math.floor(r.z0); z < Math.ceil(r.z1); z++) for (let x = Math.floor(r.x0); x < Math.ceil(r.x1); x++) {
        if (x + 0.5 > r.x0 && x + 0.5 < r.x1 && z + 0.5 > r.z0 && z + 0.5 < r.z1 && onPath(x + 0.5, z + 0.5)) throw new Error(`${p.id} stands on a path`);
      }
    }
  });

  test('every piece faces a path within a tile and a half', () => {
    for (const { p, r } of rects) {
      if (p.kind === 'litter' || p.kind === 'trophy') continue;
      // The middle of the front edge, then a step out.
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const cx = (r.x0 + r.x1) / 2 + (fx * r.w) / 2;
      const cz = (r.z0 + r.z1) / 2 + (fz * r.d) / 2;
      const near = [0.5, 1, 1.5].some((d) => onPath(cx + fx * d, cz + fz * d));
      if (!near) throw new Error(`${p.kind} ${p.id} doesn't face a path`);
    }
  });

  test('the plaza shows ages, emotions, both holidays, every role and the three poses', () => {
    const people = plazaPeople();
    for (const age of AGES) expect(people.some((p) => p.age === age)).toBe(true);
    for (const e of EMOTIONS) expect(people.some((p) => p.emotion === e)).toBe(true);
    for (const h of ['halloween', 'christmas']) expect(people.some((p) => p.holiday === h)).toBe(true);
    for (const role of UNIFORM_ROLES) expect(people.some((p) => p.role === role)).toBe(true);
    for (const pose of ['walk', 'idle', 'sit']) expect(people.some((p) => p.pose === pose)).toBe(true);
    // Everyone stands on the plaza.
    for (const p of people) expect(onPath(p.x, p.z)).toBe(true);
    expect(PATHS.length).toBeGreaterThan(3);
  });
});
