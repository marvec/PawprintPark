# Pawprint Park v1: whole-codebase review and fix plan

Reviewed on 2026-12-09 at `2027e36` (`develop`, clean tree). `bun test` passed 702 tests and `bun run build`
succeeded before the review; nothing in the repo was changed by it.

This file is the input for the "review fixes" goal at the end. It lists what the review found, the decisions it
needs, and the fixes in the order they should be made.

## How the review was done

Nine reviewers worked in parallel, one area each, against [PRD.md](PRD.md), [v1-checklist.md](v1-checklist.md)
(so deliberate decisions weren't reported as bugs) and CLAUDE.md:

| Id | Area | Method |
|---|---|---|
| A | Animals, care, enclosures (PRD §5, §6) | reading, repro scripts, fuzzing 12 seeds × 2 years |
| E | Economy, market, progression (§11, §12, §15.1) | reading, repro scripts, ledger fuzzing 3–4 years |
| S | Staff, visitors, events (§9, §10, §13) | reading, repro scripts, fuzzing 13 years |
| W | Time, map, paths, keeper, session, saves (§2–§4, §14, §18) | reading, 300-seed sweep, hostile saves, quota faults |
| G | The game controller and input (`src/game/`) | reading all of `game.js`, session repros |
| U | DOM UI, strings, accessibility (`src/ui/`, strings) | ~260 screens rendered in both languages, key diff |
| R | Scene and rendering (`view.js`, `src/scene/`, engine) | headless scene builds, three.js source |
| P | Audio, platform, build, deploy, tests, docs | build, mock AudioContext trace, checklist proofs |
| X | Hands-on play in headless Chrome | console capture, screenshots, leak loop |

Each finding below keeps its reviewer id (A1, E3, …). The status says how sure it is:

- **reproduced**: a script on the real modules showed it (the scripts are in `/tmp/pp-review-*/` and can be rerun
  while that directory lasts; each fix's test replaces them);
- **twice**: two reviewers found it independently;
- **checked**: I confirmed it against the code or with my own script after the reviewer reported it;
- **seen in the browser**: the hands-on tester observed it in headless Chrome on a real GPU (screenshots and logs
  in `/tmp/pp-review-play/`);
- **traced**: followed through the code but not run (browser-only behaviour); confirm in the browser before fixing.

What held up: no crash, NaN or out-of-range value in about 30 in-game years of fuzzing across four reviewers; the
books balance; hour, day, month and year work runs exactly once whatever the frame covers; saves round-trip
byte-identical and play on identically; no `Math.random`, `Date` or DOM in `src/core` or `src/data`; every string
key exists in both languages; every `onBeforeCompile` patch target exists in three 0.186.1; the build has no dev
helpers except `__step`. In the browser: no uncaught exception in normal play (first launch, the whole tutorial by
real chores, eight in-game weeks of events, about 105 screens in six device and language configurations), four
byte-identical reloads, no leak in the heap, the DOM or three's own counts, and every tier's draw budgets
respected in the late-game zoo.

## Decisions

**All thirteen were approved as written on 2026-12-10**, and so was building the two new visuals (the bridge of D1,
the foundations of D10) in the game in the same milestone as their mockup. The goal follows them and logs each
under "Decisions (M13)" in the checklist as approved; only what it has to decide on its own goes under "Decisions
to review (M13)". The look of the bridge and the foundations is still reviewed on the world mockup afterwards.

| # | Question | Decision |
|---|---|---|
| D1 | **Land across the river** (W2). Rivers have no bridges, so plots on the far bank are sold but can never be built on (14.6 of 100 plots on average on river maps, up to 34). | **Bridges.** A door with no land route may route over water; the path there is drawn as a plank bridge and the keeper, staff and visitors walk it. Land-only routes are tried first, so no existing route changes. The bridge goes on the world mockup page for review, as the audio did in M11. |
| D2 | **Fights** (A8). PRD §6.1 says a mismatch never blocks placing and §6.7 has deaths from fights, but buying, moving and joining refuse every "never" pair (an M6 decision), so fights can't happen. | **Follow the PRD:** allow it after a confirm dialog that says they will fight; joining stays refused. |
| D3 | **Chores at speed 0** (W9). Chores finish and pay XP while the clock stands still. | **The ring doesn't fill at speed 0**; the prompt says to resume time. Walking at speed 0 stays (M4). |
| D4 | **Missed wages** (S2). A missed month is never owed, so alternating missed paydays halves wages and fire-and-rehire makes labour free. | **Arrears:** a missed month is owed, the next payday and a firing collect it, and nobody can be hired while anyone is unpaid. |
| D5 | **Transfers** (E1). One S pen of rabbits gives ~58 stars a year and pins reputation at 100. | The summed reputation boosts are capped at **+10**; per species and in-game year the **first 2 transfers** pay in full, later ones pay nothing. Numbers go in `economy.js`. |
| D6 | **Unfinished tutorial** (A4, E5). Leaving a step undone keeps every animal immortal and the inspector away for good. | The protection covers **only the tutorial's sheep and her pen**, and the tutorial ends as skipped (with its reward) after **7 in-game days**. |
| D7 | **Habitat level of a joined enclosure** (A3, E4). The bigger side's level wins, so one upgraded S pen lifts any amount of joined ground. | **The lowest `ownUpgrade` of the parts**; an upgrade charges only the parts at or below the current level; a split gives each part its own. |
| D8 | **Hunger and water numbers** (A2, A5). Fixing them changes how much food and water animals use. | Fix both (they are bugs, not pacing), rerun `bun run sim --v1`, update economy.md §7, and retune nothing else. |
| D9 | **Climate equipment unlocks** (E14, A14). Species unlock before the heater, cooler, shelter, pool or climbing frame they need. | Each item unlocks **no later than the first species that needs it**; a test pins it. |
| D10 | **Buildings on slopes** (R6). Pieces float up to 4.5 m or are buried on sloped plots. | **Foundations** down to the lowest ground under the footprint, in the kit's existing stone; no new placement refusal. |
| D11 | **App icons** (P5). The manifest has only an SVG; iOS needs a PNG. CLAUDE.md says no asset files. | Commit **PNG icons rendered once from `icon.svg`** by a script (headless Chrome, no new dependency); the rule is about game content. |
| D12 | **Post-processing on High** (R17). Approved on the mockup on 2026-12-09. | Wire it into the game on High as R17 lists. |
| D13 | **Two tabs** (G1). An old tab overwrites newer progress when it closes. | The older tab **doesn't save**; it shows a notice with a Reload button. |

Only you can do these (not part of the goal):

- **Switch the Pages source to "GitHub Actions"** (P1). Checked on 2026-12-10: Pages is enabled and the
  `github-pages` environment allows `main`, but the source is still "Deploy from a branch" (`main`, `/`), so the
  site serves the repository's files as they are, not the build, and would overwrite what `pages.yml` deploys.
  Settings → Pages → Build and deployment → Source. The deploy workflow has never run, and `main` holds only the
  initial commit.
- **Pick the site's origin** before the first public release (P18): saves belong to the origin, so moving from
  `marvec.github.io/PawprintPark/` to a domain later leaves every save behind.
- **Decide on the privacy page** the handbook asks for before a public release (P10).

Decided on 2026-12-10: **the licence is MIT** (P10), which has no conflict with the App Store's terms whoever
contributes. Part 7 adds it.

## Fixes

Seven parts, in order. Severity: **critical** (soft-lock, data loss, script injection), **high** (players will
notice, or an exploit), **medium** (edge cases), **low**. Every fix in `src/core/` gets a test under `bun test`;
browser-only fixes name the check to run.

### Part 1: blockers (soft-locks, data loss, security, starting up)

1. **Land can't be bought through the UI** (X1, critical, seen in the browser, checked in the code). With enough
   stars the land dialog offers only Cancel and "Get stars": `src/game/game.js:1807` has
   `short: m?.short ?? 'not-buyable'`, and an affordable plot's `short` is `null`, which `??` turns into
   "not buyable". It has been so since milestone 4; the helpers and the screenshots buy land through
   `session.buyPlot`, so nothing caught it. Fix: `short: m ? m.short : 'not-buyable'`. Test: an affordable plot's
   dialog has `data-act="plot-confirm"`. A screenshot script should buy one plot by a real click.
2. **The keeper can't reach the water point in Polar S, Coast S, Wetland S and Wetland M** (A1 = W1, critical,
   twice). The pool walls off the back-right corner where the first water point stands; no standing spot is within
   reach in any rotation, and 3–9% of poop piles land in the same pocket. Animals go thirsty until a caretaker is
   hired. `src/core/enclosure.js:65-70` (`poolOf`), `:81-116` (`equipmentLayout`, `poopSpot`),
   `src/core/keeper.js:53-57`, `src/core/chores.js:121`.
   - Put the fixed water point in a corner the pool can't cut off; skip equipment grid spots inside the pool
     (R12: the cooler and the toy are laid out in the water today; Wetland XL slots 4 and 7 are just out of
     reach); `poopSpot` rejects spots with no reachable standing tile within `REACH`.
   - Check joined pool-biome enclosures too (not covered by the review).
   - Test: for every v1 biome × size × rotation, a spot flood-connected to `gateTile` offers `water` and `feed`
     through the real `choresNear`, every equipment spot is outside the pool, and pile serials 1–500 are all
     reachable.
3. **An imported save file can run script; names reach toasts raw** (G2 = U1–U4 = W3, critical, three reviewers).
   The UI is written with `innerHTML` and there is no CSP.
   - `src/ui/screens.js:177` (thumbnail `src`) and `src/ui/zoopedia.js:87-92,127-130` (photo `src`) aren't escaped,
     and `src/core/slots.js:209,213` accepts any string. Escape every `src`; `importSlot` keeps a thumbnail or photo
     only if it matches `^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$`.
   - `toast()` (`src/ui/screens.js:297`) prints its text raw; the zoo name (28 characters) and animal names (20)
     are long enough to carry markup without any import. Escape in `toast()`.
   - `t()` returns a missing key raw (`src/core/strings.js:23`), so a trait, illness, severity, outcome, origin or
     award id from a save becomes HTML. Return the key escaped, and validate enums on loading (next item).
   - Add a Content-Security-Policy meta tag to `src/index.html` (no inline script; `img-src 'self' data: blob:`),
     and check the build and the dev server still run under it.
   - Tests: `gameUi.test.js › names from players are escaped` extended to `toast`, `slotsScreen` and
     `speciesPage`; `slots.test.js` for the import; `strings.test.js` for the escaped fallback.
4. **Saves are barely validated, and a bad one kills the view** (W7 = G4, high, reproduced). `deserialize` checks
   only `seed` and `version` (`src/core/state.js:163-201`). A file with no gate, an unknown placement kind or
   species, an animal without stats, or `remembered: 5` imports as a normal slot and throws later, some on every
   frame. `open()` (`src/game/game.js:224-258`) disposes the current view before the new session exists, so a
   failed load leaves nothing drawn while the old zoo keeps simulating; `saves.load` records the slot as last
   played before it opened (`src/game/saves.js:50`).
   - `deserialize` validates: arrays are arrays, exactly one gate, known kinds, sizes and rotations, known species
     with stats, finite numbers, enum values from the data tables (unknown ones dropped), names cut to the UI's
     limits. Anything else throws the friendly "damaged" error. `icon()` and `warningIcon()` fall back instead of
     throwing on an unknown name.
   - `open()` builds the new session and view first and swaps only on success; the last-played key is set after.
   - The render loop wraps `onFrame` so one throw never stops drawing (`src/engine/renderer.js:78-82`); it logs
     and shows a notice once.
   - Tests: W7's table of 14 broken saves must all be refused; a `createSession(deserialize(…))` case per kind.
5. **A second tab overwrites newer progress** (G1, high, reproduced: day 24 back to day 14). Every tab saves on
   hide and close, unconditionally (`src/main.js:84-88`, `src/game/game.js:325-340`, `src/game/saves.js:40-44`).
   Default D13: remember the slot's `savedAt` from this tab's last load or save; if the index has a newer one,
   don't write, and show a notice with Reload. A `storage` event warns earlier. Test: two `createSaves` on one
   storage.
6. **The slot index can lose a save** (W12, medium, reproduced). An unreadable index restarts numbering at 1, so
   the next new zoo silently overwrites `pawprint.slot.1`; a failed index write for a new slot leaves its data and
   thumbnail behind, uncounted by `usage()`; a `null` index entry makes `usage()` throw on every pause-menu and
   slot-picker render. `src/core/slots.js:62-70,85-107,132-137`. Rebuild an unreadable index by probing the slot
   keys, drop the keys of a slot whose index write failed, filter malformed entries. Tests for the three cases.
   Also: deleting the zoo being played doesn't hold, because the next autosave writes it back (X3, seen in the
   browser; `src/game/game.js:1032-1033`): refuse it, or switch zoos first. And the nearly-full warning counts
   only `pawprint.*` keys, so other keys on a shared origin fill the quota unseen (X14): measure the whole
   storage.
