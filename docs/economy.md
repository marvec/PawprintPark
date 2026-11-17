# Pawprint Park: economy

These are the economy numbers. They live in `src/data/economy.js` (the single source of truth, CLAUDE.md), with
`tests/economy.test.js` on top, and `bun run sim` (`scripts/economy-sim.js`) plays the real core with them (§7). This
document explains *why* each number is what it is. When tuning changes a number, update it here and rerun the
simulation.

Time: 1 in-game day is 2 real minutes at 1×. 1 month is 7 days (about 14 minutes). 1 hour of play is about 30
in-game days (PRD §2). "Z" means ZooCoins.

---

## 1. Pacing targets

| Play time | Keeper level | Zoo | Feels like |
|---|---|---|---|
| 10 min | 2 | Sheep healthy, goat bought | Tutorial done |
| 30 min | 4 | 3–4 enclosures, 6–8 animals | First caretaker hired, first stand |
| 1 h | 7 | First tier 3 species (giraffe, red panda) | First baby born |
| 5 h | 15 | ~8 enclosures, 5–6 staff | Staff do most routine chores |
| 10 h | 20 | Lions, tigers, 3–4 biomes | Managing more than doing |
| 30 h | 32 | Elephants, polar bears | Large zoo; prices and reputation matter |
| 80–100 h | 50 (cap) | Everything unlocked | Endless play for awards and a perfect zoo |
| ~175 h | 50 | Every species owned | The long-term collection goal |

**Two rules of thumb:**

- Coins and stars should **both** limit progress until about level 50. If one piles up while the other limits
  progress, the one piling up stops mattering.
- After that, coins flow into habitat upgrades and conservation projects (§3.8) instead of piling up.

## 2. Visitors and income

### 2.1 Appeal

| Tier | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Appeal per species | 2 | 4 | 8 | 14 | 22 | 35 | 55 | 80 |

- The first animal of a species counts in full. Each extra animal of the same species adds 25% of the species'
  appeal.
- A baby counts ×1.5 while it is a baby.
- Each **habitat upgrade** level of the enclosure adds 15% (§3.8).
- The total is multiplied by the zoo's **average animal happiness** (0–1), so neglect directly costs visitors.

### 2.2 Visitors per day

```
visitors/day = 12 × Appeal^0.5 × reputationFactor × priceFactor × weatherFactor
```

- `reputationFactor = 0.5 + reputation / 100`, so it ranges from 0.5 to 1.5.
- `weatherFactor`: sun 1.0, heat wave 0.8, rain 0.7, snow 0.6 (weather arrives in M9; until then every day is sunny).
- Visitors come in during opening hours (8:00–18:00), a tenth of the day's number each hour, and pay the entrance fee
  as they come.
- The square root keeps late-game income in check. A first version with exponent 0.6 piled up millions of coins by
  30 hours (§8).

### 2.3 Prices

```
fairEntranceFee = 4 + 0.15 × √Appeal        (≈ 5 Z at the start, ≈ 7 Z mid-game, ≈ 10 Z late)
```

