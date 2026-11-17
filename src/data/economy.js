// Every economy number, in one place (CLAUDE.md). docs/economy.md explains each one; keep the two in step.
// So far it holds what the world state, build mode and animal care need; the rest moves here from
// scripts/economy-sim.js in milestone 6.

export const ECONOMY = {
  /** ZooCoins in a new zoo (economy.md §3.9). */
  startingCoins: 2000,
  /** Stars in a new zoo. */
  startingStars: 0,
  /** Land plot stars: plotStars × (1 + plotGrowth × plots bought) (economy.md §3.5). */
  plotStars: 15,
  plotGrowth: 0.25,
  /** Enclosures cost stars and coins (economy.md §3.5): stars = base × (1 + growth × enclosures owned). */
  enclosureStars: { S: 5, M: 10, L: 18, XL: 30 },
  enclosureGrowth: 0.08,
  enclosureCoins: { S: 300, M: 1500, L: 10000, XL: 40000 },
  /** Share of an enclosure's coin price paid back when it's sold; stars are not paid back (stub until M6). */
  sellRefund: 0.5,
  /** "Get stars" packs: free for now (PRD §11.6, §21). */
  starPacks: [25, 100, 500],
  /** Food per portion (economy.md §3.2), and the bulk amounts the shop sells. */
  foodPrices: { hay: 2, vegetables: 3, pellets: 3, fruit: 4, insects: 5, plankton: 5, fish: 6, nectar: 6, meat: 8 },
  foodBulk: [10, 50],
  /** Over-the-counter medicine, per dose (economy.md §3.4). */
  medicinePrice: 30,
  /** External vet call-out: base + perTier × the species' tier per visit; arrives `vetDelayHours` later (§3.4). */
  vetBase: 250,
  vetPerTier: 50,
  vetDelayHours: 4,
  /** Equipment (economy.md §3.7); enrichment toys and climbing frames sit in the 150–800 band, the chute too. */
  equipmentPrices: { feeder: 100, water: 80, shelter: 400, heater: 600, cooler: 800, pool: 700, 'climbing-frame': 500, toy: 150, chute: 300 },
  /** Habitat upgrades cost 1×, 2× and 4× the enclosure's coin price (economy.md §3.8). */
  upgradeFactors: [1, 2, 4],
  /** What a new zoo's storehouse holds: food portions and medicine doses. */
  startingFood: { hay: 20, vegetables: 10, pellets: 10 },
  startingMedicine: { cold: 1 },
};