7. **The game doesn't start when the browser blocks site data** (P3 = G5 = W6, medium, three reviewers, traced).
   `createSaves(localStorage)` at `src/game/game.js:103` reads the bare global, which throws; `src/main.js:32-39`
   already builds a safe storage for the settings but doesn't pass it on. Pass it in. The checklist's §18 line
   "A full or blocked storage never crashes the game" is ticked on the slot store's test alone; add a boot test.
8. **No message without WebGL** (P4, medium, traced). `new WebGLRenderer` throws and the page stays on the loading
   text (`src/main.js:71`, `src/engine/renderer.js:23`). Catch it and show a translated card. Check in Chrome with
   `--disable-gpu --disable-software-rasterizer`.
9. **Land across the river can be bought but never used** (W2, high, reproduced, checked: seed 7 has 6 dead plots,
   seed 6 has 12, seed 47 has 34 with 39% of its land cut off). `src/core/paths.js:161` routes only over land,
   `src/core/plots.js:36-46` sells any adjacent plot. Decision D1: bridges.
   - `route()` tries land first and only then allows water tiles (so no existing route changes); `walkGrid` lets
     the keeper walk path tiles over water; the scene draws a plank bridge there (world mockup `focus=bridge`,
     marked "to review" in the checklist).
   - While here: the ghost's check costs 130–220 ms far from a path or with no route (W8); cache a
     connected-component label per network revision, reuse the scratch arrays, stop early. And a door off the
     east or west edge wraps to the other side's path tile (W11, `src/core/paths.js:108-109`): bounds-check first.
   - Test: over 200 seeds with every plot unlocked, every buyable plot fits an S enclosure with a route; the two
     pinned map fingerprints don't change; a time or call budget on a far candidate.
10. **The keeper can be walled in** (W5, medium, reproduced). `unstick` (`src/core/session.js:141-146`) only checks
   that the keeper fits, so a pool-biome enclosure placed over them, or four decorations around them, leaves
   `walkTo` and `travelTo` failing for everything. After each world change flood-fill from the gate's door and
   move a keeper outside that component to the nearest tile inside it. Test: both scenarios end with a walk to
   the avenue.

### Part 2: care and the animal simulation

1. **Feeding overfills mixed-diet enclosures** (S1, high, reproduced, checked). The feed chore runs when one food
   is low and then gives every food that isn't low another day's worth (`src/core/chores.js:234-238`). The
   mid-game helper's own zebra-and-ostrich pen produced 49 overfeeding illnesses in 84 days. Top each food up to
   the need when anything is low; "another day's worth" only when nothing is. Tests: a mixed pen with a caretaker
   for 30 days never holds more than 1.5× the need and nobody is overfed; hay low and pellets full adds no pellets.
2. **"Today's need" isn't what animals eat** (A2, high, reproduced). A portion gives `100 / portions` but is eaten
   below 60 and clamped at 100, so the 22 species on one or two portions waste part of every meal: fed to the need
   they go critically hungry for hours a day, topped up they eat 2–2.4× it. Greedy animals drain 1.3× and aren't in
   `dailyNeed`. `src/core/care.js:26,120-135`. Keep the overflow as a reserve that hunger drains first
   (`reserve: 0` in `normalizeAnimal`), count greed in `dailyNeed`. Test: every v1 species fed to the need daily
   for 10 days never drops below the warning line; topped up hourly it eats its portions ± 10%. The shop's
   days-left figure, the `stockLow` alert and economy.md's food costs follow (D8).
3. **A water point holds 8 drinks whatever the group** (A5, medium, reproduced). Ten sheep on one point are dry all
   day; 30 flamingos with a caretaker are dry 22 hours a day. `src/core/care.js:143`,
   `src/data/animals.js:124`. Drain per drink by the species' size. Test: a minimum-size group of each species on
   one point filled once a day spends under 5% of animal-hours at 0%.
4. **Top-ups leave the food "stale" every night** (A10, low, reproduced). The feeder's age blends by portions and
   only resets when empty (`src/core/chores.js:249`), so 17–33% of meals are stale though nothing is a day old.
   Age it oldest first (batches of minute and portions). Test: a feeder topped up daily never serves a stale meal.
5. **An extra feeder does nothing useful** (A13, low; PRD §5). `feederCount` only raises the cap, and anything over
   1.5 days tempts snacking. Scale the tempting threshold by the feeders (`src/core/care.js:126`).
6. **Reptile House animals show "missing: heater" for good** (A6, medium, reproduced; PRD §6.1). Houses take no
   equipment (`src/core/shop.js:41`) but `drivers` has no house case (`src/core/needs.js:79`). A house's
   enrichment is built in, by habitat level, with no "missing" note.
7. **An animal on the loose** can be petted, brushed, treated and medicated from inside its empty pen, is treated
   by the called-out vet, and still mates (A9 = S6, low, twice): `src/core/chores.js:106,135-147`,
   `src/core/care.js:83-89,263`, `src/core/breeding.js:22`. Skip escaped animals; requeue the vet. And moving an
   enclosure while its animal is out can strand the animal inside the moved pen, where nobody can catch it (A7,
   medium, reproduced; `src/core/build.js:147`): give it a new escape spot at the new door.
8. **Smaller rules** (low, reproduced unless noted):
   - a starved animal with any mild illness is recorded as dying of "illness" (A11, `src/core/care.js:177`);
   - joining keeps only the head's equipment condition (A12, `src/core/joining.js:79-80`): take the lower;
   - fences of empty enclosures and of the Reptile House wear, break and alert though nothing can get out (A14,
     `src/core/care.js:223`); equipment vandalised in an empty pen is never mended or flagged (S9,
     `src/core/visitors.js:366-374`);
   - `bad-snack` is never caused (visitor feeding gives `stomach-bug`, `src/core/visitors.js:335`), so 11 of the
     12 illnesses are reachable; `nectar` is sold but no v1 species eats it; old age never lowers health because
     healing cancels it (`src/core/care.js:168`, PRD §6.2);
   - species unlock before the equipment they want (E14, A14; decision D9).
   - Tests: every `ILLNESSES` id has a cause; every food sold in v1 is eaten by a v1 species; each species at its
     unlock level can be kept in comfort through an ordinary year with the kit unlocked by then.

### Part 3: economy rules, exploits, staff, visitors and events

1. **Transfer farm** (E1, high, reproduced). Default D5. `src/core/market.js:180,222-231`,
   `src/core/economy.js:175-178`. Test: 60 tier-1 transfers in a year leave the reputation target within +10 of
   the no-transfer target and the stars under the cap.
2. **Goals re-arm, and funding pays stars** (E2, high, reproduced; PRD §11.9 "coins can never buy stars"). `own`,
   `animals` and `species` goals read the current zoo, so buy → reward → sell → repeat chains 2.2 goals on
   average; in a finished zoo the only candidate is `fund`, which pays 5 stars per project.
   `src/core/goals.js:161-181,199-201`. `own` asks for never-owned species, `animals` and `species` for more than
   a stored best, `fund` pays XP only.
3. **A finished zoo has fewer than three goals** (E3, medium, reproduced; PRD §12.2 "always 3"; the checklist
   ticks it). Every kind has a ceiling (`src/core/goals.js:155-189,202`). Add open-ended kinds (a landmark, more
   projects this year, a gold award, more births of a species, a Zoopedia page at gold). Also: the species goal
   can ask for more species than the level has unlocked, and the breed goal doesn't check for an adult pair
   (E11). Test: a maxed state still gets three goals of three kinds; no target is out of reach.
4. **Join to spread a habitat level** (A3 = E4, high, twice). Default D7. `src/core/joining.js:95`,
   `src/core/shop.js:62-68`. Also `zooValue` reads `upgrade`, which joined parts don't have, so joining lowers
   the loan limit (E12, `src/core/economy.js:218-228`). Test: upgrade-then-join costs what join-then-upgrade does.
5. **The tutorial as a shield** (A4 = E5, high, twice). Default D6. `src/core/care.js:161,174,272`,
   `src/core/escapes.js:117`, `src/core/zoo.js:37`. The inspector is also "here" during the tutorial and can grade
   a zoo whose tutorial ended mid-visit, with a fine and no arrival notice (S7, `src/core/inspection.js:38-45,113-124`):
   decide once at arrival.
6. **Wages** (S2, high, reproduced). Default D4. `src/core/staff.js:104-131,350-372`. And toggling someone's shift
   at 18:00 and 6:00 doubles their work for one wage and lets several people share a bed (S3, medium,
   `src/core/staff.js:151-168`): a change takes effect at the next shift start after a rest.
7. **Chores at speed 0** (W9). Default D3. `src/core/session.js:204`.
8. **Fights** (A8). Default D2. `src/core/market.js:151,248`, with a confirm dialog in `src/ui/economy.js` and its
   strings.
9. **Prices** (E6, medium, reproduced). Several slider steps round to the same price (drinks at 1, 2, 2, 3, 3;
   a new zoo's fee at 2, 2, 3, 4, 5), so one step is strictly worse. `src/core/visitors.js:78-83`,
   `src/core/economy.js:92-93`. Make the five prices strictly increasing after rounding. Test over every stand,
   ride and reputation 0–100.
10. **Smaller rules** (low, reproduced):
    - awards and inspection stars go to a zoo with no animals (E7, `src/core/goals.js:332-351`,
      `src/core/economy.js:161-164`);
    - the profit goal counts exchanged stars, refunds and animal sales (E8, `src/core/goals.js:142-145`);
    - loan interest is one snapshot at the month's end, so repay-and-reborrow pays none (E9,
      `src/core/economy.js:405-407`): accrue daily;
    - a zoo in debt is refused land "for coins" though land costs stars (E10, `src/core/build.js:66-70`);
    - the market's `crowded` fit is documented but never returned (E12, `src/core/market.js:120-136`);
    - guards spend coverage on empty enclosures while the workload counts occupied ones (S4,
      `src/core/staff.js:190-207`);
    - heat waves are 10% of September days against the table's 5% (S8, `src/core/weather.js:19-24`).
