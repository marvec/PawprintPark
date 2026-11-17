// Every economy number, in one place (CLAUDE.md). docs/economy.md explains each one; keep the two in step. The
// pacing simulation (`bun run sim`, scripts/economy-sim.js) runs the real core on these numbers, and `--key=value`
// overrides any of them.

export const ECONOMY = {
  // ---- Money and stars (economy.md §3.9, §4) -------------------------------------------------------------------
  /** ZooCoins in a new zoo (economy.md §3.9). */
  startingCoins: 2000,
  /** Stars in a new zoo. */
  startingStars: 0,
  /** One star exchanges for this many coins; never the other way (§4.3). */
  starToCoins: 100,
  /** "Get stars" packs: free for now (PRD §11.6, §21). */
  starPacks: [25, 100, 500],

  // ---- Building (economy.md §3.5, §3.6) -------------------------------------------------------------------------
  /** Land plot stars: plotStars × (1 + plotGrowth × plots bought). */
  plotStars: 15,
  plotGrowth: 0.25,
  /** Enclosures cost stars and coins: stars = base × (1 + growth × enclosures owned). */
  enclosureStars: { S: 5, M: 10, L: 18, XL: 30 },
  enclosureGrowth: 0.08,
  enclosureCoins: { S: 300, M: 1500, L: 10000, XL: 40000 },
  /** Share of an enclosure's coin price paid back when it's sold; stars are not paid back. */
  sellRefund: 0.5,
  /** Upkeep per in-game day for each enclosure (§3.6). */
  enclosureUpkeep: { S: 3, M: 10, L: 30, XL: 80 },
  /** Habitat upgrades cost 1×, 2× and 4× the enclosure's coin price (§3.8); each level adds `upgradeAppeal`. */
  upgradeFactors: [1, 2, 4],
  upgradeAppeal: 0.15,

  // ---- Animals (economy.md §3.1, §2.1) --------------------------------------------------------------------------
  /** What a market animal costs: each v1 species within its tier's band (anchors: sheep 120, giant panda 35,000). */
  animalPrices: {
    'domestic-sheep': 120, 'domestic-goat': 100, 'domestic-pig': 150, 'domestic-rabbit': 50, chicken: 50, donkey: 250,
    alpaca: 450, 'common-ostrich': 500, 'common-warthog': 400, meerkat: 300, 'plains-zebra': 600, 'arctic-fox': 450,
    reindeer: 550, 'green-iguana': 300, 'leopard-tortoise': 400, 'chilean-flamingo': 350,
    'reticulated-giraffe': 1500, 'asian-small-clawed-otter': 900, 'red-panda': 1400, 'scarlet-macaw': 800,
    'california-sea-lion': 1300, 'harbour-seal': 1100, 'gentoo-penguin': 1000,
    lion: 3500, 'malayan-tapir': 2400, 'bengal-tiger': 8000,
    'asian-elephant': 18000, 'polar-bear': 16000, 'komodo-dragon': 12000, 'giant-panda': 35000,
  },
  /** Species without their own price (not built yet) cost their tier's middle. */
  tierPrices: [0, 150, 450, 1150, 2750, 6500, 14000, 32500, 65000],
  /** Selling: base price × condition × age factor × (1 − the dealer's cut); condition is clamped (§3.1). */
  sellShare: 0.6,
  sellCondition: [0.3, 1],
  sellAge: { baby: 0.5, juvenile: 1, adult: 0.9, elderly: 0.3 },
  /** Transfer to a partner zoo: ⌈tier ÷ 2⌉ stars and 1–3 reputation (tiers 1–2: 1, 3–5: 2, 6+: 3). */
  transferRep: [0, 1, 1, 2, 2, 2, 3, 3, 3],
  /** Appeal per species by tier (§2.1); each extra animal adds a quarter, a baby counts 1.5×. */
  appeal: [0, 2, 4, 8, 14, 22, 35, 55, 80],
  extraAnimalAppeal: 0.25,
  babyAppeal: 1.5,
  /** The market: listings per week, a few locked "Coming soon" silhouettes, and how often it refreshes (days). */
  marketListings: 8,
  marketLocked: 3,
  marketDays: 7,

  // ---- Visitors and prices (economy.md §2.2, §2.3) --------------------------------------------------------------
  /** visitors/day = visitorK × Appeal^visitorExp × (0.5 + reputation / 100) × price step × weather. */
  visitorK: 12,
  visitorExp: 0.5,
  /** Weather's effect on visitors (M9 brings the weather; until then every day is sunny). */
  weatherVisitors: { sun: 1, heat: 0.8, rain: 0.7, snow: 0.6 },
  /**
   * fairEntranceFee = (feeBase + feeSlope × √Appeal) × (1 + feeReputation × (reputation − 50) / 50), in whole coins:
   * rare and happy animals raise it, and so does reputation (±10% at 0 and 100; economy.md's value at 50).
   */
  feeBase: 4,
  feeSlope: 0.15,
  feeReputation: 0.1,
  /** The 5-step price slider: very cheap … expensive (PRD §11.2). The middle step is fair. */
  priceSteps: [
    { price: 0.5, visitors: 1.3, happiness: 5 },
    { price: 0.75, visitors: 1.15, happiness: 2 },
    { price: 1, visitors: 1, happiness: 0 },
    { price: 1.3, visitors: 0.85, happiness: -5 },
    { price: 1.6, visitors: 0.65, happiness: -15 },
  ],
  fairStep: 2,
  /** Visitor happiness before visitors' own needs exist (M8 replaces it with the crowd model). */
  visitorHappiness: 60,

  // ---- Reputation (economy.md §6) -------------------------------------------------------------------------------
  startingReputation: 30,
  reputationWeights: { welfare: 0.4, visitors: 0.25, variety: 0.15, cleanliness: 0.1, inspection: 0.1 },
  /** Variety: 100 × (1 − e^(−points / varietyScale)), a point per species plus a quarter per tier above 1. */
  varietyScale: 25,
  varietyTierBonus: 0.25,
  /** The last inspection's grade until inspections arrive (M9). */
  inspectionDefault: 50,
  /** Each preventable death costs this much, fading over a year. */
  deathPenalty: 5,
  /** While the zoo is in debt, reputation heads this much lower. */
  debtPenalty: 15,
  /** Reputation moves at most this much a day toward its target. */
  reputationStep: 1,

  // ---- Food, medicine, the vet, equipment (economy.md §3.2, §3.4, §3.7) -----------------------------------------
  /** Food per portion, and the bulk amounts the shop sells. */
  foodPrices: { hay: 2, vegetables: 3, pellets: 3, fruit: 4, insects: 5, plankton: 5, fish: 6, nectar: 6, meat: 8 },
  foodBulk: [10, 50],
  /** The storehouse holds this many portions; each upgrade adds `storeStep` (prices in order). */
  storeCapacity: 200,
  storeStep: 200,
  storeUpgrades: [1500, 3000, 6000, 12000],
  /** Stored food spoils slowly: this share of each food's stock a day. */
  storeSpoil: 0.015,
  /** Over-the-counter medicine, per dose. */
  medicinePrice: 30,
  /** External vet call-out: base + perTier × the species' tier per visit; arrives `vetDelayHours` later. */
  vetBase: 250,
  vetPerTier: 50,
  vetDelayHours: 4,
  /** Equipment; enrichment toys and climbing frames sit in the 150–800 band, the chute too. */
  equipmentPrices: { feeder: 100, water: 80, shelter: 400, heater: 600, cooler: 800, pool: 700, 'climbing-frame': 500, toy: 150, chute: 300 },
  /** What a new zoo's storehouse holds: food portions and medicine doses. */
  startingFood: { hay: 20, vegetables: 10, pellets: 10 },
  startingMedicine: { cold: 1 },
  /** Facilities (M8 builds them): price and monthly upkeep (§3.6, §3.7). */
  facilities: {
    bin: { price: 30, upkeep: 0 },
    bench: { price: 50, upkeep: 0 },
    toilet: { price: 600, upkeep: 60 },
    drinks: { price: 800, upkeep: 60 },
    coffee: { price: 1000, upkeep: 80 },
    'ice-cream': { price: 1000, upkeep: 80 },
    hotdog: { price: 1200, upkeep: 100 },
    playground: { price: 2000, upkeep: 100 },
    souvenir: { price: 2500, upkeep: 200 },
    quarters: { price: 4000, upkeep: 150 },
    restaurant: { price: 6000, upkeep: 400 },
    'show-arena': { price: 15000, upkeep: 400 },
    carousel: { price: 3000, upkeep: 150 },
  },
  /** Landmarks (PRD §11.9; M8 builds them): one of each, cheapest first, with the level each unlocks at. */
  landmarks: [
    { id: 'clock-tower', price: 50000, level: 10 },
    { id: 'topiary-garden', price: 60000, level: 12 },
    { id: 'jungle-gate', price: 70000, level: 14 },
    { id: 'windmill', price: 75000, level: 15 },
    { id: 'fountain-plaza', price: 80000, level: 16 },
    { id: 'lighthouse', price: 90000, level: 18 },
    { id: 'observation-tower', price: 100000, level: 20 },
    { id: 'giraffe-statue', price: 110000, level: 22 },
    { id: 'pagoda', price: 125000, level: 25 },
    { id: 'dino-skeleton', price: 140000, level: 28 },
    { id: 'panda-statue', price: 150000, level: 32 },
    { id: 'glasshouse', price: 175000, level: 34 },
    { id: 'elephant-fountain', price: 200000, level: 35 },
    { id: 'balloon', price: 225000, level: 36 },
    { id: 'rainbow-bridge', price: 250000, level: 37 },
    { id: 'ferris-wheel', price: 275000, level: 38 },
    { id: 'light-show', price: 300000, level: 38 },
    { id: 'golden-ark', price: 500000, level: 45 },
  ],

  // ---- Loans (economy.md §3.9) ----------------------------------------------------------------------------------
  /** The limit is loanBase + loanShare × the zoo's value; interest is charged monthly. */
  loanBase: 5000,
  loanShare: 0.2,
  loanInterest: 0.02,
  /** Borrowing and repaying go in steps of this many coins. */
  loanStep: 500,

  // ---- XP and levels (economy.md §5) ----------------------------------------------------------------------------
  /** xpToNextLevel(level) = round(xpBase × level^xpExp); the cap is the last level. */
  xpBase: 30,
  xpExp: 1.55,
  levelCap: 50,
  /** XP for the keeper's own chores lives with the chores (src/core/chores.js `CHORES`); these are the big ones. */
  birthXp: 25,
  newSpeciesXp: 25,
  newSpeciesXpPerTier: 25,
  goalXp: 60,
  goalXpPerLevel: 10,
  awardXp: 150,
  /** Stars per level-up: 2, plus 1 per 10 levels (§4.1). */
  levelUpStars: 2,
  levelUpStarsPer10: 1,
  /** Stars: the happy-zoo day (every animal at or above `happyThreshold`), the first birth of a species, a goal. */
  happyThreshold: 75,
  happyStars: 1,
  firstBirthStars: 3,
  goalStars: [3, 5],
  /** The level each species tier unlocks at (§5), and each biome; a species needs both. */
  tierUnlock: [0, 1, 2, 5, 11, 17, 24, 32, 41],
  biomeUnlock: { farmyard: 1, 'african-savanna': 2, wetland: 3, polar: 4, 'reptile-house': 4, 'asian-jungle': 5, coast: 6, aviary: 8 },
  /** Equipment unlocks: the basics from the start, the climate kit later. */
  equipmentUnlock: { feeder: 1, water: 1, toy: 1, shelter: 2, 'climbing-frame': 3, chute: 4, pool: 4, heater: 6, cooler: 6 },
  /** Facilities unlock by level too (they're built from M8). */
  facilityUnlock: { bin: 1, bench: 1, toilet: 2, drinks: 2, coffee: 3, hotdog: 4, 'ice-cream': 5, playground: 6, souvenir: 7, carousel: 8, quarters: 9, restaurant: 13, 'show-arena': 19 },
  /** The golf cart: the keeper rides it for quick-travel, this much faster. */
  cartUnlock: 8,
  cartSpeed: 1.6,
  /** Storehouse upgrades unlock one by one at these levels. */
  storeUnlock: [3, 7, 12, 20],

  // ---- Conservation (economy.md §3.8, PRD §11.9) ----------------------------------------------------------------
  /** A project costs this × the keeper's level and gives `conservationRep` reputation. */
  conservationCost: 1000,
  conservationRep: 1,
  /** The level the Conservation section opens at. */
  conservationUnlock: 6,

  // ---- The tutorial (PRD §15.1) ---------------------------------------------------------------------------------
  /** Paid when the tutorial ends, finished or skipped (§3.9). */
  tutorialReward: 1000,

  // ---- Goals, achievements, awards (PRD §12) --------------------------------------------------------------------
  /** Always this many active goals; one still open after `goalDays` in-game days makes way for a fresh one. */
  activeGoals: 3,
  goalDays: 21,
  /** How likely each kind of goal is picked when it fits the zoo. */
  goalWeights: { own: 3, breed: 3, open: 2, visitors: 2, animals: 2, species: 2, reputation: 1, happy: 1, upgrade: 1, fund: 1, profit: 1 },
  /** Goal targets: the next step above where the zoo stands. */
  goalVisitors: [25, 50, 100, 200, 300, 500, 800, 1200],
  goalAnimals: [4, 8, 12, 20, 30, 50, 80],
  goalSpecies: [3, 5, 8, 12, 16, 20, 25, 30],
  goalReputation: [40, 50, 60, 70, 80, 90],
  goalHappyDays: [3, 7, 14],
  goalProfit: [500, 2000, 5000, 15000, 40000],
  /** Achievements: a permanent list (kind, then the count it needs). */
  achievements: [
    { id: 'tutorial', kind: 'tutorial', count: 1 },
    { id: 'species-5', kind: 'species', count: 5 },
    { id: 'species-15', kind: 'species', count: 15 },
    { id: 'species-30', kind: 'species', count: 30 },
    { id: 'animals-25', kind: 'animals', count: 25 },
    { id: 'animals-100', kind: 'animals', count: 100 },
    { id: 'births-1', kind: 'births', count: 1 },
    { id: 'births-25', kind: 'births', count: 25 },
    { id: 'biomes-8', kind: 'biomes', count: 8 },
    { id: 'level-10', kind: 'level', count: 10 },
    { id: 'level-25', kind: 'level', count: 25 },
    { id: 'level-50', kind: 'level', count: 50 },
    { id: 'visitors-500', kind: 'visitors', count: 500 },
    { id: 'reputation-90', kind: 'reputation', count: 90 },
    { id: 'habitat-3', kind: 'habitat', count: 3 },
    { id: 'conservation-10', kind: 'conservation', count: 10 },
    { id: 'transfers-5', kind: 'transfers', count: 5 },
    { id: 'giant-panda', kind: 'own', species: 'giant-panda', count: 1 },
    { id: 'safe-5', kind: 'safe-years', count: 5 },
    { id: 'awards-5', kind: 'awards', count: 5 },
  ],
  /** Yearly awards: what the year's average must reach for bronze, silver and gold, and the stars each gives. */
  awards: [
    { id: 'welfare', measure: 'happiness', grades: [70, 80, 90] },
    { id: 'visitors', measure: 'visitors', grades: [50, 150, 400] },
    { id: 'conservation', measure: 'projects', grades: [1, 3, 6] },
    { id: 'clean', measure: 'cleanliness', grades: [70, 80, 90] },
  ],
  awardStars: [5, 7, 10],
  /** Conservation projects (PRD §11.9): never run out; each can be funded again and again. */
  projects: [
    { id: 'snow-leopard-valley', species: 'snow-leopard' },
    { id: 'turtle-beach', species: 'green-sea-turtle' },
    { id: 'rhino-patrol', species: 'black-rhinoceros' },
    { id: 'orangutan-forest', species: 'sumatran-orangutan' },
    { id: 'coral-reef', species: 'clown-anemonefish' },
    { id: 'eagle-forest', species: 'philippine-eagle' },
  ],
};

/** XP from a level to the next (economy.md §5). */
export const xpToNext = (level) => Math.round(ECONOMY.xpBase * level ** ECONOMY.xpExp);
