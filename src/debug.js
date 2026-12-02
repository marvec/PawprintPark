// Dev-only console helpers. Stripped from production builds (tests/devOnly.test.js checks that).

import { generateMap } from './core/map.js';
import { buildPathNetwork } from './core/paths.js';
import { createSlotStore } from './core/slots.js';
import { createWorld, serialize } from './core/state.js';
import { calendarOf, HOURS, MINUTES_PER_DAY, MINUTES_PER_HOUR } from './core/time.js';
import { dayOfPlay } from './ui/model.js';
import { createAnimal, lifeStage } from './core/animals.js';
import { dailyNeed, die } from './core/care.js';
import { fallIll } from './core/illness.js';
import { headOf, partsOf } from './core/enclosure.js';
import { addXp } from './core/progression.js';
import { fillGoals, TIPS, tutorialSteps, yearAwards } from './core/goals.js';
import { marketOf } from './core/market.js';
import { appealOf, reputationTarget, visitorsPerDay, zooValue, loanLimit } from './core/economy.js';
import { pieceLevel, unlocksAt } from './core/progression.js';
import { capacityOf, hire, hiringList, payday, roleLevel, workloadOf } from './core/staff.js';
import { QUALITY } from './data/quality.js';
import { crowdOf, emotionMix, visitorMood } from './core/visitors.js';
import { ECONOMY } from './data/economy.js';
import { NEEDS } from './data/animals.js';
import { SPECIES } from './data/species.js';
import { BIOMES } from './data/world.js';
import { buyablePlots } from './core/plots.js';
import { catchAnimal } from './core/escapes.js';
import { inspect, inspectionGrades } from './core/inspection.js';
import { fits } from './core/keeper.js';
import { holidayOfDate } from './core/holidays.js';
import { outdoorTemperature, weatherAt } from './core/weather.js';
import { enclosureAt, isHouse } from './core/enclosure.js';
import { takePhoto, zoopediaOf, zoopediaTotals } from './core/zoopedia.js';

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
    /**
     * Opens a screen with its state: `market` (listing i), `part` (`sell:id`), `stats` (tab), `prices` (the fee's step,
     * or the tab: `stands`, `rides`), `goals` (tab),
     * `stars`, `shop` (section), `staff` (tab), `zones` (a staff id), `areas` (an area id).
     */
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
      else if (screen === 'prices') {
        // A number is the fee's step on the slider; 'stands' or 'rides' opens that tab.
        const pr = game.session.state.prices;
        g.feeStep = typeof arg === 'number' ? arg : pr.entrance;
        g.priceDraft = { stands: { ...pr.stands }, tickets: { ...pr.tickets } };
        g.pricesTab = typeof arg === 'string' ? arg : 'entrance';
      }
      else if (screen === 'shop') g.shopSection = arg ?? 'animals';
      else if (screen === 'stars') g.exchange = Math.max(1, Math.min(5, game.session.state.stars));
      else if (screen === 'staff') g.staffTab = arg ?? 'hire';
      else if (screen === 'zones') g.zoneFor = arg ?? game.session.state.staff[0]?.id ?? null;
      else if (screen === 'areas') {
        // The areas sheet opens through its action (it moves the camera to the overview); `arg` picks the area.
        game.actions.areas();
        if (arg != null) game.actions['area-pick'](arg);
        return g.screen;
      }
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
    // ---- Staff and visitors (milestone 8) ----
    /** Hires this week's first candidate for a role (unlocking the role and paying nothing); `night` needs quarters. */
    hire(role = 'caretaker', { night = false, zone = null, area = null, pick = 0 } = {}) {
      const st = game.session.state;
      st.level = Math.max(st.level, roleLevel(role));
      st.coins = Math.max(st.coins, 5000);
      const c = game.session.hiringList().filter((x) => x.role === role)[pick];
      const r = game.session.hire(c.id);
      if (!r.ok) return r;
      if (zone) game.session.setZone(r.staff.id, zone);
      if (area != null) game.session.setArea(r.staff.id, area);
      if (night) game.session.setShift(r.staff.id, true);
      game.render();
      return r.staff;
    },
    /** Everyone on the staff: role, name, capacity, zone, shift, unpaid, and what they did last. */
    staff: () => game.session.state.staff.map((m) => ({ id: m.id, role: m.role, name: m.name, capacity: Math.round(capacityOf(m)), zone: m.zone, area: m.area ?? null, night: m.night, unpaid: m.unpaid, task: m.task })),
    /** Each role's work against capacity, with the hint. */
    workload: () => workloadOf(game.session.state),
    /**
     * A new work area (milestone 8b) with these enclosures (ids; default the first two) and people (staff ids), and
     * its colour (0–7). Returns the area.
     */
    area(name = 'Farm', enclosures = null, { staff = [], color = null } = {}) {
      const ss = game.session;
      const list = enclosures ?? ss.state.placements.filter((p) => p.kind === 'enclosure' && p.joined == null).slice(0, 2).map((p) => p.id);
      const r = ss.createArea({ name, color, enclosures: list });
      if (!r.ok) return r;
      for (const id of staff) ss.setArea(id, r.area.id);
      game.render();
      return r.area;
    },
    /** The work areas, with who works in each. */
    areas: () => game.session.state.areas.map((a) => ({ ...a, staff: game.session.state.staff.filter((m) => m.area === a.id).map((m) => m.id) })),
    /**
     * Sets a price's step now: `price('entrance', 1)`, `price('stands', 0, 'hotdog')`, `price('tickets', 4, 'carousel')`;
     * `kind` 'all' sets every stand type or ride.
     */
    price(which = 'entrance', step = 2, kind = null) {
      const ss = game.session;
      const kinds = kind === 'all' ? Object.keys(ss.state.prices[which]) : [kind];
      const out = which === 'entrance' ? ss.setPrice(step) : kinds.map((k) => ss.setPrice(step, which, k));
      game.render();
      return out;
    },
    /** Runs payday now; `missed` empties the till first, so nobody is paid (twice: they quit). */
    payday(missed = false) {
      const st = game.session.state;
      if (missed) st.coins = 0;
      const events = payday(st, st.clock.minute);
      game.events(events);
      game.session.refreshAlerts();
      game.render();
      return events;
    },
    /** Pops up the visitors' moods now (they show for a few seconds from the next frame, a few at a time). */
    moods() {
      game.view.popMoods();
    },
    /** Sets the crowd (`inPark`, `litter`, `toilets`, `dayVisitors`) and returns the visitors' mood and emotions. */
    crowd(values = {}) {
      const st = game.session.state;
      Object.assign(crowdOf(st), values);
      game.session.touch();
      game.render();
      return { ...visitorMood(st), emotions: emotionMix(st) };
    },
    /** A visitor incident at an animal now (feeding, litter or glass), with its notice. */
    incident(id, kind = 'glass') {
      const st = game.session.state;
      const a = st.animals.find((b) => b.id === id) ?? st.animals[0];
      a.incident = { kind, minute: st.clock.minute };
      game.events([{ type: 'incident', kind, enclosure: a.enclosure, animal: a.id }]);
      game.session.refreshAlerts();
      game.render();
      return a.incident;
    },
    // ---- The wrap-up (milestone 12) ----
    /**
     * A mid-game zoo in a new slot, about where economy.md §7's player is after 10 hours (level 16): two plots bought,
     * nine enclosures of seven biomes with their animals, five staff, stands, toilets, benches, bins, a playground and a
     * landmark, then `days` in-game days played by the real core (the staff do the care) so the books, the crowd and
     * the history are real. Saved, so a reload loads it. Returns what it built.
     */
    midGame({ seed = 7, name = 'Meadowbrook Zoo', days = 14 } = {}) {
      this.newZoo(seed, name);
      const s = game.session;
      const st = s.state;
      s.skipTutorial();
      s.setSpeed(0);
      st.level = 16;
      st.xp = 0;
      st.coins = 60000;
      for (let i = 0; i < 2; i++) {
        const next = buyablePlots(st.plots)[0];
        st.stars += 200;
        if (next != null) s.buyPlot(next);
      }
      st.stars = 40;
      const gate = st.placements[0];
      // The nearest free spot to a tile, spiralling out, any turn.
      const put = (item, cx, cz, r = 40) => {
        for (let d = 0; d <= r; d++) {
          for (let dz = -d; dz <= d; dz++) {
            for (let dx = -d; dx <= d; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
              for (const rot of [0, 1, 2, 3]) {
                const spot = { x: cx + dx, z: cz + dz, rot };
                if (!s.checkPlace(item, spot).ok) continue;
                return s.place(item, spot).placement.id;
              }
            }
          }
        }
        return null;
      };
      const enclosure = (size, biome, dx, dz) => {
        st.stars = Math.max(st.stars, 500);
        return put({ kind: 'enclosure', size, biome }, gate.x + dx, gate.z + dz);
      };
      const pens = st.placements.filter((p) => p.kind === 'enclosure').map((p) => p.id);
      const plan = [
        [pens[1], [['domestic-goat', 3]]],
        [enclosure('L', 'african-savanna', 22, -18), [['plains-zebra', 3], ['common-ostrich', 2]]],
        [enclosure('M', 'african-savanna', 30, -2), [['lion', 2]]],
        [enclosure('M', 'asian-jungle', -26, -16), [['red-panda', 2]]],
        [enclosure('M', 'polar', -20, -34), [['gentoo-penguin', 6]]],
        [enclosure('L', 'coast', 6, -38), [['california-sea-lion', 3]]],
        [enclosure('S', 'reptile-house', 18, -32), [['leopard-tortoise', 2]]],
        [enclosure('S', 'aviary', -8, -26), [['scarlet-macaw', 3]]],
      ];
      for (const [id, groups] of plan) {
        if (id == null) continue;
        for (const [species, n] of groups) {
          for (let i = 0; i < n; i++) {
            createAnimal(st, { species, sex: i % 2 ? 'male' : 'female', enclosure: id, bornMinute: st.clock.minute - (2 + (i % 3)) * 84 * MINUTES_PER_DAY });
          }
        }
      }
      // The keeper's sheep gets two more for company.
      for (let i = 0; i < 2; i++) createAnimal(st, { species: 'domestic-sheep', sex: i ? 'male' : 'female', enclosure: pens[0], bornMinute: st.clock.minute - 3 * 84 * MINUTES_PER_DAY });
      // Fed, watered and clean to start with; from then on the staff and the store keep them.
      for (const p of st.placements) {
        if (p.kind !== 'enclosure' || !p.care) continue;
        Object.assign(p.care, { water: 100, waterQuality: 100, cleanliness: 100, poop: [], fedAt: st.clock.minute });
        p.care.feeder = Object.fromEntries(Object.entries(dailyNeed(st, p)).map(([f, k]) => [f, Math.ceil(k * 2)]));
      }
      for (const a of st.animals) Object.assign(a.stats, { food: 90, water: 90, happiness: 80, health: 100 });
      // Stands, toilets, benches, bins, a playground and the clock tower along the paths near the gate.
      const pieces = ['drinks', 'hotdog', 'ice-cream', 'coffee', 'toilet', 'toilet', 'bench', 'bench', 'bench', 'bench', 'bin', 'bin', 'bin', 'bin', 'playground', 'souvenir', 'clock-tower', 'flowers', 'tree', 'tree'];
      for (const [i, id] of pieces.entries()) put({ kind: 'piece', id }, gate.x + 4 + (i % 5) * 3, gate.z - 8 - Math.floor(i / 5) * 3);
      // The staff: two caretakers, a janitor, a vet and a guard.
      for (const role of ['caretaker', 'caretaker', 'janitor', 'vet', 'guard']) {
        const c = s.hiringList().find((x) => x.role === role);
        if (c) s.hire(c.id);
      }
      // The storehouse upgraded as far as level 16 allows, then day by day: the food topped up each morning (as a
      // player does; auto-reorder comes after v1), the real core runs the day and the staff do the care.
      st.coins = Math.max(st.coins, 60000);
      for (let i = 0; i < 4; i++) s.upgradeStore();
      const homes = () => st.placements.filter((p) => p.kind === 'enclosure' && st.animals.some((a) => a.enclosure === p.id));
      const restock = () => {
        const need = {};
        for (const p of homes()) for (const [food, k] of Object.entries(dailyNeed(st, p))) need[food] = (need[food] ?? 0) + k;
        for (const [food, k] of Object.entries(need)) {
          const want = Math.ceil(k * 3) - (st.store.food[food] ?? 0);
          if (want > 0) s.buyFood(food, want);
        }
      };
      st.coins = Math.max(st.coins, 20000);
      st.reputation = 70;
      this.time('7:00');
      for (let d = 0; d < days; d++) {
        restock();
        this.hours(24);
      }
      restock();
      // On to 11:00 with the zoo open, so the crowd is in.
      this.hours(4);
      // The stars the build needed were the helper's; a mid-game zoo has a few dozen, and has seen the tips.
      st.stars = 40;
      for (const t of TIPS) s.seeTip(t.id);
      game.g.levelQueue.length = 0;
      s.touch();
      game.save();
      game.render();
      return {
        slot: game.slotId,
        level: st.level,
        enclosures: st.placements.filter((p) => p.kind === 'enclosure').length,
        animals: st.animals.length,
        staff: st.staff.length,
        pieces: st.placements.filter((p) => p.kind !== 'enclosure').length,
        coins: Math.round(st.coins),
        reputation: Math.round(st.reputation),
        deaths: st.remembered.length,
      };
    },
    // ---- Drawing a big zoo (milestone 10, PRD §17.1) ----
    /**
     * Fills the zoo to economy.md §7's late-game size: every plot bought, enclosures of every v1 biome (XL first, then
     * L) wherever they fit, `animals` animals of the biomes' v1 species, and `staff` staff from the weekly lists. The
     * clock stops. Returns what it built and how long it took.
     */
    fillZoo({ animals = 1100, staff = 110 } = {}) {
      const t0 = performance.now();
      const s = game.session;
      const st = s.state;
      if (st.flags.tutorial === 'active') s.skipTutorial();
      s.setSpeed(0);
      st.level = 50;
      st.coins = 1e9;
      for (;;) {
        const next = buyablePlots(st.plots)[0];
        if (next == null) break;
        st.stars = Math.max(st.stars, 1e6);
        if (!s.buyPlot(next).ok) break;
      }
      const biomes = BIOMES.filter((b) => b.v1).map((b) => b.id);
      const speciesOf = Object.fromEntries(biomes.map((b) => [b, SPECIES.filter((sp) => sp.v1 && sp.biome === b && NEEDS[sp.id]).map((sp) => sp.id)]));
      const n = s.map.size;
      const pens = st.placements.filter((p) => p.kind === 'enclosure').map((p) => p.id);
      let bi = 0;
      for (const size of ['XL', 'L']) {
        const side = { XL: 20, L: 14 }[size];
        for (let z = 2; z < n - side; z += 3) {
          for (let x = 2; x < n - side; x += 3) {
            const biome = biomes[bi % biomes.length];
            const item = { kind: 'enclosure', size, biome };
            st.stars = Math.max(st.stars, 1e6);
            for (const rot of [0, 1, 2, 3]) {
              if (!s.checkPlace(item, { x, z, rot }).ok) continue;
              pens.push(s.place(item, { x, z, rot }).placement.id);
              bi++;
              x += side;
              break;
            }
          }
        }
      }
      // The animals: one species per enclosure (the biome's v1 species in turn), dealt round the enclosures; a few
      // babies among them.
      const year = 84 * MINUTES_PER_DAY;
      const seen = {};
      const speciesFor = new Map();
      for (const id of pens) {
        const p = st.placements.find((q) => q.id === id);
        const list = speciesOf[p.biome] ?? [];
        if (!list.length) continue;
        const k = (seen[p.biome] = (seen[p.biome] ?? -1) + 1);
        speciesFor.set(id, st.animals.find((a) => a.enclosure === id)?.species ?? list[k % list.length]);
      }
      const homes = [...speciesFor.keys()];
      let added = st.animals.length;
      for (let i = 0; added < animals && homes.length; i++, added++) {
        const id = homes[i % homes.length];
        const baby = i % 13 === 0;
        createAnimal(st, { species: speciesFor.get(id), sex: i % 2 ? 'female' : 'male', enclosure: id, bornMinute: st.clock.minute - (baby ? 2 * MINUTES_PER_DAY : (1 + (i % 7)) * year) });
      }
      // Everyone fed and watered, so the alerts and badges show the zoo as a good keeper runs it.
      for (const p of st.placements) {
        if (p.kind !== 'enclosure' || !p.care) continue;
        Object.assign(p.care, { water: 100, waterQuality: 100, cleanliness: 100, fence: 100, broken: false, poop: [], fedAt: st.clock.minute });
        p.care.feeder = Object.fromEntries(Object.entries(dailyNeed(st, p)).map(([f, k]) => [f, k * 2]));
      }
      for (const a of st.animals) {
        a.breeding = false;
        Object.assign(a.stats, { food: 90, water: 90, happiness: 85, health: 100 });
      }
      // The staff, from the weekly lists of the weeks ahead.
      let hired = (st.staff ?? []).length;
      for (let w = 0; hired < staff && w < 200; w++) {
        const minute = st.clock.minute + w * 7 * MINUTES_PER_DAY;
        for (const c of hiringList(st, minute)) {
          if (hired >= staff) break;
          const r = hire(st, c.id, minute);
          if (r.ok) {
            r.staff.hired = st.clock.minute;
            hired++;
          }
        }
      }
      st.hiring = { week: -1, taken: [] };
      game.session.touch();
      game.render();
      return { enclosures: st.placements.filter((p) => p.kind === 'enclosure').length, animals: st.animals.length, staff: st.staff.length, ms: Math.round(performance.now() - t0) };
    },
    /** What the draw selection chose last frame: full models, stand-ins, the overview, and staff drawn. */
    drawn() {
      const d = game.view.drawn();
      return { overview: d.overview, full: d.full, standin: d.standin, standinsDrawn: d.standinsDrawn, staff: game.view.staffCount(), models: game.view.animals.map((a) => a.res).reduce((o, r) => ((o[r] = (o[r] ?? 0) + 1), o), {}) };
    },
    /**
     * What a frame costs now (PRD §17.1's perf report): triangles and draw calls in all, in the main pass and in the
     * shadow pass (its share), and per part of the scene (each hidden in turn, so culling counts as it really does).
     */
    perf() {
      const r = renderer.renderer;
      const frame = () => {
        r.render(scene, camera);
        return { draws: r.info.render.calls, tris: r.info.render.triangles };
      };
      renderer.step(2);
      const total = frame();
      r.shadowMap.autoUpdate = false;
      const main = frame();
      r.shadowMap.autoUpdate = true;
      const parts = {};
      for (const [name, objs] of Object.entries(game.view.parts())) {
        const was = objs.map((o) => o.visible);
        objs.forEach((o) => (o.visible = false));
        const without = frame();
        objs.forEach((o, i) => (o.visible = was[i]));
        parts[name] = { draws: total.draws - without.draws, tris: total.tris - without.tris };
      }
      const shadow = { draws: total.draws - main.draws, tris: total.tris - main.tris };
      return {
        quality: Object.keys(QUALITY).find((k) => QUALITY[k] === renderer.tier) ?? null,
        distance: Math.round(game.cam.rig.dist),
        total,
        mainPass: main,
        shadowPass: { ...shadow, share: total.tris ? Math.round((100 * shadow.tris) / total.tris) : 0, drawShare: total.draws ? Math.round((100 * shadow.draws) / total.draws) : 0 },
        parts,
        drawn: this.drawn(),
        memory: { ...r.info.memory, programs: r.info.programs.length },
      };
    },
    // ---- Events (milestone 9, PRD §13) ----
    /**
     * Today's weather until midnight: 'sun', 'rain', 'snow' or 'heat' (a heat wave). Without an id, today's weather
     * and temperature.
     */
    weather(id) {
      const st = game.session.state;
      if (id) game.session.forceWeather(id);
      game.render();
      return { weather: weatherAt(st), temperature: outdoorTemperature(st) };
    },
    /** Lets an animal out through its fence now (by default the first one not in a house): visitors panic. */
    escape(id) {
      const st = game.session.state;
      const a = st.animals.find((b) => b.id === id) ?? st.animals.find((b) => !b.escape && !isHouse(st.placements.find((p) => p.id === b.enclosure)));
      const e = a ? game.session.letOut(a.id) : null;
      if (e) game.events([e]);
      game.render();
      return e;
    },
    /**
     * Catches an animal on the loose. `by` 'keeper': the keeper steps up beside it and starts holding the action
     * button, the ring `ring` full (1 finishes it on the next frame); 'guard' or 'vet': caught at once.
     */
    catch(id, { by = 'keeper', ring = 0.5 } = {}) {
      const st = game.session.state;
      const a = st.animals.find((b) => b.id === id) ?? st.animals.find((b) => b.escape);
      if (!a?.escape) return null;
      if (by !== 'keeper') {
        const r = catchAnimal(st, a, by, st.clock.minute);
        game.session.touch();
        game.events([r.event]);
        game.render();
        return r.event;
      }
      // A walkable spot beside it, outside every enclosure.
      const n = game.session.map.size;
      const around = [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dz]) => ({ x: a.escape.x + dx, z: a.escape.z + dz }));
      const at = around.find((q) => fits(game.session.grid, n, q.x, q.z) && !enclosureAt(st, q.x, q.z)) ?? { x: a.escape.x, z: a.escape.z };
      Object.assign(st.keeper, { x: at.x, z: at.z, facing: Math.atan2(a.escape.x - at.x, a.escape.z - at.z) });
      game.session.stopWalking();
      game.g.screen = 'hud';
      const c = game.session.chores().find((x) => x.kind === 'catch' && x.animal === a.id);
      if (!c) return { chores: game.session.chores() };
      const r = game.session.startChore(c);
      if (r.ok) game.session.chore.t = Math.min(0.999, ring) * game.session.chore.seconds;
      game.render();
      return r;
    },
    /** Calls the vet with a tranquilliser for an animal on the loose (adding the coins). */
    tranquillise(id) {
      const st = game.session.state;
      const a = st.animals.find((b) => b.id === id) ?? st.animals.find((b) => b.escape);
      st.coins = Math.max(st.coins, 5000);
      const r = a ? game.session.callTranquilliser(a.id) : { ok: false, reason: 'gone' };
      game.render();
      return r;
    },
    /**
     * The welfare inspector: arrives now and grades the zoo after the usual hours; `{ now: true }` grades it at once
     * (the report card); `{ grades: true }` only says what they'd give now.
     */
    inspector({ now = false, grades = false } = {}) {
      const st = game.session.state;
      if (grades) return inspectionGrades(st);
      if (!now) {
        const v = game.session.forceInspection();
        game.events([{ type: 'inspector', arrive: v.arrive, leave: v.leave }]);
        game.render();
        return v;
      }
      const events = inspect(st, st.clock.minute, { year: Math.floor(st.clock.minute / (MINUTES_PER_DAY * 84)), forced: true });
      game.session.touch();
      game.events(events);
      game.render();
      return events[0];
    },
    /** Tries a real-world holiday out: 'halloween', 'christmas', or null for none (undefined: the device's date again). */
    holiday(id) {
      return game.setHoliday(id === undefined ? holidayOfDate(new Date()) : id);
    },
    /**
     * Opens build mode with a facility, decoration or landmark (by id) near the view's middle, unlocking it and adding
     * the coins; `place()` puts it down.
     */
    piece(id = 'hotdog') {
      const st = game.session.state;
      st.level = Math.max(st.level, pieceLevel(id));
      st.coins = Math.max(st.coins, 600000);
      game.g.screen = 'hud';
      game.startPlacing({ kind: 'piece', id });
      return { spot: game.g.spot, check: game.g.check };
    },
    /** Adds a yearly award (for the trophy shelf): `id` welfare, visitors, conservation or clean; grade 0–2. */
    award(id = 'welfare', grade = 2, year = null) {
      const pr = game.session.state.progress;
      pr.awards.push({ year: year ?? pr.awards.length + 1, id, grade });
      game.session.touch();
      game.render();
      return pr.awards;
    },
    /** Funds a conservation project (adding the coins and the level it needs), for the wall's pins and plaques. */
    fund(id = ECONOMY.projects[0].id) {
      const st = game.session.state;
      st.level = Math.max(st.level, ECONOMY.conservationUnlock);
      st.coins = Math.max(st.coins, 1000 * st.level + 100);
      const r = game.session.fund(id);
      game.session.touch();
      game.render();
      return r;
    },
    // ---- Milestone 11: the Zoopedia, photo mode, audio, settings and languages ----
    /**
     * The Zoopedia (PRD §14): opens it (`species` opens that species' page; `{ tab, biome, query }` filter the list)
     * and returns its totals.
     */
    zoopedia(species = null, { tab = 'all', biome = 'all', query = '' } = {}) {
      const g = game.g;
      Object.assign(g.zp, { tab, biome, query });
      game.show('zoopedia');
      if (species) game.actions.species(species);
      return zoopediaTotals(zoopediaOf(game.session.state));
    },
    /** Gives a species its marks by hand: `{ bronze, silver, gold }` (bronze also notes it as owned). */
    marks(species, { bronze = true, silver = false, gold = false } = {}) {
      const pr = game.session.state.progress;
      if (bronze && !pr.owned.includes(species)) pr.owned.push(species);
      if (silver && !pr.bred.includes(species)) pr.bred.push(species);
      if (gold) takePhoto(game.session.state, species);
      game.render();
      return zoopediaOf(game.session.state).find((e) => e.id === species);
    },
    /**
     * Photo mode (PRD §14): opens it; `{ shoot: true }` takes a photo at once (returns what it was of). `focus` an
     * animal id puts the free camera on it; `dist`, `tilt` (radians above the ground) and `turn` (radians) frame it;
     * `time` picks the light (0 dawn, 1 day, 2 dusk, 3 night, null the clock's).
     */
    photo({ shoot = false, focus = null, dist = null, tilt = null, turn = 0, time = undefined } = {}) {
      if (game.g.screen !== 'photo') game.actions.photo();
      const cam = game.cam;
      if (focus != null) {
        const a = game.session.state.animals.find((x) => x.id === focus);
        // Where it stands when it's drawn; else the middle of its enclosure (it gets drawn once the camera is there).
        const pos = a && (game.view.anchorAt(`animal:${focus}`) ?? game.view.anchorAt(`enclosure:${a.enclosure}`));
        if (pos) cam.focus(pos.x, pos.z, dist ?? cam.rig.goal.dist);
      } else if (dist != null) cam.setDist(dist);
      if (tilt != null) cam.setTilt(tilt);
      if (turn) cam.turnBy(turn);
      if (time !== undefined) game.g.photo.time = time;
      cam.snap();
      game.render();
      if (!shoot) return game.g.screen;
      game.takeShot();
      const l = game.g.photo.last;
      return l && { id: l.id, species: l.species, gold: l.gold };
    },
    /** Settings (PRD §19), changed as the settings screen does: `{ quality, music, sound, muted, language, reducedMotion }`. */
    settings(patch = null) {
      const a = game.actions;
      const now = () => game.settings.get();
      if (patch?.quality) a['set-quality'](patch.quality);
      if (patch?.language) a['set-language'](patch.language);
      if (patch && 'muted' in patch && patch.muted !== now().muted) a['set-mute']();
      if (patch && 'reducedMotion' in patch && patch.reducedMotion !== now().reducedMotion) a['set-motion']();
      if (patch && ('music' in patch || 'sound' in patch)) {
        const s = game.settings.set({ music: patch.music ?? now().music, sound: patch.sound ?? now().sound });
        game.audio.setVolumes({ music: s.music / 100, sound: s.sound / 100, muted: s.muted });
      }
      return now();
    },
    /** The UI language now; `lang('cs')` switches it (and keeps it in the settings). */
    lang(lang) {
      if (lang) game.actions['set-language'](lang);
      return game.strings.lang;
    },
    /** Audio (PRD §16): a species' call (not positional), the music ('day', 'night' or null), a UI sound, the fanfare. */
    call: (species) => game.audio.play(species),
    music: (name) => game.audio.music(name),
    ui: (name) => game.audio.ui(name),
    fanfare: () => game.audio.fanfare(),
    /** Whether the audio is unlocked, and how many animals may call now (those drawn in full). */
    audio: () => ({ unlocked: game.audio.unlocked, audible: game.view.audibleAnimals().length }),
    /**
     * Fills the storage up to `fraction` of the quota with a filler slot, as if other zoos took the room, so the
     * near-full warning shows (PRD §18); `storage(0)` removes the filler.
     */
    storage(fraction = 0.85) {
      const store = createSlotStore(localStorage);
      for (const s of store.list()) if (s.name === '(filler)') store.remove(s.id);
      if (fraction > 0) {
        const u = store.usage();
        const need = Math.max(0, fraction * u.quota - u.bytes);
        store.save('x'.repeat(Math.floor(need / 2)), { name: '(filler)', savedAt: Date.now() - 40 * 86400000, day: 1 });
      }
      game.g.storageWarned = false;
      game.render();
      return store.usage();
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
  console.info('Pawprint Park game helpers: __pawprint.{ newZoo(seed, name), time(when), build(size, biome), place(), land(), view(what), walk(x, z), stars(n), coins(n), save(), snapshot(), loaded(), loseContext(), memory({ all }), state(), game, animals(), addAnimal(species, o), stats(id, v), ill(id, illness, severity), care(id, v), store(food, medicine), chore(start), alerts(), travel(to), enter(id), panel(id, tab), enclosurePanel(id), breed(id, days), hours(n), tutorial(on), die(id, cause), join(a, b), split(id), parts(id), joinMode(a, b), xp(n, { level }), levelUp(level), reputation(n), economy(), steps(), skipTutorial(), market(), buy(i, enclosure), open(screen, arg), goals(awards), tip(id), hire(role, o), staff(), workload(), payday(missed), crowd(v), incident(id, kind), piece(id), award(id, grade), fund(id), area(name, enclosures, o), areas(), price(which, step, kind), midGame({ seed, name, days }), fillZoo({ animals, staff }), drawn(), perf(), weather(id), escape(id), catch(id, { by, ring }), tranquillise(id), inspector({ now, grades }), holiday(id), zoopedia(species, o), marks(species, o), photo(o), settings(patch), lang(lang), call(species), music(name), ui(name), fanfare(), audio(), storage(fraction) }');
}

console.info('Pawprint Park dev helpers: __pawprint.{ mockup(), worldMockup(query), uiMockup(query), world(seed), map(seed), slots(), saveNew(seed) }, __step(frames)');
