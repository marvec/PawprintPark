# Milestone 9: events

Screenshots of the game at <http://localhost:5428/> (the agents' dev server), taken by
`bun scripts/game-shots.js --set=m09` in headless Chrome at desktop (1440×900) and phone (390×844 at 2×) sizes. Each
device starts with empty storage on seed 7 and builds milestone 8's busy zoo (see [../m08/](../m08/README.md)), with
a Savanna M of two lions (Rex and Nala) east of the stands. The script finishes by checking that a saved zoo reloads
identically.

| Shot | What it shows |
|---|---|
| `escape-*` | Basil the goat is out through the broken fence of Farmyard 2 (`__pawprint.escape`): he paces on the path in front, with the escape icon over him; the visitors near him have left and those close by hurry away; the fence's warning over the pen |
| `escape-panel-*` | Basil's details: "On the loose", how to catch him, and Go to it |
| `catch-*` | The keeper beside Basil holding the action button: the ring over the keeper fills (`__pawprint.catch(id, { ring: 0.6 })`) |
| `caught-*` | The ring full: Basil back in his pen, the fence repaired |
| `escape-lion-*` | Rex the lion out of the Savanna: his details say he's too dangerous to catch by hand and offer the vet with a tranquilliser |
| `inspector-*` | The welfare inspector (the approved M7 suit, bowler and clipboard) walking the zoo from pen to pen (`__pawprint.inspector()`) |
| `inspection-*` | A good report: grade A, the three grades, stars, reputation and XP |
| `inspection-fine-*` | A poor report: grade F, what cost the safety points (a broken fence, worn fences, escapes, incidents, dangerous animals without a guard) and the fine |
| `snow-*` | A snowy day in January (`__pawprint.weather('snow')`): the snow look of the approved M2 world, the HUD's snow icon and 0 °C |
| `heat-*` | A heat wave in July: the heat look, the thermometer and 36 °C |
| `halloween-*` | October with Halloween on (`__pawprint.holiday('halloween')`): the six Halloween decorations bought from the shop by the gate, visitors in Halloween outfits |
| `shop-halloween-*` | The shop's Decorations during Halloween: the holiday's decorations between the decorations and the landmarks, as the approved M3 shop shows them (on the phone they are further down the list) |
| `christmas-*` | December, snowing, Christmas on: the Christmas tree, candy canes and other Christmas decorations, visitors in Christmas outfits; the Halloween bat arch bought before stays |

## Checks in the browser

Results of the last run (2026-11-29):

| Check | Desktop | Phone |
|---|---|---|
| A saved zoo (an escape caught, the inspector's reports, the holiday decorations) reloads identically | yes | yes |
| The shop stops the clock (it fills the screen only on phones) | no | yes |
| The pause menu stops the clock | yes | yes |
| Autosave at midnight, and when the page goes to the background | yes | yes |
| Nothing happens while the page is hidden | yes | yes |
| GPU memory over six build-and-sell cycles (after four warm-up cycles, everything in the scene drawn) | flat (155 geometries, 15 textures) | flat (155 geometries, 15 textures) |
| GPU memory while an enclosure is rebuilt for its care | flat | flat |
| The game renders again after losing and regaining the WebGL context | yes | yes |
