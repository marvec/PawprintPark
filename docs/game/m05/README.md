# Milestone 5: animals and care

Screenshots of the game at <http://localhost:5428/> (the agents' dev server), taken by
`bun scripts/game-shots.js --set=m05` in headless Chrome at desktop (1440×900) and phone (390×844 at 2×) sizes. Each
device starts with empty storage on seed 7 and plays the neglected sheep's pen (Farmyard 1). The game is driven
through the `__pawprint` dev helpers, and the script finishes by checking that a saved zoo reloads identically.

| Shot | What it shows |
|---|---|
| `hungry-*` | The keeper in the sheep's pen with the alert feed open: hungry, thirsty, dirty, ill, unhappy, an empty feeder and water point; the hunger icon over the sheep and the dirt icon over the pen |
| `dirty-*` | The neglected pen: seven poop piles, dirty ground, murky water, a worn fence; the chore prompt |
| `enclosure-*` | The enclosure panel: its animals, cleanliness, water, fence, the feeder (0/2 hay), equipment and habitat level |
| `chore-*` | A chore under way: the ring filling over the keeper (on the phone, also on the action button) |
| `fed-*` | The feeder filled with hay from the storehouse |
| `details-*` | The animal details panel: the four stats, what drives happiness (with what's missing), personality |
| `sick-*` | A serious illness: shop medicine refused, "Call the vet", the treatment history, breeding and the family tree |
| `vet-*` | After the vet's first visit: one more visit needed, the next check due |
| `baby-name-*` | A lamb is born: the name prompt with a suggested name |
| `baby-*` | The lamb (the baby model) in the pen with its parents |
| `baby-panel-*` | The lamb's family: its mother and father |
| `travel-*` | Quick-travel's "Go to" list, places with warnings first |
| `shop-food-*` | The shop's Food section: stock, how long it lasts, +10 and +50 |
| `night-*` | 22:00: the sheep asleep |
| `death-*` | The death notice for the ram, of old age |

## Checks in the browser

After the shots, the script checks each device (results of the last run, 2026-11-17):

| Check | Desktop | Phone |
|---|---|---|
| A saved zoo (with animals, illness, a birth and a death) reloads identically | yes | yes |
| The shop stops the clock (it fills the screen only on phones) | no | yes |
| The pause menu stops the clock | yes | yes |
| Autosave at midnight | yes | yes |
| Autosave when the page goes to the background | yes | yes |
| The clock stands still while the page is hidden | yes | yes |
| GPU geometries and textures stay flat over six build-and-sell cycles | 42 → 42, 9 → 9 | 37 → 37, 9 → 9 |
| … and over six enclosure rebuilds for poop and dirt | 42 → 42, 9 → 9 | 37 → 37, 9 → 9 |
| The game renders again after losing and regaining the WebGL context | yes | yes |