11. **No alerts for the visitors' mess** (S5, medium; PRD §9; the checklist ticks it on the hunger alert alone).
    Dirty toilets, litter and full bins raise nothing (`src/core/alerts.js:21-125`). Add the three alerts, pointing
    at the nearest toilet or bin, with strings in both languages. And the staff alerts (unpaid, workload) look
    tappable but do nothing (G16; PRD §15.2): open the staff sheet.
12. **Docs** (E13): economy.md says an A inspection gives 5 stars and 50–100 XP (the code and §6.1 say 10 stars
    and 300/150/50), omits the carousel's unlock and the seasonal prices; extend
    `economy.test.js › the numbers match economy.md` to them.

### Part 4: the game controller and input

All in `src/game/game.js` unless noted. G-items were traced or reproduced on the session; confirm each in the
browser first (`__pawprint` helpers), and pull logic into pure functions where a unit test can pin it.

1. **Full-screen sheets that don't pause on a phone** (G3; PRD §2): staff, Zoopedia and species pages are missing
   from `FULL_ON_PHONE` (`:76-77`). A pure `pausesOn(screen, layout)` with a test.
2. **Quick-travel**: arriving opens the animal panel over the pause menu, shop or build mode, un-pausing the game
   and dropping a queued death notice or level-up card (G6, `:1483,:2512-2514`); it stays "travelling" forever
   when the world changes on the way or when the keeper is already there (G12 = W4, reproduced,
   `src/core/session.js:117-127,194-201,242-262`). Resolve `travel` whenever the route is empty, clear it in
   `changed()`, don't follow routes while paused, open the panel only from the HUD in play mode.
3. **Keys on a Czech keyboard** (G7): speed keys match `e.key`, so the key labelled 1 sends `+` and zooms, and 2,
   3 and 0 do nothing (`:2140,:2156`). Match by `e.code`. A pure key-to-command map with a test.
4. **Clicks swallowed by redraws** (G8, traced): the UI is rebuilt every in-game hour (0.4 s during a night skip),
   and a press whose button is replaced before release gives no click (`:1906`). Defer the redraw while a pointer
   is down in the UI. Check: 30 clicks on a dock button during a night skip.
5. **Dialogs and notices**:
   - the slot picker can't be closed by mouse or touch when the zoo has never saved (G9, `:1896`);
   - self-opened notices take the focus, so Space (the chore key) dismisses them unread and a held W types into
     the newborn's name (G10, `:361-367`);
   - an animal dying with its panel, sell or move dialog open leaves an empty screen with dead hotkeys (G13,
     `:1461-1464`);
   - tapping the world with a side panel open closes it in state but not on screen (G14, `:2361,:2399`);
   - the Prices dialog's Set drops the progress events of all but its last call (G15, `:894-899`);
   - picks carry over into the next zoo (G21, `:224-258`);
   - name fields are focused without selecting the suggestion, so typing gives "bn pSage" (X9, seen in the
     browser; `:367`; the area's field at `:753` does select);
   - a tip can pop up over build mode, where Enter then dismisses the tip instead of joining; while a tip is up
     the keys are dead but the wheel still zooms, and tips arrive back to back (X10): hold tips until play mode
     on the HUD, one at a time;
   - the sell dialog throws in `render` if nothing is selected (X13, `:1802-1804`; only reached by a script);
   - B doesn't close the shop, though K, G, N, T, Z and I toggle their screens (X15).
6. **Modes and buttons**: "Skip night" at speed 0 shows as running and does nothing (G11 = W10,
   `src/core/time.js:118-132`); right and middle clicks act as left, including placing a building (G17,
   `:2285-2293`); B, N and T work in every build mode and leave a stale ghost or overlay (G18, `:2129-2143`);
   `seed=0` or a non-numeric seed previews one zoo and creates another (G19, `src/main.js:91`).
7. **Cost per frame** (G20): `bestChore` runs every frame and three more times per redraw; each toast redraws the
   whole UI at once, so an hour with N events rebuilds it N times in a frame. One redraw per frame behind a dirty
   flag.
8. **Worth a browser check, fix if real**: a stale pointer after alt-tab mid-drag makes every later drag a pinch
   (add `lostpointercapture` and clear on blur); a held key stuck after Cmd on macOS; the joystick across an
   hourly redraw on a phone; the tap threshold adds path length, not displacement; G and T repeat in photo mode.
9. **Shipping details**: `__step` is in the production bundle (P12, `src/main.js:94`): move it to `debug.js`;
   closing a tab saves twice, each with a render and a thumbnail (P21).

### Part 5: rendering and performance

1. **Visitors' and staff's limbs don't animate in the game** (R3, high, numerically reproduced, checked in the
   code). The walk phase is `seed * 0.53` with a 32-bit seed, added to the time in a float32
   (`src/scene/world/zoo-people.js:101,138,508`, `src/scene/world/crowd.js:340`); at 2e9 a float's step is 256.
   The mockup used small seeds, so it animated. Wrap the phase inside `crowd.add()`. Test: every walker's phase is
   under 1e3. Check: `__pawprint.crowd({ inPark: 80 })`.
