// The animal model's data (PRD §5, §6): each v1 species' needs and biology, the foods, the illnesses, the traits and
// the equipment, plus the rates the care simulation runs on. Prices live in economy.js. Biology follows real animals
// in zoos, scaled to the game calendar: one in-game month stands for one real month and one in-game year for one
// real year (a lion's 110-day pregnancy is 3.6 months, about 25 in-game days or 50 minutes of play).

/**
 * @typedef {{
 *   space: number, group: [number, number], temp: [number, number], water: 'drink' | 'swim',
 *   food: string, portions: number, enrichment: string[],
 *   lifespan: number, maturity: number, gestation: number, litter: [number, number],
 *   nocturnal?: boolean, contact: 'tame' | 'wild' | 'dangerous', predator?: boolean, size: 1 | 2 | 3 | 4,
 * }} Needs
 *   - `space`: tiles per animal; `group`: the comfortable group size; `temp`: comfort range in °C.
 *   - `water`: `swim` needs a pool (a water biome or the pool equipment) as well as drinking water.
 *   - `food`: the diet type, `portions` per day; `enrichment`: equipment it enjoys.
 *   - `lifespan` and `maturity` in years; `gestation` (or incubation) in real days; `litter` min–max.
 *   - `contact`: tame animals can be petted and brushed; wild ones take treats by hand; dangerous ones only take
 *     treats through a feeding chute (PRD §6.8).
 *   - `size` 1–4 (small to huge) sets how much poop and fence wear an animal makes, and who wins a fight.
 */

