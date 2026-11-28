# Milestone 8: staff and visitors

Screenshots of the game at <http://localhost:5428/> (the agents' dev server), taken by
`bun scripts/game-shots.js --set=m08` in headless Chrome at desktop (1440×900, High: the crowd's cap is 150) and phone
(390×844 at 2×, Medium: 80) sizes. Each device starts with empty storage on seed 7 and builds a busy zoo through the
`__pawprint` dev helpers. It skips the tutorial, jumps to level 35 with plenty of coins, and adds goats to the empty
pen. Then it builds stands, toilets, a playground, a souvenir shop, staff quarters, benches, bins, the clock tower and
the giant panda statue near the entrance, and flowers, planters, trees, a bush and the lion statue beside the gate. It
hires one of each role (a caretaker for each pen), wins six trophies, funds three conservation projects, runs two
hours from 9:00, and sets 160 visitors in the zoo (`__pawprint.crowd`, so the walking sample is full). Staff figures
are put where they are heading (`view.settlePeople()`), since walking there takes many frames in software rendering.
The script finishes by checking that a saved zoo reloads identically.

| Shot | What it shows |
|---|---|
| `busy-*` | The busy zoo from above: the walking sample (150 visitors on the desktop, 80 on the phone) with emotion icons, staff, stands, the playground, the clock tower and the panda statue |
| `emotions-*` | Closer: visitors walking, sitting on benches and looking into the pens, with their icons (happy, hungry, thirsty, WC, tired, bored, disgusted by litter, wowed) |
| `staff-work-*` | A caretaker at work in the goats' pen; the janitor, guard and vet nearby |
| `facilities-*` | The stands (drinks, hotdog, coffee), the toilets and the playground with visitors |
| `landmark-*` | The clock tower |
| `statue-*` | The giant panda statue (it keeps its black and white coat) |
| `shelf-*` | The trophy shelf by the gate, its six trophies behind glass, the conservation wall beside it |
| `wall-*` | The conservation wall: three pins on the map and three plaques |
| `entrance-*` | The gate decorated with flowers, planters, trees and the lion statue (decorations need no path) |
| `staff-hire-*` | The staff sheet's Hire tab: this week's candidates with quality, speed, wage and what they manage, the workload hint on top |
| `staff-team-*` | Your team: each person's zone, shift and Let go; one unpaid ("Miss another payday and this person quits"); the beds in the staff quarters |
| `zones-*` | A caretaker's work zone: Whole zoo off, one enclosure on |
| `shop-facilities-*` | The shop's Facilities: stands, toilets, benches, bins, attractions, staff quarters, with their prices and levels |
| `shop-decorations-*` | Decorations, then the landmarks (two Built, the rest priced or locked at their level) |
| `stats-staff-*` | Statistics, Staff: each role's workload against capacity, with the hint |
| `stats-visitors-*` | Statistics, Visitors: visitor happiness, the crowd in the zoo now, each need met, the landmarks' bonus |
| `prices-*` | Prices: the entrance fee's slider with its prediction, and the stands' slider (a hotdog's price) |
| `incident-*` | A goat upset by a visitor banging on the glass: the alert, and its details saying why |
| `build-piece-*` | Build mode with a carousel's ghost: the piece itself, see-through, over its footprint, and its price in coins |
| `night-*` | The zoo at night: the visitors gone home, the lamps on |

The visitor numbers on the price slider and the Visitors tab are the core's own (about 33 a day for this young zoo);
the crowd of 160 in the shots is set by the dev helper to show a full sample.

## Checks in the browser

Results of the last run (2026-11-28):

| Check | Desktop | Phone |
|---|---|---|
| A saved zoo (staff, pieces, awards, projects, the crowd) reloads identically | yes | yes |
| The shop stops the clock (it fills the screen only on phones) | no | yes |
| The pause menu stops the clock | yes | yes |
| Autosave at midnight, and when the page goes to the background | yes | yes |
| Nothing happens while the page is hidden | yes | yes |
| GPU memory over six build-and-sell cycles (after four warm-up cycles, everything in the scene drawn) | flat (122 geometries, 13 textures) | flat (122 geometries, 13 textures) |
| GPU memory while an enclosure is rebuilt for its care | flat | flat |
| The game renders again after losing and regaining the WebGL context | yes | yes |