2. **The per-animal fade never reaches the GPU** (R4, high, checked against three's source). `setAnimalFade`
   relies on `uniformsNeedUpdate`, which three honours only for a ShaderMaterial
   (`three/src/renderers/WebGLRenderer.js:2795`); the animal material is a MeshStandardMaterial, so every animal
   is drawn with the first one's fade. `src/scene/animals/material.js:130-187`. Carry the fade per object in the
   seed bone; the stand-in uses the inverse dither so a crossfade covers every pixel.
3. **Animals drawn at the medium or high mesh cast no shadow** (R5, high, checked against three's source). The
   shadow proxy sits on its own layer, but the shadow pass tests layers against the view camera
   (`three/src/renderers/webgl/WebGLShadowMap.js:522`), which never sees it; the body has `castShadow = false`.
   `src/scene/animals/index.js:494-501`, `src/scene/world/atmosphere.js:251`. `docs/game/m10/perf.json` shows it:
   14 models, 14 draws. Keep the proxy on layer 0 with a material that writes no colour or depth. Test: every
   model has a casting mesh the default camera's layers see; `bun scripts/big-zoo.js` shows twice the draws.
4. **Any birth, death, purchase or placement rebuilds the whole world** (R1, high, reproduced). `session.rev`
   rises on all of them (`src/core/session.js:135,220,335,346`) and the view rebuilds everything
   (`src/game/view.js:175-206,522`): drawn animals jump back to their builder spots and fade in again, 58 of 80
   visitors teleport, and the frame takes 0.3 s in a small zoo and 5.7 s in the late-game one. Animal changes
   only sync the animals; a placement rebuilds its own enclosure; paths, lamps and scatter only when the network
   changed; walkers stay where their tiles are still path. Test in `gameView.test.js`: after selling an animal
   elsewhere, drawn animals keep their place and fade, visitors move under 1 m, untouched enclosures keep their
   group.
5. **Every in-game hour most enclosures are rebuilt in one frame** (R2, high, reproduced). `lookKey`
   (`src/game/view.js:71-77`) includes the poop serials, cleanliness, water and water quality; hour-boundary
   frames cost 21–168 ms of JS mid-game and up to 4.8 s late-game, every 5 s at 1×. The M10 report missed it
   because `fillZoo` stops the clock. Poop as an instanced mesh, trough and pool water as their own mesh, dirt as
   a colour update; and a queue that rebuilds one or two enclosures a frame, nearest first. Test: a cap on
   rebuilds per frame; `big-zoo.js` reports the worst frame with the clock running.
6. **Buildings float or are buried on slopes** (R6, high, measured). Default D10.
   `src/scene/world/zoo-pieces.js:34-38`, `src/scene/world/index.js:75`, `src/scene/world/enclosures.js:574-579`.
   On seed 7 a restaurant has over 0.3 m of air under an edge at 44% of the sites the rules allow, 4.5 m at tile
   (156, 36). Related: pools sink into sloped ground (R14, `enclosures.js:107`), and the keeper and staff stand
   16–18 cm under the Reptile House's floor and walk through its tanks (R16).
7. **Glitches** (medium, reproduced):
   - the sky and fog pop at 05:12 and 19:48 on rainy, snowy and hot days, and the weather switches in one frame
     at midnight (R7, `src/scene/world/atmosphere.js:277-294`): blend both;
   - activities run on game minutes and walking on real seconds, so animals change pose 14–31 times a minute and
     most meals never reach the feeder (none at 3×); poses switch with no blend (R8,
     `src/core/behaviour.js:26-37`, `src/game/view.js:436-491`): hold an activity until arrival plus a minimum,
     cross-fade poses;
   - perched birds and tank reptiles freeze in a walk or bind pose 43–48% of the day (R9, `view.js:476-501`);
   - **every pool is drawn as a green disc**, whatever the water quality (R10 = X2, twice, seen in the browser:
     penguins and sea lions stand around an olive lawn; the mockup's pool is blue). `view.js:56` always passes
     `dirty: true` and `src/scene/world/enclosures.js:109` adds the murky film whenever it is set. Tint by
     `care.waterQuality`;
   - aviary perches land up to 6.8 m outside the net from six birds up, and Reptile House residents share one
     tank spot and z-fight (R11, `src/scene/world/enclosures.js:130-138,631-639`);
   - animals walk straight through pools (R14); rain and snow jump while zooming and ignore the pixel ratio (R15).
8. **Hitches**: first-time mesh builds happen inside the frame (53–419 ms per high template; opening a late-game
   zoo takes 6.8 s of JS) (R13): one template per frame, prebuild while loading. The template cache keeps high
   meshes after a switch to Low, portraits build a material that is never disposed, the staff crowd is recreated
   whenever its on-screen set changes (R16).
9. **GPU buffers leak on every quality change** (X4, medium, measured on a real GPU: 1,689 → 10,450 live buffers
   over 35 rounds, 100–240 per low↔high pair, while three's own counts stay flat). `disposeWrapper`
   (`src/scene/world/kit.js:48-64`) strips the borrowed attributes, and the shared geometry disposed afterwards
   (`src/scene/world/zoo-people.js:635`, the stand-ins' cache) was never drawn itself, so three frees nothing for
   it. When the shared geometry goes too, dispose the last wrapper with its attributes attached. `renderer.info`
   can't see this: add a `createBuffer`/`deleteBuffer` count to `__pawprint.memory()` and to the save-reload
   check in `scripts/game-shots.js`. Also after a context loss: the emotion icons didn't come back
   (`iconCount()` 0, to confirm), and 115 "object does not belong to this context" warnings come from disposing
   old-context resources.
10. **Post-processing on High** (R17, decision D12): the render callback (`src/main.js:74-76`), a multisampled
   target (`src/engine/post.js:44` loses antialiasing today), a cap on the composer's pixel ratio, thumbnails and
   photos through the same path (`game.js:309,1299`), the bloom threshold against emotion bubbles, snow and the
   light show, context loss, the checklist's §17 line and `big-zoo.js`.

### Part 6: text, plurals, layout, accessibility and audio

1. **Wrong information** (high, reproduced):
   - Statistics → Visitors prints "add 0.6000000000000001 happiness" (U5, `src/ui/economy.js:193`);
   - the happy-zoo star text says "each day"; the rule is every second happy day (U6, `strings.js:591`,
     `strings-cs.js:584`): take the numbers from `ECONOMY`;
   - the Visitors tab never names prices as a reason for unhappiness (U10; PRD §11.8), shows yesterday's
     happiness as now (U11), and numbers its chart days 1–27 whatever the day (U12);
   - the workload percentage differs between the alert and the statistics (U20); the Food tab lacks the stock per
     food (U23; PRD §11.8).
2. **Plurals** (medium, reproduced): `zero` forms never show (U7, `src/core/strings.js:25`); counts without plural
   forms: "lasts 1 days", "needs 1 more tiles", "+1 stars", Czech "3 políček", "4 zvířat", "3 druhů" (U8); the
   HUD's goal row formats the count before choosing the form (U9, `src/ui/hud.js:95`); "1–1 cubs expected" for
   the ten single-birth species, and "cubs" for sheep and penguins (U14). `strings.test.js` samples 0, 1, 3 and 5.
3. **Text** (low): "Breed a Arctic fox" (U17); lower-cased "komodo dragon", "bengal tiger" (U18); "Pellets runs
   out"; Czech "z Zoo", "Matka Neznámý"; a decimal point in Czech megabytes; "ENTER" beside "Esc"; "0 days ago"
   (U24). Joined parts use up enclosure numbers and names shift after a sale (U21). The badge popover reads
   "0 × null" when its enclosure empties while open (U22). Bars for zero values draw below the axis (U19). The
   welfare bar shows Okay and Unhappy end caps at zero (X11). "Healthy. No illness so far." sits above a history
   row (X12). Unnamed animals read "Domestic goat the domestic goat died" (X12). The alert list isn't grouped: 37
   "hungry" rows of 60 after eight weeks (X15). The visitors chart always dips at "Today", a partial day (X15).
4. **Layout** (medium, traced; check on a notched phone or with the device toolbar): the safe-area insets are
   applied twice, on the stage (`src/index.html:18-20`) and again inside `ui.css` (twelve places), and the phone's
   goals list sits at a fixed 104 px (`ui.css:2995`) (U13). Keep one.
5. **Accessibility** (medium, traced): toggle switches show no keyboard focus (U15, `ui.css:868-871`); reasons for
   disabled buttons exist only as hover titles, invisible on touch (U16); DOM animations ignore reduced motion
   and there is no `prefers-reduced-motion` rule (U26); `aria-modal` sits on non-modal side panels and is missing
   on dialogs (U25).
6. **Layouts seen broken in the browser** (X5–X8, X15, medium; screenshots in `/tmp/pp-review-play/shots/`):
   - Czech "100 %" breaks onto two lines in every stat row and long labels run into the bars
     (`ui.css:951-953`, a plain space in `ui.percent`, `strings-cs.js:87`): a non-breaking space and
     content-sized columns;
   - on a 390 px phone the top HUD row runs off the right edge with six-digit coins (English) or ordinary
     mid-game numbers (Czech), cutting off the reputation;
   - the phone's "Your team" cards collapse to one word per line once a card has an area chip and the unpaid note;
   - at 1280 px the build bar covers the camera buttons (Czech; English once Split shows), side panels cover the
     dock's Menu button, and the Statistics and Staff sheets sit over the top HUD;
   - toasts cover the goals chip and sheet headers; plot price tags and warning icons draw over the top HUD.
   Add these cases to `scripts/game-shots.js` with an overflow check like the UI mockup's `__ui.overflow()`.
   Phone-landscape and tablet weren't tested: run the same check there.
7. **Audio** (low; P13–P16, from a mock AudioContext trace): sounds queue while the context is suspended and
   burst on resume (`src/engine/audio.js:150`); music is synthesized while muted; the crossfade reads a gain
   mid-ramp (check in Firefox and Safari on `/mockups/audio/`); sleeping animals call, and calls continue at
   speed 0. On touch the first `pointerdown` isn't a user activation, so the context logs a refusal and unlocks on
   the same tap's `touchend` (X; `src/engine/audio.js:44`): listen for `pointerup` and `touchend` instead.

### Part 7: tests, CI, build, docs, and the wrap-up

1. **Tests that gate the deploy depend on machine speed** (P2, high, reproduced on a loaded machine: 700 pass,
   2 fail). `tests/animals.test.js:289-294` asserts under 100 ms; `tests/build.test.js:71` has no timeout. Drop
   the wall-clock assertion; set a suite timeout in `bunfig.toml`.
2. **CI**: run install, tests and build on `develop` and pull requests, not only on a push to `main` (P7);
   `timeout-minutes`, no cancel of a running deploy (P19).
3. **The dev-only test doesn't test the real build** (P6): it has its own `define`, so losing the line in
   `scripts/build.js` ships `debug.js` on green tests. Share one build config.
4. **Missing tests**: the audio engine is only tested as a no-op (P8; the reviewer's mock AudioContext harness in
   `/tmp/pp-review-platform/` is a starting point); nothing imports `game.js`, `saves.js`, `renderer.js` or
   `main.js` (P9): a `createGame` smoke test with a stub DOM, which also covers Part 1's boot fixes.
5. **Maps across engines** (not reviewed, cheap to settle): the generator uses `Math.sin`, `cos`, `atan2` and
   `hypot`, and the fingerprints are pinned under Bun only. Compare `__pawprint.map(seed)` for 50 seeds between
   headless Chrome and Bun; if any differ, round the trig results in the generator (and update the fingerprints).
6. **Icons** (P5, decision D11): 180, 192 and 512 px PNGs and a maskable 512, in the manifest and as the
   apple-touch-icon.
7. **Small**: the dev and preview servers listen on every interface and throw on a malformed `%` path (P17);
   `bun run sim` silently treats an unknown `--profile` as "good" and prints the unknown name.
8. **Licence** (P10, decided 2026-12-10): MIT. Add `LICENSE` with the standard text (`gh api licenses/mit --jq
   .body`) and the copyright line "Copyright (c) 2026" with the author's name as git has it, `"license": "MIT"`
   in `package.json`, and a Licence section in the README.
9. **Docs**: README still says nothing is playable (P10); the checklist's audio mockup and post-processing rows
   (P11); CLAUDE.md's "mirrored to native storage" (P20); the call interval in the checklist (P20); every
   checklist line this plan proves wrong gets its proof replaced (§9 uncovered work, §12 three goals, §18 blocked
   storage, §6.7 fights, §17.1 shadows and fades).
10. **Wrap-up**: `bun run sim --v1` for the three profiles (the food, water, transfer, goal and wage changes move
    the numbers; update economy.md §7, retune nothing); `bun scripts/big-zoo.js` with the clock running;
    `bun scripts/game-shots.js --set=m12`; a fresh-context review of the whole diff.

## Not in this plan

- The Capacitor apps, the service worker, analytics, native-storage mirroring (out of v1's milestones).
- Pacing targets (tuned after v1 with testers).
- Handbook release items with no code yet: Open Graph and similar tags, `robots.txt`, an install prompt, a player
  guide. They belong with publishing.
- Tap-target sizes, text contrast and hover-only chart values: they follow the approved M3 look; listed in the U
  reviewer's "manual check" notes if you want to revisit them.

## Appendix: the reviewers' notes

Condensed from each reviewer's report, with the measurements and line references the parts above leave out. The
scratch scripts they mention live under `/tmp` and may be gone; each fix's test replaces them.

### Animals/care reviewer (A)

```
A1 CRITICAL soft-lock (hand care): keeper can never fill the water point in Polar S, Coast S, Wetland S, Wetland M (all rotations). enclosure.js:93 (first water point back-right corner), :65-69 poolOf + keeper.js:54-57 pool tiles unwalkable, chores.js:121 REACH 1.7, enclosure.js:105-116 poopSpot. 0 standing spots offer "Fill water"; 3–7.5% of poop piles unreachable. Fix: in equipmentLayout when poolOf(p) exists put the fixed water point in a corner the pool can't cut off (front-right [w/2-1, d/2-1.75]); poopSpot rejects spots with no walkable tile within REACH. Test: every v1 biome × size × rotation: a spot reachable from gateTile offers water and feed; every pile serial 1–500 reachable.
A2 HIGH bug: feeder "today's need" ≠ what animals eat. care.js:120-135 (eat below 60, gain 100/portions clamped → overflow wasted for 1–2-portion species = 22/30 species), care.js:26 dailyNeed ignores greedy (1.3×), data/animals.js:117-119. Fed to the need once a day: meerkat critical-hunger 3 h/day, lowest 4; topped up: eats 2–2.4× need. Fix: keep overflow as a.reserve drained first (normalizeAnimal reserve: 0); count greed in dailyNeed. Test: every v1 species fed dailyNeed daily 10 days never below CARE.warn.food[0]; topped hourly eats portions ±10%.
A3 HIGH exploit (= E4): chain-joining gives level 3 to any ground for an S price (joining.js:95; shop.js:63-68). S L3 2,100 Z → 804 tiles L3 (honest 366,800). Also honest players: upgraded S joined to a bigger new pen shows level 0 until split. Fix: joined level = lowest ownUpgrade of the parts; upgradeCost charges only parts whose own level ≤ current.
A4 HIGH exploit (= E5): tutorial unfinished = whole zoo immune (care.js:161,174,272; escapes.js:117; zoo.js:37). Fix: protect only state.tutorial.sheep + her pen, or end after 7 days.
A5 medium bug/tuning: water point holds 8 drinks regardless of animal size/group (care.js:143; data/animals.js:124 troughPerDrink 12). 10 sheep: dry 24 h/day; 30 flamingos with caretaker: dry 22 h/day. Fix: drain per drink by size (troughPerDrink*size/4) or pool as drinking water. (tuning overlap)
A6 medium PRD §6.1: Reptile House animals show "missing: heater" forever (needs.js:79; shop.js:41 houses take no equipment). Fix: house enrichment built in, scaled by habitat level, no missing note.
A7 medium edge: moving an enclosure while its animal is loose strands it (build.js:147 movePlacement leaves a.escape.x/z; chores.js:165-167). Fix: new escapeSpot on move or refuse with reason.
A8 medium PRD §6.7: fights unreachable in play — buy/move/join refuse every "never" pair (market.js:151,248; joining mix) vs care.js:186-208. PRD §6.1 "never blocks placing". Decision: allow with strong warning, or record as by design.
A9 low (= S6): escaped animal petted/medicated in empty pen; escaped animals still mate (chores.js:106; breeding.js:22; care.js:263).
A10 low: caretaker top-ups leave food stale every night (chores.js:249 age blends by portions) — 17–33% of meals stale. Fix: oldest-first batches [minute, portions].
A11 low: starved animal with any mild illness recorded as died of "illness" (care.js:177).
A12 low: joining keeps only head's equipment condition (joining.js:79-80). Fix: min.
A13 low PRD §5: extra feeder does nothing useful (feederCount only in cap chores.js:87,235). Fix: scale tempting threshold care.js:126 by feederCount.
A14 low data: bad-snack illness (data/animals.js:93) never caused (visitors.js:335 gives stomach-bug) → 11 reachable illnesses; nectar sold but no v1 species eats it (animals.js:57); old-age health loss cancelled by healing (care.js:168); fences of empty enclosures and Reptile House wear/break + alert (care.js:223); enrichment wanted before it unlocks (meerkat heater L6, goat climbing frame, pig/warthog pool, reindeer/penguin cooler).
Correct: invariants fuzz (12 seeds × 2y), join fuzz (30 seeds × 400 ops), determinism incl. save/load each hour byte-identical 60 days, units, temperature, species data consistency, feeder reachable in all 128 layouts.
```

### Economy/progression reviewer (E)

```
E1 med-high exploit: transfer farm. market.js:180 transferReward, :222-231; economy.js:175-178 boostOf uncapped, :210-213; data/economy.js:50 transferRep. 1 S pen of rabbits/chickens: 58 transfers/yr = +58 stars, reputation 30→100 (boosts 41.7). Fix: cap summed boosts (+10); diminishing returns per species per year. Test: 60 tier-1 transfers → rep target within +10, stars bounded.
E2 medium exploit: goals re-arm on buy→sell; fund goal pays stars for coins. goals.js:161-162 (own uses current animals not progress.owned), :171-174 (animals/species current count), :181 fund, :199-201 finished kind re-picked. 200 seeds avg 2.2 chained goals (+13.8 stars). In finished zoo only `fund` candidate → each project +5★. PRD §11.9 "Neither gives stars". Fix: own → never-owned species; animals/species → high-water marks (progress.bestAnimals/bestSpecies); fund → XP only or no immediate re-pick.
E3 medium PRD gap: finished zoo has <3 goals (goals.js:155-189 ceilings, :202 break). PRD §12.2 "always 3". Fix: open-ended endgame kinds / scaling steps. Test: maxed state gets 3 goals of 3 kinds.
E4 medium exploit: upgrade one enclosure then join equal-size neighbours → level spreads free (joining.js:95; shop.js:62-68). L: 70,000 vs 140,000. Fix: joined level = lower of the two ownUpgrades (keep each own for split) or charge difference.
E5 med-low exploit: never finishing tutorial = permanent gentle mode for whole zoo (care.js:272,:161,:174; escapes.js:116-117; zoo.js:37-39): no deaths, escapes, inspector. Fix: gentle only for the tutorial's sheep/pen, or auto-end tutorial as skipped after ~7 in-game days.
E6 low-med bug: slider steps round to same price (visitors.js:78-83 standPrice/ticketPrice; economy.js:92-93 feeAt). drinks rep50: 1 2 2 3 3; new zoo fee 2 2 3 4 5. Fix: strictly increasing after rounding. Test over all stands/rides/rep 0-100.
E7 low: awards + inspection stars to a zoo with no animals (goals.js:332-351; economy.js:145-151,:161-164 welfareOf 50; inspection.js:60-84). Fix: skip/grade 0 with no animals.
E8 low: profit goal counts star exchange, refunds, animal sales (goals.js:142-145,:182-187). Fix: operating profit only.
E9 low exploit: loan interest is a month-end snapshot (economy.js:405-407; :234-252). Fix: accrue daily.
E10 low: zoo in debt refused land for "coins" though land costs stars (build.js:66-70 shortOf, :197-205). Fix: skip coins check when cost.coins===0 or `debt` reason.
E11 low: species goal can ask more species than unlocked (goals.js:173-174); `breed` candidate (:164) doesn't check adult pair. Fix: cap; canBreed-style check.
E12 low: market fit 'crowded' never returned (market.js:120-136); zooValue ignores joined parts' level (economy.js:218-228 reads p.upgrade, deleted on parts by joining.js:101) → loan limit drops on join. Fix: ownUpgrade ?? upgrade.
E13 low docs: economy.md:370 inspection A=5 stars (code A 10/B 5, data/economy.js:441-442); economy.md:426 inspection XP 50–100 (code 300/150/50); carousel missing from §5 unlock list (economy.md:443-444); seasonal decoration prices (data/economy.js:281-294) not in economy.md; stale comment data/economy.js:66; ledger.js:9 typedef lacks `rides`.
E14 low data: heater/cooler unlock L6 (data/economy.js:353) after species needing them (meerkat L2, warthog L2, giraffe L5, otter L5, penguin L5; farm animals vs heat wave/snow, shelter L2). Fix: heater/cooler L4-5, shelter L1, or no extreme-temp illness below L6.
Correct: ledger balances (fuzz 3-4 years), boundaries once, unlock tables, market determinism/no arbitrage, one-off payouts, no Math.random/Date in core, sim reproduces economy.md §7.
```

### Staff/visitors/events reviewer (S)

```
S1 HIGH bug: feed chore overfills mixed-diet feeders → overfeeding illness. chores.js:234-238 (`want` = min(have<n ? n : have+n, cap) - have → foods that aren't low get +1 day), staff.js:218, chores.js:80-83 feederWants. Mixed zebra+ostrich pen 56 days: overfeeding 19, feeder peaks 3x/5x need; midGame zoo copy 84 days: overfeeding 49 (all in zebra+ostrich pen). Fix: if any food low (or rotten) top each food to n only (want = max(0, n-have)); "another day's worth" only when nothing is low. Tests: mixed pen 30 days no feeder >1.5x need, no overfeeding; unit: hay low + pellets full adds no pellets.
S2 med-high exploit (needs a decision): missed wages never owed. staff.js:350-372 payday, :122-131 fire, :104-116 hire. Alternate missing paydays = half wages for ~80% capacity; miss+fire+rehire from new list = free labour. Fix: arrears per employee (m.owed), payday collects owed+due, fire pays owed; or refuse hire while anyone is unpaid.
S3 medium exploit: toggling shift twice a day doubles work (staff.js:151-161 setShift immediate, :164-168 onShift, :254). 55.6 → 100.7 pts/day vs capacity 52.5; several people share one bed. Fix: change takes effect at next 6:00/18:00 after rest, or cap m.done per day.
S4 medium bug: guardCoverage (staff.js:190-207) takes nearest N of ALL enclosures incl. empty; workload counts only occupied (:393). Fix: occupied first, then distance.
S5 medium PRD gap: no alerts for toilets, litter, full bins (alerts.js:21-125; workload alert skipped when role has no staff :115). PRD §9 "left for the keeper and shows up as alerts"; checklist line ticked with a proof that only covers hunger. Fix: 3 alerts (toilets <~50, bins ≥90%, litter penalty ≥3) pointing at nearest toilet/bin; strings EN+CS.
S6 low-med bug: escaped animal can be petted/brushed/treated/medicated from inside its empty pen (chores.js:106, :135-147 residentsOf includes escaped, needs.js:16; care.js:83-89 called vet treats it). Fix: skip a.escape in choresNear + doChore 'gone'; requeue the called vet.
S7 low bug: inspectorHere true during tutorial (inspection.js:38-45); tutorial ended mid-visit → graded (D + fine) with no arrival notice (zoo.js:37; inspection.js:113-124). Fix: decide once at arrival, record skipped year.
S8 low data: heat-wave share per month off vs table (weather.js:19-24): Sep 10.1% vs 5%, May 3.3% vs 5%. Fix: roll per day's month or fix economy.md §2.7.
S9 low bug: equipment vandalised in an empty enclosure never mended/flagged (visitors.js:366-374; staff.js:275; alerts.js:98-101). Fix: no kit vandalism without residents (use the fence) or janitors fix regardless.
Correct: determinism, hiring list, zones/areas integrity (fuzz 13 years), night beds, work points, payday once per boundary, crowd ranges, escapes rules, inspector once a year (2000 seeds × 5y), holidays boundaries.
```

### World/saves/session reviewer (W)

```
W1 critical (= A1, independently): water point unreachable in Polar S, Coast S, Wetland S, Wetland M (keeper.js:53-57; enclosure.js:65-70, :81+; chores.js:44,121). Real session walkTo every interior tile: 0 tiles offer the water chore. 5–9% piles unreachable. Wetland XL equipment slots 4 and 7 are 1.7–2.0 tiles away (second feeder/water there). Joined pool-biome enclosures not checked.
W2 HIGH bug/PRD §3: river maps (175/300 seeds; ALL of them) have plots that can be bought with stars but never built on (no bridges; route() only crosses land): avg 14.6 dead plots of 100, max 38.8% of land (seed 47, 34 dead plots); seed 7 (midGame default) 6 dead plots. map.js:107-135, paths.js:161, plots.js:36-46, build.js:197-205. Keeper can't walk there either. Fix options: (a) route() crosses water at high cost as a bridge + keeper walks path tiles over water (needs bridge visual → mockup rule); (b) generator keeps river from splitting map / guarantees a ford (changes every river map's fingerprint → old saves' maps change! must not: saves store only seed) ; (c) minimum: buyPlot refuses/flags plots with no land reachable from the gate. Test: ~200 seeds all plots unlocked → every buyable plot fits an S enclosure with a route.
W3 high sec (= G2/U1-3): import XSS; also model.js:115 animalName raw into toasts; recommends CSP meta.
W4 medium (= G12 +): travel stuck: travelTo sets travel when findRoute returns [] (session.js:242-262) — quick-travel to where the keeper already stands (tap same alert twice); changed() doesn't clear travel (:117-127); travel cleared only inside `else if (route.length)` (:194-201); followRoute giving up when blocked emits arrived (keeper.js:293). Fix: resolve travel whenever route.length===0, arrived only if within ~1 tile; travel=null in changed().
W5 medium: keeper can be walled in; unstick (session.js:141-146) checks "fits" not "can get out": pool-biome enclosure placed over keeper → snapped into W1 pocket; four 1×1 decorations around keeper. Then walkTo false, travelTo -1. Fix: flood-fill from gate door after each world change; keeper not in component → move to nearest tile that is; nearestWalkable prefers keeper's component.
W6 medium (= P3/G5): createSaves(localStorage) crash; checklist §18 "A full or blocked storage never crashes" ticked with only slot-store proof.
W7 medium (= G4 +): deserialize validates only seed and version (state.js:163-201; slots.js:199-203). placements: [] / unknown kind / unknown species / animal without stats / plots null → import OK then createSession throws; ledger.month null / remembered: 5 / vetCalls: 5 → throws in step() every frame. No prototype pollution. Fix: validate(state) in deserialize (arrays, exactly one gate, known kinds/sizes/rot 0–3, known species + stats, finite numbers) → friendly "damaged"; open() builds new before disposing old.
W8 medium perf: build ghost check costs 130–220 ms far from paths / no route (paths.js:106-148 Dijkstra w/ array heap + two fresh 230k typed arrays per call; canPlace per ghost move). near 2.7 ms, far 129 ms, across river 220 ms (desktop Bun). Fix: component label per network rev → O(1) no-path; reuse scratch arrays; A*/early stop.
W9 low exploit (decision): chores finish and pay XP at speed 0 (session.js:204 stops ring only for input.paused). M4 decision covers walking only.
W10 low (= G11): skipNight at speed 0 latches (time.js:118-122, :132; game.js:674-675).
W11 low: door off east/west map edge wraps to the opposite edge's path tile (paths.js:108-109 index before bounds check).
W12 low data: slot store: failed index write for a NEW slot leaves orphan slot+thumb keys uncounted by usage() (slots.js:62-70, :85-107, :132-137); unparsable index restarts next:1 → next new zoo silently overwrites existing pawprint.slot.1 (DATA LOSS path); null index entry makes usage() throw (called every pause/slots render). Fix: drop keys on failed index write; rebuild index by probing slot.N; filter entries.
Not covered: map bit-identical across JS engines (Math.sin/cos/atan2/hypot; fingerprints pinned under Bun only; saves moved Chrome↔iOS rely on it); browser quota vs 5 MB @2 bytes/char.
Correct: time boundaries, 300-seed map sweep (start always flat/dry, avenue 12), 389 fuzzed place/move/sell ops no path lost, save round-trip byte-identical + plays identically, migrations, settings, zoopedia caps, drawing budget over 6000 frames.
```

### Game controller reviewer (G)

```
G1 HIGH data loss [run]: second tab overwrites newer progress on hide/close. main.js:84-88, game.js:325-340, saves.js:40-44. Fix: remember slot savedAt from this tab's last load/save; if index is newer, don't overwrite (toast + offer reload); `storage` event listener. Test: two createSaves on one Map storage.
G2 HIGH security [run]: imported save can run script; toasts print names raw. screens.js:177 (thumb src), zoopedia.js:87,92,127,130 (photo src), screens.js:297 (toast raw), slots.js:204-213 (import keeps any string as thumbnail; photos only need data:image/ prefix), game.js:282 flash calls. Zoo name (28 chars) typed with markup reaches toast.loaded/toast.award raw. Fallback string keys from save ids raw (remembered[].species/.cause, illness.severity, traits, sex, origin, biome, equipment, food keys, awards). No CSP. Fix: escape in toast(); esc every src; import accepts only data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+; strings.t escapes fallback key or deserialize drops unknown ids; add CSP meta. Tests in gameUi.test.js + importSlot.
G3 medium PRD §2 [trace]: staff, zoopedia, species sheets full-screen on phone but not in FULL_ON_PHONE (game.js:76-77, :2412; staff.js:78, zoopedia.js:46,112; ui.css:3037-3042) → clock runs. Fix: add ids; pure pausesOn(screen, layout) + test.
G4 medium (high outcome) [run]: load of a save that parses but can't open leaves dead world. game.js:224-258 open disposes view first, :275-288 load, :1009-1013; renderer.js:78-82; saves.js:50 (last-played set before success). Save with unknown species passes deserialize/importSlot, createSession throws. Fix: build new session+view before disposing old; set last-played after success; importSlot/deserialize validate (drop unknown species/kinds); try/catch around onFrame in render loop.
G5 = P3 medium: createSaves(localStorage) at game.js:103 throws when site data blocked.
G6 medium [run+trace]: arriving from quick-travel opens animal panel over whatever is open (pause menu, shop, build), unpausing and dropping queued notices. game.js:1483, :2512-2514; session.js:194-201 (step paused still follows route). Fix: open panel only when screen hud + mode play; don't follow routes while paused.
G7 medium input: speed keys 0–3 use e.key (game.js:2140), zoom k==='+' (:2156): on Czech layout key "1" sends '+' → zooms; 2,3,0 dead. Fix: match by e.code Digit0-3/Numpad0-3; zoom Equal/Minus/NumpadAdd/NumpadSubtract. Pure key→command map + test.
G8 medium [trace, medium conf]: clicks swallowed when HUD innerHTML redraws between press and release (game.js:1906, :1977-1978, :1963) — every in-game hour (5 s at 1×, 1.7 s at 3×, 0.4 s in night skip). Fix: defer render while a pointer is down in #ui, or patch in place. Manual check.
G9 medium input parity [trace]: slot picker can't be closed by mouse/touch when the zoo has never saved (game.js:1896 canClose: slotId !== null; screens.js:190-191). Fix: canClose: !g.previewing.
G10 low-med [trace]: self-opened notices/tips steal focus; Space (chore key) dismisses unread; newborn naming field takes held W; WASD dead while a tip shows (game.js:361-367, :2093-2096, :1527-1560, :2484). Fix: ignore activation keys ~400 ms / until released; don't autofocus tip or keep tip a walk screen.
G11 low-med [run]: skipNight at speed 0 does nothing yet shows running (game.js:673-677, :2141; time.js:132). Fix: set speed 1 if 0.
G12 low-med [run]: quick-travel stuck when world changes en route (session.js:117-127 changed() clears route not travel; :194; view.js:708; game.js:1738-1739, :1554). Fix: travel = null or re-route.
G13 low-med [trace]: animal dies while its panel/part/move dialog is open → empty screen, hotkeys dead (game.js:1461-1464, :1528, :1809-1816, :1853-1855). Fix: show('hud') in died branch.
G14 low [trace]: tap world with side panel open sets g.screen='hud' with no render (game.js:2361, :2399). Fix: show('hud').
G15 low [run]: Prices dialog Set drops progress events of all but last setPrice call (game.js:894-899).
G16 low PRD §15.2 [trace]: unpaid/workload alerts look tappable, do nothing (game.js:1051-1054; alerts.js:111,115; care.js:41-45). Fix: open staff sheet.
G17 low [trace]: right/middle mouse = left click incl. placing a building (game.js:2285-2293, :2345-2350, :2374-2377). Fix: ignore button !== 0.
G18 low [trace]: B/N/T work in every build mode; startPlacing/startPlots skip setMode clean-up (game.js:2129-2130, :2143, :410-424, :603-610) → stale ghost/selection/land overlay.
G19 low [trace]: seed=0 or non-numeric seed previews one zoo, creates another (main.js:91; game.js:1003).
G20 low perf [run pure]: bestChore every frame (0.6–1.3 ms @300 animals) + 3 more per redraw; flash()/pop() each render() immediately (N events → N rebuilds/frame); placeAnchors for every warned animal each frame (game.js:1955-1959, :1978, :1683-1688, :1521-1524, :2003-2015). Fix: dirty flag, one draw per frame; cache bestChore.
G21 low [trace]: picks carry over to next zoo (g.equipFor, g.enclosure, g.animal, g.zoneFor, g.plot, g.zp.species not reset in open(), game.js:224-258).
Manual checks: joystick across hourly redraw on iPhone; tap threshold (path length 8px); macOS Cmd+W-key stuck keyup; alt-tab mid-drag stale pointer (add lostpointercapture + clear on blur); quality change while placing; photo mode G/T key repeat. Capacitor note: save export uses <a download> (saves.js:57-66), WKWebView ignores.
```

### UI/strings reviewer (U)

```
U1 critical sec (=G2): imported thumbnail breaks out of <img src> (screens.js:177; slots.js:209). Fix: esc src; importSlot accepts only ^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$.
U2 critical sec: same via imported Zoopedia photos (zoopedia.js:88,92,127,130; slots.js:213; game.js:1874,:1888).
U3 critical sec: toast() raw HTML (screens.js:297; flash game.js:1683). Zoo name 28 chars fits `<img src=x onerror=alert(1)>`; animal name 20 chars fits `<svg onload=alert()>`. deserialize puts no length limit on names.
U4 critical sec/robustness: missing string key returned raw (strings.js:23) → enum values from a save become HTML (traits, history[].illness/severity/outcome, awards id/grade). icon()/warningIcon() throw on unknown names (bad flags.weather → every HUD render throws). Fix: t() returns esc(key) on a miss AND deserialize validates enums vs data tables.
U5 high bug: Statistics → Visitors prints 0.6000000000000001 (ui/economy.js:193). Fix: round to 1 decimal. Test refuses /\d\.\d{3,}/.
U6 high text: happy-zoo star string says "each day" (strings.js:591, strings-cs.js:584) but ECONOMY.happyStarDays = 2; 75% hard-coded. Fix: {percent},{days} params.
U7 medium i18n: `zero` plural forms never show (strings.js:25): area.count, zone.staff, goals.done, stats.staffCount, toast.areaDeleted. Fix: use value.zero when count === 0.
U8 medium i18n: counts without plural forms: shop.food.stock ("lasts 1 days" / "vydrží 2 dní"), market.tiles ("3 políček"), alert.tooSmall + driver.space.short ("needs 1 more tiles"), toast.transferred ("+1 stars"), goal.animals/goal.species CS ("4 zvířat", "3 druhů").
U9 medium i18n: hud.js:95 turns count into a string before t() → plural form lost in goal row (CS "3 dní" vs "3 dny").
U10 medium PRD §11.8: Visitors tab never names prices as a reason (model.js:506 drops visitorMood().price; ui/economy.js:181-194).
U11 medium bug: Visitors tab happiness tile shows yesterday's value as "now" (ui/economy.js:186-188).
U12 medium bug: visitors chart numbers days 1–27 regardless of the real day (ui/economy.js:189 stats.dayN n: i+1).
U13 medium layout (by reading): safe-area insets applied twice — index.html:18-20 insets #stage; ui.css pads again at 299, 454, 602-603, 624-625, 729, 1401, 2618, 2676, 2970, 3041, 3308-3309, 3330; phone .hud-goals { top: 104px } (ui.css:2995). Fix: choose one; position .hud-goals relative to HUD.
U14 medium text: "1–1 cubs expected" for 10 species with litter [1,1] (ui/care.js:160; strings.js:209 animal.litter); "cubs" for all species.
U15 medium a11y (by reading): toggle switches have no visible keyboard focus (ui.css:868-871 opacity 0; add .toggle input:focus-visible + .switch).
U16 medium a11y touch (by reading): disabled-action reasons only as title tooltips (care.js:94,:119,:148,:227; staff.js:56,:68,:147). Fix: visible text like market's short-of.
U17 low: goal.own/goal.breed "Breed a Arctic fox". Reword.
U18 low: lower-casing species names breaks proper adjectives ("komodo dragon", "bengal tiger") (care.js:252,:263; game.js:1459,:1490).
U19 low visual: bar chart draws wedges below axis for zero values (charts.js:56-62); phone 12 months corner radius > bar width. Fix: skip v<=0, clamp radius.
U20 low: workload % differs alert vs statistics (model.js:466 rounds before economy.js:201 divides). Use w.load.
U21 low: joined parts use up enclosure numbers; names shift after a sale (build.js:208-212; placeOf ignores p.name; no enclosure rename exists though M3 decision says "until the player renames it").
U22 low: badge popover "0 × null" when enclosure empties while open (model.js:154-162; care.js:345; game.js:1723).
U23 low PRD §11.8: Food tab shows days left but not stock per food (ui/economy.js:219-227).
U24 low text: "Pellets runs out"; CS "z Zoo"→"ze", "Matka Neznámý"; "1.2 MB" toFixed decimal point in CS (screens.js:192); "ENTER" vs "Esc" key hints (widgets.js:35); "0 days ago", "0 years old"; controls help files "V · M" under Zoom (screens.js:229); moveDialog double-escapes aria-label (economy.js:108, widgets.js:58).
U25 low a11y: sheet() aria-modal on non-modal side panels (widgets.js:58); .dialog/.pause/badge popover lack aria-modal; tablists no tabpanel; Settings shape row shows 6 of 9 warning shapes (zoopedia.js:171); alert list cut at 40 while badge counts all.
U26 low a11y (by reading): DOM animations ignore reduced motion (ui.css:1213, 1317, 2056, 3487); no prefers-reduced-motion rule; settings.reducedMotion only reaches view.setReduced.
Manual: 360px phone six-digit coins CS (.hud-res nowrap ui.css:2955); tap targets .btn.tiny 26px; contrast --muted 3.81:1, white on accent 4.15:1; chart values hover-only; no z-index in ui.css (DOM order); notched landscape.
Correct: every static & dynamic string key exists in both tables; ~260 screens × EN/CS × 3 zoos no missing keys/NaN; PRD §6.3 item by item present; escaping OK except toasts and img src.
```

### Scene/rendering reviewer (R)

```
R1 HIGH perf/glitch [repro]: any birth/death/purchase/move/sale/placement/join/split bumps session.rev → view rebuilds whole world (session.js:220, :135, :335, :346, :117-127; view.js:522 → buildWorld :175-206, disposeAnimals :198, people.setNetwork :201; zoo-people.js:86). Animals reappear on builder spots with fade 0; visitors reset to start tiles (58/80 jumped >3 m, max 29.5 m). Frame: 327 ms small zoo, 241 ms 9 enclosures, 5,709 ms fillZoo (ordinary 0.4/3.1 ms). Fix: animal changes → syncAnimals() only (rebuild only a house/aviary whose residents changed); placements rebuild only the affected enclosure; paths/lamps/scatter only when network changed; keep animal entries; setNetwork keeps walkers whose tiles are still path. Test gameView.test.js: after sellAnimal elsewhere, drawn animals within 0.1 m and fade 1, visitors move <1 m, untouched enclosures' group identity unchanged.
R2 HIGH perf [repro]: every in-game hour most enclosures rebuild in one frame — lookKey (view.js:71-77) includes poop serials, cleanliness/10, water/25, waterQuality/25; syncCare :209-225; world/index.js:133-143. 103 enclosures: up to 102 changed per hour; hour-boundary frames 21–168 ms mid-game, 104–4,834 ms late-game (every 5 s at 1×, 1.7 s at 3×, 0.4 s night skip). M10 perf report missed it: fillZoo stops the clock. Fix: poop as instanced mesh, trough/pool water own small mesh, dirt as vertex-colour update; at least dirty-queue 1–2 rebuilds per frame nearest focus first, off-screen deferred. Test: cap rebuildEnclosure per frame over an hour boundary; big-zoo.js with clock running reports worst frame.
R3 HIGH shader [numeric repro]: visitors' and staff's limbs frozen in game — phase = seed*0.53 with 32-bit hash seed (zoo-people.js:101, :138, :508 seed*0.31) added to time in a float32 (crowd.js:340 `float t = uPeopleTime * aPose.z + aPose.y`, :506). 150/150 visitors frozen, 36/40 staff. Mockup used seeds 2000+i so it animated. Fix: phase (seed % 6283)/1000 at all three sites, better wrap inside crowd.add(). Test: Math.fround(phase) < 1e3.
R4 HIGH shader [traced in three source]: per-animal fade never reaches GPU — setAnimalFade/onBeforeRender writes shared uFade + material.uniformsNeedUpdate (material.js:130-133, :174-187; view.js:500) but three honours uniformsNeedUpdate only for ShaderMaterial (WebGLRenderer.js:2795); animal material is MeshStandardMaterial → every animal drawn with the first-drawn animal's fade (pop, or whole herd dithers). Also model and stand-in use same Bayer threshold (material.js:162). Fix: carry fade in seed bone 0 (e.g. scale) read next to vSeed (material.js:143); stand-in uses 1.0 - dither.
R5 HIGH bug/PRD §17.1 [three source + repo's perf.json]: animals at medium/high mesh cast no shadow — shadow proxy on SHADOW_LAYER only (animals/index.js:494-501; atmosphere.js:251) but WebGLShadowMap.js:522 tests object.layers against the VIEW camera's layers; body mesh castShadow=false. docs/game/m10/perf.json: animals (full) Medium near draws 14 tris 57312 for 14 models (no shadow draws). Low-mesh animals still cast. Fix: proxy on layer 0 with castShadow true + material colorWrite:false, depthWrite:false; or low/medium cast own shadow, proxy only for high; remove atmosphere.js:251.
R6 HIGH glitch [measured]: buildings float/buried on slopes — pieceFrame y = max of two opposite corners + centre (zoo-pieces.js:34-38), gate/storehouse (world/index.js:75), Reptile House (enclosures.js:574-579). Seed 7 restaurant: air under lowest edge 75th pct 1.10 m, max 4.50 m at tile (156,36); >0.3 m at 36–51% of sites outside start area. MAX_BUILD_SLOPE 0.6 tiles per tile. Fix: foundation down to lowest ground under footprint, y from all four corners; or refuse/flatten footprints with height range > ~0.4 m.
R7 medium glitch [repro]: sky/fog pop at 05:12 and 19:48 on rain/snow/heat days (atmosphere.js:277-280 `night = t.night > 0.5` hard switch, :290-294); weather switches instantly at midnight (view.js:724; uSnow 0→1 in a frame). Fix: weight tint by 1 - t.night; ease weather uniforms over seconds.
R8 medium glitch [repro]: activities run on game minutes, walking on real seconds; poses switch with no blend (behaviour.js:26-37; view.js:436-451, :475-491; animate.js:32-38). 1×: 14–31 pose switches/animal/min; meals reaching feeder: penguins 1/19, zebras 7/21, giraffes 3/19; at 3× 0. Staff same (zoo-people.js:404, :411). Fix: hold an activity until arrival + min real seconds; new wander target only on arrival; cross-fade poses ~0.3 s.
R9 medium bug [repro]: perched birds and tank reptiles freeze in walk/bind pose (view.js:476-501): fixed animals keep act.pose; walkT never advances; `play` has no branch in animate*.js. 43–48% of daytime frames. Fix: for a.fixed map walk/play → idle. (Also: 'play' pose missing generally? PRD §6.9 — M5 decision: play as dashes.)
R10 medium bug [repro + screenshot]: pools always drawn murky — view.js:56 `dirty: true` for every enclosure; enclosures.js:109. docs/game/m10/near-high.jpg shows green polar pool at waterQuality 100. Fix: mix by care.waterQuality.
R11 medium bug [repro]: aviary perches outside the net (enclosures.js:130-138: S with 6 residents → 2 outside, 9 → 6 outside up to 6.8 m); Reptile House residents share a tank spot (:631-639 tanks[i % n]) → z-fight. Any species can be put in the Aviary and gets a perch (market.js fit 'biome'; by reading).
R12 medium bug [repro]: equipment laid out inside the pool in Polar/Coast/Wetland (enclosure.js:81-103 vs :65-70; enclosures.js:247-266): 1st, 3rd, 6th grid spots (cooler, toy). Fix: skip grid spots within pool.r + piece radius. (Ties to A1/W1.)
R13 medium perf: first-time mesh builds inside the frame (view.js:244-254, :294-303, :419-421; animals/index.js:133): high template 53–419 ms; createWorldView 974 ms mid-game, 6.8 s late-game. Fix: one template per frame, keep coarser mesh until ready, prebuild during loading.
R14 med-low: animals walk straight through pools (penguins inside pool circle 8.9% of frames at floor height) (view.js:338-352, :469-482); pool flat at lowest of four edges sinks into slopes (enclosures.js:107); level-3 pond unknown to the core (:317-326).
R15 low shader: rain/snow jump while zooming (atmosphere.js:159 fract(p.y - uTime*uSpeed/uBox.y)); point size ignores DPR (:166, :338-339).
R16 low: keeper/staff 16–18 cm under Reptile House floor and through tanks (enclosures.js:574-581; view.js:145; keeper.js:44-57); bilinear heightAt vs two-triangle mesh up to 13–29 cm (0.1–0.5% tiles > 5 cm) (map.js:224-236; terrain.js:161-169); portraits build animal without shared material → never disposed (portraits.js:40); animal template cache never evicted after High→Low (animals/index.js:437); overview badges anchorAt for 103 enclosures 2.4 ms/frame; staff crowd disposed+recreated when on-screen set changes (zoo-people.js:491-499).
R17 post-processing wiring: (1) main.js:74-76 render callback → createPost(renderer, scene, camera).render() on High, dispose on leaving High (pattern mockups/world/world.js:559-567); (2) post.js:44 composer target HalfFloat without samples → loses MSAA: pass samples: 4; (3) cap composer pixel ratio (memory at DPR 2 on 4K/5K); (4) thumbnail game.js:309 and photo :1299 bypass the effect; (5) check bloom threshold 0.92 vs emotion bubbles (emotions.js:106-115 unlit white ShaderMaterial; also tone-mapped by OutputPass), rain/snow particles, light show beam, sunlit white fences, snow cover; (6) context loss via onRebuild; (7) tick checklist §17 line; add to big-zoo.js.
Manual: shadow shimmer (shadow box not snapped to texels atmosphere.js:312-314); baby→juvenile respawns on builder spot (view.js:269-272); seats handed out in list order each frame (zoo-people.js:270-279).
Correct: all onBeforeCompile replace targets exist in three 0.186.1; dispose after setQuality/view.dispose; chooseDrawn usage; animals never leave the fence; camera never under terrain; quality tiers match PRD except post.
Not covered: cage builders/looks tables; landmarks.js/facilities.js geometry; anything needing a GPU.
```

### Platform/audio/build/deploy reviewer (P)

```
P1 high deploy: Pages not enabled (has_pages false), workflow never ran, main = initial commit only; github-pages env may only allow default branch (develop). Fix: enable Pages (source Actions), allow main in env; one manual run. (repo settings — user action)
P2 high tests: timing-dependent tests gate deploy. tests/animals.test.js:289-294 wall-clock <100ms (got 151 under load); tests/build.test.js:71 no timeout (8.7-9.5s under load, default 5s); worldScene "is the same every time" 4.53s near miss. No bunfig.toml. Fix: drop wall-clock assert; suite timeout (bunfig [test] timeout or --timeout 30000).
P3 medium bug: src/game/game.js:103 createSaves(localStorage) throws SecurityError when site data blocked; main.js:32-39 builds safe storage for settings but doesn't pass it. Fix: pass storage into createGame.
P4 medium: no WebGL → new WebGLRenderer throws (renderer.js:23, main.js:71), page stuck on loading text. Fix: catch + translated "needs WebGL" card.
P5 medium: icon SVG only (public/manifest.webmanifest:13-16; main.js:22 apple-touch-icon=icon.svg). Need 180/192/512 PNG + maskable 512. (No asset files rule: generate PNGs at build time from the SVG/canvas? decide)
P6 medium test gap: tests/devOnly.test.js:11 uses its own Bun.build define, not scripts/build.js:8-14. Fix: shared build config; assert __pawprint & mockups/ absent.
P7 medium: CI only on push to main (.github/workflows/pages.yml:4-7). Add test workflow on develop + PRs.
P8 medium test gap: audio engine only tested as no-op (tests/audio.test.js:234). Mock AudioContext test (reviewer's /tmp/pp-review-platform/mockaudio.js, trace1.js).
P9 medium test gap: game.js, saves.js, portraits.js, renderer.js, post.js, main.js, debug.js not imported by any test. createGame smoke test with stub DOM.
P10 medium docs: README.md:9-12 stale ("Nothing is playable yet"); no LICENSE on public repo.
P11 low docs: checklist :17 audio mockup "to review"; :18/:240 post-processing "awaiting review" (memory: approved 2026-12-09, wire into High).
P12 low: __step ships in production (src/main.js:94). Move to debug.js.
P13 low audio: audio.js:150 live() ignores suspended; sounds queue while suspended-but-visible → burst on resume (:552,:749). Use running() for non-gesture sounds.
P14 low audio: music synthesized while muted/volume 0 (audio.js:481-492); 25ms pump never stops.
P15 low audio (low conf): crossfade reads gain.value mid-automation (audio.js:439-442).
P16 low: sleeping animals call; calls continue at speed 0 (game.js:2427, :2449-2457).
P17 low sec: server.js:18-20,:30 and scripts/preview.js:9,:12 bind all interfaces; malformed % path throws in decodeURIComponent.
P18 low: decide origin/domain before launch (saves bound to origin; shared quota on marvec.github.io).
P19 low: workflow cancel-in-progress true, actions pinned by major tag, no timeout-minutes (pages.yml:16,:25-36).
P20 low docs: CLAUDE.md:28 "mirrored to native storage" not built; checklist :925 says calls every 30s–5min, CALL_MEAN up to 360s (src/data/calls.js:136).
P21 low: closing a tab saves twice with render+thumbnail (main.js:84-88; game.js:304-333).
P22 low: dt clamp 0.05 (renderer.js:73) → below 20fps clock runs slow (PRD §2).
P23 low (apps, out of scope): platform.js:30-31 addListener promise in Capacitor 8; :88-92 cancelled share falls to download.
Unchecked checklist: :240 (post-processing), :263 (native storage mirror, out of scope).
Checklist proofs: all titles exist. Build OK: js 1.45MB raw / 440KB gz; map 5.4MB shipped; css 54KB.
Handbook items absent: privacy page, licence, OG/Twitter/JSON-LD/canonical, robots/sitemap/llms.txt, install prompt, PNG icons, scripts/buildConfig.js, Android back, haptics.
Manual checks: crossfade in Firefox/Safari; iOS interruption; silent switch; A2HS icon.
```

### Hands-on tester (X)

```
X1 CRITICAL UI soft-lock: land can't be bought through the UI when affordable. game.js:1807 `short: m?.short ?? 'not-buyable'`; plotsModel (ui/model.js:90) sets short null when affordable → dialog has only Cancel and Get stars. Since M4 (49856ca). Helpers use session.buyPlot. Fix: `short: m ? m.short : 'not-buyable'` + UI test affordable plot renders data-act="plot-confirm". Shots 20-plot-dialog-bug.png.
X2 high visual (= R10): every built-in pool drawn as green disc (view.js:56 dirty:true; enclosures.js:109).
X3 medium save: deleting the zoo you're playing doesn't hold (slotId stays, next autosave recreates it). Fix: refuse deleting playing slot or switch first. Checked: the `slot-delete` action (game.js:1032-1036) has no guard for the slot being played; only Load is disabled for it.
X4 medium leak: WebGL buffers leak on every quality change (+103 keeper view crowd 0, +240 crowd 150, +153 with stand-ins per low↔high pair; 1689 → 10450 buffers over the loop) while three's counts stay flat. kit.js:48-64 wrapGeometry/disposeWrapper strip borrowed attributes; the shared geometry is then disposed (zoo-people.js:635; statue cache behind standins.js) but three frees attribute buffers only for geometries it has drawn. Fix: when the shared geometry goes too, dispose the last wrapper with attributes attached (or renderer attributes.remove). Test: gpuDispose.test.js can't see it (needs GL): add a createBuffer/deleteBuffer counting check to a script (game-shots save-reload check).
X5 medium layout CS: "100 %" wraps to two lines; labels run into bars (.stat grid 110px 1fr 44px ui.css:951-953; 'ui.percent': '{value} %' plain space strings-cs.js:87). Fix: nbsp, nowrap, content-sized columns.
X6 medium layout phone: top HUD row overflows right edge with 6-digit coins/3-digit stars (EN) or ordinary mid-game numbers (CS); reputation chip cut off.
X7 med-low layout phone: staff "Your team" card collapses with an area chip + unpaid note (one word per line).
X8 low-med layout desktop 1280: build bar over camera buttons (CS select mode; EN with Split); side panel over dock's Menu (CS); full sheets over top HUD (level badge, speed 2/3 poke out).
X9 low-med input: name fields focus without selecting the suggestion → typing prepends ("bn pSage") (game.js:367; area field selects at :753).
X10 low-med input: tips interrupt build mode (Enter dismisses tip instead of joining); keys dead while tip up but wheel zooms; tips arrive back to back. (= G10 area)
X11 low: Statistics → Animals bar shows Okay/Unhappy caps with 0 animals (ui/economy.js:233 flex:0).
X12 low text: "Healthy. No illness so far." above a history row (ui/care.js:137); "1–2 cubs expected" for sheep; unnamed animals read "Domestic goat the domestic goat died…"; names ignore sex ("Bella ♂"), list has 48 names.
X13 low exception: render throws if sell dialog is up with nothing selected (game.js:1802-1804 describe(selectedPlacement()); :598-600) — only reachable programmatically.
X14 low save: nearlyFull counts only pawprint.* keys; other keys on a shared origin fill the quota unseen. Failure itself handled well (toast, old save intact).
X15 low: toasts cover Goals chip/sheet headers; tutorial pointer covers rating chip; plot price tags and warning icons draw over top HUD; B doesn't close the shop (K/G/N/T/Z/I toggle); Zoopedia/Staff don't pause on phone (= G3, observed); alert list ungrouped (37 "hungry" rows of 60); visitors chart dips at Today (partial day).
Console: after loseContext 115 INVALID_OPERATION delete warnings (old-context resources disposed later); emotion icons did NOT come back after context loss (iconCount 0 after popMoods, unconfirmed); AudioContext not allowed on first touch pointerdown (audio.js:44 GESTURES; unlocks on touchend); /mockups/ui uses removed PCFSoftShadowMap (dev-only).
Leak table: only GL buffers grow (X4). Heap, DOM nodes, listeners flat.
fillZoo budgets respected on all tiers; high overview 1.89M tris (300k on 150 tiny visitors, 1.39M enclosures).
Worked: first launch + all 7 tutorial steps by real chores; ~105 screens × 6 configs no undefined/NaN/raw keys; 8 game weeks events; reload byte-identical ×4; monkey 1,200 actions ×2 one exception (X13); bad URL params fall back.
Not reached: audio output, import/export picker, phone-landscape + tablet layouts, production build in browser, long real-time soak.
Note: Christmas hats in in-game May (device date) — by design, looks odd.
```

## The goal prompt

Run it with `/goal`. It does all seven parts; to split the work into reviewable runs, change the "Do Parts" line
(for example 1–3, then 4 and 6, then 5 and 7) and keep the wrap-up for the run that includes Part 7.

```
Milestone 13 for Pawprint Park v1: the review fixes.

Follow "Rules for every milestone" in docs/milestones.md, in a worktree on feature/v1-m13-review-fixes.
Read docs/v1-review-plan.md first: it is the specification. It lists every finding of the 2026-12-09 review
with its location, status, fix and test, in seven parts, and a Decisions table (D1 to D13, approved on
2026-12-10). If the file isn't in the worktree (it was written untracked in the main working tree), copy it from
there and commit it with Part 1.

Do Parts 1 to 7, in order. Build all of it: no finding is left for a later milestone.

For every finding:
1. Reproduce it first. For core findings write the failing test the plan names. For findings marked "traced" or
   "seen in the browser", confirm them at :5428 with the __pawprint helpers. Line numbers are from 2027e36 and
   will drift: find the code by what it does.
2. If it doesn't reproduce, leave the code alone and note it under "Milestone 13" in docs/v1-checklist.md with
   what you tried.
3. Fix the cause. If the plan's suggested fix is wrong or a simpler one exists, use yours and say why in the
   checklist.
4. Keep the test. A browser-only fix gets a pure function pulled out and unit-tested, or a check in
   scripts/game-shots.js (a new set, m13).

Decisions: D1 to D13 in the plan's Decisions table are approved. Follow them and log each under "Decisions (M13)"
in the checklist as approved on 2026-12-10. Anything else you have to decide on your own goes under "Decisions to
review (M13)". The new visuals (the bridge of D1, the foundations of D10) go on the world mockup page, are marked
"to review" in the checklist's mockup table, and are built in the game in this milestone; that exception to
"mockups first" is approved too.

Constraints:
- Saves: where the state's shape changes (the hunger reserve, wage arrears, the goals' bests, anything else),
  bump SAVE_VERSION, migrate older saves and add a fixture test. A version-6 save made before this milestone
  must load and play on.
- The two map fingerprints pinned in tests/map.test.js must not change, unless Part 7's cross-engine check
  forces rounding in the generator; then say so in the commit.
- No existing zoo's path routes may change (D1 tries land first).
- Economy numbers stay in src/data/economy.js and docs/economy.md, in step. Retune nothing beyond what a fix
  needs.
- Every new string in English and Czech.
- Commit after each part with `bun test` green; the message names the findings fixed, in full sentences.
- Not part of this goal: the Pages source setting, the site's origin and the privacy page (the plan lists them
  for the owner).

After Part 7:
- run a fresh-context review of the whole milestone diff with subagents (correctness, saves and migrations,
  input parity, GPU resources and context loss) and fix what it confirms;
- rerun `bun run sim --v1` for the good, careless, greedy and cautious profiles and update economy.md §7; fix
  only a stall or a zoo that can't avoid going broke;
- run `bun scripts/big-zoo.js` with the clock running and compare with docs/game/m10;
- update CLAUDE.md (state keys, helpers, commands, key files), the PRD where a decision changed a rule (§3
  bridges, §6.1 and §6.7 fights, §9 wages, §11.7 transfers), the handbook's lessons, and every checklist proof
  the plan shows was wrong.

Done when:
- every finding in the parts done is fixed with its test or check, or listed as not reproduced with the
  evidence;
- `bun test` passes and `bun run build` succeeds (show both), and the suite also passes with a CPU hog running;
- screenshots at 5428 (set m13) show: land bought by a real click; a Polar S enclosure with the keeper filling
  its water point beside a blue pool; a bridge with an enclosure on the far bank; a restaurant on a slope; two
  frames a second apart with visitors' legs in different poses; an animal's shadow at 16:30 on High; the phone
  HUD in Czech with six-digit coins; post-processing on High at night;
- the sim output and the big-zoo table are shown;
- the fresh-context review's findings and their fixes are listed;
- the work is committed, develop is fast-forwarded, and nothing was pushed;
- you have stopped with a summary, the not-reproduced list and the "Decisions to review (M13)" list (your own
  decisions; empty if there were none).
```