/** @type {Record<string, Needs>} */
export const NEEDS = {
  'domestic-sheep': { space: 8, group: [2, 10], temp: [-10, 28], water: 'drink', food: 'hay', portions: 2, enrichment: ['shelter', 'toy'], lifespan: 12, maturity: 1, gestation: 150, litter: [1, 2], contact: 'tame', size: 2 },
  'domestic-goat': { space: 8, group: [2, 8], temp: [-10, 30], water: 'drink', food: 'hay', portions: 2, enrichment: ['climbing-frame', 'toy'], lifespan: 15, maturity: 1, gestation: 150, litter: [1, 3], contact: 'tame', size: 2 },
  'domestic-pig': { space: 10, group: [1, 4], temp: [0, 28], water: 'drink', food: 'vegetables', portions: 2, enrichment: ['toy', 'pool'], lifespan: 15, maturity: 0.6, gestation: 115, litter: [4, 8], contact: 'tame', size: 2 },
  'domestic-rabbit': { space: 3, group: [2, 8], temp: [-5, 26], water: 'drink', food: 'vegetables', portions: 1, enrichment: ['shelter', 'toy'], lifespan: 9, maturity: 0.5, gestation: 31, litter: [3, 6], contact: 'tame', size: 1 },
  chicken: { space: 2, group: [3, 12], temp: [0, 30], water: 'drink', food: 'pellets', portions: 1, enrichment: ['shelter'], lifespan: 8, maturity: 0.5, gestation: 21, litter: [3, 6], contact: 'tame', size: 1 },
  donkey: { space: 12, group: [2, 6], temp: [-5, 35], water: 'drink', food: 'hay', portions: 4, enrichment: ['shelter', 'toy'], lifespan: 30, maturity: 3, gestation: 365, litter: [1, 1], contact: 'tame', size: 3 },
  alpaca: { space: 12, group: [3, 8], temp: [-15, 25], water: 'drink', food: 'hay', portions: 2, enrichment: ['shelter'], lifespan: 20, maturity: 2, gestation: 345, litter: [1, 1], contact: 'tame', size: 2 },
  meerkat: { space: 3, group: [4, 12], temp: [10, 40], water: 'drink', food: 'insects', portions: 1, enrichment: ['climbing-frame', 'heater'], lifespan: 12, maturity: 1, gestation: 70, litter: [2, 5], contact: 'wild', size: 1 },
  'plains-zebra': { space: 20, group: [3, 10], temp: [5, 40], water: 'drink', food: 'hay', portions: 4, enrichment: ['shelter'], lifespan: 25, maturity: 3, gestation: 375, litter: [1, 1], contact: 'wild', size: 3 },
  'common-ostrich': { space: 16, group: [1, 5], temp: [0, 40], water: 'drink', food: 'pellets', portions: 2, enrichment: ['shelter'], lifespan: 40, maturity: 3, gestation: 42, litter: [3, 6], contact: 'wild', size: 3 },
  'common-warthog': { space: 12, group: [2, 6], temp: [8, 40], water: 'drink', food: 'vegetables', portions: 2, enrichment: ['pool', 'toy'], lifespan: 15, maturity: 1.5, gestation: 170, litter: [2, 4], contact: 'wild', size: 2 },
  'reticulated-giraffe': { space: 40, group: [2, 8], temp: [8, 40], water: 'drink', food: 'hay', portions: 4, enrichment: ['toy', 'shelter'], lifespan: 25, maturity: 4, gestation: 450, litter: [1, 1], contact: 'wild', size: 4 },
  lion: { space: 40, group: [2, 6], temp: [5, 40], water: 'drink', food: 'meat', portions: 3, enrichment: ['climbing-frame', 'toy'], lifespan: 18, maturity: 3, gestation: 110, litter: [2, 4], contact: 'dangerous', predator: true, size: 3 },
  'red-panda': { space: 10, group: [1, 2], temp: [-10, 22], water: 'drink', food: 'fruit', portions: 1, enrichment: ['climbing-frame', 'shelter'], lifespan: 14, maturity: 1.5, gestation: 135, litter: [1, 2], nocturnal: true, contact: 'wild', size: 1 },
  'asian-small-clawed-otter': { space: 8, group: [3, 8], temp: [12, 35], water: 'swim', food: 'fish', portions: 1, enrichment: ['pool', 'toy'], lifespan: 15, maturity: 1.5, gestation: 63, litter: [2, 4], contact: 'wild', size: 1 },
  'malayan-tapir': { space: 20, group: [1, 2], temp: [15, 35], water: 'swim', food: 'fruit', portions: 4, enrichment: ['pool', 'shelter'], lifespan: 30, maturity: 3, gestation: 395, litter: [1, 1], nocturnal: true, contact: 'wild', size: 3 },
  'bengal-tiger': { space: 50, group: [1, 2], temp: [-5, 35], water: 'swim', food: 'meat', portions: 4, enrichment: ['pool', 'toy'], lifespan: 20, maturity: 4, gestation: 105, litter: [2, 4], contact: 'dangerous', predator: true, size: 3 },
  'asian-elephant': { space: 80, group: [3, 8], temp: [8, 38], water: 'swim', food: 'hay', portions: 8, enrichment: ['pool', 'toy'], lifespan: 60, maturity: 12, gestation: 645, litter: [1, 1], contact: 'dangerous', size: 4 },
  'giant-panda': { space: 30, group: [1, 2], temp: [-5, 25], water: 'drink', food: 'vegetables', portions: 4, enrichment: ['climbing-frame', 'toy'], lifespan: 25, maturity: 6, gestation: 135, litter: [1, 2], contact: 'wild', size: 3 },
  'chilean-flamingo': { space: 3, group: [6, 30], temp: [5, 38], water: 'swim', food: 'plankton', portions: 1, enrichment: ['pool'], lifespan: 40, maturity: 5, gestation: 28, litter: [1, 1], contact: 'wild', size: 1 },
  'arctic-fox': { space: 10, group: [1, 4], temp: [-40, 15], water: 'drink', food: 'meat', portions: 1, enrichment: ['shelter', 'toy'], lifespan: 12, maturity: 1, gestation: 52, litter: [4, 8], contact: 'wild', predator: true, size: 1 },
  reindeer: { space: 16, group: [3, 10], temp: [-40, 15], water: 'drink', food: 'hay', portions: 2, enrichment: ['shelter', 'cooler'], lifespan: 15, maturity: 2, gestation: 225, litter: [1, 1], contact: 'tame', size: 3 },
  'gentoo-penguin': { space: 4, group: [6, 30], temp: [-15, 12], water: 'swim', food: 'fish', portions: 1, enrichment: ['pool', 'cooler'], lifespan: 20, maturity: 2, gestation: 36, litter: [1, 2], contact: 'wild', size: 1 },
  'polar-bear': { space: 60, group: [1, 2], temp: [-40, 10], water: 'swim', food: 'meat', portions: 4, enrichment: ['pool', 'toy'], lifespan: 25, maturity: 5, gestation: 240, litter: [1, 2], contact: 'dangerous', predator: true, size: 4 },
  'california-sea-lion': { space: 15, group: [3, 10], temp: [5, 28], water: 'swim', food: 'fish', portions: 2, enrichment: ['pool', 'toy'], lifespan: 25, maturity: 4, gestation: 330, litter: [1, 1], contact: 'wild', size: 2 },
  'harbour-seal': { space: 12, group: [2, 8], temp: [-5, 22], water: 'swim', food: 'fish', portions: 2, enrichment: ['pool', 'toy'], lifespan: 25, maturity: 4, gestation: 300, litter: [1, 1], contact: 'wild', size: 2 },
  'leopard-tortoise': { space: 5, group: [1, 4], temp: [15, 38], water: 'drink', food: 'vegetables', portions: 1, enrichment: ['heater', 'shelter'], lifespan: 60, maturity: 12, gestation: 240, litter: [3, 6], contact: 'tame', size: 1 },
  'green-iguana': { space: 4, group: [1, 3], temp: [22, 38], water: 'drink', food: 'vegetables', portions: 1, enrichment: ['heater', 'climbing-frame'], lifespan: 15, maturity: 3, gestation: 90, litter: [4, 8], contact: 'wild', size: 1 },
  'komodo-dragon': { space: 20, group: [1, 1], temp: [22, 40], water: 'drink', food: 'meat', portions: 2, enrichment: ['heater', 'pool'], lifespan: 30, maturity: 7, gestation: 220, litter: [3, 6], contact: 'dangerous', predator: true, size: 3 },
  'scarlet-macaw': { space: 4, group: [2, 6], temp: [15, 35], water: 'drink', food: 'fruit', portions: 1, enrichment: ['toy', 'climbing-frame'], lifespan: 50, maturity: 4, gestation: 26, litter: [1, 3], contact: 'wild', size: 1 },
};

