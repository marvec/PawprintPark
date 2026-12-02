// People in the game (milestone 8): a capped walking sample of the crowd (PRD §10.1), their emotion icons, the staff
// at work (PRD §9) and the litter on the paths, drawn with the approved M7 figures (crowd.js), looks
// (people-looks.js) and icons (emotions.js).
//
// The core counts the crowd as a whole; this layer shows as many visitors as are in the park, up to the tier's cap.
// They walk the path network tile by tile, sit on benches and stop at the enclosures; each shows an emotion icon (or
// none) from the crowd's mix, which is refreshed every in-game hour. Staff on shift walk the keeper's grid to their
// last task and work there; guards patrol their enclosures. On the welfare inspector's visit (PRD §13.3) the inspector
// walks from enclosure to enclosure; during a real-world holiday (PRD §13.5) visitors wear its outfits; near an animal
// on the loose (PRD §13.2) they hurry away.

import * as THREE from 'three';
import { enclosuresOf } from '../../core/care.js';
import { frameOf, gateTile } from '../../core/enclosure.js';
import { findRoute, fits, followRoute, KEEPER_SPEED } from '../../core/keeper.js';
import { doorTile, footprintRect } from '../../core/paths.js';
import { createRng, hashString } from '../../core/rng.js';
import { onShift, zoneOf } from '../../core/staff.js';
import { HOURS_PER_DAY, MINUTES_PER_HOUR } from '../../core/time.js';
import { emotionFor, emotionMix } from '../../core/visitors.js';
import { chooseDrawn } from '../../core/drawing.js';
import { DRAW } from '../../data/quality.js';
import { CROWD_UNIFORMS, createCrowd, createCrowdMaterials, createPeopleGeometries } from './crowd.js';
import { createEmotionIcons } from './emotions.js';
import { addLitterBit } from './facilities.js';
import { groundY, TILE } from './index.js';
import { createKit } from './kit.js';
import { staffLook, visitorLook } from './people-looks.js';
import { pieceFrame } from './zoo-pieces.js';

/** Staff figures are cheap instances: they're drawn as far out as the animals' stand-ins, up to the staff budget. */
const STAFF_DRAW = { ...DRAW, full: DRAW.standin };

/** Litter drawn on the paths at most (the core may count more). */
export const LITTER_DRAWN = 90;
/** A task older than this (in-game minutes) is done; the employee looks for the next one. */
const TASK_MINUTES = 3 * MINUTES_PER_HOUR;

/** The top of a person's head (metres above their feet), for the emotion icon. */
export function headTop(look, pose) {
  const top = (1.3 + 0.4 * look.shape.head) * look.shape.height;
  return top - (pose === 'sit' ? 0.4 * look.shape.height : 0) + (look.items.some((i) => /hat|antlers|balloon/.test(i)) ? 0.25 : 0);
}

/**
 * @param {{ map: import('../../core/map.js').GameMap, materials: ReturnType<typeof import('./kit.js').createWorldMaterials>,
 *   detail: number, cap: number, shadows: boolean, atlas: THREE.Texture | null, holiday?: string | null }} opts `cap` is the
 *   tier's `visitorCap`; `atlas` the emotion icons' painted atlas (null in tests); `holiday` the outfits they wear;
 *   `floorY(x, z)` the height feet stand at (paths and enclosure ground lie a little above the terrain)
 */
