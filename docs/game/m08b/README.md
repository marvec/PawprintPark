# Milestone 8b: work areas, stand prices and attraction tickets

Screenshots of the game at <http://localhost:5428/> (the agents' dev server), taken by
`bun scripts/game-shots.js --set=m08b` in headless Chrome at desktop (1440×900) and phone (390×844 at 2×) sizes. Each
device starts with empty storage on seed 7 and builds milestone 8's busy zoo (see [../m08/](../m08/README.md)), then
adds an ice-cream stand, a carousel, a Savanna S and a Wetland S east of the stands, and runs six more hours for the
books. It makes two work areas through `__pawprint.area`: **Farmyard** (the two starting pens, orange; the first
caretaker and the guard) and **Savanna and Wetland** (the new pens, blue; the second caretaker and the janitor). The
script finishes by checking that a saved zoo reloads identically.

| Shot | What it shows |
|---|---|
| `areas-*` | The work areas sheet over the overview (the approved M3 zones screen): both areas with their colour, people and enclosures; Farmyard being edited (its name, colour, the people working in it, its enclosures) and its pens tinted orange in the world, the camera centred on them (shifted up on the phone, above the sheet) |
| `areas-second-*` | The same with Savanna and Wetland picked: the camera moves to its pens, tinted blue; Farmyard's are faint |
| `areas-new-*` | New area: "Area 1" with the next free colour, no enclosures yet, so its people would work in the whole zoo (the sheet says so) |
| `team-*` | Your team: everyone's zone button shows their area with its colour; Work areas at the top |
| `zone-area-*` | One person's zone sheet: the work areas first (Farmyard on), then "Or on their own": Whole zoo or picked enclosures |
| `prices-*` | The Prices dialog's Entrance tab (the fee, as in milestone 6) |
| `prices-stands-*` | The Stands tab: a slider per stand type built, each with its price, about how many buy a day, the change and the happiness it makes; the hotdog moved to very cheap and drinks to expensive (not yet set) |
| `prices-rides-*` | The Rides tab: the playground and the carousel's tickets, the carousel moved to pricey |
| `stats-money-*` | Statistics, Money, after Set: "Attraction tickets" in this month's income (the zoo is six hours old, so the amounts are small; building is most of the month's spending) |

## Checks in the browser

Results of the last run (2026-11-29):

| Check | Desktop | Phone |
|---|---|---|
| A saved zoo (areas, people in areas, the prices per stand type and ride) reloads identically | yes | yes |
| The shop stops the clock (it fills the screen only on phones) | no | yes |
| The pause menu stops the clock | yes | yes |
| Autosave at midnight, and when the page goes to the background | yes | yes |
| Nothing happens while the page is hidden | yes | yes |
| GPU memory over six build-and-sell cycles (after four warm-up cycles, everything in the scene drawn) | flat (128 geometries, 13 textures) | flat (128 geometries, 13 textures) |
| GPU memory while an enclosure is rebuilt for its care | flat | flat |
| The game renders again after losing and regaining the WebGL context | yes | yes |