/** The diet types (PRD §6.4), in shop order. */
export const FOODS = ['hay', 'vegetables', 'pellets', 'fruit', 'insects', 'plankton', 'fish', 'nectar', 'meat'];

/**
 * Equipment that can go into an enclosure (PRD §5). `temp` shifts the felt temperature toward comfort (°C); `slots`
 * is how many pieces fit per enclosure size.
 */
export const EQUIPMENT = ['feeder', 'water', 'shelter', 'heater', 'cooler', 'pool', 'climbing-frame', 'toy', 'chute'];
export const EQUIPMENT_SLOTS = { S: 4, M: 6, L: 8, XL: 9 };
/** How much each warms (heater, shelter) or cools (cooler, shelter, pool) an animal outside its comfort range. */
export const EQUIPMENT_TEMP = { heater: { warm: 12 }, cooler: { cool: 10 }, shelter: { warm: 4, cool: 4 }, pool: { cool: 3 } };

/**
 * The felt temperature in each biome: an offset from the weather outside, or a fixed indoor temperature. The
 * Reptile House is heated.
 */
export const BIOME_CLIMATE = { polar: { offset: -8 }, coast: { offset: -2 }, 'reptile-house': { fixed: 28 } };
/** Biomes with a pool or pond of their own, for swimmers (PRD §6.1). */
export const WATER_BIOMES = ['polar', 'coast', 'wetland', 'aviary'];

/**
 * The illnesses (PRD §6.5). `medicine` is the over-the-counter medicine that treats it while mild; `visits` how many
 * vet visits a serious case needs (a critical one needs one more); `worsen` the mean days before an untreated case
 * gets one step worse; `heal` the chance a mild case clears up by itself each day.
 */
