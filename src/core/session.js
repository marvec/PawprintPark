// A game session: one loaded zoo with its derived data (map, path network, walk grid) and the main loop's step.
// Pure, so the whole loop runs under bun test with scripted or random input; the browser adds the scene, the camera
// and the UI on top (src/game/).
//
// Time only moves when step() is called: the page calls it from the render loop, which stops in the background,
// so nothing happens while the game is closed or hidden (PRD §2).
//
// Each in-game hour runs the zoo's clock work (zoo.js: care, visitors, money, reputation, rewards, goals); chores
// fill their ring in real time while the keeper stands still, and the keeper's own chores earn XP.

import { addStars, buyPlot, checkMove, checkPlace, movePlacement, placeItem, sellInfo, sellPlacement } from './build.js';
import { findRoute, fits, followRoute, KEEPER_SPEED, nearestWalkable, stepKeeper, walkGrid } from './keeper.js';
import { generateMap } from './map.js';
import { buildPathNetwork } from './paths.js';
import { alertsOf } from './alerts.js';
import { callVet } from './illness.js';
import { bestChore, CHORES, choresNear, doChore } from './chores.js';
import { enclosureAt, frameOf, gateTile } from './enclosure.js';
import { footprintRect, doorTile } from './paths.js';
import { addEquipment, buyFood, buyMedicine, upgradeEnclosure } from './shop.js';
import { checkJoin, checkSplit, joinEnclosures, splitEnclosure } from './joining.js';
import { advanceClock, setSpeed, skipNight } from './time.js';
import { borrow, exchangeStars, fundProject, gainXp, repay, setPrice, upgradeStore } from './economy.js';
import { endTutorial, seeTip, tutorialActive } from './goals.js';
import { buyListing, moveAnimal, sellAnimal, transferAnimal } from './market.js';
import { isUnlocked } from './progression.js';
import { checkProgress, runHour } from './zoo.js';
import { fire, hire, hiringList, setShift, setZone, workloadOf } from './staff.js';
import { areasOf, createArea, deleteArea, renameArea, setArea, setAreaColor, setAreaEnclosures, toggleAreaEnclosure } from './areas.js';
import { visitorMood } from './visitors.js';
import { ENTRANCE, entranceSpot } from './layout.js';
import { canPlace } from './paths.js';
import { ECONOMY } from '../data/economy.js';
import { callTranquilliser, canTranquillise, letOut } from './escapes.js';
import { forceInspection, inspectorHere } from './inspection.js';
import { forceWeather, outdoorTemperature, weatherAt } from './weather.js';
import { HOLIDAY_IDS } from './holidays.js';

/** Quick-travel walks this many times faster than walking (PRD §4: "a fast walk"). */
export const TRAVEL_SPEED = 2.5;

/**
 * @typedef {{ move?: { x: number, z: number }, paused?: boolean }} StepInput
 *   `move` is the walking direction in map axes (length up to 1; the page turns keys and the joystick by the camera);
 *   `paused` stops the clock (a menu is open) but not the keeper.
 */

/**
 * Zoos from before milestone 8 get the trophy shelf and the conservation wall by the gate, where the ground is still
 * free (each fits the path rules like any placement).
 */
export function addEntrance(state, map) {
  for (const e of ENTRANCE) {
    if (state.placements.some((p) => p.kind === e.kind)) continue;
    const p = { id: -1, kind: e.kind, ...entranceSpot(e.kind) };
    if (!canPlace(map, state.plots, state.placements, p).ok) continue;
    p.id = state.nextId++;
    state.placements.push(p);
  }
}

/**
 * @param {import('./state.js').WorldState} state
 * @param {{ map?: import('./map.js').GameMap }} [opts] pass the map if it is already generated (it's slow)
 */
