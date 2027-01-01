# Pawprint Park

A zoo builder and management game (in the spirit of Planet Zoo), built as a 3D web game that is later wrapped as
iOS and Android apps.

**Tech stack, setup and lessons learned: [docs/web-game-handbook.md](docs/web-game-handbook.md).** Read it before
setting up tooling, adding a system, or touching rendering, audio, saves, platform code or deployment. It is the
source of truth for how we build; this file records the decisions specific to Pawprint Park and grows as the
project does (handbook §15).

The handbook comes from a pixel-art (DOS-style) 2D game. Its general rules apply here (pure core, seeded RNG,
quality tiers, saves, platform, deployment, testing), but **its pixel-art parts do not**: no fixed 480×270
resolution, no integer scaling, no bitmap font. The HUD is DOM, and the look is the soft 3D style in PRD §17.
SynergyTower's code isn't available, so everything is written fresh.

**What we're building: [docs/PRD.md](docs/PRD.md)** (product requirements) and
[docs/species.md](docs/species.md) (all 233 species; the 30 marked ✅ are v1),
[docs/economy.md](docs/economy.md) (economy numbers and pacing targets).

## Stack at a glance

- **Bun 1.4**: dev server, bundler, test runner. `three` (pinned exact version, `bun.lock` committed) is the only
  runtime dependency.
- Vanilla ES modules, plain JS with JSDoc, no framework.
- **Three.js (WebGL)** for the world; a 2D canvas or DOM layer for the HUD and text.
- **No asset files**: geometry, textures (canvas-painted), lighting, music and sound effects are all generated in
  code.
- Saves in localStorage (slot store), mirrored to files inside the apps (`src/engine/mirror.js`). No cookies, no accounts.
- Website on GitHub Pages via Actions; apps via Capacitor 9 around the same bundle (iOS in `mobile/`; Android not yet).

## Commands

```
bun run dev        # dev server with hot reload → http://localhost:5427 (PORT=5428 for a second one)
bun run build      # website → dist/ (mockup pages are dev-only and not built)
bun run build:app  # the game alone → mobile/www for the iOS app; cd mobile && npm run sync | npm run ios (mobile/README.md: Xcode, TestFlight)
bun run preview    # serve dist/ → http://localhost:4427
bun test           # all tests (they gate the deploy)
bun run sim        # pacing simulation on the real core, staff and stands included (docs/economy.md §7): [--v1] [--until=180] [--seed=7] [--profile=careless|greedy|cautious] [--sinks=0] [--trace] [--key=value]
bun scripts/species-from-md.js            # regenerate src/data/species.js after editing docs/species.md
bun scripts/screenshot.js <url> <out.png> # headless-Chrome screenshot (port 9438, CDP_PORT overrides); WIDTH, HEIGHT, WAIT env vars; .jpg saves JPEG
bun scripts/world-mockup-shots.js [--only=a,b]   # world mockup screenshots, High and Low → docs/mockups/world/ (dev server on 5428)
bun scripts/ui-mockup-shots.js [--only=phone,desktop] [--screens=hud,shop]   # UI mockup screenshots → docs/mockups/ui/
bun scripts/people-mockup-shots.js [--only=a,b] [--perf] [--perf=landmarks]   # people and buildings mockup, High and Low → docs/mockups/people/; --perf prints the crowd's cost per tier, --perf=landmarks each landmark's own cost per tier
bun scripts/big-zoo.js [--tiers=low,medium,high] [--phone]   # a late-game zoo (__pawprint.fillZoo) at each tier from near, mid and overview: screenshots, perf.json and the checklist's table → docs/game/m10/
bun scripts/game-shots.js [--set=m08] [--only=desktop,phone] [--shots=walk,build]   # game screenshots → docs/game/<set>/ (m04 world and build mode, m05 animals, care and joining, m06 the tutorial, shop, market, statistics, prices, goals, level-up, m08 a busy zoo: staff, visitors, facilities, landmarks, the shelf and the wall, the staff sheet, m08b work areas, the prices per stand type and ride, ticket income, m09 events: an escape and its catch, a lion and the tranquilliser, the inspector and their reports, snow, a heat wave, the zoo at Halloween and Christmas, m11 the Zoopedia, photo mode, settings and the controls help in English and Czech, storage nearly full, m12 the first hour played through the dev helpers and the keeper's real chores: a fresh zoo with the tutorial's sheep, each tutorial step, days of play until the first expansion and hire, rain, an escape and its catch, the inspector, then a mid-game zoo from `__pawprint.midGame()` loaded again after a reload), and a save-reload check; the game is shown in English (`lang=en`)
```

Not yet: the Android app, the service worker, analytics.

## Pages

- `/` (`src/index.html`, `src/main.js`, `src/game/`): the game. It continues the zoo played last; without one it asks
  for a name over a preview of the new zoo. URL params: `seed=<n>` (name a new zoo on that seed instead),
  `quality=low|medium|high` (overrides the settings), `lang=en|cs` (sets the language; by default the device's: Czech
  or Slovak read Czech), `touch=0|1` (default: touch devices and phone or tablet layouts), `long=1`
  (pseudo-Czech text), `holiday=halloween|christmas|none` (try a real-world holiday out; by default the device's date
  picks it). Settings (pause menu → Settings) belong to the device, not the zoo (`pawprint.settings`): quality (Auto
  picks it for the device), music and effects volume, mute, language, reduced motion, the controls help. Audio starts
  on the first tap or key (browsers need a gesture). A new zoo runs the neglected-sheep tutorial (its panel top left, a pointer at what to do,
  Skip). Keys: WASD/arrows walk (pan in the overview and build mode), E/Space do the chore in reach (hold them to catch an
  animal on the loose; letting go stops),
  N alerts, T quick-travel, Q/R turn, +/−/wheel zoom, V overview, 0–3 speed, F skip the night, B shop, I statistics,
  K staff (hire, the team, work zones, work areas, shifts), G goals (achievements, awards), Z Zoopedia, C photo mode
  (WASD move, Q/E turn, R/F tilt, +/− zoom, Space or Enter shoots, G grid, T light, Esc or C leaves; the right mouse
  button or Shift and drag turns and tilts), Esc/P menu (P only from play and the pause menu); in every dialog the arrows move the focus between
  buttons by where they are, Enter or Space presses, Tab stays inside the dialog, and the keyboard's focus survives a
  redraw; the price
  sliders (the entrance fee, each stand type and each ride, on the Prices dialog's three tabs) take the arrow keys and
  Enter; the work areas sheet opens over the overview, and tapping an enclosure there puts it into the area being
  edited or takes it out; the shop's Facilities and Decorations (with the
  landmarks) start build mode like an enclosure does; in
  build mode R rotates, Enter places, M moves, X sells, I opens the enclosure's panel, J joins it with a neighbour (J
  again picks the next one, Enter joins), U splits a joined one, and Q/E turn. Mouse and touch:
  click or tap an animal for its panel, anywhere else to walk; drag to pan, pinch to zoom, the joystick and the action
  button (on desktop the chore prompt is that button: click it, or hold it to catch); the dock's Go to button opens
  quick-travel; in the overview tap an enclosure to pick it. Joining: Join in the build bar, then click (or tap, then Join)
  the neighbour, which shows green or red. Tapping an alert or a place in the "Go to" list quick-travels.
