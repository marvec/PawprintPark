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
  /** Traits change how much visitors like an animal (PRD §6.8): its appeal × (1 + the sum of its traits' shares). */
  traitAppeal: { playful: 0.1, curious: 0.1, social: 0.05, shy: -0.1, lazy: -0.05 },
  /** The market: listings per week, a few locked "Coming soon" silhouettes, and how often it refreshes (days). */
  marketListings: 8,
  marketLocked: 3,
  marketDays: 7,

  // ---- Visitors and prices (economy.md §2.2, §2.3) --------------------------------------------------------------
  /** visitors/day = visitorK × Appeal^visitorExp × (0.5 + reputation / 100) × price step × weather. */
  visitorK: 14,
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
  /**
   * Neglect lowers the fair fee (PRD §11.2): each factor cuts it by a share. `dirty`: the enclosures with animals'
   * average cleanliness (poop and dirt) below `below`, up to `cut` at 0; `litter`: per piece on the paths per 100
   * visitors, up to `cap`; `sick`: × the share of animals that are ill, up to `cap`; `unhappy`: the animals' average
   * happiness below `below`, up to `cut` at 0 (on top of what unhappiness takes off the appeal); `food` and `drinks`:
   * nowhere to buy them (no stand meeting hunger, or thirst) once the zoo has `standsFrom` visitors a day (a small
   * new zoo isn't expected to have stands).
   */
  feeNeglect: {
    dirty: { below: 35, cut: 0.15 },
    litter: { perPiece: 0.002, cap: 0.1 },
    sick: { share: 0.3, cap: 0.15 },
    unhappy: { below: 60, cut: 0.1 },
    food: 0.05,
    drinks: 0.05,
    standsFrom: 100,
  },

  // ---- The crowd (economy.md §2.4, §2.6; PRD §10) ---------------------------------------------------------------
  /** Visitors stay this many hours, so the crowd in the park is the last few hours' arrivals. */
  stayHours: 3,
  /**
   * Stands (economy.md §2.4): the fair price, the chance a visitor buys, the need it meets, and how many visitors one
   * stand serves a day. `goods` of every sale is the cost of what was sold.
   */
  stands: {
    drinks: { price: 2, chance: 0.5, need: 'thirst', serves: 250, income: 'food' },
    coffee: { price: 3, chance: 0.3, need: 'thirst', serves: 250, income: 'food' },
    'ice-cream': { price: 3, chance: 0.3, need: 'hunger', serves: 250, income: 'food' },
    hotdog: { price: 4, chance: 0.4, need: 'hunger', serves: 250, income: 'food' },
    restaurant: { price: 10, chance: 0.15, need: 'hunger', serves: 500, income: 'food' },
    souvenir: { price: 8, chance: 0.2, need: 'fun', serves: 250, income: 'souvenirs' },
  },
  goods: 0.4,
  /**
   * Attractions (PRD §11.2, economy.md §2.4): visitors a day each one entertains (`serves`), the fair ticket `price`,
   * and the `chance` a visitor rides at the fair price. The ticket slider's step changes how many ride (its
   * `visitors`), and the fun they give follows the riders. Ticket income is its own category ("rides").
   */
  attractions: {
    playground: { serves: 300, price: 2, chance: 0.4 },
    carousel: { serves: 300, price: 3, chance: 0.35 },
    'show-arena': { serves: 800, price: 6, chance: 0.3 },
  },
  /**
   * Stand prices and ticket prices rise with reputation like the entrance fee (PRD §11.2): × (1 + priceReputation ×
   * (reputation − 50) / 50).
   */
  priceReputation: 0.1,
  /** Visitors a day one toilet, one bench and one shady decoration (a tree, a bush) serve. */
  toiletServes: 300,
  benchServes: 40,
  shadeServes: 25,
  /**
   * Visitors' needs (PRD §10.2): each scores from `floor` with nothing to meet it up to 100 when there's enough for
   * everyone; happiness is their weighted average plus the prices, litter and landmarks. Animals alone are some fun.
   */
  visitorNeeds: {
    hunger: { weight: 0.2, floor: 40 },
    thirst: { weight: 0.2, floor: 40 },
    toilet: { weight: 0.2, floor: 35 },
    rest: { weight: 0.15, floor: 45 },
    fun: { weight: 0.25, floor: 55 },
  },
  /**
   * Litter: pieces per visitor, the share bins catch (each bin serves `binServes` visitors a day), the happiness lost
   * per piece per 100 visitors, and the share that blows away or gets picked up by visitors each day.
   */
  litterPerVisitor: 0.08,
  binCatch: 0.85,
  binServes: 150,
  litterHappiness: 0.3,
  litterFade: 0.1,
  /** Toilets get dirtier with use: points of cleanliness lost per 100 visits. */
  toiletDirt: 12,
  /** Landmarks: each adds this to visitor happiness, all together capped (economy.md §3.8). */
  landmarkHappiness: 1,
  landmarkCap: 5,
  /** Decorations: a small happiness bonus each, capped. */
  decorationHappiness: 0.2,
  decorationCap: 3,
  /**
   * Incidents (PRD §10.3): each open hour each enclosure with animals has `incidentBase` × visitors in the park / 100
   * of a chance (capped), less `guardCut` where a guard covers it.
   */
  incidentBase: 0.004,
  incidentCap: 0.04,
  guardCut: 0.85,
  /**
   * Vandalism (PRD §9): each open hour each enclosure has `vandalBase` × visitors in the park / 100 of a chance (capped)
   * of damage, less `guardCut` where a guard covers it: the fence loses `vandalFence`, or the equipment `vandalKit`.
   */
  vandalBase: 0.002,
  vandalCap: 0.02,
  vandalFence: 8,
  vandalKit: 20,
  /** Bins (PRD §9): each holds this many pieces of litter; full bins catch nothing more until a janitor empties them. */
  binHolds: 30,
  /** Janitors empty the bins once they're this full (a share of what they hold). */
  binEmptyAt: 0.5,

  // ---- Staff (economy.md §3.3, PRD §9) ---------------------------------------------------------------------------
  /**
   * Each role's monthly wage and capacity from quality 1 to 5. Caretakers and janitors do work points a day; a guard
   * covers a number of enclosures; a vet looks after a number of animals. Speed (0.8–1.25) scales both.
   */
  staffRoles: {
    caretaker: { wage: [150, 450], capacity: [30, 70] },
    janitor: { wage: [120, 360], capacity: [30, 70] },
    guard: { wage: [180, 500], capacity: [4, 7] },
    vet: { wage: [800, 2000], capacity: [25, 55] },
  },
  staffSpeed: [0.8, 1.25],
  /** The hiring list: candidates per role, refreshed every `hiringDays`. */
  hiringPerRole: 3,
  hiringDays: 7,
  /**
   * Work points per chore (economy.md §3.3); litter is per piece, a toilet clean per 100 visits; catching an animal on
   * the loose is the keeper's (the simulation counts it; guards and vets catch without points).
   */
  workPoints: { poop: 0.5, water: 1, feed: 1, medicine: 2, repair: 3, fix: 2, clean: 3, litter: 0.1, bin: 0.5, toilet: 2, check: 0.5, catch: 2 },
  /** The keeper's own work, for the hints: about this many points a day. */
  keeperPoints: 20,
  /** Day shifts run these hours; night shifts the rest, and need staff quarters (beds per quarters). */
  dayShift: [6, 18],
  quartersBeds: 6,
  /** Unpaid staff work at this share of their capacity; a second missed payday and they quit. */
  unpaidMorale: 0.6,
  /** A role's hint asks for more hands above this workload. */
  workloadHint: 1.0,

  // ---- Reputation (economy.md §6) -------------------------------------------------------------------------------
  startingReputation: 30,
  reputationWeights: { welfare: 0.4, visitors: 0.25, variety: 0.15, cleanliness: 0.1, inspection: 0.1 },
  /** Variety: 100 × (1 − e^(−points / varietyScale)), a point per species plus a quarter per tier above 1. */
  varietyScale: 25,
  varietyTierBonus: 0.25,
  /** The last inspection's score (0–100) before a zoo's first inspection. */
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
  /** Decorations (PRD §11.5): plants, rocks, fountains, statues; price and monthly upkeep. */
  decorations: {
    flowers: { price: 40, upkeep: 0 },
    bush: { price: 30, upkeep: 0, shade: true },
    tree: { price: 60, upkeep: 0, shade: true },
    planter: { price: 50, upkeep: 0 },
    hedge: { price: 40, upkeep: 0 },
    rock: { price: 80, upkeep: 0 },
    'bird-bath': { price: 300, upkeep: 0 },
    fountain: { price: 1500, upkeep: 20 },
    'statue-lion': { price: 2500, upkeep: 0 },
    'statue-elephant': { price: 3000, upkeep: 0 },
  },
  /** Holiday decorations (PRD §13.5): in the shop during their holiday only; price and monthly upkeep. */
  seasonal: {
    pumpkins: { price: 150, upkeep: 0 },
    lantern: { price: 120, upkeep: 0 },
    scarecrow: { price: 250, upkeep: 0 },
    gravestones: { price: 300, upkeep: 0 },
    'spooky-tree': { price: 400, upkeep: 0 },
    'bat-arch': { price: 900, upkeep: 0 },
    'christmas-tree': { price: 800, upkeep: 0 },
    snowman: { price: 200, upkeep: 0 },
    presents: { price: 150, upkeep: 0 },
    'candy-canes': { price: 250, upkeep: 0 },
    'light-arch': { price: 900, upkeep: 0 },
    reindeer: { price: 400, upkeep: 0 },
  },
  /** Facilities, decorations and landmarks sell for this share of their price. */
  pieceRefund: 0.5,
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
  goalXp: 100,
  goalXpPerLevel: 20,
  awardXp: 150,
  /** Stars per level-up: 2, plus 1 per 10 levels (§4.1). */
  levelUpStars: 2,
  levelUpStarsPer10: 1,
  /** Stars: the happy-zoo day (every animal at or above `happyThreshold`), the first birth of a species, a goal. */
  happyThreshold: 75,
  happyStars: 1,
  /** The happy-zoo star comes on every n-th happy day (1: every one). */
  happyStarDays: 2,
  firstBirthStars: 3,
  goalStars: [3, 5],
  /** The level each species tier unlocks at (§5), and each biome; a species needs both. */
  tierUnlock: [0, 1, 2, 5, 11, 17, 24, 32, 41],
  biomeUnlock: { farmyard: 1, 'african-savanna': 2, wetland: 3, polar: 4, 'reptile-house': 4, 'asian-jungle': 5, coast: 6, aviary: 8 },
  /** Equipment unlocks: the basics from the start, the climate kit later. */
  equipmentUnlock: { feeder: 1, water: 1, toy: 1, shelter: 2, 'climbing-frame': 3, chute: 4, pool: 4, heater: 6, cooler: 6 },
  /** Decorations unlock by level; facilities too. */
  decorationUnlock: { flowers: 1, bush: 1, tree: 1, planter: 2, hedge: 2, rock: 2, 'bird-bath': 3, fountain: 5, 'statue-lion': 7, 'statue-elephant': 9 },
  /** Staff roles unlock by level: the caretaker first (economy.md §1: first hire at about 30 minutes). */
  staffUnlock: { caretaker: 3, janitor: 4, guard: 6, vet: 9 },
  /**
   * Staff upgrades (PRD §12.1): the best work quality on the hiring list rises with the level. Up to `start` at first,
   * then each quality from its level (candidates drawn better are capped, so the list stays the same otherwise).
   */
  staffQuality: { start: 3, unlock: { 4: 10, 5: 18 } },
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
    { id: 'landmark-1', kind: 'landmarks', count: 1 },
    { id: 'landmarks-5', kind: 'landmarks', count: 5 },
    { id: 'gold-1', kind: 'gold', count: 1 },
    { id: 'gold-10', kind: 'gold', count: 10 },
  ],
  /** Yearly awards: what the year's average must reach for bronze, silver and gold, and the stars each gives. */
  awards: [
    { id: 'welfare', measure: 'happiness', grades: [70, 80, 90] },
    { id: 'visitors', measure: 'visitors', grades: [50, 150, 400] },
    { id: 'conservation', measure: 'projects', grades: [1, 3, 6] },
    { id: 'clean', measure: 'cleanliness', grades: [70, 80, 90] },
  ],
  awardStars: [5, 7, 10],

  // ---- Events (PRD §13) -----------------------------------------------------------------------------------------
  /**
   * The welfare inspector (PRD §13.3): once a year, on a day from the seed (not in a new zoo's first `inspectionGrace`
   * days), from `inspectionArrive` (one of these hours) for `inspectionHours`. Each grade (welfare, cleanliness,
   * safety) is 0–100; their average picks the letter (the lowest score each needs) and what it brings: stars,
   * reputation and XP, or a fine of `fine` + `fineLevel` × level and lost reputation.
   */
  inspectionGrace: 7,
  inspectionArrive: [9, 10, 11, 12],
  inspectionHours: 4,
  inspectionGrades: [
    { grade: 'A', from: 85, stars: 10, rep: 6, xp: 300 },
    { grade: 'B', from: 70, stars: 5, rep: 3, xp: 150 },
    { grade: 'C', from: 55, stars: 0, rep: 0, xp: 50 },
    { grade: 'D', from: 40, rep: -3, fine: 500, fineLevel: 50 },
    { grade: 'F', from: 0, rep: -6, fine: 1500, fineLevel: 150 },
  ],
  /**
   * Safety: points lost for each broken fence, each badly worn one (below the warning), each escape this year, each
   * animal out now, each visitor incident this year (up to `safetyIncidentCap`), and dangerous animals without a
   * guard on the staff.
   */
  safety: { broken: 30, worn: 8, escape: 12, out: 25, incident: 2, incidentCap: 20, noGuard: 15 },
  /**
   * Escapes (PRD §13.2): reputation lost at once (fading over a year, like a boost), the share of the visitors in the
   * park who leave at once, and the visitors' happiness while an animal is out; each by ordinary or dangerous animal.
   */
  escapeRep: { ordinary: 3, dangerous: 6 },
  escapeLeave: { ordinary: 0.25, dangerous: 0.5 },
  escapeMood: { ordinary: 12, dangerous: 25 },
  /** The vet with a tranquilliser costs this × the call-out fee. */
  tranquilliserFactor: 1.5,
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