Fees are whole coins (the fair fee rounded, each step's fee rounded again, at least 1 Z).

The 5-step slider (PRD §11.2):

| Step | Price | Visitors | Visitor happiness |
|---|---|---|---|
| Very cheap | ×0.5 | ×1.3 | +5 |
| Cheap | ×0.75 | ×1.15 | +2 |
| Fair | ×1.0 | ×1.0 | 0 |
| Pricey | ×1.3 | ×0.85 | −5 |
| Expensive | ×1.6 | ×0.65 | −15 |

"Pricey" earns about 10% more in tickets, but it brings fewer visitors to the stands and lowers happiness, so there
is no single best setting. Cheap prices are a real tool for rebuilding reputation.

### 2.4 Stands

Fair prices are below. 40% of every sale is the cost of the goods. One stand serves up to 250 visitors a day.

| Item | Fair price | Chance a visitor buys |
|---|---|---|
| Drink | 2 Z | 50% |
| Coffee | 3 Z | 30% |
| Ice cream | 3 Z | 30% |
| Hotdog | 4 Z | 40% |
| Souvenir | 8 Z | 20% |
| Restaurant meal | 10 Z | 15% |

### 2.5 Simulated income (full catalogue)

| Play time | Visitors/day | Income/month | Running costs/month |
|---|---|---|---|
| 1 h | ~40 | ~1.2k | ~0.7k |
| 10 h | ~240 | ~16k | ~12k |
| 30 h | ~570 | ~55k | ~41k |
| 100 h | ~1,380 | ~200k | ~130k |

## 3. Costs

### 3.1 Animals

| Tier | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Price (Z) | 50–250 | 300–600 | 800–1.5k | 2k–3.5k | 5k–8k | 10k–18k | 25k–40k | 50k–80k |

Anchors: the sheep costs 120 Z; the giant panda costs 35,000 Z.

```
sellPrice = basePrice × condition × ageFactor × 0.6       (0.6 = dealer's cut)
condition = average(health, happiness), clamped to 0.3–1.0
ageFactor = juvenile 1.0, adult 0.9, elderly 0.3
```

Every v1 species has its own price inside its tier's band (`animalPrices`): the farm animals 50–250, the giraffe
1,500, the lion 3,500, the tiger 8,000, the elephant 18,000, the giant panda 35,000. A juvenile in the market costs
10% more than an adult. A baby sells for half (`sellAge.baby` 0.5), but babies don't leave their mothers, so that only
matters if the rule changes.

**Transfer to a partner zoo:** ⌈tier ÷ 2⌉ stars plus 1–3 reputation (tiers 1–2: 1, 3–5: 2, 6 and up: 3), and no
coins. The reputation also counts in the target for a year, fading (§6).

**The market** lists 8 animals a week (a week is 7 in-game days, the same as a month), picked from the unlocked
species by the seed and the week, rarer ones less often. It also shows silhouettes of the next two species to unlock
and one not built yet ("Coming soon").

### 3.2 Food

| Food | Cost per portion |
|---|---|
| Hay | 2 Z |
| Vegetables | 3 Z |
| Pellets | 3 Z |
| Fruit | 4 Z |
| Insects | 5 Z |
| Plankton | 5 Z |
| Fish | 6 Z |
| Nectar | 6 Z |
| Meat | 8 Z |

Portions per day: small animals 1, medium 2, large 4, elephant 8. So a sheep costs about 30 Z a month to feed, and
a lion about 170 Z.

**The storehouse** holds 200 portions. Four upgrades add 200 each, for 1,500, 3,000, 6,000 and 12,000 Z, unlocking at
levels 3, 7, 12 and 20. Stored food spoils slowly: 1.5% of each stock a day (a stock halves in about 46 days).

### 3.3 Staff

| Role | Wage per month (quality 1 → 5) | Capacity |
|---|---|---|
| Caretaker | 150–450 | 30–70 work points per day |
| Janitor | 120–360 | 30–70 work points per day |
| Guard | 180–500 | Covers a radius of 4–7 enclosures |
| Vet | 800–2000 | About 40 animals |

Work points per chore:

| Chore | Points |
|---|---|
| Pick up a poop pile | 0.5 |
| Fill water | 1 |
| Fill a feeder | 1 |
| Treatment | 2 |
| Repair | 3 |
| Clean the enclosure | 3 |

The keeper does about 20 work points a day by hand. One caretaker looks after roughly 15–30 animals. The hiring
hint on the statistics page divides the daily work by these capacities.

### 3.4 Vet and medicine

- External vet: 250 Z + 50 Z × tier per visit.
- Over-the-counter medicine: 30 Z.

### 3.5 Enclosures: stars **and** coins

```
enclosureStars = base × (1 + 0.08 × enclosuresOwned)     base: S 5, M 10, L 18, XL 30
enclosureCoins = S 300, M 1,500, L 10,000, XL 40,000
landPlotStars  = 15 × (1 + 0.25 × plotsOwned)
```

- Stars limit how *many* enclosures you can have; coins make *big* enclosures a real investment.
- The 8% growth puts owning every species at about 175 hours. At 15%, it would take about 240 hours.

### 3.6 Upkeep

- Enclosures, per in-game day: S 3, M 10, L 30, XL 80 Z.
- Facilities: 60–400 Z per month each.

### 3.7 Facilities and equipment

| Facility | Price |
|---|---|
| Bin | 30 |
| Bench | 50 |
| Toilet | 600 |
| Drinks stand | 800 |
| Coffee stand | 1,000 |
| Ice cream stand | 1,000 |
| Hotdog stand | 1,200 |
| Playground | 2,000 |
| Souvenir shop | 2,500 |
| Staff quarters | 4,000 |
| Restaurant | 6,000 |

| Equipment | Price |
|---|---|
| Water point | 80 |
| Feeder | 100 |
| Enrichment toy | 150 |
| Feeding chute | 300 |
| Shelter | 400 |
| Climbing frame | 500 |
| Heater | 600 |
| Pool | 700 |
| Cooler | 800 |

The enrichment band (150–800) is split into a toy (150), a climbing frame (500) and a pool (700) in milestone 5; the
feeding chute (300) is new. A new zoo's storehouse starts with 20 hay, 10 vegetables, 10 pellets and one cold remedy.

### 3.8 Late-game coin uses

Without these, the simulation piled up 1.8M coins by 80 hours with nothing to buy.

- **Habitat upgrades** (PRD §5): each enclosure can be upgraded 3 times (better terrain, plants, viewing areas).
  - Cost: 1×, 2× and then 4× the enclosure's coin price. A joined enclosure (PRD §5) pays on its parts' prices
    added up; joining and splitting are free.
  - Each level adds 15% to the species' appeal.
  - This gives existing enclosures something to aim for, and gives the endgame a "perfect zoo" goal.
- **Landmarks** (PRD §11.9): about 15–20 one-of-a-kind showpieces priced 50,000–500,000 Z, unlocked with levels.
  - Each gives a small visitor-happiness bonus. The total from all landmarks is capped at +5 visitor happiness, so
    they barely raise income.
  - All of them together cost about 3–5M Z, roughly 15 hours of late-game surplus. Players aim for these first.
  - The simulation doesn't model them yet. Conservation projects stand in for all late-game spending there.
- **Conservation projects** (PRD §11.9): fund a real-world-style project. These take over once the landmarks are
  built.
  - Cost: 1,000 Z × keeper level.
  - Reward: +1 reputation, plus progress toward the Conservation Star award and achievements.
  - They never run out, so coins always have somewhere to go.
  - They never give stars, because coins can't buy stars.

### 3.9 Starting money, tutorial and loans

- **Starting money: 2,000 Z.**
- **Tutorial reward: 1,000 Z** for finishing the tutorial goals. Without it, the first tier 3 species arrives at
  about 2.8 hours instead of 1.3.
- **Loans:** the limit is 5,000 + 20% of the zoo's value (its enclosures with their upgrades, and its animals at
  market price), in steps of 500. Interest is 2% per in-game month. Loans can be repaid at any time. The game never
  ends (PRD §11.4): coins can go below zero (upkeep and interest still come), buying stops, reputation heads 15 points
  lower while in debt, and the zoo recovers by exchanging stars, selling or transferring animals, or borrowing.

