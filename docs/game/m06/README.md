# Milestone 6: economy, progression and the tutorial

Screenshots of the game at <http://localhost:5428/> (the agents' dev server), taken by
`bun scripts/game-shots.js --set=m06` in headless Chrome at desktop (1440×900) and phone (390×844 at 2×) sizes. Each
device starts with empty storage on seed 7, plays the neglected-sheep tutorial step by step, then a few weeks of the
zoo, driven through the `__pawprint` dev helpers. The script finishes by checking that a saved zoo reloads identically.

| Shot | What it shows |
|---|---|
| `tut-walk-*` | A new zoo: the tutorial's panel (step 1 of 7, Skip, "Finish for 1,000"), the pointer over the sheep's pen |
| `tut-clean-*` | The keeper in the pen: step 1 ticked, the pointer at the dirty pen |
| `tut-feed-*` | Clean: the pointer at her feeder, the feed step's 0/2 |
| `tut-name-*` | Fed and watered: the pointer over the sheep |
| `tut-treat-*` | Named Dolly: her panel's Health tab with "Give Cold remedy", and the panel's Move, Sell and Partner zoo |
| `tut-goat-*` | Treated: "Buy a goat", the Shop button in the dock glowing |
| `shop-animals-*` | The shop's Animals section: this week's market (a goat pair first), locked silhouettes with their level, one "Coming soon" |
| `market-*` | A goat's listing: health, traits, where it comes from, its needs, and which enclosure (each with its fit) |
| `tut-fee-*` | Goats bought: the last step, the statistics page's Money tab with "Set prices" |
| `prices-*` | The entrance fee's 5-step slider with the live prediction ("15% more visitors") and every step's fee and visitors |
| `tut-done-*` | Tutorial done: the three goals in the HUD |
| `levelup-*` | Level 2 (the goats' XP): confetti, the stars, the African Savanna, its species and the shelter unlocked |
| `ribbon-*` | The Savanna's ribbon cutting |
| `tip-*` | A one-off tip (goals) |
| `goals-*` | The goals sheet: three goals with their stars, XP and progress |
| `stats-money-*` | After three weeks: income and expenses for the last months, this month by category, the fee and the loan |
| `stats-visitors-*`, `stats-reputation-*`, `stats-staff-*`, `stats-food-*`, `stats-welfare-*` | The other tabs: visitors a day, reputation and what drives it, work per role (the keeper's until M8), food days left, the animals' happiness |
| `shop-conservation-*` | Level 7: the Conservation section, projects to fund for 7,000 Z each |
| `shop-food-*` | The Food section with the storehouse's capacity and its upgrade |
| `shop-enclosures-*` | Enclosures: locked biomes show their level (the Aviary at 8) |
| `stars-*` | "Get stars": the free packs and the exchange to coins |
| `sell-*` | Sending a young ram to a partner zoo: the stars and reputation it brings |
| `achievements-*` | The achievements list, earned ones first in colour |
| `awards-*` | The year's awards with their trophies |
| `cart-*` | Level 8: the keeper quick-travels by golf cart |

## Checks in the browser

Results of the last run (2026-11-17):

| Check | Desktop | Phone |
|---|---|---|
| A saved zoo (after the tutorial, three weeks, goals, awards and a level-up) reloads identically | yes | yes |
| The shop stops the clock (it fills the screen only on phones) | no | yes |
| The pause menu stops the clock | yes | yes |
| Autosave at midnight, and when the page goes to the background | yes | yes |
| Nothing happens while the page is hidden | yes | yes |
| GPU memory over six build-and-sell cycles (after four warm-up cycles, everything in the scene drawn) | flat (63 geometries, 11 textures) | flat (63 geometries, 11 textures) |
| GPU memory while an enclosure is rebuilt for its care | flat | flat |
| The game renders again after losing and regaining the WebGL context | yes | yes |

The first run reported `noLeak: false` on both, rising on the phone. It was not a leak: three.js uploads a geometry
the first time it is drawn, not when it is made, so the count also rose whenever something already in the scene first
came into view. That was a terrain chunk as the eased camera settled, or an animal walking into view (the view hides
animals outside the camera itself). The narrow phone view kept revealing more, so its count kept climbing. Every object
that arrived during the cycles was traced, and each one was either in the scene before or replaced one that was
disposed. The check now measures with `__pawprint.memory({ all: true })`, which first draws a frame with culling off and
hidden things shown, and both devices stay flat.
