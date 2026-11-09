// Every economy number, in one place (CLAUDE.md). docs/economy.md explains each one; keep the two in step.
// So far it holds what the world state and build mode need; the rest moves here from scripts/economy-sim.js in
// milestone 6.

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
};