export const ILLNESSES = {
  cold: { medicine: 'cold', visits: 1, worsen: 3, heal: 0.25 },
  'food-poisoning': { medicine: 'food-poisoning', visits: 2, worsen: 1.5, heal: 0.1 },
  overfeeding: { medicine: 'overfeeding', visits: 1, worsen: 4, heal: 0.05 },
  parasites: { medicine: 'parasites', visits: 2, worsen: 3, heal: 0 },
  infection: { medicine: 'first-aid', visits: 2, worsen: 2, heal: 0.05 },
  injury: { medicine: 'first-aid', visits: 2, worsen: 2.5, heal: 0.1 },
  dental: { medicine: 'dental', visits: 1, worsen: 5, heal: 0 },
  heatstroke: { medicine: 'first-aid', visits: 1, worsen: 1, heal: 0.2 },
  frostbite: { medicine: 'first-aid', visits: 2, worsen: 1.5, heal: 0.1 },
  'stomach-bug': { medicine: 'food-poisoning', visits: 1, worsen: 2, heal: 0.2 },
  arthritis: { medicine: 'first-aid', visits: 2, worsen: 6, heal: 0 },
  'bad-snack': { medicine: 'food-poisoning', visits: 1, worsen: 2, heal: 0.2 },
};
export const ILLNESS_IDS = Object.keys(ILLNESSES);
/** Over-the-counter medicines, in shop order. */
export const MEDICINES = ['cold', 'parasites', 'food-poisoning', 'overfeeding', 'dental', 'first-aid'];

/** Personality traits (PRD §6.8); each animal has one or two. */
export const TRAITS = ['shy', 'playful', 'greedy', 'grumpy', 'social', 'lazy', 'curious'];

/** Names suggested for new animals (data, like zoo names; the player can rename). */
export const ANIMAL_NAMES = [
  'Ada', 'Bella', 'Biscuit', 'Bramble', 'Bruno', 'Clover', 'Coco', 'Daisy', 'Dot', 'Ember', 'Fern', 'Fig', 'Hazel',
  'Honey', 'Iris', 'Juniper', 'Kito', 'Leo', 'Luna', 'Maple', 'Milo', 'Mocha', 'Nala', 'Nova', 'Olive', 'Otis',
  'Peanut', 'Pepper', 'Pip', 'Poppy', 'Rosie', 'Rufus', 'Sage', 'Sky', 'Sunny', 'Tango', 'Teddy', 'Toffee', 'Willow',
  'Ziggy', 'Asha', 'Zuri', 'Kiri', 'Mango', 'Basil', 'Nutmeg', 'Pebble', 'Comet',
];

/**
 * The rates the care simulation runs on. Stat bars run 0–100 (100 full and good); "per hour" means per in-game hour.
 */
