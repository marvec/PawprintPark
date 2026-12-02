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
visitors/day = 14 × Appeal^0.5 × reputationFactor × priceFactor × weatherFactor
```

- `reputationFactor = 0.5 + reputation / 100`, so it ranges from 0.5 to 1.5.
- `weatherFactor`: sun 1.0, heat wave 0.8, rain 0.7, snow 0.6: today's weather (§2.7).
- Visitors come in during opening hours (8:00–18:00), a tenth of the day's number each hour, and pay the entrance fee
  as they come.
- The square root keeps late-game income in check. A first version with exponent 0.6 piled up millions of coins by
  30 hours (§8).
- The constant was 12 until milestone 8; with stands and staff in, 14 brings the first enclosures and levels a little
  sooner (§7, §8).

### 2.3 Prices

```
fairEntranceFee = 4 + 0.15 × √Appeal        (≈ 5 Z at the start, ≈ 7 Z mid-game, ≈ 10 Z late)
```

Fees are whole coins (the fair fee rounded, each step's fee rounded again, at least 1 Z).

**Neglect lowers the fair fee** (PRD §11.2, milestone 12; `feeNeglect`): filthy enclosures (the average cleanliness of
those with animals under 35) up to −15% at 0; litter −0.2% a piece per 100 visitors, up to −10%; sick animals 0.3 × their
share, up to −15%; unhappy animals (average under 60) up to −10% at 0; nowhere to buy food, or drinks, −5% each once
the zoo has 100 visitors a day. The Prices dialog lists the reasons. **Traits** change appeal (§2.1): playful and
curious +10%, social +5%, shy −10%, lazy −5% of the animal's own appeal.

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

### 2.4 Stands and attraction tickets

Fair prices are below. 40% of every sale is the cost of the goods (the "Stock for the stands" expense). One stand
serves up to 250 visitors a day, a restaurant 500. **Since milestone 8b** each stand type has its own 5-step slider
(PRD §11.2) in the Prices dialog, next to the entrance fee's: its step multiplies that type's price, scales how many
buy like the fee's visitors column, and has half the fee's effect on visitor happiness, averaged over the stands built
(a zoo with a very cheap hotdog stand and an expensive drinks stand gets (+5 − 15) / 2 / 2 = −2.5). Stand and ticket
prices rise with reputation like the entrance fee: × (1 + 0.1 × (reputation − 50) / 50), so ±10% at 0 and 100.

| Item | Fair price | Chance a visitor buys |
|---|---|---|
| Drink | 2 Z | 50% |
| Coffee | 3 Z | 30% |
| Ice cream | 3 Z | 30% |
| Hotdog | 4 Z | 40% |
| Souvenir | 8 Z | 20% |
| Restaurant meal | 10 Z | 15% |

**Attraction tickets** (milestone 8b): the playground, the carousel and the show arena sell tickets, each with its
own slider. The step multiplies the ticket's price and scales how many ride, and the fun they give follows the riders
(a very cheap ride gives 1.3× the fun of a fair one, an expensive one 0.65×), so a ride's price reaches happiness
through the fun need rather than directly. Tickets have no goods; their income is its own category, "Attraction
tickets" (`rides`).

| Attraction | Fair ticket | Chance a visitor rides | Visitors a day it entertains |
|---|---|---|---|
| Playground | 2 Z | 40% | 300 |
| Carousel | 3 Z | 35% | 300 |
| Show arena | 6 Z | 30% | 800 |

### 2.5 Simulated income (full catalogue)

| Play time | Visitors/day | Income/month | Running costs/month |
|---|---|---|---|
| 1 h | ~40 | ~1.2k | ~0.7k |
| 10 h | ~240 | ~16k | ~12k |
| 30 h | ~570 | ~55k | ~41k |
| 100 h | ~1,380 | ~200k | ~130k |

### 2.6 Visitors' needs and happiness (PRD §10)

The core counts the whole crowd (`src/core/visitors.js`). Visitors stay 3 hours, so the crowd in the zoo is the last
three hours' arrivals. Each need is met by facilities against the day's visitors; with nothing to meet it, it sits
at a floor:

| Need | Met by (visitors a day each) | Floor | Weight |
|---|---|---|---|
| Food | hotdog, ice cream (250), restaurant (500) | 40 | 20% |
| Drinks | drinks, coffee (250) | 40 | 20% |
| Toilets | toilet (300, less when dirty) | 35 | 20% |
| Rest and shade | bench (40), tree or bush (25) | 45 | 15% |
| Fun | playground, carousel (300), show arena (800), souvenir shop (250); rides × their ticket step's visitors | 55 | 25% |

Visitor happiness is the weighted average, plus the price steps (entrance, and half the stands', averaged over the
stands built), less litter, plus
landmarks (+1 each, at most +5) and decorations (+0.2 each, at most +3). It is 25% of the reputation target (§6).

- **Litter:** 0.08 pieces per visitor; bins catch 85% where they serve the crowd (150 visitors a bin); a tenth blows
  away each night; janitors pick up 10 pieces a work point. Litter costs happiness (0.3 a piece per 100 visitors, at
  most 30) and lowers the zoo's cleanliness.
- **Bins** (milestone 12) hold 30 pieces each; full bins catch nothing more. Janitors empty them once half full (0.5
  work points a bin); without janitors the keeper's litter chore at a bin empties its share.
- **Toilets** lose 12 points of cleanliness per 100 visits per toilet; a janitor (or the keeper) cleans them.
- **Vandalism** (milestone 12): each open hour each enclosure has 0.2% × visitors in the zoo / 100 of a chance, at most
  2%, 85% less where a guard covers it; it takes 8 off the fence or 20 off the equipment's condition.
- **Equipment** (milestone 12) wears 0.8 + 0.15 × the animals' size a day where there is equipment beyond the feeder and
  water point; below 50 it gives less enrichment, at 0 none. Janitors mend it below 50 (2 work points), after the
  fences; the keeper's `fix` chore mends it below 70.
- **Incidents** (PRD §10.3): each open hour, each enclosure with animals has 0.4% × visitors in the zoo / 100 of a
  chance, at most 4%, and 85% less where a guard covers it. A zoo of 300 visitors a day (about 90 in the zoo at a
  time) and 10 enclosures has one about every three days without guards. Each one costs the inspector's safety grade
  2 points (§6.1).
- **An animal on the loose** (§6.2) frightens the crowd: happiness 12 lower (25 for a dangerous animal) while it's
  out.

### 2.7 Seasons and weather (PRD §13.4)

The seasons set the temperature: monthly means of 1, 3, 8, 12, 17, 21, 24, 23, 18, 12, 6 and 2 °C (January first),
joined smoothly, with a daily swing of ±4 °C (warmest at 15:00). The weather is one kind a day, from the zoo's seed
(`src/data/world.js` → `WEATHER`):

| Weather | Chance a day | Temperature | Visitors | Animals |
|---|---|---|---|---|
| Sun | the rest (about half the days) | ±0 °C | × 1.0 | |
| Rain | 20–35% by month | −2 °C | × 0.7 | 3 °C colder without a shelter |
| Snow | 45% in January, 35% in February, 40% in December, 15% in November, 10% in March (only in months with a mean of 4 °C or less) | −3 °C | × 0.6 | 3 °C colder without a shelter |
| Heat wave | 3-day spells: 30% in June, 45% in July, 40% in August, 5% in May and September | +8 °C | × 0.8 | |

Animals outside their comfort range lose happiness (9 points per degree on the temperature driver), and past 6 °C
outside it they can get heatstroke or frostbite (1% an hour). Heaters warm by 12 °C, coolers cool by 10, a shelter
4 either way and keeps the rain and snow off, a pool cools by 3. Over the 84 days of a year, about 23 are rain, 8
snow and 9 a heat wave (averaged over 200 seeds).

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
coins. The reputation also counts in the target for a year, fading (§6). Only animals born in the zoo can be
transferred (milestone 12): a 50 Z rabbit bought and transferred at once was a star for half its price.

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
| Vet | 800–2000 | 25–55 animals (about 40) |

Speed (0.8–1.25) multiplies the capacity and moves the wage ±10%. The hiring list has 3 candidates per role and
refreshes weekly; quality 1 is the commonest (25%, 30%, 25%, 14%, 6% for 1–5). Better staff come with levels (PRD
§12.1, milestone 12): the best quality is 3 at first, 4 from level 10 and 5 from level 18. Roles unlock at levels 3 (caretaker),
4 (janitor), 6 (guard) and 9 (vet). Wages are paid on the 1st of each month, in hiring order while the coins last;
an unpaid person works at 60% and quits at the next missed payday. Night shifts (18:00–6:00) need staff quarters,
6 beds each.

Work points per chore:

| Chore | Points |
|---|---|
| Pick up a poop pile | 0.5 |
| Fill water | 1 |
| Fill a feeder | 1 |
| Treatment | 2 |
| Repair | 3 |
| Clean the enclosure | 3 |
| Clean the toilets | 2 |
| Pick up litter | 0.1 a piece |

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
| Carousel | 3,000 |
| Staff quarters | 4,000 |
| Restaurant | 6,000 |
| Show arena | 15,000 |

Monthly upkeep: toilets and drinks 60, coffee and ice cream 80, hotdog and playground 100, carousel and staff quarters
150, souvenir shop 200, restaurant and show arena 400; bins and benches none.

| Decoration | Price | Level |
|---|---|---|
| Bush, flower bed, hedge, tree | 30–60 | 1–2 |
| Planter, boulders | 50–80 | 2 |
| Bird bath | 300 | 3 |
| Fountain (20 Z a month) | 1,500 | 5 |
| Lion statue, elephant statue | 2,500, 3,000 | 7, 9 |

Facilities, decorations and landmarks sell back for half their price.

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
  - The simulation buys them, cheapest first, once three months of costs are put by, before conservation.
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
| Happy-zoo bonus: every animal at or above 75% happiness that day | 1 every second such day (up to about 15 an hour), the main source |
| Level-up | 2, plus 1 per 10 levels |
| Goal | 3–5 (picked by the seed) |
| First birth of a species | 3 |
| Inspection grade A | 5 |
| Yearly award | 5, 7 or 10 (bronze, silver, gold) |
| Transfer to a partner zoo | ⌈tier ÷ 2⌉ |

The old simplified model tried 1 happy-zoo star every 2 days and found too few stars in mid-game. On the real core
(milestone 8) a well-run zoo is happy on most days and exchanged over 3,600 spare stars by 100 hours at 1 a day, so it
is 1 every second happy day now (`happyStarDays`).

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
| Goal | 100 + 20 × level |
| Yearly award | 150 |
| Inspection | 50–100 |

Only the keeper's own chores earn XP. Goal XP was 20 × level at first, but that made late levels come too fast
(level 50 at 60 hours) in the old model. It was 60 + 10 × level until milestone 8, when staff took over chores the
keeper earned XP from; 100 + 20 × level puts level 50 back between 80 and 100 hours (§7).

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
  most often. Each pays 3–5 stars and 100 + 20 × level XP. A goal still open after 21 in-game days (3 months, about 42
  minutes) makes way for a fresh one; in the simulation goals otherwise stalled on things the player couldn't reach.
- **Achievements** (PRD §12.3): 24 permanent feats (four added in milestone 12: the first landmark, five landmarks,
  a Zoopedia page at gold and ten at gold), from saving the neglected sheep to owning all 30 species, 500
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
- **Visitor happiness**: the crowd's mood (§2.6): its needs, the prices, litter, landmarks and decorations.
- **Variety and rarity**: 100 × (1 − e^(−points / 25)), a point per species plus a quarter per tier above the first.
- **Cleanliness**: the enclosures' average, less for litter on the paths (a point per 4 pieces per 100 visitors, at
  most 30).
- **Last inspection**: the welfare inspector's last score (§6.1); 50 before the first visit.
- **Conservation projects and transfers** add their reputation at once, and it also counts in the target for a year,
  fading, so the daily drift doesn't take it straight back.
- **In debt**: the target is 15 lower.

### 6.1 The welfare inspector (PRD §13.3)

Once a year, on a day from the seed (not in a new zoo's first 7 days), the inspector arrives at 9, 10, 11 or 12:00,
walks the zoo for 4 hours and grades it. A zoo still in its tutorial isn't inspected that year.

- **Welfare**: the reputation's animal welfare (each animal's happiness or health, whichever is lower).
- **Cleanliness**: the reputation's cleanliness (enclosures, less litter), with the toilets as a fifth of it once
  there are toilets.
- **Safety**: 100, less 30 per broken fence, 8 per badly worn one (below 40%), 12 per escape this year, 25 per
  animal on the loose now, 2 per visitor incident this year (at most 20), and 15 for dangerous animals without a
  guard on the staff.

The score is the three grades' average:

| Grade | Score | What it brings |
|---|---|---|
| A | 85+ | 10 stars, +6 reputation, 300 XP |
| B | 70–84 | 5 stars, +3 reputation, 150 XP |
| C | 55–69 | 50 XP |
| D | 40–54 | a fine of 500 + 50 × level Z, −3 reputation |
| F | below 40 | a fine of 1,500 + 150 × level Z, −6 reputation |

The reputation it gives or takes counts at once and in the target for a year, fading (like conservation), and the
score is the target's "Last inspection" (10%) until the next visit. Fines are an expense of their own.

### 6.2 Escapes (PRD §13.2)

An enclosure with a broken fence (not a house) lets one of its animals out with a chance of 6% an hour, so a fence
left broken for a day lets one out about three times in four. The animal waits on the path in front:

- reputation drops 3 (6 for a dangerous animal), counted in the target for a year, fading;
- a quarter of the visitors in the zoo leave at once (half for a dangerous animal), and those still there are less
  happy while it's out (§2.6);
- it eats and drinks nothing, and its happiness heads 25 lower.

The keeper catches it by walking up and holding the action button (2 seconds, 8 XP), but not a dangerous one: a
guard on shift catches any animal in their zone within the hour, a staff vet too, and the vet called out with a
tranquilliser costs 1.5 × the call-out fee and arrives 4 hours later. A janitor repairing fences keeps escapes away.

## 7. Simulation results

`bun run sim` plays the real core (milestone 6): a world from `createWorld`, every in-game hour through `runHour`
(care, staff, visitors, money, reputation, rewards, goals), the market, build mode's rules, the keeper's chores and
the shop. Flags: `--v1` (the real core only has the 30 v1 species, so every run is a v1 run), `--until=180` for a long
run, `--seed=7`, `--profile=careless|greedy|cautious`, `--sinks=0`, `--trace` (the books every month, illnesses, XP by
source), or `--key=value` to override any number in `src/data/economy.js` (comma lists for arrays and S,M,L,XL tables).

The scripted player does the tutorial in the first minutes, works 20 points of chores a day by hand (feeding and water
first), buys food (the scarcest first), medicine and the vet, stocks each enclosure from the market with a small
breeding group, switches breeding off once a group is big enough and sends surplus young to partner zoos. It builds
an enclosure for the best species it can afford, and once it has three species it saves for the cheapest species of
the best tier unlocked when that costs at most twice its coins. It buys land when there's no room (and leaves a
species for later after three plots didn't make room), adds the equipment the animals ask for, works toward goals it
can act on, exchanges spare stars when coins are short or a month lost money on running costs, and borrows before
food runs out. **Since milestone 8** it hires from the weekly list (a first caretaker when the keeper leaves work
undone, then whoever the workload hints ask for, the best value candidate), builds stands, toilets, benches, bins and
attractions along the paths for yesterday's visitors once it has three enclosures, buys landmarks (cheapest first,
with three months of costs put by) and spends the rest on habitat upgrades and conservation.

**v1, the real core** (`bun run sim --v1`, seed 6, profile good; milestone 12, with weather, escapes, the
inspector, equipment wear, bins, vandalism and the fair fee's neglect):

| Time | Level | Enclosures | Species | Animals | Staff | Facilities | Coins | Stars | Rep | Target |
|---|---|---|---|---|---|---|---|---|---|---|
| 10 min | 4 | 3 | 2 | 4 | 0 | 2 | 678 | 11 | 35 | L2 ✓, sheep healthy ✓, goat bought ✓ |
| 30 min | 6 | 4 | 3 | 6 | 1 | 2 | 617 | 28 | 51 | L4 ✓, 3–4 enclosures ✓, 6–8 animals ✓, first hire ✓ (21 min) |
| 1 h | 7 | 5 | 4 | 9 | 1 | 2 | 1.1k | 39 | 66 | L7 ✓ (42 min), first baby ~ (1.3 h), first tier 3 ✗ (4.9 h) |
| 5 h | 12 | 7 | 6 | 19 | 2 | 11 | 29k | 82 | 93 | L15 ✗ (8.3 h), ~8 enclosures ~ (7), 5–6 staff ✗ (2) |
| 10 h | 15 | 8 | 7 | 23 | 4 | 15 | 29k | 98 | 89 | L20 ✗ (16.3 h), lions ✓ (tier 4), 3–4 biomes ✓ |
| 30 h | 27 | 20 | 19 | 68 | 11 | 25 | 189k | 123 | 91 | L32 ~ (41.4 h), tier 5; elephants and polar bears later |
| 80 h | 50 | 30 | 30 | 93 | 16 | 33 | 56k | 123 | 92 | L50 ✓ (73.7 h), every v1 species ✓ |
| 100 h | 50 | 30 | 30 | 106 | 16 | 33 | 62k | 127 | 94 | L50 ✓, every species owned ✓ |

**What milestone 12 changed** against milestone 9's run: the first hire comes at 21 minutes (45), as the staff's work
now includes the equipment and the bins; level 50 at 73.7 hours (82.8); level 15 at 8.3 hours (7.9) and level 20 at
16.3 (15.9). Equipment wear, bins and vandalism are kept up by the keeper and the janitors; the fair fee's neglect
never bites a zoo kept this well. March and November have a little less rain (1,619 sunny days, 780 rainy). The
careless, greedy and cautious profiles and seed 7 (run before the changes) and the changes' own runs had no deaths,
stalls or bankruptcies. No number was tuned for pacing.

- Income per month: 2.1k at 1 h, 8.2k at 5 h, 15k at 10 h, 34k at 30 h, 64k at 80 h. Visitors a day: 57, 86, 159,
  337, 477; visitor happiness 100 once the stands are in.
- No preventable deaths in 100 hours. 2,711 spare stars were exchanged by 100 hours.
- The first landmark (the clock tower) at 26.3 hours, 7 by 80 hours; 189 conservation projects by 100 hours.
- **Events:** over the 100 hours (36 in-game years) 1,619 days were sunny, 780 rainy, 309 a heat wave and 292 snowy.
  The inspector came 36 times: grade A while the zoo was small and spotless, then mostly B (scores 73–84) once it was
  big; never a fine. **No animal escaped:** the keeper repairs fences below 40% and the janitors below 50%, so none
  broke for long enough.
- Milestone 12's other runs (before the new features, 30 hours each): `--profile=careless` level 25 (25 enclosures),
  `--profile=greedy` level 27, `--profile=cautious` level 28, seed 7 level 50 by 80 hours, `--sinks=0` level 15 at 10
  hours; none had a death, a stall or ran out of money.

**What milestone 8b changed** against milestone 8's run: attraction tickets are a new income (about a fifth of it late
on), so level 50 comes at 74 hours (82), level 32 at 42 (46) and level 20 at 15.6 (16.3); the early game is
unchanged, since the first attraction comes at level 6 and later. No economy number was tuned: the pacing waits for
testers after v1 (milestone 12 logs the gaps).

**What milestone 9 changed** against milestone 8b's run: the weather keeps visitors away on about half the days
(rain × 0.7, snow × 0.6, heat × 0.8), so income is about a tenth lower and the first tier 3 species comes at 4.9
hours (3.5), level 50 at 82.8 hours (74) and level 20 at 15.9 (15.6); level 15 at 7.9 hours (8.7) and level 7 at
35 minutes (1.5 hours) come sooner, as the goals fall differently in this run. The inspector's grades add stars
and reputation. Nothing was tuned.

**Gaps logged** (milestone 9): escapes never happen to the scripted players, even the careless one, because fences
are repaired before they break; the escape numbers (6% an hour) are untested by the simulation. Whether real players
leave fences broken long enough is for testers.

**The gaps left at v1** (milestone 12; logged in `docs/v1-checklist.md` → Problems, tuned after v1 with testers):

1. **The early levels come late:** L15 at 8.3 hours (target 5), L20 at 16.3 (target 10). L7 (42 minutes) is on time.
   Staff take over the chores that gave the keeper most of the early XP, and goals are few at first.
2. **The first tier 3 species at 4.9 hours** (target 1 hour): coins are still short in the first hours, before the
   stands pay, and the weather keeps visitors away on about half the days.
3. **Few staff early** (2 at 5 hours, target 5–6): one caretaker covers a small zoo's work, so the hints don't ask
   for more; by 30 hours there are 11.
4. **Escapes never happen to the scripted players**, even the careless one: fences are repaired before they break, so
   the escape numbers are untested by the simulation.
5. **Late money piles up** (189k coins at 30 hours) until landmarks and conservation projects take it.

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

5. **Staff and stands** (milestone 8). With stands, staff and the crowd in, coins stopped limiting progress but
   levels came later: staff do the chores the keeper earned XP from (L15 at 9.7 hours, L32 at 53, level 44 at 100
   hours), and the happy-zoo star still came almost every day. The tuning milestone 6 proposed is applied: goal XP
   from 60 + 10 × level to 100 + 20 × level, the visitor constant from 12 to 14, and the happy-zoo star on every
   second happy day (`happyStarDays` 2). Tried and not taken: goal XP 120 + 25 × level (level 50 at 71 hours, too
   soon) and 150 + 20 × level (much the same as 100 + 20 × level).

6. **Stand prices per type and attraction tickets** (milestone 8b). Not tuning: tickets add a fifth of the late
   income, which brings level 50 forward from 82 to 74 hours; the early game doesn't move (§7). Left as it is; pacing
   is tuned after v1 with testers.

7. **Events** (milestone 9). Not tuning: the weather lowers visitors on about half the days, which pushes level 50
   from 74 back to 83 hours and the first tier 3 species from 3.5 to 4.9 hours; inspections pay stars and XP. Left as
   it is; pacing is tuned after v1 with testers.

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
   Random events (escapes, weather) came in milestone 9 and are in the runs (§7).
