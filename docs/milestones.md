# Pawprint Park v1: milestones

The v1 release scope ([PRD.md](PRD.md) §20) is built in 12 milestones. Each one is run with `/goal` using the prompt
below, and each ends by stopping so it can be reviewed before the next one starts.

| # | Milestone | Kind |
|---|---|---|
| 1 | Foundations: checklist, pure-core time, map and saves | code |
| 2 | **Mockup: the world** (terrain, enclosures, props, keeper, weather) | review stop |
| 3 | **Mockup: HUD and UI** | review stop |
| 4 | Playable world: keeper, camera, input, build mode, autosave | code |
| 5 | Animals and care (PRD §5, §6) | code |
| 5b | Joining enclosures (PRD §5), the rest of milestone 5 | code |
| 6 | Economy, progression, shop, tutorial (PRD §11, §12, §15.1) | code |
| 7 | **Mockup: people and buildings** (visitors, staff, facilities, landmarks, holidays) | review stop |
| 7b | **Mockup follow-up: lean landmarks, footprints, lamps** (the M7 review notes and problems) | review stop |
| 8 | Staff and visitors (PRD §9, §10, §11.9) | code |
| 8b | Work areas, a price per stand type, attraction tickets (the rest of milestone 8) | code |
| 9 | Events, seasons, weather, holidays (PRD §13) | code |
| 10 | Drawing a big zoo (PRD §17.1) | code |
| 11 | Zoopedia, photo mode, audio, settings, Czech (PRD §14, §16, §18, §19) | code + audio preview page |
| 12 | v1 wrap-up: audit, fresh-context review, tuning | code |

## Review gates

- Milestones 2, 3, 7 and 7b build mockups only and stop.
- Iterate on them in normal chat until they look right. Then mark the milestone `approved` in
  `docs/v1-checklist.md` and write any review notes there.
- The milestones that build those visuals (4 after 2 and 3; 8 after 7 and 7b) check for the `approved` mark first. If it
  is missing, they stop.
- Milestone 11 ends with an audio preview page to listen to.
- If a milestone is too big for one goal (5, 6 and 8 are the largest), work through it in parts (core and tests
  first, then scene and UI) within the same milestone. It is done only when every part is in.

## Rules for every milestone

- Work in a git worktree on `feature/v1-mNN-<name>`, branched from `develop`. Never switch branches or stash in
  the main checkout.
- When a milestone is done:
  - commit it, with full-sentence messages and the `Co-Authored-By` trailer;
  - fast-forward `develop` locally.
- Never push; never touch `main`.
- CLAUDE.md wins on any conflict.
- **Pure core.**
  - Game logic lives in `src/core/` and `src/data/`.
  - It is deterministic (`createRng`/`hashString`, stable draw order).
  - It is tested under `bun test` with no DOM.
  - The scene builder stays separate from the renderer.
  - Saves store seeds and decisions.