export const CARE = {
  /** Food and water bars drain per hour (a greedy animal 30% faster). */
  hungerPerHour: 100 / 24,
  thirstPerHour: 100 / 16,
  greedy: 1.3,
  /** An animal eats when its food bar drops below this (greedy ones and full feeders tempt it earlier). */
  eatBelow: 60,
  snackBelow: 85,
  drinkBelow: 60,
  /** One drink fills this much of the water bar and empties this much of one water point. */
  drink: 50,
  troughPerDrink: 12,
  /** Water quality drops per hour, per drink and per poop pile in the enclosure. */
  waterDirtPerHour: 1,
  waterDirtPerDrink: 0.6,
  waterDirtPerPile: 0.08,
  /** Food in a feeder is fresh for a day, stale until two days, then rotten (PRD §6.4). */
  staleHours: 24,
  rottenHours: 48,
  /** Feeders hold up to this many days of the residents' need. */
  feederDays: 3,
  /** Hours between poops, by size 1–4. */
  poopHours: [0, 24, 14, 9, 5],
  maxPiles: 30,
  /** Cleanliness lost per hour: a little per animal, more per pile on the ground. */
  dirtPerAnimal: 0.08,
  dirtPerPile: 0.12,
  pileCleanliness: 1.5,
  /** Fence condition lost per day: a base plus a little per animal size. Under `breakBelow` it can break. */
  fenceWearPerDay: 1.2,
  fenceWearPerSize: 0.25,
  fenceWornBelow: 50,
  breakBelow: 25,
  breakChance: 0.12,
  /**
   * Equipment condition (PRD §9): lost per day with animals using it, a base plus a little per animal size, in an
   * enclosure with more than a feeder and a water point. Above `kitWornBelow` the equipment gives its full enrichment,
   * below it less and less, and broken (0) nothing.
   */
  kitWearPerDay: 0.8,
  kitWearPerSize: 0.15,
  kitWornBelow: 50,
  /**
   * The visitors driver (PRD §6.2): `visitorsCalm` with no crowding; visitors in the park per enclosure with animals
   * above `visitorsComfort` cost `visitorsCrowding` per comfort's worth more (× 2 for shy animals, × 0.5 for curious or
   * social ones), at most `visitorsMaxCut`; shy animals lose `visitorsShy` whenever people are about.
   */
  visitorsCalm: 90,
  visitorsComfort: 12,
  visitorsCrowding: 15,
  visitorsMaxCut: 50,
  visitorsShy: 10,
  /** Happiness moves toward its target by at most this much per hour. */
  happinessStep: 4,
  /** Health lost per hour by illness severity, and regained per hour when well and fed. */
  illnessDamage: { mild: 0.1, serious: 0.3, critical: 0.6 },
  /** Health lost per hour with an empty food bar, and with an empty water bar. */
  starving: 0.15,
  parched: 0.2,
  healPerHour: 0.5,
  /** While the tutorial runs, health never drops below this (care.js `tutorialGentle`). */
  tutorialHealth: 15,
  /** Critical illness kills after this many days without a vet. */
  criticalDays: 3,
  /** Cleanliness below `dirtyBelow` brings parasites and infections; the chance per hour at 0% cleanliness. */
  dirtyBelow: 40,
  dirtIllness: 0.008,
  dirtyWaterBelow: 40,
  dirtyWaterIllness: 0.06,
  rottenIllness: 0.3,
  /**
   * A feeder holding more than `overfedShare` of the day's need tempts animals to snack. Days with snacks of at least
   * `snackShare` of the daily portions (at least one) for `overfedDays` running can bring overfeeding, at
   * `overfedIllness` a day.
   */
  overfedShare: 1.5,
  snackShare: 0.5,
  overfedDays: 3,
  overfedIllness: 0.35,
  /** Degrees outside the comfort range before heatstroke or frostbite can start, and the chance per hour. */
  extremeDegrees: 6,
  extremeIllness: 0.01,
  /**
   * Escapes (PRD §13.2): the chance per hour that an animal gets out of an enclosure with a broken fence, and how far
   * (tiles) the keeper must be to catch it. An animal that is out eats and drinks nothing and its happiness heads
   * `escapeStress` lower.
   */
  escapeChance: 0.06,
  catchReach: 2.4,
  escapeStress: 25,
  /** A small chance per day of falling ill for no reason (PRD §6.5: "rarely, nothing at all"). */
  randomIllness: 0.004,
  /** Elderly animals: illness chance per day (arthritis, dental), and the chance per day of dying past their lifespan. */
  oldIllness: 0.02,
  oldDeath: 0.08,
  /** Life stages as shares of maturity and lifespan. */
  babyUntil: 0.35,
  elderlyFrom: 0.8,
  /** Breeding: happiness both partners need, the chance per day, the rest after a birth (days). */
  breedHappiness: 60,
  breedChance: 0.2,
  breedRestDays: 7,
  /** Babies of close relatives start with this much less health and stay a little frailer. */
  inbredHealth: 25,
  /** Incompatible species in one enclosure: the chance per hour of a fight. */
  fightChance: 0.04,
  /** Illnesses kept in an animal's history (the details panel lists them); older ones drop off so saves stay small. */
  historyKept: 20,
  /** Petting, brushing and treats: the happiness boost and how long until the same thing helps again (hours). */
  careBoost: { pet: 12, brush: 15, treat: 10 },
  careCooldownHours: 12,
  /** How long the boost from care shows in the happiness breakdown (hours). */
  careDriverHours: 24,
  /** Weights of the happiness drivers (PRD §6.2). */
  weights: { space: 1, biome: 1, social: 1, enrichment: 0.7, cleanliness: 1, temperature: 1, water: 0.8, visitors: 0.4, personality: 0.6, treat: 0.6 },
  /** Thresholds for warnings (warn below the first, critical below the second). */
  warn: { food: [35, 15], water: [35, 15], happiness: [40, 20], health: [60, 30], cleanliness: [50, 25], waterQuality: [50, 25], fence: [40, 0], kit: [40, 0] },
};
