// Dev-only console helpers. Stripped from production builds (tests/devOnly.test.js checks that).

import { generateMap } from './core/map.js';
import { buildPathNetwork } from './core/paths.js';
import { createSlotStore } from './core/slots.js';
import { createWorld, serialize } from './core/state.js';
import { calendarOf, HOURS, MINUTES_PER_DAY, MINUTES_PER_HOUR } from './core/time.js';
import { dayOfPlay } from './ui/model.js';
import { createAnimal, lifeStage } from './core/animals.js';
import { die } from './core/care.js';
import { fallIll } from './core/illness.js';
import { headOf, partsOf } from './core/enclosure.js';
import { addXp } from './core/progression.js';
import { fillGoals, tutorialSteps, yearAwards } from './core/goals.js';
import { marketOf } from './core/market.js';
import { appealOf, reputationTarget, visitorsPerDay, zooValue, loanLimit } from './core/economy.js';
import { unlocksAt } from './core/progression.js';

const DEV_MARKER = 'pawprint-dev-helpers';

Object.assign(globalThis, {
  __pawprint: {
    marker: DEV_MARKER,
    /** Opens the body-plan art-direction mockup. */
    mockup: () => location.assign('/mockups/body-plans/'),
    /** Opens the world mockup; `query` takes its URL parameters, e.g. 'biome=polar&time=night'. */
    worldMockup: (query = '') => location.assign(`/mockups/world/${query ? `?${query}` : ''}`),
    /** Opens the HUD and UI mockup; `query` takes its URL parameters, e.g. 'screen=shop&variant=food&device=phone'. */
    uiMockup: (query = '') => location.assign(`/mockups/ui/${query ? `?${query}` : ''}`),
    /** A new zoo's world state for a seed (not saved). */
    world: (seed = 1, name) => createWorld({ seed, name }),
    /** A summary of the map for a seed: water, trees, rocks, path tiles of the starting layout. */
    map(seed = 1) {
      const map = generateMap(seed);
      const w = createWorld({ seed });
      const net = buildPathNetwork(map, w.plots, w.placements);
      return {
        water: map.waterBody.kind,
        waterTiles: map.water.reduce((a, b) => a + b, 0),
        trees: map.trees.length,
        rocks: map.rocks.length,
        pathTiles: net.path.reduce((a, b) => a + b, 0),
        start: map.start,
      };
    },
    /** The save slots on this origin, and how full the storage is. */
    slots() {
      const store = createSlotStore(localStorage);
      return { slots: store.list(), usage: store.usage() };
    },
    /** Saves a fresh zoo for a seed into a new slot (for trying the slot store). */
    saveNew(seed = 1, name) {
      const w = createWorld({ seed, name });
      return createSlotStore(localStorage).save(serialize(w), { name: w.name, savedAt: Date.now(), day: dayOfPlay(w) });
    },
  },
});

/** Hours for the named times of day. */
const TIME_NAMES = { dawn: HOURS.dawn + 0.5, morning: 9, day: 13, noon: 12, dusk: HOURS.sunset + 0.5, night: 22, midnight: 0 };

/**
 * Game helpers, attached once the game has started (main.js). They jump the game to a state for testing and
 * screenshots.
 * @param {{ game: ReturnType<typeof import('./game/game.js').createGame>, renderer: ReturnType<typeof import('./engine/renderer.js').createRenderer> }} o
 */