## 4. Stars

### 4.1 Earning

| Source | Stars |
|---|---|
| Happy-zoo bonus: every animal at or above 75% happiness that day | 1 per day (up to about 30 an hour), the main source |
| Level-up | 2, plus 1 per 10 levels |
| Goal | 3–5 (picked by the seed) |
| First birth of a species | 3 |
| Inspection grade A | 5 |
| Yearly award | 5, 7 or 10 (bronze, silver, gold) |
| Transfer to a partner zoo | ⌈tier ÷ 2⌉ |

The simulation also tried 1 happy-zoo star every 2 days. That left too few stars in mid-game, so it stays at 1 per
day.

### 4.2 Spending

Enclosures and land plots (§3.5).

### 4.3 Exchange

**1 star = 100 Z**, fixed. Exchange works one way only: coins can never buy stars. In the simulation the player
exchanged about 800 stars by 30 hours, using it as the safety valve it was meant to be.

### 4.4 Free "Get stars" packs

The packs hold 25, 100 or 500 stars, and they bypass all of this balance. **Undecided** (PRD §21). The options
are:

- a once-a-day limit;
- an "achievements disabled for this zoo" flag;
- labelling the packs as a test feature until real purchases exist.

## 5. XP and levels

```
xpToNextLevel(level) = round(30 × level^1.55)
```