- `/mockups/audio/` (`src/mockups/audio/`): **audio review page** (milestone 11, PRD §16). Every v1 species' call
  (grouped by biome, with its body plan's voice and parameters; baby and random-individual options), the day and night
  music with a crossfade, every UI sound and the level-up fanfare, master/music/effects volume and mute, and a
  positional demo (tap or drag the animal around the listener, or let it circle). Keys: Space music, ←/→ species, 1–8
  biome, Enter play, P positional, C circle, N day/night, F fanfare, B baby, M mute.

- `/mockups/body-plans/` (`src/mockups/`): **art-direction mockup** of the 12 v1 body plans and 30 species (male,
  female, baby). URL params for screenshots: `?pose=walk&focus=cat&species=plains-zebra&quality=low&scale=uniform&flat=1&babies=0&ui=0`
  Close-ups: `species=<id>` (in-game angle), `view=side|front`, `only=<id>` (hide the others), `sex=male|female`
  (one adult), `zoom=2`, `still=1` (frozen pose with open eyes: headless Chrome renders slowly, so without it a
  screenshot can catch a blink). `bun scripts/screenshot.js` takes `EVAL='expr'` to print page state.
  Keys: 1–4 pose, ←/→ body plan, 0 overview, U same size, F faceted, B babies, R turntable, Q quality, H panel.
  `tris=1` adds triangle counts.

- `/mockups/world/` (`src/mockups/world/`): **art-direction mockup of the world**. The milestone-1 map (seed 6)
  with the starting zoo plus a showcase placed through the real path rules (`layout.js`): the 8 v1 biomes, sizes
  S–XL, fence wear, dirt, habitat levels 0–3, every piece of equipment, a joined enclosure (M + S), the keeper and the
  golf cart. No game systems run on it. URL params:
  `focus=overview|start|biomes|sizes|wear|upgrades|equipment|joined|houses|keeper`, or one
  enclosure by `biome=<id>`, `size=S|M|L|XL`, `wear=new|worn|broken`, `upgrade=0-3`; `time=dawn|day|dusk|night`,
  `weather=sun|rain|snow|heat`, `quality=`, `rot=0-3`, `zoom=2`, `grid=1`, `roofs=0|1`, `labels=0`, `ui=0`,
  `still=1`, `seed=`, `post=1` (post-processing on review: a light bloom and a soft vignette, High only;
  `src/engine/post.js`). Keys: ←/→ focus, 0 overview, WASD pan, Q/E rotate 90°, +/− zoom, B biome, Z size, F fence,
  U level, T time, Y weather, G grid, R roofs, L labels, X quality, P post-processing, H panel; drag pans, scroll or pinch zooms,
  click or tap an enclosure to focus it. Screenshots and per-tier costs: `docs/mockups/world/`.

- `/mockups/ui/` (`src/mockups/ui/`): **mockup of the HUD and every UI screen**. DOM over a static view of the world
  scene (`backdrop.js`), fake data from `fixture.js`, all text from the strings table. Screens are pure HTML builders
  in `screens.js` (`SCREENS`, `renderScreen(ctx, id)`), tested under `bun test`; the HUD, icons, widgets and styles
  come from `src/ui/`, which the game uses too (`icons.js` has the colour-blind-safe warning icons, one shape per kind). URL params: `screen=<id>`, `variant=<id>`,
  `device=fit|phone|phone-land|tablet|desktop`, `long=1` (pseudo-Czech, about a third longer), `cvd=protan|deutan|tritan|gray`,
  `touch=0|1`, `backdrop=0`, `quality=`, `ui=0`. Keys: ←/→ screen, ↑/↓ variant, Shift+D/L/C/T/B/H for device, long
  text, colour vision, touch, backdrop and panel. The game hotkeys work too (N, B, I, Z, T, C, K, G, M, E, Esc, 0–3).
  Layouts follow `#stage[data-layout]`, which is set from the stage's size. Screens and screenshots:
  `docs/mockups/ui/`.

- `/mockups/people/` (`src/mockups/people/`): **art-direction mockup of people and buildings** (milestones 7 and 7b). A
  flat showcase (`layout.js`: paths, the gate, every piece beside a path, its facilities and landmarks as the game's
  `PLACEMENTS` so the path lamps keep clear of them, the plaza's rows of people, the crowd's routes)
  with seeded visitors of every age, the eight emotion icons, Halloween and Christmas outfits, the four staff
  uniforms and the welfare inspector, walking, standing and sitting; the facilities, decorations, 18 landmarks, the
  conservation wall, the award trophies and the trophy shelf by the gate, holiday decorations and litter; and a
  crowd at the tier's visitor cap. No game systems run on it. URL params:
  `focus=overview|entrance|trophies|wall|visitors|emotions|holidays|staff|poses|crowd|food|facilities|fun|decorations|landmarks|halloween|christmas|litter`,
  `landmark=<id>`, `facility=<id>`, `piece=<kind>:<id>` (any piece, e.g. `shelf:shelf`, `trophy:welfare:2`),
  `holiday=none|halloween|christmas` (the crowd's outfits), `crowd=<n>` (walkers; default the tier's cap), `time=`,
  `weather=`, `quality=`, `rot=0-3`, `zoom=2`, `labels=0`, `ui=0`, `still=1`. Keys: ←/→ section, 0 overview, WASD pan,
  Q/E rotate, +/− zoom, K landmark, F facility, O outfits, T time, Y weather, L labels, X quality, H panel; drag pans,
  scroll or pinch zooms, click or tap a building to focus it. Screenshots and the crowd's cost per tier:
  `docs/mockups/people/`.

## Key files

- `src/core/rng.js`: `createRng(seed)`, `hashString(str)`.
- `src/core/time.js`: clock and calendar. `createClock()`, `advanceClock(clock, realSeconds)` returns the hour,
  day, month and year boundaries crossed (each once). `setSpeed` (0–3), `skipNight` (12× until 6:00),
  `calendarOf(minute)`, `phaseOf`, `daylight`, `isZooOpen`, `temperatureAt` (monthly means and a daily swing). Time is in-game minutes since 1 January, year 1; a
  new zoo starts on 1 March at 7:00.
- `src/core/map.js`: `generateMap(seed)`, 240×240 tiles with corner `heights`, `water` tiles, `waterBody`
  (river or lake), `trees`, `rocks` and the flat `start` area. Each feature uses its own hashed RNG stream, and
  `tests/map.test.js` pins two seeds' fingerprints. If you change the generator on purpose, update them and say so
  in the commit (every zoo changes shape). Also `heightAt`, `isWater`, `tileSlope`, `isLand`.
- `src/core/plots.js`: land plots (24×24 tiles, 10×10 of them); the state stores unlocked plot indices.
  `startingPlots`, `buyablePlots`, `unlockPlot`, `plotStarCost`.
- `src/core/paths.js`: automatic paths. A placement is `{ id, kind, x, z, rot, size? }`; its front (+z at rot 0)
  connects to the network. `buildPathNetwork(map, plots, placements)` replays placements in order: the gate's
  12-tile avenue, then the cheapest route from each door. `canPlace(...)` returns `{ ok, route }` or a `reason`
  (`off-map`, `locked`, `water`, `steep`, `overlap`, `path`, `no-path`). Paths are derived, never saved. Decorations
  need no path (`needsPath`: `FOOTPRINTS[kind].path === false`), so they stand anywhere free.
- `src/core/layout.js`: the starting layout: gate, storehouse, two Farmyard S enclosures; `ENTRANCE`/`entranceSpot`:
  the conservation wall and the trophy shelf west of the gate's avenue (added after the sheep, so a new zoo's ids
  don't move; `addEntrance` in session.js adds them to older zoos where the ground is free). They can't move or sell.
- `src/core/state.js`: the world state (`SAVE_VERSION` 6).
  - `createWorld({ seed, name })` builds a new zoo, including the neglected sheep and its tutorial.
  - `serialize` / `deserialize` handle saves. Loading merges the save over defaults (and `clock`, `flags`, `keeper`,
    `store`, `prices`, `ledger`, `market`, `progress`, `crowd`, `work` and `hiring` one level down), brings version-1
    enclosures and animals up to
    the current model, counts a version-2 zoo's species as already owned, gives every stand type a version-4 save's
    one stands step, and refuses saves from newer versions.
  - State keys: `version`, `seed`, `name`, `clock`, `coins`, `stars`, `plots`, `placements` (enclosures carry
    `biome`, `name`, `care`, `equipment` and `upgrade`; a part of a joined enclosure carries `joined`, its head's id,
    only its `equipment`, and `ownUpgrade`, its own habitat level, given back on a split), `animals`, `remembered` (animals that died), `store`
    (`food` portions and `medicine` doses in the storehouse, its upgrade `level`, `spoil` fractions), `vetCalls`
    (`animal`, `arrive`, `kind`: `tranquilliser` for an animal on the loose), `keeper` (`x`, `z` in tiles, `facing`),
    `flags` (`tutorial`: `active` keeps animals from dying, then `done` or `skipped`; `feeSet`; `holidaySeen`, the
    holiday toast shown this year; the dev helpers' `weather` and `inspector`), `nextId`, `level` and `xp` (toward the
    next level), `reputation` (0–100), `prices` (slider steps 0–4, 2 fair: `entrance`, `stands` and `tickets` by kind),
    `loan`, `inspection` (the last inspection's score), `ledger` (the books:
    this `month`'s income and expenses by category, the last 12 `months`, the last 28 `days` of visitors, `today`),
    `market` (`week`, the listings `bought`, and the `level` and `tutorial` the week's listings were drawn for), `progress` (species `owned` and `bred`, `births`, the active `goals`,
    `achievements`, `awards`, conservation `projects`, `transfers`, `tips` seen, fading reputation `boosts`, this
    `year`'s measures for the awards and its `escapes` and `incidents`, the inspector's last `inspections`), `tutorial` (`sheep`, `enclosure`, steps `done`), `staff` (employees: `id`,
    `role`, `name`, `seed`, `quality` 1–5, `speed`, `wage`, `zone` (enclosure ids or null for the whole zoo), `area` (a work
    area's id, which wins over `zone`), `night`,
    `hired`, `unpaid` (paydays missed in a row), `carry`/`done` (work points), `task` (what they did last, for the
    scene)), `areas` (work areas: `id`, `name`, `color` (an index into `AREA_COLORS`), `enclosures`), `hiring` (this
    `week`'s candidates `taken`), `crowd` (`arrivals` of the last open hours, `inPark`,
    `litter` pieces, `bins` (the litter the bins hold, all together), `toilets` cleanliness, `happiness`, `dayVisitors`, the day's happiness sums, this month's `sales`
    per stand and tickets per attraction) and `work` (points worked per role, `day` and `last`).
  - An animal: `id`, `species`, `sex`, `name`, `seed`, `enclosure`, `bornMinute`, `stats` (`happiness`, `health`,
    `food`, `water`, 0–100 with 100 good), `illness` (`id`, `severity`, `visits`/`needed`, `nextCheck`), `history` (the newest `CARE.historyKept`),
    `traits`, `breeding`, `pregnancy` (`father`, `due`, `litter`), `parents`, `origin`, `care` (last pet, brush,
    treat), `ate`, `overfed`, `lastAte`, `lastDrank`, `restUntil`, `inbred`, `mate`, `incident` (the last visitor
    incident: `kind`, `minute`), `escape` (on the loose: `minute`, `x`, `z` in tiles; null at home).
  - An enclosure's `care`: `cleanliness`, `poop` (pile serials), `feeder` (portions by food), `fedAt`, `water`,
    `waterQuality`, `fence`, `broken`, `nextPile`, `kit` (the equipment's condition 0–100, milestone 12: wears with
    use, worn below 50 gives less enrichment, broken at 0 none; `kitCondition`, `wearsKit`), `vandal` (the last
    vandalism, for its alert).
- `src/core/slots.js`: `createSlotStore(storage)` works on any localStorage-like store, under the `pawprint.`
  prefix (index `pawprint.slots`, saves under `pawprint.slot.<id>`, thumbnails under `pawprint.thumb.<id>`).
  - Slots: `list`, `save`, `load`, `thumbnail`, `remove`.
  - `usage()` reports storage use, with `nearlyFull` from 80% of 5 MB.
  - `exportSlot` and `importSlot` move a slot in and out as a file.
  - Storage errors come back as `{ ok: false }`, never thrown.
  - Slot metadata: `name`, `savedAt`, `day` (of play, from 1), `level`, `bytes`, `hasThumbnail`, `photos` (the
    Zoopedia's photos kept with the slot under `pawprint.photo.<slot>.<id>`: `savePhoto`, `photo`, `removePhoto`; they
    count toward `usage()`, go with an export and come back on import, and are deleted with the slot).
- `src/core/keeper.js`: the keeper, in tiles. `walkGrid(map, plots, placements)` (dry, not too steep, unlocked;
  buildings block, enclosures are walled by their outer ring of tiles except the keeper gate and where joined parts
  meet, and pools block),
  `stepKeeper` (walks with wall sliding), `findRoute` (A* plus straightening, for tap to walk),
  `followRoute`, `startKeeper` (on the avenue). Walks at `KEEPER_SPEED` in real time, whatever the game speed.
- `src/core/build.js`: build mode's rules. A build item is an enclosure (`{ kind: 'enclosure', size, biome }`) or a
  piece (`{ kind: 'piece', id }`: a facility, decoration or landmark; the placement's `kind` is the id; `isPiece`,
  `piecePrice`, `itemCost`, `ownsLandmark`: one of each). `enclosureCost`, `plotCost`, `shortOf`, `checkPlace` /
  `placeItem`, `checkMove` / `movePlacement` (a moved thing goes last in the replay order), `sellInfo` /
  `sellPlacement` (empty enclosures for `sellRefund` of the coins, pieces for `pieceRefund`; the gate, storehouse and
  entrance pieces stay), `buyPlot`, `addStars`, `enclosureNumber`. Refusals come back as a `reason`
  (`build.reason.*` in the strings).
- `src/core/drawing.js` (PRD §17.1, milestone 10): what to draw, a pure function of the world, the camera and the
  tier's budget. `chooseDrawn(items, camera, { budget, best, standins }, prev)`: nothing in the overview or off screen
  (`inFrustum` against the camera's six planes); full models up to the budget in priority order (`priorityOf`:
  selected, an active warning, a baby, then nearest the focus), each at the mesh resolution for its distance
  (`resolutionAt`, capped by the tier); stand-ins for the rest on screen. Margins (`DRAW.margin`, `DRAW.keep`) stop
  flicker at every switch. `animalItems(state, minute, { positionOf, selected, warned })`, `audibleOf(choices)` (the
  animals that may make sounds). Staff use it too (`zoo-people.js`, the tier's `staffBudget`, no stand-ins).
- `src/core/zoopedia.js` (PRD §14, milestone 11): `zoopediaOf(state)` (all 233 species: `owned` (ever; its page
  opens), `available`, `locked` with its level, `soon`; the bronze, silver and gold marks: own, breed, photograph),
  `zoopediaTotals`, `speciesFacts(id)` (status, range and fact keys, diet, lifespan, pregnancy), `filterEntries` (tab,
  biome, search ignoring case and accents, in the player's language), `photoSubject(items, camera)` (the drawn animal
  nearest the middle of the frame), `takePhoto` (the gold mark; the newest `PHOTOS.perSpecies` of a species and
  `PHOTOS.total` in all are kept), `deletePhoto`, `photosOf`, `goldNeeded` (photo mode's hint). The state keeps
  `progress.photographed` and `progress.photos` (`{ id, species, minute }`); the pictures live in the slot store.
- `src/core/settings.js` (PRD §19): `createSettingsStore(storage, languages)` (`pawprint.settings`: `quality`
  `auto|low|medium|high`, `music`, `sound` 0–100, `muted`, `language`, `reducedMotion`), `normalizeSettings`,
  `languageFor` (the device's languages), `qualityOf`, `volumesOf`.
- `src/core/session.js`: `createSession(state, { map })`: one loaded zoo with its map, path network and walk grid;
  `step(dt, { move, paused })` is the main loop (clock, `runHour` each in-game hour, keeper, chore ring with its XP) and
  returns the clock's boundaries (`days` drives the autosave) and `happened` (births, deaths, illness, finished
  chores…). Also `walkTo`, `travelTo` (quick-travel, 2.5× faster), `place`, `move`, `sell`, `buyPlot`, `setSpeed`,
  `skipNight`, `chores`/`bestChore`/`startChore`, `callVet`, `buyFood`, `buyMedicine`, `addEquipment`, `upgrade`,
  `setBreeding`, `rename`, `alerts`, `checkJoin`/`join`, `checkSplit`/`split`, `buyAnimal`, `moveAnimal`,
  `sellAnimal`, `transferAnimal`, `setPrice(step, 'entrance' | 'stands' | 'tickets', kind)`, `borrow`, `repay`, `exchange`,
  events (`weather`, `temperature`, `inspector`, `holiday`/`setHoliday`, `callTranquilliser`/`canTranquillise`, and the
  dev helpers' `forceWeather`, `letOut`, `forceInspection`),
  `upgradeStore`, `fund`, `skipTutorial`, `seeTip`, `progress` (goals and the tutorial, checked now), `cart` (the golf
  cart is unlocked), staff (`hiringList`, `hire`, `fire`, `setZone`, `setShift`, `workload`), work areas (`areas`,
  `createArea`, `renameArea`, `setAreaColor`, `setAreaEnclosures`, `toggleAreaEnclosure`, `deleteArea`, `setArea`) and `visitors` (the
  crowd's mood); `rev`, `plotsRev` and `careRev` count changes for the scene.
- Economy and progression (PRD §11, §12, §15.1; every number in `src/data/economy.js`):
  - `src/core/zoo.js`: `runHour(state, hour)` (care, escapes and the staff catching them, the staff's shift, visitors,
    tickets and the crowd, the inspector's visit; at midnight
    the daily care, upkeep, food spoiling, reputation and the happy-zoo star; monthly upkeep of the pieces, interest,
    the books and payday; yearly awards; rewards, the tutorial, goals, achievements), `checkProgress`, `runHours`
    (tests, helpers, the simulation).
  - `src/core/ledger.js`: `earn`/`spend` by category (every coin goes through them), `closeMonth`, `closeDay`,
    `total`.
  - `src/core/progression.js`: `addXp` (level-ups pay stars and list their unlocks), `unlocksAt`, `isUnlocked`
    (species, biome, equipment, facility, decoration, landmark, staff, cart, conservation), `speciesLevel`,
    `pieceLevel`, `noteSpecies` (first of a species), `rewardEvents` (births), `progressOf`.
  - `src/core/economy.js`: `appealOf` (traits count: `traitAppeal`), `visitorsPerDay`, `fairFee`
    (lowered by `feeNeglect`: filthy enclosures, litter, sick or unhappy animals, no food or drinks to buy; its reasons
    show in the Prices dialog), `feeAt`, `pricePrediction`, `setPrice` (the fee,
    a stand type's or a ride's step),
    `reputationTarget` (and its drivers), `stepReputation`, `boostReputation`, `zooValue`, `loanLimit`, `borrow`,
    `repay`, `exchangeStars`, the storehouse (`storeCapacity`, `upgradeStore`, `spoilFood`), conservation
    (`projectCost`, `fundProject`), `hourEconomy`, `dayEconomy`, `monthEconomy`, `piecesUpkeep`. `cleanlinessOf` counts
    litter on the paths; `visitorHappiness` is the crowd's mood.
  - `src/core/staff.js` (PRD §9): `ROLES`, `hiringList` (candidates per role from the seed and the week;
    the best quality is capped by level, `bestQuality`: the level-up card's staff upgrade),
    `wageOf`, `capacityOf` (work points for caretakers and janitors, enclosures for guards, animals for vets; quality ×
    speed; less when unpaid), `hire`, `fire` (pays the days worked since the last payday), `setZone`, `setShift` (night needs a bed in the staff quarters:
    `nightBeds`), `onShift`, `zoneOf` (a work area's enclosures, the person's own, or all), `guardCoverage`, `staffHour` (each hour of a shift: caretakers feed, water,
    pick up poop and clean, janitors repair fences and then equipment, empty the bins, clean the toilets and
    pick up litter, vets check and treat, all
    through `doChore`/`vetVisit` and without XP), `staffDay`, `payday` (paid in hiring order while the coins last;
    unpaid, then quitting), `wageDue`, `monthlyWages`, `workloadOf` (work against capacity per role with the hint),
    `litterPerDay`.
  - `src/core/areas.js` (PRD §9, milestone 8b): work areas, named and coloured groups of enclosures that several people
    share. `AREA_COLORS` (8, so at most 8 areas), `createArea`, `renameArea`, `setAreaColor`, `setAreaEnclosures`,
    `toggleAreaEnclosure` (a joined part counts as its head), `deleteArea` (its people back to the whole zoo), `setArea`
    (drops the person's own picked enclosures; `setZone` drops the area), `zoneIds` (an empty area works like the
    whole zoo), `staffInArea`, `leaveZones(state, ids, into)` (sold enclosures leave the areas and the picked zones; joined-in
    ones are replaced by the head, `into`; called by `sellPlacement` and `joinEnclosures`).
  - `src/core/visitors.js` (PRD §10): the whole crowd. `crowdHour` (arrivals stay `stayHours`; each stand type sells
    at its own price step and costs its goods, each attraction sells tickets at its step (income `rides`); litter the bins don't catch; the toilets get dirty; the hour's
    happiness), `crowdClosed`, `crowdDay` (litter fades), `needScores` (hunger, thirst, toilet, rest, fun from the
    facilities), `visitorMood` (happiness and its reasons, the prices, litter, the capped landmark and decoration
    bonus: `sightsBonus`), `emotionMix`/`emotionFor` (the walking sample's icons), `incidentChance`/`incidentsHour`
    (each open hour per enclosure with animals, by the crowd and guard coverage), `vandalChance`/`vandalismHour`
    (fences and equipment damaged, guards prevent most of it), `binCatchShare` (full bins catch nothing), `countKinds`. Prices (PRD §11.2,
    milestone 8b): `STAND_KINDS`, `ATTRACTION_KINDS`, `normalizePrices` (a version-4 save's one stands step to every
    type), `standStep`/`ticketStep`, `standPrice`/`ticketPrice` (× `priceFactor(reputation)`, ±10%),
    `standsHappiness` (half each step's effect, averaged over the stands built), `salesPrediction` (each slider's
    price, buyers or riders a day and change at every step); a ride's step scales its riders and the fun it gives.
  - Events (PRD §13, milestone 9):
    - `src/core/weather.js`: `weatherOn(seed, day)` (sun, rain, snow in the cold months, heat waves in 3-day summer
      spells; odds in `src/data/world.js` → `WEATHER`), `weatherAt(state, minute)` (a forced day first),
      `forceWeather`, `outdoorTemperature` (the season's and the hour's from time.js plus the weather's shift),
      `isWet`. Needs (`feltTemperature`: rain and snow chill animals without a shelter), visitors (`visitorsPerDay`)
      and the HUD use it.
    - `src/core/escapes.js`: `escapesHour` (6% an hour from an enclosure with a broken fence, one animal at a time, not
      from a house or in the tutorial), `letOut` (on the path in front; reputation, visitors leaving, the year's
      count), `catchAnimal`, `canCatch` (not a dangerous one by hand), `staffCatch` (guards and vets on shift, in their
      zone), `callTranquilliser`/`canTranquillise`/`tranquilliserCost` (the vet called out), `escapedOf`,
      `isDangerous`. The keeper's `catch` chore (chores.js) is held (`CHORES.catch.hold`).
    - `src/core/inspection.js`: `inspectionVisit(state, year)` (a day and hour from the seed), `inspectorHere`,
      `inspectionGrades` (welfare, cleanliness, safety with what cost it), `gradeOf`, `inspect` (stars, reputation and
      XP, or a fine), `inspectionHour`/`inspectorArrives` (run by `runHour`), `forceInspection` (dev helper).
    - `src/core/holidays.js`: `holidayOn({ month, day })`, `holidayOfDate(date)` (Halloween 15 Oct–2 Nov, Christmas
      1 Dec–6 Jan: `HOLIDAYS` in world.js), `seasonalOf(holiday)`, `holidayOfPiece`, `holidaySeasonKey(date, id)` (the year a season starts, so
      Christmas over New Year is one season: the holiday toast's key). Holiday decorations are
      `FOOTPRINTS` of the `seasonal` group with their `holiday`; `checkPlace`/`placeItem` take `{ holiday }` and sell
      them only then (`build.reason.holiday`); the session holds the day's holiday (`setHoliday`), which the page
      takes from the device's date.
  - `src/core/market.js`: `marketOf` (8 listings a week from the seed and the week, a goat pair during the tutorial, drawn
    for the level and tutorial stored when the week began (`rollMarket`, at the start of `runHour`),
    locked and "Coming soon" silhouettes; after the week's draw, an extra listing (id `<week>:<species>`) for each
    species the zoo is waiting for and has none of: the goals' "Get a …" species and those unlocked since the week
    began or at the zoo's level, `wantedSpecies`), `fitOf`, `buyListing`, `moveAnimal`, `sellPrice`, `sellAnimal`,
    `transferAnimal`, `canPart(state, id, minute, how)` (babies and the tutorial's sheep stay; only animals born in
    the zoo can be transferred: reason `bought`; the tutorial's sheep can't move pens while the tutorial runs), `bredForSale`.
  - `src/core/goals.js`: the tutorial (`tutorialSteps`, `tickTutorial`, `endTutorial`, `tutorialTarget`, `tutorialPen`: the
    sheep's pen, or its head once joined), goals
    (`fillGoals`, `checkGoals`, `goalProgress`; three at once, replaced when done or after 21 days), achievements
    (`achievementsOf`, `checkAchievements`; 24, among them landmarks built and Zoopedia pages at gold), awards (`yearAwards`), tips (`TIPS`, `pendingTip`, `seeTip`).
  - `src/core/chores.js` also has the visitors' mess: `toilet` (at a toilet's door) and `litter` (anywhere outside
    an enclosure, `LITTER_PICK` pieces), for the keeper when there are no janitors.
- Animals and care (PRD §5, §6), all pure and seeded per animal and hour:
  - `src/core/animals.js`: `createAnimal`, `lifeStage` (baby, juvenile, adult, elderly), `ageYears`, `rollTraits`,
    `suggestName`, `related`, `familyOf`, `compatibility` (same species good; predators never with others; same biome
    good, else neutral), `normalizeAnimal`.
  - `src/core/needs.js`: `drivers` (space, biome, social, enrichment, cleanliness, temperature, water for swimmers,
    visitors (`visitorsDriver`: the crowd per enclosure; shy animals mind it more), personality, treat; each 0–100
    with a note saying what's missing), `happinessTarget`,
    `feltTemperature` (biome climate, heaters, coolers, shelters, pools).
  - `src/core/care.js`: `tickHour` (hunger, thirst, eating and drinking, poop, dirt, water quality, illness, health,
    happiness, births, deaths, fights) and `tickDay` (fence and equipment wear, fence breaks, overfeeding, healing, old age, mating);
    `dailyNeed`, `feederStatus` ("3/4"), `freshness` (fresh, stale, rotten), `die` (to the Remembered list),
    `tutorialGentle`.
  - `src/core/illness.js`: `fallIll`, `worsenHourly`, `canMedicate`/`medicate` (mild only, a dose from the store),
    `callVet`/`vetVisit` (cost and delay from the economy, several visits, `nextCheck`), `fatal`.
  - `src/core/breeding.js`: `canBreed`, `tryMating`, `birthIfDue`, `gestationDays`, `relativesNearby`.
  - `src/core/chores.js`: `CHORES` (seconds, XP, icon; `fix` mends worn equipment from inside the enclosure), `choresNear(state, keeper, minute)` (what's in reach: the
    feeder, a water point, the nearest pile, cleaning inside, fence repairs from either side, medicine and
    pet/brush/treat for the animals there, treats through a chute for dangerous ones), `doChore`, `careBy`.
  - `src/core/enclosure.js`: an enclosure's layout in tiles, shared with the scene: `frameOf`, `equipmentLayout`,
    `poopSpot`, `gateTile` (the keeper's gate), `poolOf`, `enclosureAt` (a joined enclosure's head), `wearOf`,
    `newCare`, `normalizeCare`. Joined enclosures: `headOf`, `partsOf` (head first), `isJoined`, `kitOf` (all the
    parts' equipment), `groundOf` (their tiles added up), `slotsOf`, `poolIn`, `sharedSide`, `openSides` (where a
    part's fence is down, for the scene), `pileAt`/`pilesIn` (which part a poop pile lies in), `JOIN_MIN_SIDE`.
  - `src/core/joining.js` (PRD §5): `checkJoin`/`joinEnclosures` (same biome, a shared side of at least 4 tiles, no
    house or aviary, no animals that must never share; the first enclosure leads; care merges by ground),
    `checkSplit`/`splitEnclosure` (every part needs its own feeder and water point and the animals room;
    `splitHomes` says where they go), `joinSide`. A joined enclosure is one enclosure for the care, the needs (its
    whole ground), the alerts, the chores and the panels; its parts keep their own footprints and paths, and can't
    move or be sold until split (`build.reason.joined`).
  - `src/core/shop.js`: `buyFood`, `buyMedicine`, `checkEquipment`/`addEquipment`, `upgradeCost`/`upgradeEnclosure`.
  - `src/core/alerts.js`: `alertsOf` (warnings before things become critical, each pointing at an enclosure and an
    animal; unpaid staff, a role's workload over capacity with the hint, recent visitor incidents) and `warningsOf`
    (the icons over animals and enclosures).
  - `src/core/behaviour.js`: `activityOf` (sleep, eat, drink, walk, idle, play) and `asleepAt` (nocturnal species by
    day), `hangoutOf` (shy animals keep to the back of the enclosure, curious and social ones to the front: the view's
    wandering).
- `src/core/strings.js` + `src/data/strings.js`: the strings table (all UI text) in English and Czech
  (`strings-cs.js`, tykání; species names, ranges and facts in `species-strings.js` for both). A test checks every key
  exists in both languages with the same placeholders and Czech plural forms (`one`, `few`, `other`), that no Czech
  number stands before a noun without them, and that a `zero` form (0: "žádný druh") is in both or neither. `createStrings(lang).t(key,
  params)` fills `{placeholders}` and plural forms (`count`, a number or `num`'s text; `zero` for 0 when the string has one), and falls back to English and then to the key.
  `createStrings(lang, table, { long: true })` stretches every string with `stretchText` (pseudo-Czech, to test
  layouts against longer text). `formatDate`, `formatTime`. UI keys are grouped by screen (`hud.*`, `alert.*`,
  `shop.*`, `stats.*` …). Species names are `species.<id>`, Zoopedia text `range.<id>` and `fact.<id>.1–3`.
- `src/ui/`: the game's DOM UI, shared with the UI mockup. `ui.css` (the approved look; layouts on
  `#stage[data-layout]`), `icons.js`, `widgets.js` (`btn`, `sheet`, `coins`, `stars`, `placeName`, `esc`), `hud.js`
  (`renderHud` with `data-hud` hooks for in-place updates, `HOTKEYS`, `touchControls`), `screens.js` (the game's
  shop, "Get stars", build bar, sell and land dialogs, naming, slots, pause, controls), `care.js` (the alert feed,
  the animal details panel (with an animal on the loose and the vet with a tranquilliser), the enclosure panel (Add animals opens the market for it, Add equipment the shop's Equipment), the chore prompt and ring, floating warnings and hearts,
  quick-travel, naming an animal, the death notice, the Remembered list, the shop's Food, Medicine and Equipment, which picks its enclosure with chips) and
  `model.js` (view models from the state: `hudModel`, `shopModel`, `plotsModel`, `slotRows`, `dayOfPlay`,
  `alertRows`, `animalModel`, `enclosureModel`, `travelRows`, `careShopModel`, `marketModel`, `listingModel`,
  `placesFor`, `moveModel`, `partModel`, `goalsModel`, `recordsModel`, `pricesModel`, `statsModel`,
  `conservationModel`, `visitorsModel`, `piecesModel`, `staffModel`, `zonesModel`, `areasModel`, `speedPips`), `zoopedia.js`
  (milestone 11: `zoopediaSheet`, `speciesPage`, `photoLayer`, `settingsSheet`, `ZOOPEDIA_BIOMES`), `focus.js`
  (`spatialStep`: the arrow keys move the focus by screen position in every dialog; `focusSelector` finds a control
  again after a redraw; `tabStep` keeps Tab inside a dialog; `FOCUSABLE`), `staff.js` (the staff
  sheet's Hire and Your team tabs, the work-zone sheet (an area, the whole zoo or picked enclosures), the work areas
  sheet (`areasSheet`: the list, the name, colour, people and enclosures of the one picked), the shop's Facilities and Decorations sections with the
  holiday decorations during a holiday and the landmarks), `economy.js` (the shop's Animals and Conservation sections, a market listing, moving, selling
  and transferring an animal, "Get stars" with the exchange, the statistics page, the Prices dialog (`PRICES_TABS`:
  entrance, stands, rides), the goals sheet
  with achievements and awards, the tutorial's panel and pointer, tips, the level-up card and the ribbon cutting, the
  welfare inspector's report (`inspectionDialog`)) and
  `charts.js` (line, bar and horizontal-bar charts, shared with the UI mockup). All pure, tested in
  `tests/gameUi.test.js`.
- `src/game/`: the game in the browser. `game.js` (`createGame`: modes play / place / move / select / plots,
  screens, input, saving, the tutorial's panel, level-up cards, the inspector's report and tips between other notices;
  the day's weather toast, the holiday from the device's date, the action button held for a held chore), `view.js` (`createWorldView`: the world scene from the state, rebuilt when the session's
  `rev` changes, keeping the terrain; one enclosure is rebuilt when its look changes (`lookKey`); animals walk to
  the feeder, the water and the toy, wander, play and sleep as `activityOf` says, babies use the baby model and
  juveniles a smaller adult; a joined enclosure's parts draw with the shared care and no fence between them, and its
  animals wander all of it; an animal on the loose paces on the path in front of its enclosure. Drawing a big zoo
  (PRD §17.1, milestone 10): every animal keeps a light entry (where it is, what it's doing), and each frame
  `chooseDrawn` (core/drawing.js) picks the full models (built at their mesh resolution, swapped when it changes,
  dropped once faded out), the stand-ins and, zoomed out, nothing; `drawn()`, `audibleAnimals()` (the audio's hook),
  `parts()` (for the perf report), `staffCount()`; the selected animal comes as `update`'s `selectedAnimal`. The sky, rain or
  snow and the ground follow the day's weather; keeper (in the golf cart on quick-travel once it unlocks), ghost (a piece's ghost is the
  piece itself), selection, join-target, land and work-area overlays (`setAreas`); the zoo's pieces and people (milestone 8: `pieces`,
  `pieceCentre(id)`, `anchorAt('piece:<id>')`, `crowdCount`, `iconCount`, `visitorList`, `staffFigures`,
  `settlePeople` (staff straight to where they're heading, for screenshots), `litterCount`; `setHoliday(h)` dresses the
  visitors); frees what it drops),
  `portraits.js` (species pictures
  for the panels from the game's renderer; silhouettes for locked and unbuilt species), `camera.js`
  (the 3/4 follow camera: `NEAR_DIST`, `OVERVIEW_DIST`, 90° turns, pan), `saves.js` (slots on localStorage, the
  last slot played, thumbnails). Autosave runs every in-game day, on going to the background and on `pagehide`; loading or starting another zoo,
  or exporting the current one, saves it first. A last zoo that fails to load opens the slots with the error. Photo
  pictures the zoo no longer lists are pruned on loading.
- `src/data/world.js`: map, plot and start-area sizes, `ENCLOSURE_SIZES`, `BIOMES` (16, the first 8 in v1; ids
  match `species.js`), `FOOTPRINTS` (the gate, the 14 facilities, the 18 landmarks, the 10 decorations (`path: false`)
  and the trophy shelf and conservation wall (`entrance`) in tiles, each with its `group`;
  `kindsOf(group)` lists one group in the shop's order). `src/data/economy.js`: `ECONOMY`, every economy number (building, upkeep,
  animal prices and selling, appeal, visitors and the price steps, reputation, food and the storehouse, medicine, the
  vet, equipment, facilities, decorations, `landmarks` (18, each with its price and unlock level), the crowd (stands,
  attractions, needs, litter, toilets, the landmark and decoration bonus, incidents), staff (roles' wages and
  capacity, the hiring list, work points, shifts, the unpaid share), loans, XP and levels, unlock levels, stars,
  conservation projects, the tutorial reward, goals, achievements and awards) and `xpToNext`. `src/data/people.js`:
  staff names.
- `src/data/animals.js`: the animal model's data. `NEEDS` per v1 species (space per animal, group size, comfort
  temperature, drink or swim, food and portions per day, enrichment, lifespan, maturity, gestation in real days,
  litter, nocturnal, contact tame/wild/dangerous, predator, size), `FOODS`, `EQUIPMENT` and its slots and warming or
  cooling, `BIOME_CLIMATE`, `WATER_BIOMES`, the 12 `ILLNESSES`, `MEDICINES`, `TRAITS`, `ANIMAL_NAMES` and `CARE` (every
  rate and threshold of the care simulation).
- `docs/milestones.md` (the v1 plan and the rules for each milestone) and `docs/v1-checklist.md` (every v1
  requirement with its proof, mockup review status, decisions to review).
- `src/data/species.js`: the 233-species catalogue, **generated** from `docs/species.md` (a test checks they match).
- `src/data/palette.js`, `src/data/quality.js`: world colours; quality tiers (`low`/`medium`/`high`: DPR cap,
  shadows and their small map, geometry detail, `animalBudget` 40/80/150 full models, `staffBudget` 12/24/40,
  `bestMesh` low/medium/high, `standinTriangles`, `visitorCap` 40/80/150 walking visitors, `sway` on High);
  `MESH_DETAIL` (the builder's detail per resolution) and `DRAW` (the distances, margins and fade of drawing a big zoo).
- `src/scene/animals/`: code-built animals, one skinned mesh each. `buildAnimal(id, { sex, age, seed, detail, cache })`
  → `{ group, rig, look }`; `animate(rig, pose, t, opts)` with poses `idle | walk | eat | sleep`. Pass the quality
  tier's `detail`; `cache: true` shares geometry per species, sex, age and detail. A code-built quad cage (`cage.js`:
  lofted spine tube, limbs extruded from its faces) is Catmull-Clark subdivided to its limit surface (`subdivide.js`);
  skin weights and coat channels ride the same stencils. Cage builders per plan family: `quadruped.js` (hoof, cat,
  dog, bear, small, pachy), `bird.js` (bird-walk, bird-perch, penguin), `pinniped.js`, `reptile.js` (lizard,
  turtle); `info.kind` picks the pose family in `animate*.js`. Species sizes live in `looks.js` (metres, radii;
  `male`/`female`/`baby` overrides); ears, head pitch, paint and shape tweaks in `looks-quadrupeds.js` (with
  per-plan defaults), `looks-birds.js`, `looks-reptiles.js`. The shared material (`material.js`) paints stripes,
  patches, spots and markings per pixel, so every animal uses one material and no textures. The individual's seed
  travels in bone 0 of the skeleton. Detail tiers (`detailSettings` in `index.js`) sample the same limit surface:
  high subdivides the cage twice, low subdivides the same cage once, and medium subdivides once a cage with twice
  the rings. Animating resets the bones to rest every frame and never touches the animal's own position, rotation or
  scale. `shadowDetail` adds a coarser `rig.shadow` mesh on the same skeleton that only the sun's shadow camera sees
  (`SHADOW_LAYER`), so shadows always come from the low mesh. Each model fades in and out with an ordered dither
  (`setAnimalFade(mesh, 0–1)`, no transparency sorting). `standins.js` (`createStandins({ triangles })`): distant
  animals as one instanced mesh per species, the Low model posed and frozen (statues.js), with an idle bob
  (`STANDIN_UNIFORMS`), the coat's seed and a fade per instance; `set(list)` each frame.
- `src/scene/world/`: the world scene (approved visuals feed milestone 4). One tile is `TILE` = 2 m; map heights
  are in tiles too.
  - Paths and enclosure ground are drawn above the terrain (`SURFACE_LIFT` in `terrain.js`: 5 and 10 cm), so
    anything standing on them uses `createSurface(map, hasFloor)` (`set(placements, path)`, `y(x, z)`), not
    `groundY`: the view stands animals, the keeper, staff and visitors on it.
  - `index.js`: `buildWorldScene({ map, plots, placements, network, name, materials, detail, sign, terrain, reserved })`
    → terrain (pass `terrain` to reuse one: it's the slow part), scatter, paths, lamps (never in a gateway or against
    a fence, a building or a `reserved` tile), one entry per enclosure, gate and storehouse (`enclosures[]` with animal
    `spots` and equipment `labels`); other facilities and landmarks only take their footprint (`buildPiece` draws them),
    `setRoofs(visible)`. Layers sit at least 5 cm apart (enclosure floors 10 cm above the terrain), and the
    camera's near plane moves out with zoom (`dist × 0.03`, 0.3–20 m); otherwise the ground flickers from far away.
  - `kit.js`: `wrapGeometry(shared, own)`/`disposeWrapper(g)` for instanced layers that borrow a shared geometry
    (disposing frees only the layer's own attributes); `createKit()` merges flat-shaded, vertex-coloured parts into one geometry (one draw call per
    enclosure); `withinAll(kits, frame, fn)`; `placementFrame(rect, rot)` (local +z = the placement's front);
    `createWorldMaterials()`; `WEATHER_UNIFORMS` (`uSnow`, `uWet`, `uDry`) shared by every world material.
  - `terrain.js`: 5×5 terrain chunks (the shader draws the grid, plot borders and muted locked plots), water,
    land beyond the map, paths with kerbs, instanced trees and rocks (cleared under footprints and paths) split into
    the same chunks so the camera culls them (`scatter.counts.chunks`); the crowns in `materials.foliage`, which
    sways (`SWAY_UNIFORMS`, kit.js) when `buildWorldScene` gets `sway` (High).
  - `enclosures.js`: `buildEnclosure(placement, look, ctx)`: biome ground, fences per biome (`BIOME_LOOKS`) in
    `new`/`worn`/`broken`, habitat levels 0–3 (more plants; glass panes and an info board from 2; a viewing deck,
    flower beds and a pond at 3), equipment, poop and dirt, the Reptile House (tanks, liftable roof) and the Aviary
    (net). `look.open` takes the fence down along spans of a side (joined enclosures; `buildWorldScene` fills it in
    from the placements' `joined`), and `look.piles` draws a joined part's own poop piles.
  - In the game (milestone 8): `zoo-pieces.js` (`createZooPieces`: every facility, decoration and landmark placed,
    and the trophy shelf (`shelfAwards`: the 12 newest) and the conservation wall (`wallProjects`: one pin and plaque
    per project funded), built with `buildPiece` and rebuilt only when they change; statues after `statuesReady`;
    `pieceFrame`, `isDrawnPiece`) and `zoo-people.js` (`createZooPeople`: the walking sample, as many as are in the
    zoo up to the tier's `visitorCap`, along the paths (each keeps to their right of the middle, steps round
    anyone in the way and slows behind them with no room), sitting on benches and looking into the pens in two rows;
    each has a mood from `emotionFor` that holds four in-game hours, and its icon pops up for a few seconds when it
    changes (at most 12% of the visitors at once) and for the visitors under the mouse (`update`'s `pointer`); `popMoods()`; staff on shift walking the keeper's grid to their last task and working there, guards
    patrolling; the welfare inspector on a visit walking from enclosure to enclosure; visitors fleeing an animal on
    the loose; holiday outfits (`setHoliday`); litter on the paths; `settle()`; staff drawn by `chooseDrawn` up to the
    tier's `staffBudget`, nearest the focus, the inspector first: `staffCount`).
  - People and buildings (milestone 7 and 7b mockup; M8 places them in the game): `crowd.js` (`createCrowd`: visitors and
    staff as one instanced figure plus one instanced mesh per item kind, colours, shape and pose per instance, limbs
    posed in the vertex shader; `createPeopleGeometries(detail)`, `createCrowdMaterials`, `ITEMS`, `PERSON_POSES`
    idle, walk, sit, cheer, work), `people-looks.js` (`visitorLook(seed, { holiday, age })`, `staffLook(role, seed)`
    for the four roles and the inspector), `emotions.js` (`EMOTIONS`, `createEmotionIcons`: instanced bubbles over
    heads; `paintEmotionAtlas`, browser only), `facilities.js` (`FACILITIES`, `addFacility`, the decorations, `SEASONAL`
    Halloween and Christmas decorations, litter), `landmarks.js` (`LANDMARKS`, statues in stone, marble, bronze, gold
    or hedge, `addTrophy`, `addTrophyShelf`, the conservation wall with `PROJECT_PINS`; `buildPiece(kind, id, ctx)`
    builds any piece as one group at the tier's `ctx.detail`, without the faces on the ground; `PIECE_BUDGETS`: each
    kind's triangle budget on High and Low, statues included, checked by `tests/peopleMockup.test.js`;
    `createPieceMaterials`), `shapes.js` (`box`, `cyl`, `sph`, `cone`, `torus`, `capsule`, `lathe`, `ico`, `octa`
    whose round segments scale with the tier; `withShapeDetail(detail, fn)`, `around(n)`), `statues.js` (`buildStatue`:
    the animal builder's Low-detail model, posed, frozen into a static mesh and thinned with three's meshoptimizer
    to `statueTriangles(low, detail)`; geometry cached per species and budget; await `statuesReady` once before
    building pieces) and `wall-paint.js` (the wall's painted map and plaques; browser only).
  - `props.js` (equipment, plants, gate, storehouse, lamps), `people.js` (`buildKeeper` at `KEEPER_HEIGHT` 1.8 m, `animateKeeper` with
    `walk`/`idle`/`sit`, `buildCart`), `atmosphere.js` (`createAtmosphere`: `TIMES`, `WEATHERS`, sky, sun, fog,
    stars, rain and snow on the GPU; `set({ hour })` and `lookAtHour` blend the four looks so the light follows the
    clock; `lightDirection(hour)` moves the sun along one arc and dims the light at the sun–moon `HANDOVER`), `sign.js` (the gate's name board; browser only).
- `src/scene/backdrop.js`: sky dome, warm sun + hemisphere light, seeded meadow with trees and rocks.
- Audio (PRD §16, milestone 11; all synthesized, no files): `src/engine/audio.js` (`createAudio()`: lazy until the
  first gesture, `attach`, `setVolumes`, `music('day' | 'night' | null)` with a crossfade, `ui(name)`, `fanfare()`,
  `setListener` (the keeper, facing the camera's way), `call(species, { x, y, z, seed })` (positional, fading out by
  `HEAR_DISTANCE`, at most `MAX_CALLS`), `play(species)` (the Zoopedia's "hear its call"), `background(hidden)`;
  iOS's `interrupted` context resumes on the next gesture or on coming back; a no-op without Web Audio),
  `src/data/music.js` (`DAY`, `NIGHT` in the tracker format, `compileSong`, `FANFARE`, `UI_SOUNDS`) and
  `src/data/calls.js` (`VOICES`, one per body plan; `TUNING` per v1 species; `callOf(id, { seed })`, `callTiming`,
  `nextCallAt`, `callIn`: when an animal calls, from a hash of its seed). The game plays calls only from animals drawn
  in full (`view.audibleAnimals()`), within 70 m of the keeper.
- `src/engine/renderer.js`: one WebGLRenderer for the page's life (a second one on the same context makes every
  later `dispose()` a no-op): quality tiers change the shadows and pixel ratio in place (antialias stays the first
  tier's: it belongs to the context), clamped dt, context loss (three restores itself; the environment light is
  rebuilt), background pause, `step(frames)` for driving it by hand, `isLost(renderer)` (portraits, thumbnails and
  photos skip while the context is lost). `onRebuild(fn)` fires after a context restore, with the same renderer.
  Shadows use `PCFShadowMap`. `src/engine/post.js`: the post-processing on review (`createPost`, `POST`: a light
  bloom and a soft vignette), on the world mockup only until it's approved. `src/engine/platform.js`: runtime platform questions
  (`isPhone`: on a phone the walking visitors are halved, `visitorCapFor` in quality.js);
  `sharePicture({ dataUrl, filename })` (the native share sheet in the apps through the `Filesystem` and `Share`
  plugins, the browser's when it can share files, else a download), `shareText` (an exported zoo in the apps, which
  can't download: the share sheet's Save to Files) and `downloadDataUrl`. `src/engine/mirror.js`: the apps' save
  mirror (`createMirror(storage, files)`: `restore()` at start-up puts every `pawprint.` key back when iOS has cleared
  localStorage (no slot index), `sync()` writes what changed and removes what's gone, never while the index is
  missing; `nativeFiles(fs)`: the `Filesystem` plugin under Library/saves, written beside and renamed over). `main.js`
  restores before anything reads the saves and syncs every 20 s, on going to the background and on `pagehide`.
- `mobile/` (the iPad app, Capacitor 9, Swift packages; iPad only): `capacitor.config.json` (app id `org.marvec.pawprintpark`),
  `package.json` (the native plugins `app`, `filesystem`, `share`; the web bundle never imports them), `icons.sh` (the
  icon and launch image from `public/icon.svg`), `ios/` (committed; Info.plist: status bar hidden, every orientation,
  no encryption, photo-library add), `www/` (built by `scripts/build-app.js`, git-ignored), `README.md` (Xcode,
  signing, TestFlight).

## Debug helpers

- `__step(frames)`: advance the render loop by hand (game and mockup).
- `__pawprint.mockup()`: open the body-plan mockup (game, dev only; `src/debug.js` is stripped from production and
  `tests/devOnly.test.js` checks it).
- `__pawprint.world(seed, name)`: a new zoo's world state. `__pawprint.map(seed)`: a map summary (water, trees,
  rocks, path tiles). `__pawprint.slots()`: the slots and storage use on this origin. `__pawprint.saveNew(seed)`:
  save a fresh zoo into a new slot.
- Game (after start): `__pawprint.newZoo(seed, name)` (a new zoo in a new slot, no dialog), `.time(when)` (`'night'`,
  `'dusk'`, `'19:30'` or an hour, today), `.build(size, biome)` (build mode with a ghost; adds the stars and coins it
  needs), `.place()`, `.land()` (buying land), `.view('overview' | 'keeper' | 'left' | 'right')`, `.walk(x, z, { by })`,
  `.stars(n)`, `.coins(n)`, `.save()`, `.snapshot()` (the save text), `.loaded()` (the state right after loading), `.loseContext()` (loses and restores WebGL),
  `.memory({ all })` (GPU memory and draw calls; `all` draws a frame with culling off and hidden things shown first,
  so everything in the scene is uploaded and only a leak moves the count), `.state()`, `.game` (the controller).
- Animals and care: `__pawprint.animals()`, `.addAnimal(species, { enclosure, sex, years, name })`, `.stats(id, { food })`,
  `.ill(id, illness, severity)`, `.care(enclosure, { cleanliness, piles, fence, … })`, `.store(food, medicine)`,
  `.chore(start)` (the chores in reach; `true` starts the best), `.alerts()`, `.travel(enclosure | { animal })`,
  `.enter(enclosure)` (the keeper inside its gate at once), `.panel(id, tab)`, `.enclosurePanel(id)`,
  `.breed(female, days)`, `.hours(n)` (runs the simulation n in-game hours), `.tutorial(on)` (the tutorial keeps
  animals alive), `.die(id, cause)`.
- Joining: `__pawprint.join(a, b)` (joins b into a; the result or the reason), `.split(id)`, `.parts(id)` (the
  enclosure's part ids, head first), `.joinMode(a, b)` (build mode's Join with a selected and b picked, as the player
  sees it).
- Economy and progression: `__pawprint.xp(n, { level })` (XP, or straight to a level), `.levelUp(level)` (its card),
  `.reputation(n)`, `.economy()` (appeal, visitors, fee step, reputation and its target, value, loan, this month),
  `.steps()` (the tutorial's steps), `.skipTutorial()`, `.market()`, `.buy(i, enclosure)`, `.open(screen, arg)`
  (`market` i, `part` `sell:id`, `stats` tab, `prices` fee step or tab `stands`/`rides`, `goals` tab, `stars`, `shop`
  section, `areas` an area id), `.goals(awards)`
  (fill the goals; `true` runs the year's awards), `.tip(id)`.
- The wrap-up (milestone 12): `__pawprint.midGame({ seed, name, days })` (a mid-game zoo in a new slot, about
  economy.md §7's 10-hour zoo: level 16, two plots bought, nine enclosures of seven biomes with their animals, five
  staff, stands, toilets, benches, bins, a playground and the clock tower, then `days` in-game days run by the real
  core; saved, so a reload loads it).
- Drawing a big zoo (milestone 10): `__pawprint.fillZoo({ animals, staff })` (every plot, XL and L enclosures of
  every v1 biome, 1,100 animals and 110 staff by default; the clock stops), `.drawn()` (full models by mesh, stand-ins,
  the overview, staff drawn of those on shift), `.perf()` (this frame's triangles and draw calls, the main and shadow
  passes and the shadow pass's share, per part of the scene).
- Zoopedia, photo mode, audio and settings (milestone 11): `__pawprint.zoopedia(species, { tab, biome, query })` (opens
  it, or a species' page; returns the totals), `.marks(species, { bronze, silver, gold })`, `.photo({ shoot, focus,
  dist, tilt, turn, time })` (photo mode on an animal; `shoot` takes the photo and returns what it was of),
  `.settings(patch)`, `.lang('cs')`, `.moods()` (pops every visitor's mood up now, for screenshots), `.call(species)`, `.music('day' | 'night' | null)`, `.ui(name)`, `.fanfare()`,
  `.audio()`, `.storage(fraction)` (a filler slot up to that share of the quota, for the near-full warning; `0`
  removes it).
- Events (milestone 9): `__pawprint.weather(id)` (today's weather until midnight: `sun`, `rain`, `snow`, `heat`;
  without an id, today's weather and temperature), `.escape(id)` (an animal out through its fence now),
  `.catch(id, { by, ring })` (`keeper`: the keeper beside it holding the action button, the ring `ring` full; `guard`
  or `vet`: caught at once), `.tranquillise(id)` (the vet called out), `.inspector({ now, grades })` (the inspector
  arrives now and grades after the usual hours; `now` grades at once with the report card; `grades` only says what
  they'd give), `.holiday(id)` (`halloween`, `christmas`, null for none; undefined: the device's date). Heatstroke and
  frostbite: `.ill(id, 'heatstroke')`; incidents: `.incident(id, kind)`.
- Staff and visitors: `__pawprint.hire(role, { night, zone, area, pick })` (this week's candidate, unlocking the role),
  `.staff()`, `.workload()`, `.payday(missed)` (`true`: nobody is paid; twice and they quit), `.crowd({ inPark,
  litter, toilets, dayVisitors })` (the mood and emotions), `.incident(animal, kind)`, `.piece(id)` (build mode with a
  facility, decoration or landmark; `.place()` puts it down), `.award(id, grade)` (a trophy for the shelf),
  `.fund(id)` (a pin and plaque on the wall), `.open('staff', tab)`, `.open('zones', staffId)`, `.area(name,
  enclosures, { staff, color })` (a work area), `.areas()` (each with its people), `.open('areas', id)` (the sheet over
  the overview), `.price(which, step, kind)` (`'entrance'`, `'stands'` or `'tickets'`; `kind` `'all'` for every one).
- `__pawprint.worldMockup(query)`: open the world mockup with URL parameters. `__pawprint.uiMockup(query)`: the same
  for the UI mockup.
- `__people.{ state, rig, focusOn(section), focusLandmark(id), focusFacility(id), setTime(t), setWeather(w),
  setQuality(q), setHoliday(h), perf(frames), built() }` (people mockup). `perf()` reports draw calls and triangles
  per part (terrain, trees and paths, gate, lamps, facilities, decorations, seasonal, landmarks, wall and trophies,
  litter, the plaza's people, the crowd, its icons, sky), the shadow pass, the visitors, the crowd's layers, triangles per
  visitor and GPU memory.
- `__ui.{ state, screens, variants(id), show(screen, variant), setDevice(d), setLong(on), setCvd(c), setTouch(on),
  anchors(), overflow(), backdrop() }` (UI mockup). `overflow()` lists elements that stick out of the stage, which
  is a quick check for long text. `anchors()` shows where the world-anchored bits landed. `backdrop()` gives the
  world view's draw calls and triangles.
- `__world.{ state, rig, zoo, focusOn(stop), focusBiome(id), focusSize(s), focusWear(w), focusUpgrade(n), rotate(±1),
  setTime(t), setWeather(w), setQuality(q), perf(frames), built() }` (world mockup). `perf()` reports draw calls and
  triangles per part (terrain, trees, rocks, paths, enclosures, gate and storehouse, lamps, animals, keeper and
  cart, sky and weather), the shadow pass and GPU memory.
- `__mockup.{ state, focusOn(i), focusSpecies(id), setQuality(name), rebuild(), animals() }`: drive the mockup.
- `__mockup.perf(frames = 20)` (body-plan mockup): what a frame costs, from `renderer.info`. It reports:
  - draw calls and triangles per part (animals, trees, rocks, ground, sky, strips), measured by hiding each part;
  - the main pass and the shadow pass;
  - per species: triangles, meshes, bones;
  - GPU memory and shader programs;
  - milliseconds for posing, matrices, rendering, rendering without the shadow pass, and rendering without animals.

  Timings wait for the GPU (`gl.finish`), so run it in a real browser; headless Chrome renders in software.

## Ports

- Dev server: **:5427**
- Production preview: **:4427**
- Extra dev server for agents/tools: **:5428**; headless Chrome: **:9438**

Each port is its own localStorage origin. Port 3000 is taken by another project. Never kill a process you didn't
start.

## Architecture rules

- **Pure core.** `src/core/` and `src/data/` never touch the DOM, `window`, canvas or WebGL. Everything there runs
  under `bun test` with no mocks.
- **Seeded, deterministic logic.** Use `createRng(seed)` / `hashString` from `src/core/rng.js`; never
  `Math.random()` in logic. Keep RNG draw order stable; new features derive randomness from a hash, not from an
  existing generator's RNG. Store seeds and decisions, never generated content.
- **Scene builder separate from renderer.** `buildScene(worldData)` returns plain `THREE.Object3D` trees and is
  tested without WebGL; renderer, composer and canvas live in `src/engine/`.
- **One bundle, every platform.** Never branch on build flags for platform behaviour; ask at runtime via
  `src/engine/platform.js`. The web bundle has no npm dependency on Capacitor.
- **Quality tiers from day one** (pixel ratio cap, shadows, post-processing). Dispose GPU resources on scene changes;
  handle WebGL context loss; pause rendering in the background.
- **Art direction must suit code-built geometry**: stylized / low-poly / toy-like animals and guests, not realistic
  rigged models (handbook §5.2). Approve visuals on a mockup page before building systems.
- Economy numbers live in one file with simulation tests on top.
- Every interaction works by keyboard **and** mouse/touch.

## Branching (git-flow)

- `main`: released code. **Pushing `main` deploys production**, so it must always be shippable.
- `develop`: integration branch, the GitHub default.
- `feature/*` from `develop` → `develop`; `release/*` from `develop` → `main` + `develop`; `hotfix/*` from `main` →
  `main` + `develop`. Tag releases on `main`.

## House rules

- Commit only when asked; push only when asked.
- Never stash or switch branches in a shared working tree (parallel sessions share it).
- Don't read `.env`.
- Commit messages describe the change for players and developers in full sentences.
- Update this file in the same commit as the feature it describes (commands, key files, state keys, debug helpers,
  analytics events).
- Big features go spec → plan → implementation with tests → fresh-context review (handbook §15).