export function createSession(state, { map = generateMap(state.seed) } = {}) {
  addEntrance(state, map);
  let network = buildPathNetwork(map, state.plots, state.placements);
  let grid = walkGrid(map, state.plots, state.placements);
  /** @type {{ x: number, z: number }[]} */
  let route = [];
  /** Counts world changes (placements, plots), so the scene knows when to rebuild. */
  let rev = 0;
  let plotsRev = 0;
  /** Counts care changes (hourly ticks, chores, purchases), so the scene redraws enclosures and animals. */
  let careRev = 0;
  /** The chore under way: its ring fills in real seconds. */
  /** @type {null | { chore: import('./chores.js').Chore, t: number, seconds: number }} */
  let chore = null;
  /** Today's real-world holiday (PRD §13.5), from the device's date; the page sets it. Not saved. */
  /** @type {string | null} */
  let holiday = null;
  /** Where a quick-travel is heading (null when walking normally). */
  /** @type {null | { enclosure: number | null, animal?: number, x: number, z: number }} */
  let travel = null;
  /** @type {import('./alerts.js').Alert[]} */
  let alerts = alertsOf(state, state.clock.minute);
  /** When each alert was first raised (in-game minutes), for "5 min ago"; not saved. */
  const firstSeen = new Map();
  const n = map.size;

  function refreshAlerts() {
    alerts = alertsOf(state, state.clock.minute);
    const live = new Set(alerts.map((a) => a.id));
    for (const id of firstSeen.keys()) if (!live.has(id)) firstSeen.delete(id);
    for (const a of alerts) if (!firstSeen.has(a.id)) firstSeen.set(a.id, state.clock.minute);
  }
  refreshAlerts();

  /** Where to walk to reach an enclosure: just inside its keeper gate (or before a building's door). */
  function approach(p) {
    if (p.kind !== 'enclosure') {
      const d = doorTile(p);
      return { x: d.x + 0.5, z: d.z + 0.5 };
    }
    const g = gateTile(p);
    const f = frameOf(p);
    // One more tile in from the gate, toward the middle.
    const [ix, iz] = f.toMap(0, f.d / 2 - 1.5);
    const r = footprintRect(p);
    const inX = Math.min(r.x1 - 1.5, Math.max(r.x0 + 1.5, ix));
    const inZ = Math.min(r.z1 - 1.5, Math.max(r.z0 + 1.5, iz));
    return fits(grid, n, inX, inZ) ? { x: inX, z: inZ } : { x: g.x + 0.5, z: g.z + 0.5 };
  }

  /** After the world changes: new paths and walk grid, and a keeper who isn't stuck inside something. */
  function changed({ plots = false } = {}) {
    network = buildPathNetwork(map, state.plots, state.placements);
    grid = walkGrid(map, state.plots, state.placements);
    rev++;
    if (plots) plotsRev++;
    route = [];
    chore = null;
    careRev++;
    unstick();
    refreshAlerts();
  }

  /** Quick-travel's speed: faster in the golf cart once it unlocks. */
  const travelSpeed = () => TRAVEL_SPEED * (isUnlocked(state, 'cart') ? ECONOMY.cartSpeed : 1);

  /** An animal left the zoo (sold or transferred): redraw, and check the goals. */
  function parted(r) {
    if (!r.ok) return r;
    rev++;
    careRev++;
    refreshAlerts();
    return { ...r, events: checkProgress(state) };
  }

  function unstick() {
    const k = state.keeper;
    if (fits(grid, n, k.x, k.z)) return;
    const near = nearestWalkable(grid, n, k.x, k.z, 40);
    if (near) Object.assign(k, { x: near.x + 0.5, z: near.z + 0.5 });
  }
  unstick();

  return {
    state,
    map,
    get network() {
      return network;
    },
    get grid() {
      return grid;
    },
    get rev() {
      return rev;
    },
    get plotsRev() {
      return plotsRev;
    },
    /** The keeper's route left (waypoints in tiles), [] when not walking to a spot. */
    get route() {
      return route;
    },

    /**
     * One frame of the main loop: the clock, then the keeper.
     * @param {number} dt real seconds (the renderer clamps it)
     * @param {StepInput} [input]
     */
    step(dt, input = {}) {
      const events = input.paused ? advanceClock(state.clock, 0) : advanceClock(state.clock, dt);
      /** Things that happened this frame: births, deaths, illnesses, finished chores… */
      const happened = [];
      for (const h of events.hours) happened.push(...runHour(state, h));
      if (events.hours.length) {
        careRev++;
        refreshAlerts();
      }
      const k = state.keeper;
      let moved = 0;
      const mx = input.move?.x ?? 0;
      const mz = input.move?.z ?? 0;
      const push = Math.min(1, Math.hypot(mx, mz));
      if (push > 0.05) {
        // Walking by hand cancels a route, a quick-travel and a chore.
        route = [];
        travel = null;
        chore = null;
        moved = stepKeeper(k, grid, n, mx, mz, KEEPER_SPEED * push * dt);
      } else if (route.length) {
        const before = { x: k.x, z: k.z };
        route = followRoute(k, grid, n, route, KEEPER_SPEED * (travel ? travelSpeed() : 1) * dt);
        moved = Math.hypot(k.x - before.x, k.z - before.z);
        if (!route.length && travel) {
          happened.push({ type: 'arrived', enclosure: travel.enclosure, animal: travel.animal });
          travel = null;
        }
      }
      // The chore ring fills while the keeper stands still (and stops while a menu pauses the game).
      if (chore && !input.paused) {
        chore.t += dt;
        if (chore.t >= chore.seconds) {
          const done = chore.chore;
          chore = null;
          const r = doChore(state, done, state.clock.minute);
          careRev++;
          refreshAlerts();
          happened.push({ type: 'chore', chore: done, result: r });
          if (r.event) happened.push(r.event);
          // The keeper's own chores earn XP (staff work won't, PRD §12.1).
          if (r.ok) happened.push(...gainXp(state, r.xp, 'chore'));
        }
      }
      // The tutorial's steps react at once (walking into the pen); goals and achievements follow every hour.
      if (tutorialActive(state) || happened.length) happened.push(...checkProgress(state, state.clock.minute, false));
      if (happened.some((e) => e.type === 'born' || e.type === 'died')) rev++;
      return { ...events, moved, walking: moved > 1e-4, happened };
    },

    /** Walks the keeper to a spot (tiles). Returns false when there's no way there. */
    walkTo(x, z) {
      const r = findRoute(grid, n, state.keeper.x, state.keeper.z, x, z);
      if (!r) return false;
      route = r;
      travel = null;
      chore = null;
      return true;
    },
    stopWalking() {
      route = [];
      travel = null;
    },

    /**
     * Quick-travel (PRD §4): a fast walk to an enclosure (inside its gate), an animal's enclosure, or the storehouse.
     * Returns the route's length in tiles, or -1 when there's no way there.
     */
    travelTo({ enclosure = null, animal } = {}) {
      const a = animal != null ? state.animals.find((b) => b.id === animal) : null;
      const id = a ? a.enclosure : enclosure;
      const p = state.placements.find((q) => q.id === id);
      if (!p) return -1;
      // An animal on the loose: right up to it, on the path (PRD §13.2).
      const loose = a?.escape ? nearestWalkable(grid, n, a.escape.x, a.escape.z, 6) : null;
      const to = loose ? { x: loose.x + 0.5, z: loose.z + 0.5 } : approach(p);
      const r = findRoute(grid, n, state.keeper.x, state.keeper.z, to.x, to.z);
      if (!r) return -1;
      route = r;
      chore = null;
      travel = { enclosure: p.id, animal: a?.id, x: to.x, z: to.z };
      let len = 0;
      let at = state.keeper;
      for (const w of r) {
        len += Math.hypot(w.x - at.x, w.z - at.z);
        at = w;
      }
      return len;
    },
    get travel() {
      return travel;
    },
    /** Real seconds a quick-travel of `tiles` takes. */
    travelSeconds: (tiles) => tiles / (KEEPER_SPEED * travelSpeed()),
    /** Whether the keeper rides the golf cart for quick-travel (it unlocks with a level). */
    get cart() {
      return isUnlocked(state, 'cart');
    },

    // ---- Care -------------------------------------------------------------------------------------------------

    get careRev() {
      return careRev;
    },
    get alerts() {
      return alerts;
    },
    /** In-game minute an alert was first raised. */
    alertSince: (id) => firstSeen.get(id) ?? state.clock.minute,
    get chore() {
      return chore;
    },
    /** The chores in reach of the keeper, most urgent first. */
    chores: () => choresNear(state, state.keeper, state.clock.minute),
    bestChore: () => bestChore(state, state.keeper, state.clock.minute),
    /** The enclosure the keeper stands in, or null. */
    here: () => enclosureAt(state, state.keeper.x, state.keeper.z),
    /** Starts a chore (the action button). Refused when it can't be done; the keeper stops walking. */
    startChore(c = bestChore(state, state.keeper, state.clock.minute)) {
      if (!c) return { ok: false, reason: 'nothing' };
      if (!c.ok) return { ok: false, reason: c.reason, chore: c };
      route = [];
      travel = null;
      chore = { chore: c, t: 0, seconds: CHORES[c.kind].seconds };
      return { ok: true, chore: c };
    },
    cancelChore() {
      chore = null;
    },
    /** Calls the vet out with a tranquilliser for a (dangerous) animal on the loose (PRD §13.2). */
    callTranquilliser(id) {
      const a = state.animals.find((b) => b.id === id);
      if (!a) return { ok: false, reason: 'gone' };
      const r = callTranquilliser(state, a, state.clock.minute);
      if (r.ok) refreshAlerts();
      return r;
    },
    canTranquillise(id) {
      const a = state.animals.find((b) => b.id === id);
      return a ? canTranquillise(state, a) : { ok: false, reason: 'gone', cost: 0 };
    },
    callVet(id) {
      const a = state.animals.find((b) => b.id === id);
      if (!a) return { ok: false, reason: 'gone' };
      const r = callVet(state, a, state.clock.minute);
      if (r.ok) refreshAlerts();
      return r;
    },
    buyFood(food, count) {
      return buyFood(state, food, count);
    },
    buyMedicine(id, count) {
      return buyMedicine(state, id, count);
    },

    // ---- Economy and progression (PRD §11, §12, §15.1) ------------------------------------------------------------

    /** Buys a market listing into an enclosure; the first of a species earns XP. */
    buyAnimal(listing, enclosure) {
      const r = buyListing(state, listing, enclosure, state.clock.minute);
      if (r.ok) {
        rev++;
        careRev++;
        refreshAlerts();
        r.events.push(...checkProgress(state));
      }
      return r;
    },
    /** Moves an animal into another enclosure. */
    moveAnimal(id, enclosure) {
      const r = moveAnimal(state, id, enclosure);
      if (r.ok) {
        rev++;
        careRev++;
        refreshAlerts();
      }
      return r;
    },
    sellAnimal(id) {
      return parted(sellAnimal(state, id, state.clock.minute));
    },
    transferAnimal(id) {
      return parted(transferAnimal(state, id, state.clock.minute));
    },
    /** A price's step: the entrance fee, a stand type's (`'stands', kind`) or an attraction's tickets (`'tickets', kind`). */
    setPrice(step, which = 'entrance', kind = null) {
      const r = setPrice(state, step, which, kind);
      return { ...r, events: checkProgress(state) };
    },

    // ---- Staff and visitors (PRD §9, §10) -------------------------------------------------------------------------

    /** This week's candidates. */
    hiringList: () => hiringList(state, state.clock.minute),
    hire(id) {
      const r = hire(state, id, state.clock.minute);
      if (r.ok) {
        careRev++;
        refreshAlerts();
      }
      return r;
    },
    fire(id) {
      const r = fire(state, id);
      if (r.ok) {
        careRev++;
        refreshAlerts();
      }
      return r;
    },
    setZone: (id, zone) => setZone(state, id, zone),
    /** Work areas (PRD §9): named, coloured groups of enclosures that several people share. */
    areas: () => areasOf(state),
    createArea: (opts) => createArea(state, opts),
    renameArea: (id, name) => renameArea(state, id, name),
    setAreaColor: (id, color) => setAreaColor(state, id, color),
    setAreaEnclosures: (id, list) => setAreaEnclosures(state, id, list),
    toggleAreaEnclosure: (id, enclosure) => toggleAreaEnclosure(state, id, enclosure),
    deleteArea: (id) => deleteArea(state, id),
    setArea: (staffId, areaId) => setArea(state, staffId, areaId),
    setShift: (id, night) => setShift(state, id, night),
    /** Each role's work against its staff's capacity, with hiring hints. */
    workload: () => workloadOf(state),
    /** The crowd's mood: happiness, needs and the reasons. */
    visitors: () => visitorMood(state),
    borrow: (amount) => borrow(state, amount),
    repay: (amount) => repay(state, amount),
    exchange: (stars) => exchangeStars(state, stars),
    upgradeStore: () => upgradeStore(state),
    fund(id) {
      const r = fundProject(state, id, state.clock.minute);
      return r.ok ? { ...r, events: checkProgress(state) } : r;
    },
    /** Skips the tutorial: the reward is paid all the same (PRD §15.1). */
    skipTutorial() {
      const events = endTutorial(state, 'skipped');
      careRev++;
      refreshAlerts();
      return events;
    },
    seeTip: (id) => seeTip(state, id),
    /** Goals, achievements and the tutorial, checked now (after an action from outside, such as a dev helper). */
    progress: () => checkProgress(state),
    addEquipment(enclosure, id) {
      const p = state.placements.find((q) => q.id === enclosure);
      const r = addEquipment(state, p, id);
      if (r.ok) changed();
      return r;
    },
    upgrade(enclosure) {
      const p = state.placements.find((q) => q.id === enclosure);
      if (!p) return { ok: false, reason: 'unknown' };
      const r = upgradeEnclosure(state, p);
      if (r.ok) changed();
      return r;
    },
    /** Lets an animal breed or not (PRD §6.6). */
    setBreeding(id, on) {
      const a = state.animals.find((b) => b.id === id);
      if (a) a.breeding = !!on;
      return !!a;
    },
    rename(id, name) {
      const a = state.animals.find((b) => b.id === id);
      const clean = String(name ?? '').trim().slice(0, 20);
      if (!a || !clean) return false;
      a.name = clean;
      refreshAlerts();
      return true;
    },
    refreshAlerts,
    /** Something changed the care state from outside (dev helpers): redraw and re-check the alerts. */
    touch() {
      careRev++;
      refreshAlerts();
    },

    // ---- Events (PRD §13) -----------------------------------------------------------------------------------------

    /** Today's weather and the outdoor temperature (°C). */
    weather: () => weatherAt(state),
    temperature: () => outdoorTemperature(state),
    /** The inspector's visit under way, or null. */
    inspector: () => inspectorHere(state),
    /** Today's real-world holiday (the page passes the device's date in), or null. */
    get holiday() {
      return holiday;
    },
    setHoliday(id) {
      holiday = HOLIDAY_IDS.includes(id) ? id : null;
      return holiday;
    },
    /** Dev helpers: force today's weather, let an animal out, bring the inspector now. */
    forceWeather(id) {
      const r = forceWeather(state, id);
      if (r.ok) {
        careRev++;
        refreshAlerts();
      }
      return r;
    },
    letOut(id) {
      const a = state.animals.find((b) => b.id === id);
      const e = a ? letOut(state, a, state.clock.minute) : null;
      if (e) {
        careRev++;
        refreshAlerts();
      }
      return e;
    },
    forceInspection: () => forceInspection(state),

    setSpeed: (s) => setSpeed(state.clock, s),
    skipNight: () => skipNight(state.clock),

    checkPlace: (item, spot) => checkPlace(state, map, item, spot, network, { holiday }),
    checkJoin: (a, b) => checkJoin(state, a, b),
    checkSplit: (id) => checkSplit(state, id),
    /** Joins enclosure `b` into `a` (PRD §5): the fence between them comes down. */
    join(a, b) {
      const r = joinEnclosures(state, a, b);
      if (r.ok) changed();
      return r;
    },
    /** Splits a joined enclosure back into its parts. */
    split(id) {
      const r = splitEnclosure(state, id);
      if (r.ok) changed();
      return r;
    },
    checkMove: (id, spot) => checkMove(state, map, id, spot),
    sellInfo: (id) => sellInfo(state, map, id),

    place(item, spot) {
      const r = placeItem(state, map, item, spot, network, { holiday });
      if (r.ok) changed();
      return r;
    },
    move(id, spot) {
      const r = movePlacement(state, map, id, spot);
      if (r.ok) changed();
      return r;
    },
    sell(id) {
      const r = sellPlacement(state, map, id);
      if (r.ok) changed();
      return r;
    },
    buyPlot(index) {
      const r = buyPlot(state, index);
      if (r.ok) changed({ plots: true });
      return r;
    },
    addStars(count) {
      return addStars(state, count);
    },
  };
}