| Level-up | XP needed |
|---|---|
| 1 → 2 | 30 |
| 5 → 6 | 364 |
| 10 → 11 | 1,064 |
| 20 → 21 | 3,117 |
| 30 → 31 | 5,843 |
| 49 → 50 | 12,500 |

The total XP to reach the cap (level 50) is about 246k.

| Action | XP |
|---|---|
| Fill water | 1 |
| Pick up poop | 1 |
| Feed | 2 |
| Pet | 2 |
| Repair | 3 |
| Clean | 5 |
| Treat | 10 |
| Birth | 25 |
| First time owning a species | 25 + 25 × tier |
| Goal | 60 + 10 × level |
| Yearly award | 150 |
| Inspection | 50–100 |

Only the keeper's own chores earn XP. Goal XP was 20 × level at first, but that made late levels come too fast
(level 50 at 60 hours).

**When each tier unlocks:**

| Tier | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Unlocks at level | 1 | 2 | 5 | 11 | 17 | 24 | 32 | 41 |

**Biomes** open with levels too, and a species needs both its tier and its biome: Farmyard 1, African Savanna 2,
Wetland 3, Polar 4, Reptile House 4, Asian Jungle 5, Coast 6, Aviary 8. So the first tier 3 species (giraffe, red
panda, otters, penguins) come at level 5, sea lions and seals at 6, the scarlet macaw at 8.

**Equipment:** feeder, water point and toy from the start; shelter 2; climbing frame 3; chute and pool 4; heater and
cooler 6. **Facilities** (built from M8): bin and bench 1, toilet and drinks 2, coffee 3, hotdog 4, ice cream 5,
playground 6, souvenir shop 7, staff quarters 9, restaurant 13, show arena 19. **The golf cart** unlocks at level 8
and makes quick-travel 1.6× faster. **Conservation projects** open at level 6. The cap is level 50 (endless play after;
XP still counts).

### 5.1 Goals, achievements, awards

