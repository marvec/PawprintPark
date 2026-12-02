// Economy pacing simulation for docs/economy.md §7, on the real core.
//
// A scripted "reasonable player" runs a real zoo (createWorld, runHour, the market, build mode's rules, chores, the
// shop) hour by hour and prints checkpoints against the pacing targets (economy.md §1). It's deterministic: the zoo
// comes from a seed, and the player decides from the state.
//
//   bun run sim                    the v1 species (the real core only has the 30 v1 species)
//   bun run sim --v1               the same (kept for the old flag)
//   bun run sim --until=180        run to 180 hours of play
//   bun run sim --seed=7           another map
//   bun run sim --profile=careless a player who misses chores (also: greedy, cautious)
//   bun run sim --sinks=0          no habitat upgrades or conservation projects
//   bun run sim --visitorExp=0.6 --enclosureCoins=300,1500,10000,40000   override any number in src/data/economy.js
//
// Since milestone 8 the player hires real staff from the weekly hiring list when the workload asks for them (the core's
// staff do the chores the keeper leaves, without XP), builds stands, toilets, benches and bins as the crowd grows, and
// buys landmarks before conservation projects (economy.md §3.8).

import { ECONOMY } from '../src/data/economy.js';
import { NEEDS } from '../src/data/animals.js';
import { SPECIES } from '../src/data/species.js';
import { ENCLOSURE_SIZES } from '../src/data/world.js';
import { createWorld } from '../src/core/state.js';
import { generateMap, isLand } from '../src/core/map.js';
import { buildPathNetwork, doorTile, eachTile, needsPath } from '../src/core/paths.js';
import { candidateFor, checkPlace, enclosureCost, placeItem, buyPlot, plotCost, piecePrice } from '../src/core/build.js';
import { capacityOf, hire, hiringList, isRoleUnlocked, monthlyWages, workloadOf } from '../src/core/staff.js';
import { countKinds } from '../src/core/visitors.js';
import { piecesUpkeep } from '../src/core/economy.js';
import { pieceLevel } from '../src/core/progression.js';
import { buyablePlots, plotCoords, plotMask, plotOfTile } from '../src/core/plots.js';
import { runHour } from '../src/core/zoo.js';
import { doChore, CHORES } from '../src/core/chores.js';
import { enclosuresOf, dailyNeed } from '../src/core/care.js';
import { buyFood, buyMedicine, addEquipment, checkEquipment, upgradeCost, upgradeEnclosure } from '../src/core/shop.js';
import { callVet, canMedicate } from '../src/core/illness.js';
import { callTranquilliser, canTranquillise, isDangerous } from '../src/core/escapes.js';
import { weatherAt } from '../src/core/weather.js';
import { marketOf, buyListing, fitOf, transferAnimal, canPart } from '../src/core/market.js';
import {
  appealOf, exchangeStars, fundProject, projectCost, setPrice, speciesPrice, storeRoom, storeUpgrade, upgradeStore,
  visitorsPerDay, zooFoodNeed, borrow, repay, loanLimit,
} from '../src/core/economy.js';
import { gainXp } from '../src/core/economy.js';
import { endTutorial, goalProgress } from '../src/core/goals.js';
const goalProgressOf = (g) => goalProgress(state, g);
import { isUnlocked, speciesLevel } from '../src/core/progression.js';
import { lifeStage } from '../src/core/animals.js';
import { drivers } from '../src/core/needs.js';
import { total } from '../src/core/ledger.js';
import { groundOf, slotsOf, kitOf, wearsKit } from '../src/core/enclosure.js';
import { DAYS_PER_MONTH, HOURS_PER_DAY, MINUTES_PER_HOUR } from '../src/core/time.js';

// ---- Flags ----------------------------------------------------------------------------------------------------------

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v === undefined ? true : v];
  }),
);
const PROFILES = {
  // Work points the keeper puts in a day, how often chores are missed, the price step, and how much spare cash
  // (months of costs) the player keeps before spending.
  good: { keeperPoints: 20, skip: 0, price: 2, reserve: 1 },
  careless: { keeperPoints: 12, skip: 0.35, price: 2, reserve: 0.5 },
  greedy: { keeperPoints: 20, skip: 0, price: 3, reserve: 0.5 },
  cautious: { keeperPoints: 20, skip: 0, price: 1, reserve: 3 },
};
const profile = PROFILES[args.profile ?? 'good'] ?? PROFILES.good;
const SEED = Number(args.seed ?? 6);
const SINKS = args.sinks === undefined ? true : Number(args.sinks) !== 0;

// --key=value overrides any economy number; a comma list overrides an array or a per-size table.
for (const [k, v] of Object.entries(args)) {
  if (!(k in ECONOMY) || v === true) continue;
  const cur = ECONOMY[k];
  if (typeof cur === 'number') ECONOMY[k] = Number(v);
  else if (Array.isArray(cur)) ECONOMY[k] = String(v).split(',').map(Number);
  else if (cur && typeof cur === 'object' && ['S', 'M', 'L', 'XL'].every((s) => s in cur)) {
    const n = String(v).split(',').map(Number);
    ECONOMY[k] = { S: n[0], M: n[1], L: n[2], XL: n[3] };
  }
}