- **No asset files.** Animals use the existing builder in `src/scene/animals/` (`buildAnimal` with `cache: true`
  and the quality tier's `detail`); don't rebuild it.
- **Mockups first.** New visuals are built only after their mockup is marked `approved` in
  `docs/v1-checklist.md`; otherwise stop and say what is missing.
- **Strings table from day one.** All UI text goes through it (English now, Czech in milestone 11).
- Every interaction works by keyboard, mouse and touch.
- Every feature gets:
  - tests;
  - a dev-only helper in `src/debug.js`;
  - its CLAUDE.md entry, in the same commit.
- Economy numbers live in one data file.
- **Build the whole milestone.** Implement everything its prompt and the PRD sections it names ask for, in full.
  Don't simplify a requirement, leave part of it "for later" or plan a follow-up milestone for it: the "b" milestones
  (5b, 8b) only cleaned up what earlier milestones left out, and there won't be more. Before stopping, check each
  item in the prompt and each requirement in the named PRD sections against what was built. If something truly
  can't be built as specified, log it under "Problems" with the reason and a proposed change; that is the only way a
  requirement may stay open.
- **Open questions** (PRD §21): pick a sensible default, log it under "Decisions to review" in the checklist, and
  continue. A decision chooses *how* something is built, never whether it is built.
- If something can't work as specified, log the problem and a proposed change under "Problems" in the checklist
  rather than deviating silently.
- **Ports:** dev server 5428, headless Chrome 9438; never 5427 or 3000. Stop every process you started.
- Never read `.env`.
- **Out of scope:**
  - Capacitor apps, the service worker, analytics, the domain and the feedback form;
  - the "Later" list in PRD §20.
- Finish each milestone by stopping. Do not start the next milestone.

---

## Prompts

### Milestone 1: Foundations

```
Milestone 1 of 12 for Pawprint Park v1: foundations.

Read CLAUDE.md, docs/milestones.md, docs/web-game-handbook.md, docs/PRD.md, docs/economy.md and
docs/species.md. Follow "Rules for every milestone" in docs/milestones.md.

Write docs/v1-checklist.md:
- one line per testable v1 requirement (PRD §1–§6 and §9–§19, as scoped by §20);
- each line has a milestone number (from docs/milestones.md), a checkbox and a proof column (test name,
  screenshot path or debug helper);
- mockup milestones 2, 3 and 7 each get a status line reading "awaiting review";
- empty "Decisions to review" and "Problems" sections.

Then implement in src/core/ and src/data/ (pure, tested):
- the clock and calendar: 2 real minutes per day, 7-day months, 12-month years, pause/1×/2×/3×, day and night;
- the world state with serialize/deserialize;
- the seeded map: terrain heights, hills, a river or lake, trees and rocks, a flat start area;
- the grid with plots that are locked or unlocked;
- automatic path-network logic: connecting a placed footprint to the network on its entrance side;
- the starting layout from PRD §3;
- the slot store: unlimited slots, metadata, storage-usage estimate, export/import as JSON;
- the strings-table module.

Done when:
- docs/v1-checklist.md exists;
- `bun test` passes (show the output), with determinism tests for map generation and save round-trips;
- the work is committed and develop is fast-forwarded;
- the checklist lines for milestone 1 are ticked with proof;
- you have stopped.
```

### Milestone 2: World mockup (review stop)

```
Milestone 2 of 12 for Pawprint Park v1: the world mockup.

Follow "Rules for every milestone" in docs/milestones.md.

Build src/mockups/world/ in the style of PRD §17: warm summer-afternoon palette, soft toy-like low-poly, faceted
props. It covers:
- terrain from the milestone-1 map generator, with hills, river or lake, trees and rocks;
- grid and plot borders, locked versus unlocked land;
- automatic paths;
- the entrance gate with a name sign, and a small storehouse;
- enclosures for all 8 v1 biomes in sizes S, M, L and XL, with fences in new, worn and broken states;
- the Reptile & Amphibian House as an indoor building, and the Aviary;
- habitat upgrade levels 0–3 shown side by side;
- feeders, water points, shelter, heater, cooler, pool, climbing frame, enrichment toy, feeding chute;
- poop piles and a dirty-enclosure look;
- the keeper figure and the golf cart;
- the 3/4 camera, rotation in 90° steps, and the zoomed-out overview;
- day, dusk and night lighting;
- sun, rain, snow and heat-wave looks;
- a few existing animals placed in the enclosures for scale.

Use URL params and keys like the body-plan mockup has (time of day, weather, biome, size, wear, upgrade level,
quality, ui=0). Add a `__world` debug helper. Register the page in server.js and CLAUDE.md. Measure triangles and
draw calls per quality tier.

Done when:
- screenshots under docs/mockups/world/ show the overview, every biome, fence wear, upgrade levels, the
  equipment, the keeper and cart, and day/night/weather, each at High and Low;
- `bun test` passes;
- the work is committed and develop is fast-forwarded;
- you have stopped and listed what to review, plus any open art questions.

Do not build any game systems on this page.
```

### Milestone 3: HUD and UI mockup (review stop)

```
Milestone 3 of 12 for Pawprint Park v1: the HUD and UI mockup.

Follow "Rules for every milestone" in docs/milestones.md.

Build src/mockups/ui/ with DOM over a static world backdrop. Use fake data from a fixture, and route all text
through the strings table. It covers:
- The HUD (PRD §15.2): coins, stars, level and XP bar, date and time, speed controls, reputation, and buttons for
  alerts, shop, stats, Zoopedia and menu.
- The alert feed.
- Colour-blind-safe warning icons (shape and colour).
- The animal details panel (§6.3).
- The chore progress ring.
- The on-screen joystick and action button.
- Quick-travel.
- Build mode: the ghost preview in valid and invalid states, rotate, move, sell.
- The shop with every section in §11.5, the "Get stars" dialog, and the market listing.
- The statistics page with charts.
- Staff hiring and work zones.
- Tutorial goal cards and one-off tips.
- Naming dialogs.
- The level-up moment.
- Overview badges (species icon, count, warnings) and the badge animal list.
- The Zoopedia list and a species page with bronze/silver/gold marks.
- The photo mode UI.
- The settings screen.
- The slot picker with storage usage.
- The pause menu.

Show each screen at phone portrait, phone landscape, tablet and desktop widths. Add a long-text switch that
simulates Czech string lengths. Each screen must be reachable by URL param and keyboard. Add a `__ui` debug
helper, and register the page in server.js and CLAUDE.md.

Done when:
- screenshots under docs/mockups/ui/ cover every screen at a phone width and at desktop;
- `bun test` passes;
- the work is committed and develop is fast-forwarded;
- you have stopped and listed what to review.

Do not build any game systems.
```

### Milestone 4: Playable world

```
Milestone 4 of 12 for Pawprint Park v1: the playable world.

Follow "Rules for every milestone" in docs/milestones.md. Milestones 2 and 3 must be marked approved in
docs/v1-checklist.md; if not, stop. Apply the review notes recorded there.

Turn the game page into a playable world:
- a new-game flow with naming the zoo, saved to a slot from a seed;
- buildScene from world state, with the approved world visuals;
- the keeper moving by WASD/arrows, the on-screen joystick, and tap/click-to-walk;
- the 3/4 follow camera with zoom to the overview and 90° rotation;
- the clock running only while the game is open, with speed controls, day and night, and night fast-forward;
- build mode from the overview (PRD §4): shop item, ghost preview, place/rotate/move/sell, automatic paths;
- placing enclosures by biome and size;
- buying plots (stub costs from the economy data file; real economy in milestone 6);
- autosave every in-game day and on going to the background;
- the slot picker;
- the HUD shell from the approved mockup;
- dispose and context-loss handling that keeps working while scenes change;
- debug helpers to jump to states (`__pawprint.newZoo(seed)`, `.time(...)`, `.build(...)`).

Done when:
- `bun test` passes (show the output), including a smoke test of the main loop with random input;
- `bun run build` succeeds;
- screenshots at 5428 show walking, the overview, build mode with the ghost, and night;
- a save reloads identically;
- the milestone-4 checklist lines are ticked;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 5: Animals and care

```
Milestone 5 of 12 for Pawprint Park v1: animals and care.

Follow "Rules for every milestone" in docs/milestones.md.

Implement PRD §5 and §6 in the core first, then wire them to the scene:
- §5: feeders and water points, extra equipment, habitat upgrades, fence wear and breaking, poop piles,
  cleanliness and water quality;
- §6:
  - species needs and soft scoring from docs/species.md;
  - stats;
  - feeding and water with storehouse stock;
  - illness and the vet call-out;
  - breeding and the life cycle (babies use the existing builder's age);
  - death;
  - personality and interaction (pet, brush, treat);
  - the four animations idle/walk/eat/sleep, driven by the simulation, with nocturnal species active at night.

Keeper chores (PRD §4) use the action button and the progress ring. The details panel and the alert feed come
from the approved UI mockup; alerts warn before things become critical, and tapping one quick-travels there.

Done when:
- core tests cover every need, stat, illness and breeding rule deterministically;
- `bun test` passes and `bun run build` succeeds;
- screenshots show a hungry animal with its alert, a chore in progress, poop and a dirty enclosure, a sick animal,
  a baby, and the details panel;
- the milestone-5 checklist lines are ticked;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 5b: Joining enclosures (follow-up)

The one milestone-5 checklist line left open: joining adjacent enclosures (PRD §5). Run it before milestone 6.

```
Milestone 5b of 12 for Pawprint Park v1: joining enclosures, the last part of milestone 5.

Follow "Rules for every milestone" in docs/milestones.md; work on feature/v1-m05b-joining.

Implement PRD §5 "Joining": two enclosures of the same biome that share a side can be joined into one, and split
again. This is how enclosures grow past XL. Read the milestone-5 decisions and Problems in docs/v1-checklist.md and
the animal model in CLAUDE.md first.

Core first (src/core/, deterministic, tested under bun test):
- the save stores only the decision (which placements are joined), never derived shapes; old saves load unchanged;
- each placement keeps its own footprint, so paths and build rules stay as they are; check whether two
  footprints can actually share a side under `canPlace`, and if they can't, make it possible without breaking the
  path rules;
- joining needs the same biome and a shared side (decide how long a shared side must be); houses and the aviary
  are a sensible default to leave out;
- a joined enclosure is one enclosure for everything else: its animals, equipment (slots add up), cleanliness,
  poop, water, fence condition, feeder and habitat level are shared, and every need uses its combined area (so
  space, overcrowding, alerts, chores and the panel all see one enclosure); pick and log how differing habitat
  levels, care values and names merge;
- splitting puts things back: decide where animals, equipment and poop go, and refuse a split that would leave a
  part without what every enclosure needs (a feeder and a water point) or animals without a place;
- moving or selling a joined part: refuse it with a reason, or split first; keep "every placement keeps its path";
- the keeper walks across the joined enclosure: the shared fence tiles open up.

Then the scene and UI:
- the fence between the joined parts comes down (PRD §5) and the ground reads as one enclosure; animals wander the
  whole of it. The M2 review approved joining as how enclosures grow, so this is a change to the approved fences,
  not a new look: add a joined pair to the world mockup (`focus=joined`) as its proof and log it for review;
- in build mode, picking an enclosure offers "Join" (then pick the neighbour, which shows as valid or not, like the
  ghost) and, for a joined one, "Split"; by keyboard, mouse and touch; text through the strings table;
- the enclosure panel shows the joined enclosure as one (its parts and combined area).

Done when:
- core tests cover joining, splitting, refusals, shared care and needs on the combined area, and saves;
- `bun test` passes and `bun run build` succeeds;
- screenshots in docs/game/m05/ (`bun scripts/game-shots.js --set=m05`, add the shots) show two enclosures before
  and after joining, the build bar offering Join and Split, and animals in the joined enclosure;
- the checklist line "Adjacent enclosures of the same biome can be joined into one (and split again)" is ticked and
  its entry under Problems is resolved; new choices are under "Decisions to review";
- CLAUDE.md, src/debug.js (e.g. `__pawprint.join(a, b)`, `.split(id)`) and the tests are updated in the same commit;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 6: Economy, progression and tutorial

```
Milestone 6 of 12 for Pawprint Park v1: economy, progression and tutorial.

Follow "Rules for every milestone" in docs/milestones.md.

Implement, with every number in one economy data file matching docs/economy.md:
- PRD §11:
  - coins and stars, prices, the entrance fee, reputation, loans and bankruptcy;
  - the shop sections that exist so far;
  - the free "Get stars" dialog;
  - selling animals and transferring them to partner zoos;
  - the market refreshing weekly;
  - the statistics page;
  - conservation projects in the core;
- PRD §12: XP and levels with unlocks for species, equipment and buildings; goals; achievements; zoo awards;
- PRD §15.1: the neglected-sheep tutorial as guided goals, skippable, paying 1,000 Z either way, plus one-off
  tips when a feature unlocks.

Point `bun run sim` at the real core instead of the simplified model, keeping its flags.

Done when:
- `bun test` passes, including economy tests;
- `bun run sim --v1` runs on the real core (show the output and compare it with the economy.md §7 targets; log
  any gaps in the checklist);
- screenshots show each tutorial step, the shop, the statistics page and a level-up;
- the milestone-6 checklist lines are ticked;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 7: People and buildings mockup (review stop)

```
Milestone 7 of 12 for Pawprint Park v1: the people and buildings mockup.

Follow "Rules for every milestone" in docs/milestones.md.

Build src/mockups/people/ in the approved style. It covers:
- code-built, toy-like visitors: varied ages, body shapes and colours from a seed;
- visitor emotion icons (PRD §10.1);
- holiday outfits for Halloween and Christmas;
- staff for each role (caretaker, janitor, guard, vet) with readable uniforms;
- the welfare inspector;
- walk, idle and sit animations;
- facilities from §11.5: toilets, benches, bins, coffee, hotdog and drink stands, a restaurant, kids'
  attractions and a playground, a souvenir shop, staff quarters, a show arena, the storehouse;
- decorations: plants, rocks, fountains, statues;
- 15–20 landmarks (§11.9);
- the conservation wall;
- trophies for the four zoo awards (PRD §12.4) in bronze, silver and gold, and the trophy shelf by the gate that
  shows them;
- Halloween and Christmas decorations;
- litter.

Include a crowd view at each tier's visitor cap, with triangles and draw calls measured. Add a `__people` debug
helper, and register the page in server.js and CLAUDE.md.

Done when:
- screenshots under docs/mockups/people/ cover everything above at High and Low;
- `bun test` passes;
- the work is committed and develop is fast-forwarded;
- you have stopped and listed what to review.

Do not build any game systems.
```

### Milestone 7b: People and buildings mockup follow-up (review stop)

The milestone-7 review notes and its two Problems, fixed on the mockup before milestone 8 builds anything from it.
Run it before milestone 8.

```
Milestone 7b of 12 for Pawprint Park v1: the people and buildings mockup follow-up.

Follow "Rules for every milestone" in docs/milestones.md; work on feature/v1-m07b-people-fixes. Read the M7
"Decisions to review", the M7 review notes and Problems in docs/v1-checklist.md and docs/mockups/people/README.md
first. Change the mockup only; build no game systems.

Landmarks are showpieces seen from the game's camera, so they don't need many triangles:
- give every landmark a triangle budget, statues included: at most 8,000 on High and 4,000 on Low, each with a
  `bun test` that checks it (the M7 landmarks came to 326k triangles with their shadows on High);
- statues: build them from the animal builder at Low detail and freeze the posed model into a plain, static mesh
  (no skeleton, no skinning, culled like any mesh), cached per species and finish so repeated statues share it;
- the rest of each landmark: fewer segments on spheres, tori, cylinders and lathes, merged parts, no hidden faces;
  the shapes must still read the same from the game's camera;
- apply the same pass to facilities, decorations, holiday decorations and trophies, with a budget test for each
  kind (pick and log the numbers);
- the palm house's front wing is glass with white frames, not a solid white block.

Footprints and lamps:
- move facility and landmark footprints (`FACILITY_SIZES`, `LANDMARK_SIZES`) into `FOOTPRINTS` in
  src/data/world.js, so the path rules and the lamps know them; the mockup's pieces become placements;
- the path lamps keep clear of every placement and show again on the mockup page (`focus=` views at night).

Done when:
- `__people.perf()` in the crowd view and per landmark (`landmark=<id>`) is rerun at each tier, and
  docs/mockups/people/README.md shows the numbers before and after;
- the screenshots under docs/mockups/people/ are retaken at High and Low (`bun scripts/people-mockup-shots.js`);
- the M7 Problems "Statues are heavy" and "Lamps don't know facilities yet" are resolved in the checklist; new
  choices are under "Decisions to review" (M7b), and the M7b row in "Mockup reviews" says "awaiting review";
- `bun test` passes and `bun run build` succeeds;
- CLAUDE.md and the tests are updated in the same commit;
- the work is committed and develop is fast-forwarded;
- you have stopped and listed what to review.
```

### Milestone 8: Staff and visitors

```
Milestone 8 of 12 for Pawprint Park v1: staff and visitors.

Follow "Rules for every milestone" in docs/milestones.md. Milestones 7 and 7b must be marked approved in
docs/v1-checklist.md; if not, stop. Apply the review notes recorded there, and the proposals under "Decisions to
review" (M7, M7b) that the review accepted.

Implement:
- PRD §9: hiring with a weekly-refreshing list, work quality, speed, wage, work zones, capacity in work points,
  workload hints, night shifts only with staff quarters, and missed wages leading to unpaid staff and then
  quitting. Staff do chores through the same core actions as the keeper.
- PRD §10: the whole-crowd model (count, spending, needs, happiness), a capped walking sample per tier, emotion
  icons, needs met by facilities, and incidents with guard coverage.
- The facilities, decorations, landmarks (with the capped happiness bonus) and conservation wall from §11.9,
  using the approved visuals.
- The trophy shelf by the gate showing every zoo award won (PRD §12.4, from `progress.awards`), with the approved
  trophy visuals; past 12 trophies it shows the 12 newest.
- The conservation wall with one pin and one plaque per project funded at least once.
- The carousel and the landmarks' prices and unlock levels already in `economy.js` (M7).

Done when:
- core tests cover workload, wages, the crowd model and incident odds;
- `bun test` passes and `bun run build` succeeds;
- `bun run sim --v1` is rerun (show any changes against the targets), and the M6 Problem "Pacing gaps on the real
  core" is resolved: with stands and staff in, either the gaps close or the proposed tuning (goal XP, the visitor
  constant, the happy-zoo star) is applied in economy.js and economy.md;
- screenshots show a busy zoo with staff working, visitor emotions, facilities, a landmark and the trophy shelf;
- the milestone-8 checklist lines are ticked;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 8b: Work areas, stand prices and attraction tickets

The parts of PRD §9 and §11.2 that milestone 8 left out (its "Decisions to review", approved 2026-11-28), and the
attraction tickets the M8 review found missing.

```
Milestone 8b of 12 for Pawprint Park v1: work areas, a price per stand type, attraction tickets.

Follow "Rules for every milestone" in docs/milestones.md. Build all of it ("Build the whole
milestone" in the rules): no part is left for a later milestone. The milestone 8 decisions must be marked approved in
docs/v1-checklist.md; if not, stop.

Implement:
- Work areas (PRD §9, the approved M3 mockup's zones screen in src/mockups/ui/screens.js): named, coloured areas of
  enclosures that several people share. Create, rename, recolour and delete an area; pick its enclosures; assign a
  person to an area, to chosen enclosures (the M8 picker stays) or to the whole zoo. The area being edited is
  outlined in the world, as in the mockup. An enclosure that is sold or joined leaves its areas; a person whose area
  is deleted goes back to the whole zoo. Guards cover an area like any zone. Store only the decisions (the areas and
  each person's area id); older saves load unchanged.
- A price per stand type (PRD §11.2): one 5-step slider per stand type built in the zoo (drinks, coffee, ice cream,
  hotdog, souvenirs, the restaurant), replacing M8's single stands slider, in the same Prices dialog with each one's
  prediction. A save with the single slider gives every type its step.
- Attraction tickets (PRD §11.2): the playground, the carousel and the show arena sell tickets at a fair price
  with their own 5-step slider; the price changes how many ride and the fun they give, and the income goes to the
  books under its own category (statistics and the month's ledger). Put the numbers in economy.js and economy.md.

Done when:
- core tests cover areas (sharing, editing, selling or joining an enclosure, deleting an area, guard coverage,
  saves), the per-type stand prices (sales and happiness per type, the old save) and ticket income;
- `bun test` passes and `bun run build` succeeds;
- `bun run sim --v1` is rerun and its changes shown; pacing gaps are logged, not tuned (milestone 12 step 3);
- screenshots in docs/game/m08b/ (`bun scripts/game-shots.js --set=m08b`) show the areas sheet with an area
  outlined, the team with people in areas, the Prices dialog with the stand types and tickets, and the statistics
  with ticket income;
- the checklist lines for work areas, the stand prices and attraction tickets are ticked, the M8 decisions they
  replace are marked "Done in M8b", and new choices are under "Decisions to review" (M8b);
- CLAUDE.md, src/debug.js and the tests are updated in the same commit;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 9: Events and seasons

```
Milestone 9 of 12 for Pawprint Park v1: events and seasons.

Follow "Rules for every milestone" in docs/milestones.md. Build all of it ("Build the whole
milestone" in the rules): no part is left for a later milestone.

Implement PRD §13:
- incidents wired to notifications and to the cause shown in the details panel;
- escapes from broken fences: visitors panic, reputation drops, catch by holding the action button, and dangerous
  species need a guard or the vet with a tranquilliser (this resolves the M5 Problem "Escapes through broken
  fences");
- the yearly welfare inspector with grades, rewards and fines;
- seasons driving temperature;
- weather (sun, rain, snow, heat wave) affecting visitor numbers and animal comfort, with heatstroke and
  frostbite, mitigated by shelters, heaters and coolers;
- real-world holidays from the device date: at least Halloween and Christmas, with limited shop decorations that
  stay for good and themed visitor outfits.

Every event can be triggered by a debug helper.

Done when:
- core tests cover the event odds and outcomes deterministically;
- `bun test` passes and `bun run build` succeeds;
- screenshots show an escape and its catch, an inspection result, snow, a heat wave, and the Halloween and
  Christmas zoo;
- the milestone-9 checklist lines are ticked;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 10: Drawing a big zoo

```
Milestone 10 of 12 for Pawprint Park v1: drawing a big zoo.

Follow "Rules for every milestone" in docs/milestones.md. Build all of it ("Build the whole
milestone" in the rules): no part is left for a later milestone.

Implement PRD §17.1:
- choosing what to draw is a pure, tested function of world state, camera and budget, with the priority order
  from §17.1 and tier budgets of about 40, 80 and 150;
- staff follow the same rule with a smaller budget;
- detail by distance with hysteresis, with the tier capping the best mesh resolution;
- shadows always use the low mesh with a small shadow map;
- instanced stand-ins per species with an idle bob;
- overview badges with no animal models;
- fades instead of popping;
- sounds only from drawn animals (hook only; audio comes in milestone 11);
- the two M2 Problems: trees and rocks split into instanced chunks by plot group so the camera culls them, and every
  skinned animal checked against the camera's frustum by the draw selection (the builder turns three's culling
  off).

Add a debug helper that fills a zoo to economy.md §7's late-game size (1,000+ animals, 100+ staff).

Done when:
- `bun test` passes, with tests for selection, priority and hysteresis;
- a perf report from that full zoo at each tier (triangles, draw calls, shadow-pass share) is written to the
  checklist proof;
- screenshots show near, mid and overview distances;
- the milestone-10 checklist lines are ticked, and the M2 Problems "Trees are never culled" and "Skinned animals
  skip frustum culling" are resolved;
- the work is committed and develop is fast-forwarded;
- you have stopped.
```

### Milestone 11: Zoopedia, photo mode, audio, settings, languages

```
Milestone 11 of 12 for Pawprint Park v1: Zoopedia, photo mode, audio, settings and languages.

Follow "Rules for every milestone" in docs/milestones.md. Build all of it ("Build the whole
milestone" in the rules): no part is left for a later milestone.

Implement:
- PRD §14:
  - the Zoopedia for all 233 species: owned species show facts, range, diet, lifespan, status and their sound;
    others show the silhouette and where they unlock;
  - bronze, silver and gold marks;
  - photo mode with a free camera and no HUD, photos saved to the Zoopedia, download on the web and the share
    hook through platform.js.
- PRD §16:
  - synthesized positional animal calls with one voice per body plan, tuned per species and heard relative to
    the keeper;
  - day and night ambient music;
  - UI sounds and a level-up fanfare;
  - the AudioContext gesture and resume handling from the handbook.
  Build src/mockups/audio/ where each species call and the music can be played for review.
- PRD §19:
  - settings for quality (auto-picked, changeable), music and sound volume and mute, language, and controls help;
  - a complete Czech translation of the strings table, with a test that every key exists in both languages;
  - an accessibility pass (keyboard, mouse and touch on every screen; colour-blind-safe icons).
- PRD §18: finish slot export, import and the near-full storage warning.

Mark any species facts written from memory in the "Decisions to review" section.

Done when:
- `bun test` passes and `bun run build` succeeds;
- screenshots show the Zoopedia (owned and not owned), photo mode, and settings in English and Czech;
- the audio page exists;
- the milestone-11 checklist lines are ticked;
- the work is committed and develop is fast-forwarded;
- you have stopped and listed what to review, including listening on the audio page.
```

### Milestone 12: v1 wrap-up

```
Milestone 12 of 12 for Pawprint Park v1: the wrap-up.

Follow "Rules for every milestone" in docs/milestones.md. Build all of it ("Build the whole
milestone" in the rules): no part is left for a later milestone.

1. Audit docs/v1-checklist.md against docs/PRD.md line by line. Implement anything missing and fix anything
   unproven.
2. Run a fresh-context review of the whole v1 diff since 65649fc with subagents, covering:
   - correctness;
   - the pure-core and determinism rules;
   - saves round-tripping across every system;
   - dispose and context loss;
   - input parity across keyboard, mouse and touch.
   Fix everything the review confirms.
3. Rerun `bun run sim --v1` and log the gaps against the docs/economy.md §7 targets. Fix only what breaks the game
   (a stall, a zoo that can't avoid going broke); pacing is tuned after v1 with real testers. Update economy.md to
   match.
4. Play the first hour through debug helpers: tutorial, first expansion, first staff hire, first event. Fix what
   breaks.
5. Bring CLAUDE.md, PRD.md ("not built yet" notes) and the handbook lessons up to date.

Done when:
- every v1 line in the checklist is ticked with proof;
- `bun test` passes and `bun run build` succeeds (show both);
- screenshots at 5428 show a fresh zoo with the tutorial sheep and a mid-game zoo loaded via a debug helper;
- the sim output is shown;
- the review findings and their fixes are listed;
- the work is committed, develop is fast-forwarded, and nothing was pushed;
- you have stopped with a summary and the "Decisions to review" list.
```