- **Goals** (PRD §12.2): always three, picked by the seed from the kinds that fit the zoo now (a species just
  unlocked, a pair to breed, an empty biome, the next step up in visitors, animals, species, reputation, happy days,
  an upgrade, a conservation project, a month's profit), never two of a kind. Owning, breeding and opening are picked
  most often. Each pays 3–5 stars and 60 + 10 × level XP. A goal still open after 21 in-game days (3 months, about 42
  minutes) makes way for a fresh one; in the simulation goals otherwise stalled on things the player couldn't reach.
- **Achievements** (PRD §12.3): 20 permanent feats, from saving the neglected sheep to owning all 30 species, 500
  visitors in a day, a level 3 habitat, 10 conservation projects or no preventable deaths for 5 years.
- **Awards** (PRD §12.4): at the end of each year, four awards judge the year's averages: Best Animal Welfare
  (happiness 70/80/90), Most Visitors (50/150/400 a day), Conservation Star (1/3/6 projects) and Cleanest Zoo
  (cleanliness 70/80/90). Each grade reached gives a trophy, 5/7/10 stars and 150 XP. A zoo open less than 7 days that
  year isn't judged.

## 6. Reputation

```
targetReputation = 0.40 × animalWelfare
                 + 0.25 × visitorHappiness
                 + 0.15 × varietyAndRarity
                 + 0.10 × cleanliness
                 + 0.10 × lastInspection          (each component 0–100)
                 − 5 per preventable death (fades over 1 in-game year)
```

Reputation moves at most **1 point per day** toward the target. A single bad day doesn't crash the zoo, and a
single good day doesn't fix it.

- A new zoo starts at 30.
- **Animal welfare**: each animal's happiness or health, whichever is lower, on average.
- **Visitor happiness**: 60, plus the price step's effect, until M8 gives visitors their needs.
- **Variety and rarity**: 100 × (1 − e^(−points / 25)), a point per species plus a quarter per tier above the first.
- **Cleanliness**: the enclosures' average (litter on the paths joins in M8).
- **Last inspection**: 50 until inspections arrive (M9).
- **Conservation projects and transfers** add their reputation at once, and it also counts in the target for a year,
  fading, so the daily drift doesn't take it straight back.
- **In debt**: the target is 15 lower.

## 7. Simulation results

`bun run sim` plays the real core (milestone 6): a world from `createWorld`, every in-game hour through `runHour`
(care, visitors, money, reputation, rewards, goals), the market, build mode's rules, the keeper's chores and the shop.
Flags: `--v1` (the real core only has the 30 v1 species, so every run is a v1 run), `--until=180` for a long run,
`--seed=7`, `--profile=careless|greedy|cautious`, `--sinks=0`, `--trace` (the books every month, illnesses, XP by
source), or `--key=value` to override any number in `src/data/economy.js` (comma lists for arrays and S,M,L,XL tables).

The scripted player does the tutorial in the first minutes, works 20 points of chores a day by hand (feeding and water
first), buys food, medicine and the vet, stocks each enclosure from the market with a small breeding group, switches
breeding off once a group is big enough and sends surplus young to partner zoos, builds an enclosure for the best
species it can afford, buys land when there's no room, adds the equipment the animals ask for, works toward goals it
can act on (funding, upgrades, breeding), exchanges spare stars when coins are short or a month lost money, borrows
before food runs out, and spends any surplus on habitat upgrades and conservation. **Two stand-ins until milestone 8:**
caretakers (a 300 Z wage, 50 work points a day, no XP) so the zoo can grow past what one keeper does, and no visitor
stands, so income is tickets only.

**v1, the real core** (`bun run sim --v1`, seed 6, profile good):

| Time | Level | Enclosures | Species | Animals | Coins | Stars | Rep | Target |
|---|---|---|---|---|---|---|---|---|
| 10 min | 4 | 3 | 3 | 4 | 494 | 14 | 35 | L2, sheep healthy, goat bought ✓ |
| 30 min | 5 | 3 | 4 | 6 | 453 | 30 | 45 | L4, 3–4 enclosures, 6–8 animals, first hire ~ (3 enclosures, 6 animals, first hire at 47 min) |
| 1 h | 7 | 4 | 5 | 9 | 974 | 53 | 60 | L7 ✓, first baby ✓ (1.3 h), first tier 3 ✗ (4.9 h) |
| 5 h | 13 | 10 | 10 | 21 | 2.9k | 28 | 71 | L15 at 6.9 h ~, ~8 enclosures ✓ |
| 10 h | 17 | 13 | 13 | 38 | 20k | 75 | 77 | L20 at 13.6 h ~, lions ✓ (tier 4), 3–4 biomes ✓ |
| 30 h | 26 | 24 | 25 | 84 | 26k | 107 | 78 | L32 at 50 h ✗, elephants and polar bears ✗ (tier 6 at ~60 h) |
| 80 h | 38 | 27 | 27 | 85 | 30k | 115 | 84 | L50 ✗ |
| 100 h | 42 | 27 | 27 | 87 | 37k | 115 | 78 | L50 ✗; every v1 species but the giant panda |

- Income per month: 1.1k at 1 h, 3.5k at 5 h, 7.7k at 10 h, 10k at 30 h, 14k at 80 h. Running costs: 0.8k, 2.8k,
  4.5k, 9.8k and 11k. Visitors a day: 46, 112, 166, 232, 273.
- No preventable deaths in 100 hours; the happy-zoo star came on 2,706 of 3,000 days; 3,626 spare stars were
  exchanged for coins (902 by 30 hours, as the old simulation predicted); 77 goals were finished.
- `--profile=careless` (12 points of chores a day, a third of them skipped) and `--profile=greedy` (pricey tickets)
  land within a level or two of the good player by 30 hours: the caretaker stand-in covers what they skip.

**The gaps** (logged in `docs/v1-checklist.md` → Problems):

1. **Coins limit the expensive species more than planned.** Without stands, income is tickets only, and food is a
   third to a half of the running costs. The first tier 3 species comes at 4.9 hours (target 1 hour), tier 6 at about
   60 hours (target 30), and the giant panda (35,000 Z plus an XL enclosure) not within 100 hours. Milestone 8 adds
   the stands' income (about 40% more in the old model); rerun then before changing prices.
2. **Levels run about 20% late after 5 hours** (L32 at 50 h instead of 34 h; L42 at 100 h instead of 50 at 80–100 h).
   The old model assumed a finished goal every 6 days; the real goals finish about every 39 days, even with expiry.
   Chores bring most of the XP (116k of 165k). Candidates once staff exist: goal XP up from 60 + 10 × level, or
   shorter goal expiry.
3. **Stars pile up** and get exchanged (3,626 by 100 hours) because the happy-zoo star comes almost every day, as the
   old model's open item 2 warned. The real happiness model keeps a well-run zoo above 75% (91% average).

The old simplified model's results (full catalogue, a perfect player), for comparison:

| Time | Level | Enclosures | Animals | Staff | Coins | Stars | Target |
|---|---|---|---|---|---|---|---|
| 10 min | 3 | 2 | 4 | 0 | 1,031 | 4 | L2 ✓ |
| 30 min | 5 | 3 | 7 | 1 | 929 | 15 | L4, 3–4 encl, first hire ✓ |
| 1 h | 6 | 3 | 8 | 1 | 2,096 | 43 | L7 at 1.4 h, first tier 3 at 1.3 h ~ |
| 5 h | 12 | 10 | 36 | 5 | 5.7k | 50 | L15 at 7.1 h ~ |
| 10 h | 17 | 17 | 70 | 9 | 17k | 47 | L20 at 12.6 h ~ |
| 30 h | 29 | 37 | 164 | 22 | 73k | 68 | L32 at 34 h ✓ |
| 80 h | 49 | 66 | 325 | 39 | 206k | 226 | L50 at 82 h ✓ |
| 180 h | 50 | 233 | 1,165 | 136 | 1.4M | 3,252 | Every species owned ✓ |

## 8. Tuning history

1. **The first numbers** (exponent 0.6, fee slope 0.3, no coin price on enclosures, goal XP 20 × level). Coins
   piled up from about 5 hours: 305k at 10 hours and 4.4M at 30 hours. Late income was about 3× running costs.
   Level 50 came at 60 hours.
2. **First fix** (visitor exponent 0.5, fee slope 0.15, coin prices for enclosures, higher upkeep, flatter XP).
   Coins stayed meaningful up to about 50 hours, then piled up again (1.8M at 80 hours). The first tier 3 species
   came at about 2 hours.
3. **Second fix** (habitat upgrades, conservation projects, tier 3 at level 5, a tutorial reward, cheaper S/M/L
   enclosures, 8% star growth). That gives the current numbers.
4. **The real core** (milestone 6). The first runs collapsed: small eaters counted as overfed every day (an M5 care
   bug), feeders topped up daily still went rotten, and the scripted player let litters fill every enclosure. With
   those fixed (overfeeding counts snacks; a top-up freshens the feeder; the player switches breeding off and
   transfers surplus young), a 100-hour run has no preventable deaths. Goals now expire after 21 days and favour
   kinds ordinary play reaches. No economy number changed; the remaining gaps are in §7.

## 9. Open items

1. **Animal count on screen. Decided:** there's no cap on the number of animals. Everything is simulated, but only
   the animals near the camera are drawn in full (PRD §17.1).
2. **The happiness model in the simulation is optimistic.** Once staffed, happiness always settles at 90%, so the
   happy-zoo star comes every day. Real players will miss days. Once the real simulation exists in `src/core/`,
   rerun the pacing tests against it with random events (illness, weather, escapes) and a less perfect player.
3. **Prices always stay at "fair"** in the simulation, and the player buys greedily. Add a few player profiles
   (cautious, greedy, neglectful) to the tests.
4. **Free "Get stars" packs** (§4.4).
5. **Since milestone 6** the simulation runs the real core (§7). Items 2 and 3 are partly answered: the real happiness
   model gives the happy-zoo star on about 90% of days for a well-run zoo, and the careless and greedy profiles exist.
   Random events (escapes, weather) come in M9; rerun then.