// Work points per chore (economy.md §3.3).
const POINTS = ECONOMY.workPoints;
const MIN_PER_DAY = 2;

// ---- The zoo --------------------------------------------------------------------------------------------------------

const map = generateMap(SEED);
const state = createWorld({ seed: SEED, name: 'Sim Park' });
const sim = { log: [], hash: 0 };
const log = (what) => sim.log.push({ hour: hour(), what });
const hour = () => Math.floor(state.clock.minute / MINUTES_PER_HOUR);
const startHour = hour();
const playMinutes = () => ((hour() - startHour) / HOURS_PER_DAY) * MIN_PER_DAY;

/** A seeded coin toss for the careless profile. */
function chance(salt) {
  let h = 2166136261 ^ sim.hash++;
  for (const c of `${SEED}:${salt}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const monthlyCosts = () => {
  let daily = 0;
  for (const p of state.placements) if (p.kind === 'enclosure') daily += ECONOMY.enclosureUpkeep[p.size];
  for (const [food, n] of Object.entries(zooFoodNeed(state))) daily += n * ECONOMY.foodPrices[food];
  return daily * DAYS_PER_MONTH + monthlyWages(state) + piecesUpkeep(state) + (state.loan ?? 0) * ECONOMY.loanInterest;
};
const reserve = () => monthlyCosts() * profile.reserve;
const canAfford = (cost) => state.coins - cost >= reserve();

// ---- Chores: the keeper's own (XP); the staff work in the core's clock work ----------------------------------------

function choreList() {
  const out = [];
  // Animals on the loose first (PRD §13.2): the keeper catches the ones that aren't dangerous; for a dangerous one the
  // vet comes with a tranquilliser (unless a guard on shift catches it first).
  for (const a of state.animals) {
    if (!a.escape) continue;
    if (!isDangerous(a.species)) out.push({ kind: 'catch', enclosure: a.enclosure, animal: a.id });
    else if (canTranquillise(state, a).reason !== 'called' && ensureCash(canTranquillise(state, a).cost)) callTranquilliser(state, a, state.clock.minute);
  }
  for (const p of enclosuresOf(state)) {
    const residents = state.animals.filter((a) => a.enclosure === p.id);
    const c = p.care;
    if (residents.length) {
      const need = dailyNeed(state, p);
      if (Object.entries(need).some(([f, n]) => (c.feeder[f] ?? 0) < n)) out.push({ kind: 'feed', enclosure: p.id });
      if (c.water < 70 || c.waterQuality < 60) out.push({ kind: 'water', enclosure: p.id });
      for (const a of residents) if (a.illness?.severity === 'mild') out.push({ kind: 'medicine', enclosure: p.id, animal: a.id });
    }
    if (c.broken || c.fence < 40) out.push({ kind: 'repair', enclosure: p.id });
    if (residents.length && (c.kit ?? 100) < 40 && wearsKit(state, p)) out.push({ kind: 'fix', enclosure: p.id });
    for (const serial of c.poop) out.push({ kind: 'poop', enclosure: p.id, serial });
    if (c.cleanliness < 70) out.push({ kind: 'clean', enclosure: p.id });
  }
  // Full bins (PRD §9): until a janitor does it, the keeper empties them (picking up litter at the bin).
  const bins = state.placements.filter((b) => b.kind === 'bin');
  if (!state.staff.some((m) => m.role === 'janitor') && bins.length && state.crowd.bins >= ECONOMY.binEmptyAt * ECONOMY.binHolds * bins.length) {
    for (const b of bins) out.push({ kind: 'bin', enclosure: b.id });
  }
  // Food and water everywhere first, then medicine, repairs, poop and cleaning.
  const order = ['catch', 'feed', 'water', 'medicine', 'repair', 'fix', 'poop', 'clean', 'bin'];
  return out.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
}

function doChores(keeperPoints, rounds) {
  let keeper = keeperPoints;
  let left = 0;
  for (const c of choreList()) {
    const pts = POINTS[c.kind];
    if (c.kind === 'medicine') {
      const a = state.animals.find((b) => b.id === c.animal);
      const can = a && canMedicate(state, a);
      if (can && !can.ok && can.reason === 'no-medicine') buyMedicine(state, can.medicine, 1);
    }
    if (keeper >= pts) {
      if (profile.skip && chance(`skip:${c.kind}`) < profile.skip) continue;
      const r = doChore(state, c.kind === 'bin' ? { ...c, kind: 'litter' } : c, state.clock.minute);
      keeper -= pts;
      if (r.ok) events(gainXp(state, r.xp, 'chore'));
    } else left += pts;
  }
  return left;
}

/** Finds coins for something that can't wait (food, the vet): stars first, then the bank. */
function ensureCash(amount) {
  if (state.coins >= amount) return true;
  const stars = Math.min(state.stars, Math.ceil((amount - state.coins) / ECONOMY.starToCoins));
  if (stars > 0) {
    exchangeStars(state, stars);
    sim.exchanged = (sim.exchanged ?? 0) + stars;
  }
  if (state.coins >= amount) return true;
  const room = loanLimit(state) - (state.loan ?? 0);
  const ask = Math.min(room, Math.ceil((amount - state.coins + 500) / ECONOMY.loanStep) * ECONOMY.loanStep);
  if (ask > 0 && borrow(state, ask).ok && !sim.borrowed) {
    sim.borrowed = true;
    log('first loan');
  }
  return state.coins >= amount;
}

// ---- Vet, food, staff -------------------------------------------------------------------------------------------------

function careForIll() {
  for (const a of state.animals) {
    if (!a.illness || a.illness.severity === 'mild') continue;
    if (state.vetCalls.some((c) => c.animal === a.id)) continue;
    if (a.illness.nextCheck != null && state.clock.minute < a.illness.nextCheck) continue;
    ensureCash(ECONOMY.vetBase + ECONOMY.vetPerTier * BY_ID[a.species].tier);
    callVet(state, a, state.clock.minute);
  }
}

function stockFood() {
  const need = zooFoodNeed(state);
  // The scarcest food first (days it lasts), so a full storehouse doesn't squeeze out a small stock.
  const order = Object.entries(need).sort(([a, x], [b, y]) => (state.store.food[a] ?? 0) / x - (state.store.food[b] ?? 0) / y);
  for (const [food, n] of order) {
    const have = state.store.food[food] ?? 0;
    if (have >= n * 4) continue;
    let want = Math.min(storeRoom(state), Math.ceil(n * 6 - have));
    const up = storeUpgrade(state);
    if (want < n * 2 && up && state.level >= up.level && canAfford(up.price)) {
      upgradeStore(state);
      want = Math.min(storeRoom(state), Math.ceil(n * 6 - have));
    }
    if (want > 0 && ensureCash(want * ECONOMY.foodPrices[food])) buyFood(state, food, want);
  }
}

/**
 * Hiring: a first caretaker when the keeper leaves work undone, then whoever the workload hints ask for (janitors once
 * there's litter to pick up, guards once crowds come, a vet for a big zoo), the best value candidate on the list.
 */
function hireStaff(left) {
  const want = new Set();
  const w = Object.fromEntries(workloadOf(state).map((x) => [x.role, x]));
  if (left > 4 && !w.caretaker.staff) want.add('caretaker');
  if (w.caretaker.staff && w.caretaker.hire) want.add('caretaker');
  const visitors = state.ledger.days.at(-1)?.visitors ?? 0;
  if ((state.crowd.litter > 30 || state.crowd.toilets < 60) && (w.janitor.hire || !w.janitor.staff)) want.add('janitor');
  if (visitors > 150 && w.guard.hire) want.add('guard');
  if (state.animals.length > 30 && w.vet.hire) want.add('vet');
  for (const role of want) {
    if (!isRoleUnlocked(state, role)) continue;
    const best = hiringList(state)
      .filter((c) => c.role === role)
      .sort((a, b) => capacityOf({ ...b, unpaid: 0 }) / b.wage - capacityOf({ ...a, unpaid: 0 }) / a.wage)[0];
    if (!best || state.coins < best.wage * 2 + reserve() * 0.5) continue;
    if (hire(state, best.id).ok) {
      sim.hired = (sim.hired ?? 0) + 1;
      if (!sim.firstHire) {
        sim.firstHire = true;
        log(`first hire (${role})`);
      }
    }
  }
}

/**
 * Facilities for the crowd, once the zoo has three enclosures: enough stands, toilets, benches and bins for
 * yesterday's visitors (economy.md §2.4), in the order they unlock, and the attractions once the zoo can afford them.
 */
function buildFacilities() {
  if (enclosuresOf(state).length < 3) return;
  const visitors = Math.max(20, state.ledger.days.at(-1)?.visitors ?? 0);
  const n = countKinds(state);
  const wanted = [
    ['bin', Math.ceil(visitors / ECONOMY.binServes)],
    ['drinks', Math.ceil(visitors / ECONOMY.stands.drinks.serves)],
    ['toilet', Math.ceil(visitors / ECONOMY.toiletServes)],
    ['bench', Math.min(12, Math.ceil(visitors / ECONOMY.benchServes))],
    ['coffee', 1],
    ['hotdog', Math.ceil(visitors / ECONOMY.stands.hotdog.serves)],
    ['ice-cream', 1],
    ['playground', Math.ceil(visitors / ECONOMY.attractions.playground.serves)],
    ['souvenir', 1],
    ['carousel', visitors > 200 ? 1 : 0],
    ['restaurant', visitors > 150 ? Math.ceil(visitors / ECONOMY.stands.restaurant.serves) : 0],
    ['show-arena', visitors > 400 ? 1 : 0],
  ];
  for (const [id, count] of wanted) {
    if ((n[id] ?? 0) >= count || (state.level ?? 1) < pieceLevel(id)) continue;
    if (!canAfford(piecePrice(id))) return;
    const item = { kind: 'piece', id };
    const spot = findSpot(item);
    if (!spot || spot === 'no-room') return;
    if (placeItem(state, map, item, spot, net).ok) {
      sim.facilities = (sim.facilities ?? 0) + 1;
      if (!sim.firstStand && ECONOMY.stands[id]) {
        sim.firstStand = true;
        log(`first stand (${id})`);
      }
    }
    return;
  }
}

// ---- Animals and enclosures -------------------------------------------------------------------------------------------

const BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
const owned = () => new Set(state.animals.map((a) => a.species));
const target = (sp) => Math.max(2, NEEDS[sp].group[0]);
/** The group the player keeps: a little above the minimum, so there's room for babies to grow up. */
const keep = (sp) => Math.min(NEEDS[sp].group[1], Math.max(target(sp) + 1, 3));
/** The smallest enclosure that holds a group of the species with room for babies. */
const sizeFor = (sp) => ['S', 'M', 'L', 'XL'].find((s) => ENCLOSURE_SIZES[s] ** 2 >= NEEDS[sp].space * (target(sp) + 2)) ?? 'XL';

/** The best unlocked species the zoo doesn't have yet. */
function wantedSpecies() {
  const have = owned();
  const homes = new Set(enclosuresOf(state).filter((p) => state.animals.some((a) => a.enclosure === p.id)).map((p) => p.id));
  const planned = new Set(enclosuresOf(state).filter((p) => !homes.has(p.id) && p.plan).map((p) => p.plan));
  return SPECIES.filter((s) => NEEDS[s.id] && isUnlocked(state, 'species', s.id) && !have.has(s.id) && !planned.has(s.id)).sort((a, b) => b.tier - a.tier || speciesLevel(b.id) - speciesLevel(a.id));
}

/** Buys what the market has for the zoo's empty or short-handed enclosures. */
function stockAnimals() {
  const m = marketOf(state);
  for (const p of enclosuresOf(state)) {
    const residents = state.animals.filter((a) => a.enclosure === p.id);
    const sp = residents[0]?.species ?? p.plan;
    if (!sp) continue;
    const need = target(sp) - residents.filter((a) => a.species === sp).length;
    if (need <= 0) continue;
    const sexes = new Set(residents.filter((a) => a.species === sp).map((a) => a.sex));
    for (const l of m.listings) {
      if (l.bought || l.species !== sp) continue;
      if (sexes.size === 1 && sexes.has(l.sex) && need <= 1) continue;
      if (!canAfford(l.price)) continue;
      const r = buyListing(state, l.id, p.id);
      if (r.ok) {
        events(r.events);
        if (BY_ID[sp].tier >= 3 && !sim.tier3) {
          sim.tier3 = true;
          log(`first tier 3+ species (${BY_ID[sp].name})`);
        }
        sexes.add(l.sex);
        break;
      }
    }
  }
}

let net = null;
/** Searches that found no room, until more land is bought (a full search is slow; the player never sells). */
const noRoom = new Set();
/** The first spot in unlocked land where an enclosure or a piece fits, searching outward from the gate. */
function findSpot(item) {
  const key = `${item.kind === 'piece' ? item.id : item.size}:${state.plots.length}`;
  if (noRoom.has(key)) return 'no-room';
  net = buildPathNetwork(map, state.plots, state.placements);
  const gate = state.placements.find((p) => p.kind === 'entrance-gate');
  const spots = [];
  for (const i of state.plots) {
    const { px, pz } = plotCoords(i);
    for (let z = pz * 24; z < pz * 24 + 24; z += 2) for (let x = px * 24; x < px * 24 + 24; x += 2) spots.push({ x, z, d: Math.hypot(x - gate.x, z - gate.z) });
  }
  spots.sort((a, b) => a.d - b.d);
  // Spots whose door can't reach the paths over free land are skipped before the route search: they would fail
  // anyway, and a failing search explores everything it can reach, which is slow. Decorations need no path.
  // Facilities and landmarks go along the paths there are (their door on a path), so they don't cut up the land with
  // new paths of their own.
  const reach = pathReach();
  const nearPath = (spot) => {
    if (item.kind === 'piece' && !needsPath({ kind: item.id })) return true;
    const d = doorTile(candidateFor(item, spot));
    if (!(d.x >= 0 && d.z >= 0 && d.x < map.size && d.z < map.size)) return false;
    return item.kind === 'piece' ? net.path[d.z * map.size + d.x] === 1 : reach[d.z * map.size + d.x] === 1;
  };
  // Pieces try every tile (they're small); enclosures every second one.
  if (item.kind === 'piece') {
    spots.length = 0;
    for (const i of state.plots) {
      const { px, pz } = plotCoords(i);
      for (let z = pz * 24; z < pz * 24 + 24; z++) for (let x = px * 24; x < px * 24 + 24; x++) spots.push({ x, z, d: Math.hypot(x - gate.x, z - gate.z) });
    }
    spots.sort((a, b) => a.d - b.d);
  }
  for (const s of spots) {
    for (const rot of [0, 1, 2, 3]) {
      if (!nearPath({ x: s.x, z: s.z, rot })) continue;
      const r = checkPlace(state, map, item, { x: s.x, z: s.z, rot }, net);
      if (r.ok) return { x: s.x, z: s.z, rot };
      if (r.reason === 'stars' || r.reason === 'coins' || r.reason === 'level') return null;
    }
  }
  noRoom.add(key);
  return 'no-room';
}

/** The tiles from which a route can reach the path network over free, unlocked land (1), as `canPlace` routes. */
function pathReach() {
  const size = map.size;
  const reach = new Uint8Array(size * size);
  const mask = plotMask(state.plots);
  const blocked = new Uint8Array(size * size);
  for (const p of state.placements) eachTile(p, (x, z) => { if (x >= 0 && z >= 0 && x < size && z < size) blocked[z * size + x] = 1; });
  const queue = [];
  for (let i = 0; i < size * size; i++) if (net.path[i]) {
    reach[i] = 1;
    queue.push(i);
  }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    const x = i % size;
    const z = (i - x) / size;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const nz = z + dz;
      const j = nz * size + nx;
      if (nx < 0 || nz < 0 || nx >= size || nz >= size || reach[j]) continue;
      if (blocked[j] || !mask[plotOfTile(nx, nz)] || !isLand(map, nx, nz)) continue;
      reach[j] = 1;
      queue.push(j);
    }
  }
  return reach;
}

function expand() {
  // Every enclosure stocked (or waiting for the market) first.
  const empty = enclosuresOf(state).filter((p) => !state.animals.some((a) => a.enclosure === p.id));
  for (const p of empty) if (!p.plan) {
    const sp = wantedSpecies().find((s) => fitOf(state, s.id, p.id).fit === 'good');
    if (sp) p.plan = sp.id;
  }
  if (empty.length) return;
  // The best species the zoo can afford to house and stock now.
  const price = (x) => ECONOMY.enclosureCoins[sizeFor(x.id)] + target(x.id) * speciesPrice(x.id);
  // Once the zoo has a few species, the player saves up for the cheapest species of the best tier unlocked when it's
  // within reach (twice the coins at most) instead of filling in cheap ones.
  // A species whose enclosure found no room after three more plots of land is left for later.
  const wanted = wantedSpecies().filter((x) => (sim.landFor?.[x.id] ?? 0) < 3);
  const best = wanted.filter((x) => x.tier === wanted[0].tier).sort((a, b) => price(a) - price(b))[0];
  const saving = best && owned().size >= 3 && price(best) <= 2 * state.coins;
  const sp = saving ? (canAfford(price(best)) ? best : null) : wanted.find((x) => canAfford(price(x)));
  if (!sp) return;
  const item = { kind: 'enclosure', size: sizeFor(sp.id), biome: sp.biome };
  const cost = enclosureCost(state, item.size);
  if (state.stars < cost.stars) return;
  const spot = findSpot(item);
  if (spot === 'no-room') {
    const plot = buyablePlots(state.plots).sort((a, b) => Math.abs(plotCoords(a).px - 4.5) + plotCoords(b).pz - (Math.abs(plotCoords(b).px - 4.5) + plotCoords(a).pz))[0];
    if (plot != null && state.stars >= plotCost(state).stars && buyPlot(state, plot).ok) (sim.landFor ??= {})[sp.id] = (sim.landFor[sp.id] ?? 0) + 1;
    return;
  }
  if (!spot) return;
  const r = placeItem(state, map, item, spot, net);
  if (r.ok) r.placement.plan = sp.id;
}

/** Equipment the residents enjoy or need for the temperature. */
function equip() {
  for (const p of enclosuresOf(state)) {
    const residents = state.animals.filter((a) => a.enclosure === p.id);
    if (!residents.length) continue;
    const wants = new Set();
    for (const a of residents) {
      for (const d of drivers(state, a, state.clock.minute)) {
        if (d.note === 'driver.enrichment.missing') wants.add(d.params.item);
        if (d.note === 'driver.temperature.cold' && d.score < 70) wants.add('heater');
        if (d.note === 'driver.temperature.hot' && d.score < 70) wants.add('cooler');
        if (d.note === 'driver.water.pool') wants.add('pool');
      }
    }
    for (const id of wants) {
      const c = checkEquipment(state, p, id);
      if (c.ok && canAfford(c.cost)) addEquipment(state, p, id);
    }
    // A feeder and a water point for every four animals or so.
    for (const id of ['water', 'feeder']) {
      const have = kitOf(state, p).filter((e) => e === id).length;
      if (have < Math.ceil(residents.length / 4) && checkEquipment(state, p, id).ok && canAfford(ECONOMY.equipmentPrices[id])) addEquipment(state, p, id);
    }
  }
}

/** Breeding on while a group is below the size the player keeps, off once it's there (the panel's toggle). */
function planBreeding() {
  for (const p of enclosuresOf(state)) {
    const residents = state.animals.filter((a) => a.enclosure === p.id);
    const sp = residents[0]?.species;
    if (!sp) continue;
    const on = residents.filter((a) => a.species === sp).length < keep(sp);
    for (const a of residents) a.breeding = on;
  }
}

/** Surplus animals go to partner zoos (stars and reputation) when an enclosure gets crowded or a group too big. */
function transferSurplus() {
  for (const p of enclosuresOf(state)) {
    const residents = state.animals.filter((a) => a.enclosure === p.id);
    const needed = residents.reduce((s, a) => s + NEEDS[a.species].space, 0);
    const sp = residents[0]?.species;
    const big = sp && residents.filter((a) => a.species === sp).length > keep(sp);
    if (needed <= groundOf(state, p) && !big) continue;
    const stage = (a) => lifeStage(a, state.clock.minute);
    const young = residents.filter((a) => canPart(state, a.id).ok).sort((x, y) => Number(stage(x) !== 'juvenile') - Number(stage(y) !== 'juvenile') || y.bornMinute - x.bornMinute);
    let count = residents.filter((a) => a.species === sp).length;
    for (const a of young) {
      if (count <= keep(sp)) break;
      // Keep a breeding pair.
      const same = state.animals.filter((b) => b.enclosure === p.id && b.species === a.species && b.sex === a.sex && b !== a && lifeStage(b, state.clock.minute) !== 'baby');
      if (!same.length) continue;
      const r = transferAnimal(state, a.id);
      if (r.ok) {
        sim.transfers = (sim.transfers ?? 0) + 1;
        count--;
      }
    }
  }
}

/** A player works toward the active goals they can act on directly. */
function pursueGoals() {
  for (const g of state.progress.goals) {
    if (g.kind === 'fund' && isUnlocked(state, 'conservation') && canAfford(projectCost(state))) fundProject(state, ECONOMY.projects[(sim.funded = (sim.funded ?? 0) + 1) % ECONOMY.projects.length].id);
    if (g.kind === 'breed') for (const a of state.animals) if (a.species === g.params.species) a.breeding = true;
    if (g.kind === 'upgrade') {
      const p = enclosuresOf(state).filter((q) => (q.upgrade ?? 0) < g.target && upgradeCost(state, q) != null).sort((a, b) => upgradeCost(state, a) - upgradeCost(state, b))[0];
      if (p && canAfford(upgradeCost(state, p))) upgradeEnclosure(state, p);
    }
  }
}

function money() {
  // Exchange spare stars when coins are the bottleneck.
  const next = enclosureCost(state, 'L').stars;
  const spare = state.stars - 2 * next;
  const sp = wantedSpecies()[0];
  const wanted = sp ? ECONOMY.enclosureCoins[sizeFor(sp.id)] + target(sp.id) * speciesPrice(sp.id) : 0;
  const lastMonth = state.ledger.months.at(-1);
  // A month loses money on running costs; building and conservation are the player's choice, not a loss.
  const running = (m) => total(m.expenses) - (m.expenses.building ?? 0) - (m.expenses.conservation ?? 0);
  const losing = lastMonth && total(lastMonth.income) - (lastMonth.income.exchange ?? 0) < running(lastMonth);
  if (spare > 0 && (state.coins < 2 * reserve() + wanted || losing)) {
    exchangeStars(state, spare);
    sim.exchanged = (sim.exchanged ?? 0) + spare;
  }
  // Borrow when broke; repay when flush.
  if (state.coins < 0) {
    const r = borrow(state, Math.min(loanLimit(state) - state.loan, Math.ceil((-state.coins + 500) / 500) * 500));
    if (r.ok && !sim.borrowed) {
      sim.borrowed = true;
      log('first loan');
    }
  } else if (state.loan && state.coins > state.loan + 3 * reserve()) repay(state, state.loan);
  if (!SINKS) return;
  // Landmarks first (economy.md §3.8): the cheapest unlocked one not built yet, with three months of costs put by.
  const lm = ECONOMY.landmarks.find((l) => l.level <= state.level && !state.placements.some((p) => p.kind === l.id));
  if (lm && state.coins - lm.price > 3 * monthlyCosts() + wanted) {
    const spot = findSpot({ kind: 'piece', id: lm.id });
    if (spot && spot !== 'no-room' && placeItem(state, map, { kind: 'piece', id: lm.id }, spot, net).ok) {
      sim.landmarks = (sim.landmarks ?? 0) + 1;
      if (sim.landmarks === 1) log(`first landmark (${lm.id})`);
    }
  }
  // Habitat upgrades: the cheapest one, once the next expansion is funded.
  const up = enclosuresOf(state)
    .filter((p) => state.animals.some((a) => a.enclosure === p.id) && upgradeCost(state, p) != null)
    .map((p) => ({ p, cost: upgradeCost(state, p) }))
    .sort((a, b) => a.cost - b.cost)[0];
  if (up && canAfford(up.cost + wanted)) {
    upgradeEnclosure(state, up.p);
    sim.upgrades = (sim.upgrades ?? 0) + 1;
  }
  // Conservation soaks up anything beyond six months of costs and the next expansion.
  if (isUnlocked(state, 'conservation')) {
    while (state.coins - projectCost(state) > 6 * monthlyCosts() + wanted) {
      const r = fundProject(state, ECONOMY.projects[(sim.funded ?? 0) % ECONOMY.projects.length].id);
      if (!r.ok) break;
      sim.funded = (sim.funded ?? 0) + 1;
    }
  }
}

// ---- Events from the core ---------------------------------------------------------------------------------------------

const MARKS = new Set([2, 4, 7, 15, 20, 32, 50]);
function events(list) {
  for (const e of list) {
    if (e.type === 'level' && MARKS.has(e.level)) log(`level ${e.level}`);
    if (e.type === 'born' && !sim.born) {
      sim.born = true;
      const mum = state.animals.find((a) => a.id === e.mother);
      log(`first birth (${BY_ID[mum?.species]?.name ?? '?'})`);
    }
    if (e.type === 'tutorial-done') log('tutorial done');
    const xp = e.type === 'xp' ? e.xp : e.type === 'goal-done' || e.type === 'award' || e.type === 'new-species' ? e.xp : 0;
    if (xp) (sim.xp ??= {})[e.type === 'xp' ? e.why : e.type] = ((sim.xp ??= {})[e.type === 'xp' ? e.why : e.type] ?? 0) + xp;
    if (e.type === 'died' && e.preventable) sim.deaths = (sim.deaths ?? 0) + 1;
    // Events (PRD §13): escapes and who caught them, the inspector's grades.
    if (e.type === 'escape') (sim.escapes ??= { ordinary: 0, dangerous: 0 })[e.dangerous ? 'dangerous' : 'ordinary']++;
    if (e.type === 'caught') (sim.caught ??= {})[e.by] = ((sim.caught ??= {})[e.by] ?? 0) + 1;
    if (e.type === 'inspection') (sim.inspections ??= []).push(`${e.grade} ${e.score}${e.fine ? ` (fine ${e.fine})` : ''}`);
    if (e.type === 'ill' || e.type === 'worse') (sim.ill ??= {})[`${e.type}:${e.illness}:${e.severity ?? ''}`] = ((sim.ill ??= {})[`${e.type}:${e.illness}:${e.severity ?? ''}`] ?? 0) + 1;
  }
}

// ---- The tutorial, done the way a player does it in the first minutes --------------------------------------------

function tutorial() {
  const pen = state.placements.find((p) => p.id === state.tutorial.enclosure);
  const sheep = state.animals.find((a) => a.id === state.tutorial.sheep);
  Object.assign(state.keeper, { x: pen.x + 3, z: pen.z + 3 });
  for (const serial of [...pen.care.poop]) doChore(state, { kind: 'poop', enclosure: pen.id, serial }, state.clock.minute);
  for (const kind of ['clean', 'feed', 'water']) events(gainXp(state, doChore(state, { kind, enclosure: pen.id }, state.clock.minute).xp, 'chore'));
  sheep.name = 'Dolly';
  events(gainXp(state, doChore(state, { kind: 'medicine', enclosure: pen.id, animal: sheep.id }, state.clock.minute).xp ?? 0, 'chore'));
  const empty = state.placements.find((p) => p.kind === 'enclosure' && p.id !== pen.id);
  for (const l of marketOf(state).listings.filter((x) => x.species === 'domestic-goat')) events(buyListing(state, l.id, empty.id).events ?? []);
  // A ram for the ewe, so the sheep can breed too.
  setPrice(state, profile.price);
  // The profile's price step goes for every stand type and ride too (greedy: all pricey).
  for (const kind of Object.keys(ECONOMY.stands)) setPrice(state, profile.price, 'stands', kind);
  for (const kind of Object.keys(ECONOMY.attractions)) setPrice(state, profile.price, 'tickets', kind);
  events(runHourEvents([]));
}
const runHourEvents = (list) => list;

// ---- Run ----------------------------------------------------------------------------------------------------------------

const checkpoints = [
  [10, 'L2, sheep healthy, goat bought'],
  [30, 'L4, 3–4 encl, 6–8 animals, 1st hire'],
  [60, 'L7, first tier 3, first baby'],
  [300, 'L15, ~8 encl, 5–6 staff'],
  [600, 'L20, lions/tigers, 3–4 biomes'],
  [1800, 'L32, elephants, polar bears'],
  [4800, 'L50 between 80 and 100 h'],
  [6000, 'L50, everything unlocked'],
];
const until = Number(args.until ?? 100) * 60;
const marks = checkpoints.filter(([m]) => m <= until);
if (until > marks.at(-1)?.[0]) marks.push([until, 'long run']);

const fmt = (n) => (Math.abs(n) >= 10000 ? `${Math.round(n / 1000)}k` : Math.round(n).toLocaleString('en'));
const time = (min) => (min < 60 ? `${min} min` : `${+(min / 60).toFixed(1)} h`);
const rows = [];
let ci = 0;
const t0 = performance.now();

tutorial();
if (state.flags.tutorial === 'active') events(endTutorial(state, 'skipped'));

while (ci < marks.length) {
  const h = hour() + 1;
  state.clock.minute = h * MINUTES_PER_HOUR;
  const ev = runHour(state, h);
  events(ev);
  const inDay = h % HOURS_PER_DAY;
  if (inDay === 0) (sim.weather ??= {})[weatherAt(state)] = ((sim.weather ??= {})[weatherAt(state)] ?? 0) + 1;
  if (inDay === 7 || inDay === 12 || inDay === 17) {
    careForIll();
    stockFood();
    const left = doChores(profile.keeperPoints / 3, 3);
    if (inDay === 17) hireStaff(left);
  }
  if (inDay === 9) {
    equip();
    stockAnimals();
    expand();
    buildFacilities();
    transferSurplus();
    planBreeding();
    pursueGoals();
    money();
  }
  if (inDay === 0 && (h / HOURS_PER_DAY) % DAYS_PER_MONTH === 0) {
    // --trace prints every month: the books, the zoo and why animals died.
    if (args.trace) {
      const m = state.ledger.months.at(-1);
      const causes = {};
      for (const r of state.remembered) causes[r.cause] = (causes[r.cause] ?? 0) + 1;
      console.log(`${time(Math.round(playMinutes()))}\tL${state.level}\tcoins ${Math.round(state.coins)}\tloan ${state.loan}\tstars ${state.stars}\tanimals ${state.animals.length}\tin ${m ? JSON.stringify(m.income) : ''}\tout ${m ? JSON.stringify(m.expenses) : ''}\tdied ${JSON.stringify(causes)}\tfood ${JSON.stringify(state.store.food)}`);
    }
  }
  if (playMinutes() >= marks[ci][0]) {
    const last = state.ledger.months.at(-1) ?? { income: {}, expenses: {} };
    const encl = enclosuresOf(state);
    rows.push([
      time(marks[ci][0]),
      state.level,
      encl.length,
      owned().size,
      state.animals.length,
      Math.max(0, ...state.animals.map((a) => BY_ID[a.species].tier)),
      (state.staff ?? []).length,
      sim.facilities ?? 0,
      fmt(state.ledger.days.at(-1)?.visitors ?? 0),
      state.ledger.days.at(-1)?.happiness ?? 0,
      fmt(total(last.income)),
      fmt(total(last.expenses)),
      fmt(state.coins),
      fmt(state.stars),
      Math.round(state.reputation),
      fmt(sim.exchanged ?? 0),
      sim.upgrades ?? 0,
      sim.funded ?? 0,
      sim.landmarks ?? 0,
      `${Math.round(state.animals.reduce((s, a) => s + a.stats.happiness, 0) / Math.max(1, state.animals.length))}%`,
      state.progress.happyDays,
      sim.deaths ?? 0,
      marks[ci][1],
    ]);
    ci++;
  }
}

const head = ['Time', 'Lvl', 'Encl', 'Spec', 'Anim', 'Tier', 'Staff', 'Fac', 'Vis/day', 'VisHap', 'Income/mo', 'Spend/mo', 'Coins', 'Stars', 'Rep', 'Exch', 'Upgr', 'Proj', 'Lmk', 'Happy', 'HappyDays', 'Deaths', 'Target'];
const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
const line = (r) => r.map((c, i) => String(c).padEnd(widths[i])).join('  ');
if (!args.v1) console.log('The real core has the 30 v1 species only, so this is the v1 run (--v1).');
console.log(`Real core, seed ${SEED}, profile ${args.profile ?? 'good'}; visitors = ${ECONOMY.visitorK} × Appeal^${ECONOMY.visitorExp}; staff and stands from the core\n`);
console.log(line(head));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
rows.forEach((r) => console.log(line(r)));
console.log('\nMilestones:');
for (const e of sim.log) console.log(`  ${time(Math.round(((e.hour - startHour) / HOURS_PER_DAY) * MIN_PER_DAY)).padStart(8)}  ${e.what}`);
console.log(`\nEvents: escapes ${JSON.stringify(sim.escapes ?? {})}, caught by ${JSON.stringify(sim.caught ?? {})}; inspections ${(sim.inspections ?? []).join(', ') || 'none'}; weather days ${JSON.stringify(sim.weather ?? {})}`);
if (args.trace) {
  console.log('\nIllnesses:', JSON.stringify(sim.ill));
  console.log('XP by source:', JSON.stringify(sim.xp), 'goals done:', state.progress.goalsDone, 'active:', JSON.stringify(state.progress.goals.map((g) => [g.kind, g.target, ...goalProgressOf(g)])));
}
console.log(`\n(${((performance.now() - t0) / 1000).toFixed(1)} s)`);

export { state, sim, rows, CHORES, appealOf, visitorsPerDay };
