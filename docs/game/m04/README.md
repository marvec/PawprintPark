# Milestone 4: the playable world

Screenshots of the game at <http://localhost:5428/> (the agents' dev server), taken by `bun scripts/game-shots.js`
in headless Chrome at desktop (1440×900) and phone (390×844 at 2×) sizes. Each device starts with empty storage on
seed 7. The game is driven through the `__pawprint` dev helpers, and the script finishes by checking that a saved zoo
reloads identically.

| Shot | What it shows |
|---|---|
| `new-zoo-*` | Naming a new zoo over a preview of it (the first start) |
| `walk-*` | The keeper walking to a clicked spot, with the HUD shell; the joystick and action button on the phone |
| `overview-*` | Zoomed out to the overview: the zoo's four plots, the hint that enclosures can be picked |
| `build-*` | Build mode from the shop: a Medium savanna enclosure's ghost where it fits, with the grid on |
| `build-invalid-*` | The ghost refused next to the avenue ("Blocks a path") |
| `placed-*` | The enclosure built, with its own path |
| `select-*` | The new enclosure picked: rotate, move, sell, done |
| `land-*` | Buying land: the plots next to the zoo outlined, each with its price in stars |
| `shop-*` | The shop's Enclosures section |
| `night-*`, `night-overview-*` | 22:00: moonlight, lamps lit, "Skip to morning" next to the speeds |
| `dusk-*` | 19:30, between the dusk and night looks |
| `pause-*`, `slots-*` | The pause menu, and the slot picker with the zoo's thumbnail and the storage used |

## Checks in the browser

After the shots, the script checks each device (results of the last run, 2026-11-10):

| Check | Desktop | Phone |
|---|---|---|
| A saved zoo reloads identically (the state right after loading equals the save) | yes | yes |
| The shop stops the clock (it fills the screen only on phones) | no | yes |
| The pause menu stops the clock | yes | yes |
| Autosave at midnight | yes | yes |
| Autosave when the page goes to the background | yes | yes |
| The clock stands still while the page is hidden | yes | yes |
| GPU geometries and textures stay flat over six build-and-sell cycles | 41 → 41, 8 → 8 | 37 → 37, 8 → 8 |
| The game renders again after losing and regaining the WebGL context | yes | yes |