export function attach({ game, renderer, scene, camera }) {
  /** After changing the state by hand: the scene, the alerts and the HUD catch up. */
  const bump = () => {
    game.session.touch();
    game.render();
  };
  Object.assign(globalThis.__pawprint, {
    game,
    /** The world state being played. */
    state: () => game.session.state,
    /** Starts a new zoo on a seed (saved into a new slot), skipping the naming dialog. */
    newZoo(seed = 1, name) {
      game.g.firstZoo = false;
      game.g.screen = 'hud';
      game.newZoo(seed >>> 0, name);
      return game.snapshot().length;
    },
    /**
     * Sets the time of day today: a name (dawn, morning, noon, day, dusk, night, midnight), 'HH:MM' or an hour.
     * Returns the date and time.
     */
    time(when = 'day') {
      const clock = game.session.state.clock;
      let hour = typeof when === 'number' ? when : TIME_NAMES[when];
      if (hour === undefined && /^\d{1,2}:\d{2}$/.test(String(when))) {
        const [h, m] = String(when).split(':').map(Number);
        hour = h + m / 60;
      }
      if (hour === undefined) throw new Error(`Unknown time ${when}`);
      clock.minute = Math.floor(clock.minute / MINUTES_PER_DAY) * MINUTES_PER_DAY + Math.round(hour * MINUTES_PER_HOUR);
      clock.skipNight = false;
      game.render();
      return calendarOf(clock.minute);
    },
    /**
     * Opens build mode with a ghost near the view's middle: `size` S–XL and a v1 biome. Adds the stars and coins it
     * needs, so the ghost can be placed. Returns the ghost's spot and verdict.
     */
    build(size = 'M', biome = 'african-savanna') {
      const st = game.session.state;
      st.stars = Math.max(st.stars, 200);
      st.coins = Math.max(st.coins, 60000);
      game.g.screen = 'hud';
      game.startPlacing({ kind: 'enclosure', size, biome });
      return { spot: game.g.spot, check: game.g.check };
    },
    /** Places what build mode holds, as the Place button does. */
    place() {
      game.commitGhost();
      return game.g.mode;
    },
    /** Opens land buying in the overview. */
    land() {
      game.session.state.stars = Math.max(game.session.state.stars, 100);
      game.startPlots();
    },
    /** Camera: 'overview', 'keeper', or a quarter turn with 'left' / 'right'. */
    view(what = 'overview') {
      if (what === 'overview') game.cam.setDist(300);
      else if (what === 'keeper') game.cam.followKeeper(34);
      else game.cam.turn(what === 'left' ? -1 : 1);
      game.render();
    },
    /** Walks the keeper to a tile (or by an offset in tiles with `{ by: true }`). */
    walk(x, z, { by = false } = {}) {
      const k = game.session.state.keeper;
      return game.session.walkTo(by ? k.x + x : x, by ? k.z + z : z);
    },
    stars(n = 100) {
      game.session.addStars(n);
      game.render();
      return game.session.state.stars;
    },
    coins(n = 10000) {
      game.session.state.coins += n;
      game.render();
      return game.session.state.coins;
    },
    save: () => game.save({ quiet: false }),
    /** The save text of the zoo being played. */
    snapshot: () => game.snapshot(),
    /** The zoo as it was right after loading, before any frame ran (to check a reload is identical). */
    loaded: () => game.g.loaded,
    /** Loses the WebGL context and gets it back, to check the game survives it. */
    async loseContext(ms = 300) {
      const ext = renderer.renderer.getContext().getExtension('WEBGL_lose_context');
      if (!ext) return 'no WEBGL_lose_context';
      ext.loseContext();
      await new Promise((r) => setTimeout(r, ms));
      ext.restoreContext();
      await new Promise((r) => setTimeout(r, ms));
      renderer.step(2);
      return { lost: renderer.lost, calls: renderer.renderer.info.render.calls };
    },
    // ---- Animals and care (milestone 5) ----
    /** The animals: id, name, species, enclosure, stage, stats and illness. */
    animals: () => {
      const st = game.session.state;
      return st.animals.map((a) => ({ id: a.id, name: a.name, species: a.species, sex: a.sex, enclosure: a.enclosure, stage: lifeStage(a, st.clock.minute), stats: { ...a.stats }, illness: a.illness, pregnancy: a.pregnancy }));
    },
    /**
     * Adds an animal (as if bought): `enclosure` defaults to the first enclosure, `years` to an adult. Returns its id.
     */
    addAnimal(species = 'domestic-sheep', { enclosure, sex = 'female', years = 3, name = null } = {}) {
      const st = game.session.state;
      const p = enclosure != null ? st.placements.find((q) => q.id === enclosure) : st.placements.find((q) => q.kind === 'enclosure');
      const a = createAnimal(st, { species, sex, enclosure: p.id, bornMinute: st.clock.minute - years * 84 * 1440, name, origin: 'market' });
      bump();
      return a.id;
    },
    /** Sets an animal's stats, e.g. `stats(id, { food: 10 })`. */
    stats(id, values) {
      const a = game.session.state.animals.find((b) => b.id === id);
      Object.assign(a.stats, values);
      bump();
      return { ...a.stats };
    },
    /** Makes an animal ill: an illness id and a severity (mild, serious, critical). */
    ill(id, illness = 'cold', severity = 'mild') {
      const a = game.session.state.animals.find((b) => b.id === id);
      a.illness = null;
      fallIll(a, illness, game.session.state.clock.minute, severity);
      bump();
      return a.illness;
    },
    /** Sets an enclosure's care, e.g. `care(id, { cleanliness: 10, piles: 8, fence: 20 })` (`piles` makes poop). */
    care(id, { piles, ...values } = {}) {
      const p = headOf(game.session.state, game.session.state.placements.find((q) => q.id === id));
      Object.assign(p.care, values);
      if (piles != null) {
        p.care.poop = [];
        for (let i = 0; i < piles; i++) p.care.poop.push(p.care.nextPile++);
      }
      bump();
      return { ...p.care };
    },
    /** Food and medicine in the storehouse, e.g. `store({ hay: 0 })` or `store({}, { cold: 3 })`. */
    store(food = {}, medicine = {}) {
      const s = game.session.state.store;
      Object.assign(s.food, food);
      Object.assign(s.medicine, medicine);
      bump();
      return s;
    },
    /** The chores in the keeper's reach, and starts the best one with `chore(true)`. */
    chore(start = false) {
      if (start) return game.session.startChore();
      return game.session.chores();
    },
    alerts: () => game.session.alerts,
    /** Quick-travel to an enclosure (or `{ animal: id }`). */
    travel: (to) => game.travel(typeof to === 'number' ? { enclosure: to } : to),
    /** Puts the keeper just inside an enclosure's gate at once (screenshots). */
    enter(id) {
      const s = game.session;
      s.travelTo({ enclosure: id });
      const t = s.travel;
      s.stopWalking();
      Object.assign(s.state.keeper, { x: t.x, z: t.z });
      game.snapCamera();
      bump();
      return { ...s.state.keeper };
    },
    /** Opens an animal's details panel at a tab (overview, care, about). */
    panel(id, tab = 'overview') {
      game.openAnimal(id);
      game.g.animalTab = tab;
      game.render();
    },
    /** Opens an enclosure's panel. */
    enclosurePanel(id) {
      game.g.enclosure = id;
      game.show('enclosure');
    },
    /** Makes a female pregnant by a male in her enclosure, due in `days` (0: born at the next hour). */
    breed(femaleId, days = 0) {
      const st = game.session.state;
      const f = st.animals.find((a) => a.id === femaleId);
      const m = st.animals.find((a) => a.species === f.species && a.sex === 'male' && a.enclosure === f.enclosure);
      f.pregnancy = { father: m?.id ?? -1, due: st.clock.minute + Math.round(days * 1440), litter: 1 };
      f.mate = m?.id ?? null;
      bump();
      return f.pregnancy;
    },
    /** Runs the simulation `n` in-game hours at once (no rendering in between). */
    hours(n = 24) {
      const out = [];
      const clock = game.session.state.clock;
      const speed = clock.speed;
      clock.speed = 1;
      for (let i = 0; i < n; i++) out.push(...game.session.step(5, { paused: false }).happened);
      clock.speed = speed;
      game.events(out);
      game.render();
      return out.map((e) => e.type);
    },
    /** Ends the tutorial's protection (animals can then die), or turns it back on. */
    tutorial(on = false) {
      game.session.state.flags.tutorial = on ? 'active' : 'done';
      return game.session.state.flags.tutorial;
    },
    /** Lets an animal die now, with a cause (old-age, illness, fight, neglect). */
    die(id, cause = 'old-age') {
      const st = game.session.state;
      const a = st.animals.find((b) => b.id === id);
      const e = die(st, a, cause, st.clock.minute);
      game.session.touch();
      game.events([e]);
      return e;
    },
    // ---- Joining enclosures (milestone 5b) ----
    /** Joins enclosure `b` into `a` (PRD §5); returns the result, with the reason when refused. */
    join(a, b) {
      const r = game.session.join(a, b);
      game.render();
      return r;
    },
    /** Splits a joined enclosure back into its parts. */
    split(id) {
      const r = game.session.split(id);
      game.render();
      return r;
    },
    /** The parts of an enclosure (ids, head first). */
    parts: (id) => partsOf(game.session.state, game.session.state.placements.find((q) => q.id === id)).map((p) => p.id),
    /**
     * Build mode's Join, as the player sees it: `a` selected and, with `b`, the neighbour picked (green or red). With
     * no `a`, just selects nothing.
     */
    joinMode(a, b = null) {
      game.select(a);
      game.startJoining();
      if (b != null) game.setJoinTarget(b);
      return { target: game.g.joinTo, check: game.g.joinCheck };
    },
    // ---- Economy and progression (milestone 6) ----
    /** Adds XP (level-ups show their card); with `level`, jumps straight to that level instead. */
    xp(n = 100, { level = null } = {}) {
      const st = game.session.state;
      const events = level != null ? ((st.level = Math.max(1, level - 1)), (st.xp = 0), addXp(st, 1e9).filter((e) => e.level <= level)) : addXp(st, n);
      if (level != null) {
        st.level = level;
        st.xp = 0;
      }
      game.events(events);
      game.render();
      return { level: st.level, xp: st.xp };
    },
    /** Shows the level-up card for a level (as if just reached), without changing the zoo. */
    levelUp(level = 2) {
      game.g.levelQueue.push({ type: 'level', level, stars: 2 + Math.floor(level / 10), unlocks: unlocksAt(level) });
      game.render();
      return unlocksAt(level);
    },
    /** Sets reputation (0–100). */
    reputation(n = 60) {
      game.session.state.reputation = n;
      game.render();
      return reputationTarget(game.session.state);
    },
    /** The economy at a glance: appeal, visitors a day, fee step, reputation and its target, value, loan. */
    economy() {
      const st = game.session.state;
      return { appeal: appealOf(st), visitors: visitorsPerDay(st), step: st.prices.entrance, reputation: st.reputation, target: reputationTarget(st).target, value: zooValue(st), loan: st.loan, limit: loanLimit(st), month: st.ledger.month };
    },
    /** The tutorial's steps, done or not. */
    steps: () => tutorialSteps(game.session.state).map((x) => `${x.done ? '✓' : '·'} ${x.id}`),
    /** Skips the tutorial (with its reward), as the Skip button does. */
    skipTutorial() {
      game.events(game.session.skipTutorial());
      game.render();
      return game.session.state.flags.tutorial;
    },
    /** This week's market. */
    market: () => marketOf(game.session.state),
    /** Buys listing `i` (index) into an enclosure. */
    buy(i = 0, enclosure) {
      const l = marketOf(game.session.state).listings[i];
      const r = game.session.buyAnimal(l.id, enclosure);
      if (r.ok) game.events(r.events);
      game.render();
      return r.ok ? r.animal : r;
    },
    /** Opens a screen with its state: `market` (listing i), `part` (`sell:id`), `stats` (tab), `prices`, `goals` (tab), `stars`, `shop` (section). */
    open(screen, arg) {
      const g = game.g;
      if (screen === 'market') {
        const l = marketOf(game.session.state).listings[arg ?? 0];
        g.listing = l.id;
        g.listingPlace = null;
      } else if (screen === 'part') {
        const [how, id] = String(arg).split(':');
        g.part = { how, id: Number(id) };
      } else if (screen === 'stats') g.statsTab = arg ?? 'money';
      else if (screen === 'goals') g.goalsTab = arg ?? 'goals';
      else if (screen === 'prices') g.feeStep = arg ?? game.session.state.prices.entrance;
      else if (screen === 'shop') g.shopSection = arg ?? 'animals';
      else if (screen === 'stars') g.exchange = Math.max(1, Math.min(5, game.session.state.stars));
      game.show(screen);
      return g.screen;
    },
    /** Fills the goals now, and runs the year's awards (`awards(true)`). */
    goals(awards = false) {
      const st = game.session.state;
      const events = [...fillGoals(st), ...(awards ? yearAwards(st, Math.floor(st.clock.minute / (84 * 1440))) : [])];
      game.events(events);
      game.render();
      return st.progress.goals;
    },
    /** Shows a one-off tip now (an id from core/goals.js TIPS), or the next one due. */
    tip(id = null) {
      const g = game.g;
      g.tip = id ? { id, icon: 'sparkle' } : null;
      g.tipAfter = 0;
      game.show(id ? 'tip' : 'hud');
      return g.tip;
    },
    /**
     * GPU memory and draw calls, to check that rebuilding the world doesn't leak. three.js uploads a geometry the
     * first time it is drawn, so an object that comes into view later (a terrain chunk as the camera settles, an
     * animal walking in) raises the count without leaking. `{ all: true }` first draws one frame with frustum
     * culling off and hidden things shown (the view hides animals out of view itself), so everything in the scene
     * is uploaded and the count only moves when something leaks; its calls
     * and triangles are that frame's.
     */
    memory: ({ all = false } = {}) => {
      const r = renderer.renderer;
      if (all) {
        const culled = [];
        const hidden = [];
        scene.traverse((o) => {
          if (o.frustumCulled) culled.push(o);
          if (!o.visible) hidden.push(o);
        });
        for (const o of culled) o.frustumCulled = false;
        for (const o of hidden) o.visible = true;
        r.render(scene, camera);
        for (const o of culled) o.frustumCulled = true;
        for (const o of hidden) o.visible = false;
      }
      return { ...r.info.memory, calls: r.info.render.calls, triangles: r.info.render.triangles };
    },
  });
  console.info('Pawprint Park game helpers: __pawprint.{ newZoo(seed, name), time(when), build(size, biome), place(), land(), view(what), walk(x, z), stars(n), coins(n), save(), snapshot(), loaded(), loseContext(), memory({ all }), state(), game, animals(), addAnimal(species, o), stats(id, v), ill(id, illness, severity), care(id, v), store(food, medicine), chore(start), alerts(), travel(to), enter(id), panel(id, tab), enclosurePanel(id), breed(id, days), hours(n), tutorial(on), die(id, cause), join(a, b), split(id), parts(id), joinMode(a, b), xp(n, { level }), levelUp(level), reputation(n), economy(), steps(), skipTutorial(), market(), buy(i, enclosure), open(screen, arg), goals(awards), tip(id) }');
}

console.info('Pawprint Park dev helpers: __pawprint.{ mockup(), worldMockup(query), uiMockup(query), world(seed), map(seed), slots(), saveNew(seed) }, __step(frames)');