export function createZooPeople({ map, materials, detail, cap, shadows, atlas, holiday = null, staffBudget = Infinity, floorY = (x, z) => groundY(map, x, z) }) {
  const n = map.size;
  const group = new THREE.Group();
  group.name = 'people';
  const geometries = createPeopleGeometries(detail);
  const crowdMaterials = createCrowdMaterials();
  let visitors = createCrowd({ capacity: Math.max(1, cap), geometries, materials: crowdMaterials, name: 'visitors', shadows });
  const iconLayer = createEmotionIcons({ capacity: Math.max(1, cap), atlas });
  group.add(visitors.group, iconLayer.mesh);

  // ---- The path network, as a tile graph ----------------------------------------------------------------------

  /** @type {number[]} */
  let pathTiles = [];
  let isPath = new Uint8Array(0);
  let seats = [];
  let views = [];
  function setNetwork(state, network) {
    isPath = network.path;
    pathTiles = [];
    for (let i = 0; i < isPath.length; i++) if (isPath[i]) pathTiles.push(i);
    // Two seats per bench, facing its front.
    seats = [];
    for (const p of state.placements) {
      if (p.kind !== 'bench') continue;
      const f = pieceFrame(map, p);
      for (const side of [-0.45, 0.45]) seats.push({ x: f.x + Math.cos(f.yaw) * side - Math.sin(f.yaw) * 0.15, y: f.y, z: f.z - Math.sin(f.yaw) * side - Math.cos(f.yaw) * 0.15, yaw: f.yaw });
    }
    // Viewing spots: the path tile in front of each enclosure, looking in.
    views = [];
    for (const p of enclosuresOf(state)) {
      const d = doorTile(p);
      if (!isPath[d.z * n + d.x]) continue;
      views.push({ x: (d.x + 0.5) * TILE, z: (d.z + 0.5) * TILE, yaw: (p.rot * Math.PI) / 2 + Math.PI });
    }
    for (const w of walkers) placeOnPath(w);
  }
  const neighbours = (i) => [i + 1, i - 1, i + n, i - n].filter((j) => j >= 0 && j < isPath.length && isPath[j] && Math.abs((j % n) - (i % n)) <= 1);

  // ---- Visitors -------------------------------------------------------------------------------------------------

  /**
   * The sample: each walker has a seed, a look and a habit (walk, sit on a bench, stop at an enclosure), and walks
   * from tile to tile along the paths.
   */
  const walkers = Array.from({ length: cap }, (_, i) => {
    const seed = hashString(`visitor:${i}`);
    const look = visitorLook(seed, { holiday: holiday ?? 'none' });
    const habit = seed % 10 < 2 ? 'sit' : seed % 10 < 4 ? 'view' : 'walk';
    const w = { i, seed, look, habit, speed: 0.75 + ((seed >>> 8) % 50) / 100, side: (((seed >>> 4) % 100) / 100 - 0.5) * 1.1, from: -1, to: -1, prev: -1, t: 0, step: 0, emotion: null, x: 0, z: 0, yaw: 0, pose: 'walk', shown: false, lat: 0.5, dx: 0, dz: 1, moving: false, stuck: 0, iconAt: -Infinity };
    w.index = visitors.add(look, { pose: 'walk', phase: seed * 0.53, speed: w.speed * 1.4, hidden: true });
    return w;
  });

  function placeOnPath(w) {
    if (!pathTiles.length) return;
    w.from = pathTiles[hashString(`${w.seed}:start`) % pathTiles.length];
    w.prev = -1;
    w.to = nextTile(w);
    w.t = ((w.seed >>> 3) % 100) / 100;
  }

  /** The next tile: onward along the path, turning by the walker's seed at crossings; back at a dead end. */
  function nextTile(w) {
    const list = neighbours(w.from);
    const ahead = list.filter((j) => j !== w.prev);
    let pick = ahead.length ? ahead : list;
    if (!pick.length) return w.from;
    // Near an animal on the loose, away from it (turning back if need be).
    if (loose.length && nearestLoose(((w.from % n) + 0.5) * TILE, (Math.floor(w.from / n) + 0.5) * TILE) < PANIC_RADIUS) {
      const away = (j) => nearestLoose(((j % n) + 0.5) * TILE, (Math.floor(j / n) + 0.5) * TILE);
      const best = Math.max(...list.map(away));
      pick = list.filter((j) => away(j) >= best);
    }
    w.step++;
    return pick[hashString(`${w.seed}:${w.step}`) % pick.length];
  }

  /** Dresses the sample for a holiday (or none): the visitors' layer is built again with the new looks. */
  function setHoliday(h) {
    holiday = h;
    group.remove(visitors.group);
    visitors.dispose();
    visitors = createCrowd({ capacity: Math.max(1, cap), geometries, materials: crowdMaterials, name: 'visitors', shadows });
    group.add(visitors.group);
    for (const w of walkers) {
      w.look = visitorLook(w.seed, { holiday: h ?? 'none' });
      w.index = visitors.add(w.look, { pose: 'walk', phase: w.seed * 0.53, speed: w.speed * 1.4, hidden: true });
      w.shown = false;
    }
  }

  /**
   * Visitors this close (metres) to an animal on the loose hurry away from it (PRD §13.2); the ones closer than
   * `FLED_RADIUS` have left.
   */
  const PANIC_RADIUS = 18;
  const FLED_RADIUS = 9;
  /** Animals on the loose (metres), for the walkers this frame. */
  let loose = [];
  const nearestLoose = (x, z) => loose.reduce((best, l) => Math.min(best, Math.hypot(l.x - x, l.z - z)), Infinity);

  let mix = null;
  let mixHour = -1;
  /** Real seconds, for the icons' pop-ups (the animation time slows down with reduced motion). */
  let clock = 0;
  /** Where the mouse points (metres), or null: the visitors around it show their moods. */
  let hover = null;

  // How the walking sample shares the paths (a path is one 2 m tile wide). Everyone keeps to their right of the
  // middle, so people walking towards each other pass; someone in the way is stepped round, or, with no room,
  // followed more slowly.
  /** Metres from the middle of the path a walker keeps to, the least and the most. */
  const LANE = { min: 0.3, max: 0.7 };
  /** The furthest from the middle anyone steps (the kerbs are at 1 m). */
  const LANE_EDGE = 0.8;
  /** Two people closer than this side by side are in each other's way. */
  const ROOM = 0.6;
  /** How far ahead a walker looks (metres). */
  const LOOK_AHEAD = 1.6;
  /** Sideways steps, metres a second. */
  const SIDESTEP = 1.2;
  /** At most this many people in a row at the fence, and two rows: the rest walk on. */
  const VIEW_ROW = 5;
  const VIEW_SPACING = 0.75;
  /** The rows' distance from the middle of the path, towards the enclosure (+) and away (−). */
  const VIEW_ROWS = [0.45, -0.2];

  // Emotion icons (PRD §10.1) pop up when a visitor's mood changes and fade again, so a few show at a time; the
  // mouse shows the moods of the visitors around it. A visitor's mood holds for MOOD_HOURS in-game hours.
  const MOOD_HOURS = 4;
  /** Seconds an icon shows after a change, and its pop in and out. */
  const ICON_SECONDS = 3.5;
  const ICON_POP = 0.2;
  /** At most this share of the visitors shown (and never fewer than ICON_MIN) show a mood at once. */
  const ICON_SHARE = 0.12;
  const ICON_MIN = 6;
  /** Visitors this close to the mouse (metres) show their mood. */
  const HOVER_RADIUS = 4;

  /** Everyone shown last frame (visitors, staff, the keeper), by 2 m cell, for walkers to keep clear of. */
  const occupied = new Map();
  const cellKey = (x, z) => Math.floor(x / 2) * 4096 + Math.floor(z / 2);
  function occupy(o) {
    const k = cellKey(o.x, o.z);
    const list = occupied.get(k);
    if (list) list.push(o);
    else occupied.set(k, [o]);
  }
  function near(x, z, fn) {
    const cx = Math.floor(x / 2);
    const cz = Math.floor(z / 2);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of occupied.get((cx + i) * 4096 + cz + j) ?? []) fn(o);
  }

  /** A visitor's mood now: the crowd's mix, drawn again every MOOD_HOURS hours on the visitor's own beat. */
  function moodOf(w, hour) {
    const beat = Math.floor((hour + (w.seed % MOOD_HOURS)) / MOOD_HOURS);
    return emotionFor(mix, (w.seed ^ Math.imul(beat, 0x9e3779b1)) >>> 0);
  }

  /** The icon's size now (0 hidden … 1), from when it popped up. */
  function iconScale(w) {
    const age = clock - w.iconAt;
    if (age < 0 || age > ICON_SECONDS) return 0;
    if (reducedIcons) return 1;
    const pop = Math.min(1, age / ICON_POP, (ICON_SECONDS - age) / ICON_POP);
    return pop * pop * (3 - 2 * pop);
  }
  let reducedIcons = false;

  /** Shows `count` visitors (the first ones of the sample), walking, sitting or looking at the animals. */
  function stepVisitors(state, count, dt, others) {
    clock += dt;
    const hour = Math.floor(state.clock.minute / MINUTES_PER_HOUR);
    if (hour !== mixHour) {
      const first = mixHour < 0;
      mixHour = hour;
      mix = emotionMix(state);
      for (const w of walkers) {
        const e = moodOf(w, hour);
        // A changed mood pops up (spread over a few seconds); not the moods a zoo opens with.
        if (!first && e && e !== w.emotion && w.shown) w.iconAt = clock + ((w.seed >>> 5) % 1000) / 400;
        w.emotion = e;
      }
    }
    // Who stands where (last frame's visitors, this frame's staff and keeper), for keeping clear.
    occupied.clear();
    for (const w of walkers) if (w.shown) occupy(w);
    for (const o of others) occupy(o);
    const viewSlots = new Map();
    let seat = 0;
    let view = 0;
    let icons = 0;
    const iconCap = Math.max(ICON_MIN, Math.round(count * ICON_SHARE));
    loose = state.animals.filter((a) => a.escape).map((a) => ({ x: a.escape.x * TILE, z: a.escape.z * TILE }));
    for (const w of walkers) {
      // Those right by an animal on the loose flee the zoo (until it's caught).
      if (!loose.length) w.fled = false;
      else if (w.shown && nearestLoose(w.x, w.z) < FLED_RADIUS) w.fled = true;
      const show = w.i < count && pathTiles.length > 0 && !w.fled;
      if (!show) {
        if (w.shown) {
          visitors.place(w.index, { hidden: true });
          iconLayer.hide(w.i);
          w.shown = false;
        }
        continue;
      }
      const appearing = !w.shown;
      w.shown = true;
      let pose = 'walk';
      let y = 0;
      let tx;
      let tz;
      let yaw = w.yaw;
      // Near an animal on the loose everyone hurries along; nobody sits or stops to look.
      const panic = loose.length > 0 && nearestLoose(w.x, w.z) < PANIC_RADIUS;
      // Tired visitors sit if there's a bench free; some always do. Others stop at an enclosure, a few in two rows.
      const s = !panic && (w.habit === 'sit' || w.emotion === 'tired') && seat < seats.length ? seats[seat++] : null;
      let v = null;
      let slot = 0;
      if (!panic && !s && w.habit === 'view' && views.length) {
        const at = (view++ + w.seed) % views.length;
        slot = viewSlots.get(at) ?? 0;
        if (slot < VIEW_ROW * VIEW_ROWS.length) {
          v = views[at];
          viewSlots.set(at, slot + 1);
        }
      }
      if (s) {
        tx = s.x;
        tz = s.z;
        yaw = s.yaw;
        y = s.y;
        pose = 'sit';
      } else if (v) {
        // In a row at the fence: the middle first, then either side; a second row behind.
        const col = slot % VIEW_ROW;
        const along = (col % 2 ? 1 : -1) * Math.ceil(col / 2) * VIEW_SPACING + (((w.seed >>> 7) % 21) - 10) * 0.01;
        const into = VIEW_ROWS[Math.floor(slot / VIEW_ROW)];
        const fx = Math.sin(v.yaw);
        const fz = Math.cos(v.yaw);
        tx = v.x + fz * along + fx * into;
        tz = v.z - fx * along + fz * into;
        yaw = v.yaw;
        pose = w.emotion === 'wowed' ? 'cheer' : 'idle';
      } else {
        const ax = (w.from % n) + 0.5;
        const az = Math.floor(w.from / n) + 0.5;
        const bx = (w.to % n) + 0.5;
        const bz = Math.floor(w.to / n) + 0.5;
        let dx = bx - ax;
        let dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len > 0.01) {
          dx /= len;
          dz /= len;
          yaw = Math.atan2(dx, dz);
        } else {
          dx = Math.sin(w.yaw);
          dz = Math.cos(w.yaw);
        }
        // The right of the walking direction is (−dz, dx). Everyone close by pushes sideways; someone right in front
        // slows them down; someone further ahead in the way (coming towards them, slower or standing) is stepped round.
        const lane = LANE.min + (LANE.max - LANE.min) * (((w.seed >>> 4) % 100) / 100);
        let goal = lane;
        let push = 0;
        let slow = 1;
        let blockF = Infinity;
        near(w.x, w.z, (o) => {
          if (o === w) return;
          const rx = o.x - w.x;
          const rz = o.z - w.z;
          const f = rx * dx + rz * dz;
          const side = -rx * dz + rz * dx;
          const across = Math.abs(side);
          if (across >= ROOM) return;
          if (Math.abs(f) < 0.5) push += (side > 0 || (side === 0 && w.seed & 1) ? -1 : 1) * (ROOM - across);
          if (f <= 0.05) return;
          if (f < 0.65 && across < ROOM * 0.75) slow = Math.min(slow, Math.max(0, (f - 0.3) / 0.35));
          if (f > LOOK_AHEAD || f >= blockF) return;
          // Someone walking the same way at least as fast is pulling away.
          if (o.moving && o.dx * dx + o.dz * dz > 0.5 && o.speed >= w.speed * 0.95) return;
          blockF = f;
          // Step to whichever side of them needs less, staying on the path.
          const them = w.lat + side;
          const options = [them - ROOM, them + ROOM].filter((l) => Math.abs(l) <= LANE_EDGE);
          goal = options.length ? options.reduce((p, q) => (Math.abs(p - w.lat) <= Math.abs(q - w.lat) ? p : q)) : side > 0 ? -LANE_EDGE : LANE_EDGE;
        });
        // Held up for long (a crowd with no room): shuffle on through.
        w.stuck = slow < 0.2 ? w.stuck + dt : 0;
        if (w.stuck > 2.5) slow = 0.4;
        const v = Math.max(-SIDESTEP, Math.min(SIDESTEP, (goal - w.lat) * 3 + push * 6));
        w.lat = Math.max(-LANE_EDGE, Math.min(LANE_EDGE, w.lat + v * dt));
        w.t += (w.speed * slow * (panic ? 3 : 1) * dt) / TILE;
        while (w.t >= 1) {
          w.t -= 1;
          w.prev = w.from;
          w.from = w.to;
          w.to = nextTile(w);
        }
        const cx = (w.from % n) + 0.5 + ((w.to % n) + 0.5 - ((w.from % n) + 0.5)) * w.t;
        const cz = Math.floor(w.from / n) + 0.5 + (Math.floor(w.to / n) - Math.floor(w.from / n)) * w.t;
        tx = cx * TILE - dz * w.lat;
        tz = cz * TILE + dx * w.lat;
        w.dx = dx;
        w.dz = dz;
      }
      // Ease towards the spot (no jumps where the path turns); someone appearing or far off is put there.
      const gap = Math.hypot(tx - w.x, tz - w.z);
      if (appearing || gap > 3) {
        w.x = tx;
        w.z = tz;
        w.yaw = yaw;
      } else {
        const k = Math.min(1, dt * 8);
        w.x += (tx - w.x) * k;
        w.z += (tz - w.z) * k;
        const turn = Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw));
        w.yaw += turn * Math.min(1, dt * 7);
      }
      w.moving = pose === 'walk';
      if (!y) y = floorY(w.x, w.z);
      w.pose = pose;
      visitors.place(w.index, { x: w.x, y, z: w.z, yaw: w.yaw, pose, hidden: false });
      // The mood: just after it changed, or under the mouse.
      let size = w.emotion ? iconScale(w) : 0;
      if (w.emotion && hover && Math.hypot(w.x - hover.x, w.z - hover.z) < HOVER_RADIUS) size = 1;
      if (size > 0 && icons < iconCap) {
        icons++;
        iconLayer.show(w.i, w.x, y + headTop(w.look, pose), w.z, w.emotion, size);
      } else iconLayer.hide(w.i);
    }
    visitors.update();
    iconLayer.update();
  }

  // ---- Staff ------------------------------------------------------------------------------------------------------

  /** @type {ReturnType<typeof createCrowd> | null} */
  let staffCrowd = null;
  let staffKey = '';
  /** The figures by employee id: where they are (tiles), their route and its target. */
  const figures = new Map();

  /** Where an employee is heading (tiles) and what they do there. */
  function targetOf(state, m, grid, hour) {
    const minute = state.clock.minute;
    if (m.role === 'inspector') {
      // The inspector looks at each enclosure in turn, from the path in front, half an hour each.
      const list = enclosuresOf(state);
      if (!list.length) return wander(m, hour);
      const p = list[(Math.floor(minute / 30) + m.seed) % list.length];
      return { key: `door:${p.id}`, ...doorSpot(p, m, grid), pose: 'idle' };
    }
    const zone = zoneOf(state, m);
    if (m.role === 'guard') {
      // Patrol: the front of a zone enclosure, a new one every hour.
      if (!zone.length) return wander(m, hour);
      const p = zone[(hour + m.id) % zone.length];
      return { key: `door:${p.id}`, ...doorSpot(p, m, grid), pose: 'idle' };
    }
    const task = m.task && minute - m.task.minute < TASK_MINUTES ? m.task : null;
    const p = task?.enclosure != null ? state.placements.find((q) => q.id === task.enclosure) : null;
    if (!p) return { ...wander(m, hour), pose: task ? 'work' : 'idle' };
    if (p.kind !== 'enclosure') return { key: `door:${p.id}`, ...doorSpot(p, m, grid), pose: 'work' };
    // Inside the enclosure, a tile in from the keeper's gate (like the keeper's quick-travel).
    const g = gateTile(p);
    const f = frameOf(p);
    const [ix, iz] = f.toMap(((m.id % 3) - 1) * 1.2, f.d / 2 - 1.5);
    const r = footprintRect(p);
    const x = Math.min(r.x1 - 1.5, Math.max(r.x0 + 1.5, ix));
    const z = Math.min(r.z1 - 1.5, Math.max(r.z0 + 1.5, iz));
    return fits(grid, n, x, z) ? { key: `in:${p.id}`, x, z, pose: 'work' } : { key: `gate:${p.id}`, x: g.x + 0.5, z: g.z + 0.5, pose: 'work' };
  }

  /**
   * Where someone stands at a placement's door (tiles): beside the visitors' rows at the fence, each employee on their
   * own spot, so two at the same door don't stand in each other. The door tile itself if that spot isn't walkable.
   */
  function doorSpot(p, m, grid) {
    const d = doorTile(p);
    const yaw = (p.rot * Math.PI) / 2 + Math.PI;
    const k = Math.abs(m.id) + 1;
    const along = (k % 2 ? 1 : -1) * (1.15 + 0.4 * (Math.floor(k / 2) % 3));
    const into = 0.2;
    const x = d.x + 0.5 + Math.cos(yaw) * along + Math.sin(yaw) * into;
    const z = d.z + 0.5 - Math.sin(yaw) * along + Math.cos(yaw) * into;
    return fits(grid, n, x, z) ? { x, z } : { x: d.x + 0.5, z: d.z + 0.5 };
  }

  /** A path tile to stroll to, a new one every hour. */
  function wander(m, hour) {
    if (!pathTiles.length) return { key: 'none', x: -1, z: -1, pose: 'idle' };
    const t = pathTiles[hashString(`${m.seed}:${hour}`) % pathTiles.length];
    return { key: `path:${t}`, x: (t % n) + 0.5, z: Math.floor(t / n) + 0.5, pose: 'idle' };
  }

  /** Where a new figure appears: the staff quarters for the night shift, else the storehouse, else the gate. */
  /** The inspector arrives at the gate. */
  function gateSpot(state) {
    const gate = state.placements.find((p) => p.kind === 'entrance-gate');
    const d = gate ? doorTile(gate) : { x: n / 2, z: n / 2 };
    return { x: d.x + 0.5, z: d.z + 0.5 };
  }

  function spawn(state, m) {
    const at = state.placements.find((p) => p.kind === (m.night ? 'quarters' : 'storehouse')) ?? state.placements.find((p) => p.kind === 'storehouse') ?? state.placements.find((p) => p.kind === 'entrance-gate');
    const d = doorTile(at);
    return { x: d.x + 0.5, z: d.z + 0.5 };
  }

  /** Last frame's staff choices, for the selection's margins. */
  let staffChoices = new Map();
  /** Staff on shift and drawn now, and all on shift. */
  let staffShown = 0;
  let staffOn = 0;

  function stepStaff(state, grid, dt, inspector, camera) {
    const hour = Math.floor(state.clock.minute / MINUTES_PER_HOUR);
    const shift = (state.staff ?? []).filter((m) => onShift(m, hour % HOURS_PER_DAY));
    // The welfare inspector walks round like staff while they visit.
    if (inspector) shift.push({ id: -1, role: 'inspector', seed: hashString(`${state.seed}:inspector:${inspector.year}`), night: false });
    staffOn = shift.length;
    // Staff follow the animals' rule with a smaller budget (PRD §17.1): the nearest the camera's focus, on screen; the
    // inspector first. Where someone is: their figure, or where they're heading.
    const targets = new Map(shift.map((m) => [m.id, targetOf(state, m, grid, hour)]));
    const items = shift.map((m) => {
      const f = figures.get(m.id);
      const to = targets.get(m.id);
      const at = f ? f.k : to.x >= 0 ? to : spawn(state, m);
      return { id: m.id, x: at.x * TILE, y: floorY(at.x * TILE, at.z * TILE), z: at.z * TILE, r: 1, selected: m.role === 'inspector' };
    });
    const sel = camera
      ? chooseDrawn(items, camera, { budget: staffBudget, standins: false }, staffChoices, STAFF_DRAW)
      : { choices: new Map(items.map((it, i) => [it.id, { mode: i < staffBudget ? 'full' : 'none' }])) };
    staffChoices = sel.choices;
    const on = shift.filter((m) => staffChoices.get(m.id)?.mode === 'full');
    staffShown = on.length;
    const key = on.map((m) => `${m.id}:${m.role}`).join(',');
    if (key !== staffKey) {
      staffKey = key;
      if (staffCrowd) {
        group.remove(staffCrowd.group);
        staffCrowd.dispose();
      }
      staffCrowd = createCrowd({ capacity: Math.max(1, on.length), geometries, materials: crowdMaterials, name: 'staff', shadows });
      group.add(staffCrowd.group);
      const keep = new Set(on.map((m) => m.id));
      for (const id of [...figures.keys()]) if (!keep.has(id)) figures.delete(id);
      for (const m of on) {
        const look = staffLook(m.role, m.seed);
        // Someone coming into view appears where they're heading (the inspector at the gate when they arrive).
        const to = targets.get(m.id);
        const start = m.role === 'inspector' && !figures.size ? gateSpot(state) : to.x >= 0 ? { x: to.x, z: to.z } : spawn(state, m);
        const cur = figures.get(m.id) ?? { k: { ...start, facing: 0 }, route: [], target: '', pose: 'idle', role: m.role };
        cur.index = staffCrowd.add(look, { pose: 'idle', phase: m.seed * 0.31 });
        figures.set(m.id, cur);
      }
    }
    for (const m of on) {
      const f = figures.get(m.id);
      const to = targets.get(m.id);
      if (to.key !== f.target) {
        f.target = to.key;
        f.route = to.x < 0 ? [] : (findRoute(grid, n, f.k.x, f.k.z, to.x, to.z) ?? []);
      }
      if (f.route.length) f.route = followRoute(f.k, grid, n, f.route, KEEPER_SPEED * 0.8 * dt);
      f.pose = f.route.length ? 'walk' : to.pose;
      const x = f.k.x * TILE;
      const z = f.k.z * TILE;
      staffCrowd.place(f.index, { x, y: floorY(x, z), z, yaw: f.k.facing ?? 0, pose: f.pose });
    }
    staffCrowd?.update();
  }

  // ---- Litter -----------------------------------------------------------------------------------------------------

  let litter = null;
  let litterCount = -1;
  function syncLitter(state, force) {
    const count = Math.min(LITTER_DRAWN, Math.floor(state.crowd?.litter ?? 0));
    if (!force && Math.abs(count - litterCount) < 3 && !(count === 0 && litterCount > 0)) return;
    litterCount = count;
    dropLitter();
    if (!count || !pathTiles.length) return;
    const kits = { solid: createKit(), smooth: createKit() };
    for (let i = 0; i < count; i++) {
      const rng = createRng(hashString(`${state.seed}:litter:${i}`));
      const tile = pathTiles[Math.floor(rng.next() * pathTiles.length)];
      const x = ((tile % n) + rng.range(0.15, 0.85)) * TILE;
      const z = (Math.floor(tile / n) + rng.range(0.15, 0.85)) * TILE;
      addLitterBit(kits, rng, { x, y: groundY(map, x, z) + 0.06, z });
    }
    litter = new THREE.Group();
    litter.name = 'litter';
    for (const [kit, mat, name] of [[kits.solid, materials.flat, 'solid'], [kits.smooth, materials.smooth, 'smooth']]) {
      const mesh = kit.mesh(mat, { name, shadows: false });
      if (mesh) litter.add(mesh);
    }
    group.add(litter);
  }
  function dropLitter() {
    if (!litter) return;
    group.remove(litter);
    litter.traverse((o) => o.isMesh && o.geometry.dispose());
    litter = null;
  }

  return {
    group,
    /** After the world changed (paths, benches, enclosures): the walkers start again on the new paths. */
    setNetwork(state, network) {
      setNetwork(state, network);
      syncLitter(state, true);
      mixHour = -1;
    },
    /**
     * One frame: the visitors in the park (up to the cap), the staff on shift and the litter.
     * @param {number} t animation time (seconds)
     */
    update(state, grid, t, dt, { inspector = null, camera = null, keeper = null, pointer = null, reduced = false } = {}) {
      CROWD_UNIFORMS.uPeopleTime.value = t;
      iconLayer.uniforms.uTime.value = t;
      hover = pointer;
      reducedIcons = reduced;
      // The staff and the keeper, for the visitors to keep clear of (where the staff were last frame).
      const others = [];
      for (const f of figures.values()) others.push({ x: f.k.x * TILE, z: f.k.z * TILE, moving: f.pose === 'walk', dx: Math.sin(f.k.facing ?? 0), dz: Math.cos(f.k.facing ?? 0), speed: KEEPER_SPEED * 0.8 * TILE });
      if (keeper) others.push({ x: keeper.x, z: keeper.z, moving: false, dx: 0, dz: 1, speed: 0 });
      stepVisitors(state, Math.min(cap, Math.round(state.crowd?.inPark ?? 0)), dt, others);
      stepStaff(state, grid, dt, inspector, camera);
      syncLitter(state, false);
    },
    setHoliday,
    get holiday() {
      return holiday;
    },
    /** Staff drawn now (up to the tier's staff budget) and staff on shift. */
    get staffCount() {
      return { shown: staffShown, onShift: staffOn };
    },
    /** Visitors shown now. */
    get visitorCount() {
      return walkers.filter((w) => w.shown).length;
    },
    /** Emotion icons shown now. */
    get iconCount() {
      return iconLayer.mesh.visible ? iconLayer.mesh.count : 0;
    },
    /** Shows or hides the emotion icons (photo mode hides them with the HUD). */
    setIcons(on) {
      iconLayer.mesh.visible = on;
    },
    /**
     * Puts every staff figure at the end of its route at once, working (for screenshots and tests: walking there
     * takes many frames). Takes effect from the next update.
     */
    settle() {
      for (const f of figures.values()) {
        const last = f.route.at(-1);
        if (last) Object.assign(f.k, { x: last.x, z: last.z });
        f.route = [];
      }
    },
    /** The staff drawn: id, role, where (metres) and the pose. */
    staffFigures: () => [...figures.entries()].map(([id, f]) => ({ id, role: f.role, x: f.k.x * TILE, z: f.k.z * TILE, pose: f.pose })),
    /** Litter bits drawn. */
    get litterCount() {
      return Math.max(0, litterCount);
    },
    /** The walkers shown: where (metres), the pose, the emotion and whether its icon shows (for the screenshot script). */
    visitorList: () => walkers.filter((w) => w.shown).map((w) => ({ x: w.x, z: w.z, pose: w.pose, emotion: w.emotion, icon: iconLayer.shows(w.i) })),
    /** Pops every mood up now (for screenshots: they show for a few seconds). */
    popMoods() {
      for (const w of walkers) w.iconAt = clock;
    },
    dispose() {
      dropLitter();
      if (staffCrowd) staffCrowd.dispose();
      staffCrowd = null;
      visitors.dispose();
      iconLayer.dispose();
      geometries.dispose();
      crowdMaterials.dispose();
    },
  };
}
