# Pawprint Park v1 checklist

One line per testable v1 requirement from [PRD.md](PRD.md) (§1–§6 and §9–§19, as scoped by §20). **M** is the
milestone that delivers it ([milestones.md](milestones.md)). A line is ticked only when its proof exists: a test name
(`file › test`), a screenshot path or a debug helper.

## Mockup reviews

| Milestone | Mockup | Status | Review notes |
|---|---|---|---|
| — | Animals: the 12 v1 body plans and 30 species (before milestone 1) | approved | Chosen 2026-11-02 (the single-mesh builder, after five feedback rounds) and made the only builder on 2026-11-07 (65649fc, the v1 baseline). Page `/mockups/body-plans/`. |
| 2 | World: terrain, enclosures, props, keeper, weather | approved | Approved 2026-11-08. Page `/mockups/world/`; screenshots and per-tier costs in [mockups/world/](mockups/world/README.md). Review: camera, fences, wear, levels, snow, night, locked land and buildings fine. Changed after review: no lamp at a gate or against a fence; the keeper is 1.8 m; the ground no longer flickers from far away; enclosures grow by joining (PRD §5). |
| 3 | HUD and UI | approved | Approved 2026-11-09. Page `/mockups/ui/`; screens, URL params and screenshots in [mockups/ui/](mockups/ui/README.md). Review: everything looks good; no changes. |
| 5b | World: a joined enclosure | approved | Approved 2026-11-17. Page `/mockups/world/?focus=joined`; `docs/mockups/world/joined-{high,low}.jpg`. Not a new look: the approved fences and ground, with the fence between two joined parts taken down (PRD §5, the M2 review's "enclosures grow by joining"). In the game: `docs/game/m05/joined-*.jpg`. |
| 7 | People and buildings | approved | Approved 2026-11-28. Page `/mockups/people/`; views, URL params, screenshots and the crowd's cost per tier in [mockups/people/](mockups/people/README.md). Choices to review are under "Decisions to review" (M7). Review 2026-11-21: landmarks don't need many triangles; that and the M7 Problems go to milestone 7b. |
| 7b | People and buildings follow-up: lean landmarks, footprints, lamps | approved | Approved 2026-11-28, with the review fixes in c709908 (the elephant fountain's arc and plinth, the stone elephant's trunk, the lion's legs, the reindeer, the raised flower beds, the playground). Same page, `/mockups/people/`; triangle budgets, the cost before and after, and the retaken screenshots in [mockups/people/](mockups/people/README.md). Choices to review are under "Decisions to review" (M7b). |
| 11 | Audio: animal calls, day and night music, UI sounds, the fanfare | to review | Page `/mockups/audio/`; what to listen to in [mockups/audio/](mockups/audio/README.md). Already in the game (milestone 11 builds the audio itself; the page is for listening). Choices to review are under "Decisions to review" (M11). |
| 12 | Post-processing on High: a light bloom and a soft vignette | awaiting review | Page `/mockups/world/?post=1&quality=high` (P toggles; try `time=night`); `docs/mockups/world/post-*.jpg`. Approved: it goes into the game on High. Dropped: "post-processing" leaves PRD §17. |

---

## §1 Core loop

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Chores earn XP; happy animals and goals earn stars; visitors pay coins | 6 | `economy.test.js › XP and levels › the keeper’s chores earn small XP…`; `economy.test.js › the clock’s work… › the happy-zoo star comes on every second day every animal is happy`; `economy.test.js › goals… › always 3 active goals…`; `economy.test.js › the books › visitors pay tickets during opening hours…` |
| [x] | Coins buy food, equipment, staff and facilities; stars buy enclosures and land | 6 | `economy.test.js › the books › every purchase lands in the books…`; `build.test.js › costs › enclosures cost stars…`; `build.test.js › land › a plot next to the zoo can be bought with stars…`. Staff are hired and facilities built from M8 (`staff.test.js`, `visitors.test.js`) |
| [x] | Levels unlock species, equipment and buildings | 6 | `economy.test.js › XP and levels › levels unlock species tiers, biomes and equipment…`; `docs/game/m06/levelup-desktop.jpg`, `shop-enclosures-desktop.jpg` (locked biomes). Facilities, decorations, landmarks and staff roles unlock by level from M8 (`visitors.test.js › … pieces cost coins only; they unlock by level…`) |
| [x] | Staff take over chores; the keeper can always step in | 8 | `staff.test.js › staff work through the keeper’s chores › caretakers keep a zoo fed, watered and clean without the keeper`; the keeper's chores stay (`care.test.js`); `docs/game/m08/staff-work-desktop.jpg` |

## §2 Time

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | 1 in-game day = 2 real minutes at 1×; 7-day months; 12-month years | 1 | `time.test.js › clock › one in-game day takes 2 real minutes at 1×`; `› calendar › a month is 7 days and a year is 12 months` |
| [x] | Speeds: pause, 1×, 2×, 3× | 1 | `time.test.js › clock › 2× and 3× run two and three times as fast; pause stops time` |
| [x] | Day and night phases; the zoo opens in the morning and closes in the evening | 1 | `time.test.js › clock › day, dusk, night and dawn; the zoo opens 8:00–18:00` |
| [x] | Night can be fast-forwarded | 1 | `time.test.js › clock › night can be fast-forwarded, and the skip ends at sunrise` |
| [x] | Hourly, daily, monthly and yearly work runs exactly once per boundary (wages and interest monthly) | 1 | `time.test.js › clock › every boundary is reported once, even across a long step` |
| [x] | In-game seasons follow the months | 1 | `time.test.js › calendar › seasons follow the months` |
| [x] | The game runs only while open; nothing happens while closed or in the background | 4 | `session.test.js › the clock in the loop › only moves when the loop steps, and not while a menu pauses it`; `bun scripts/game-shots.js` checks `stillWhileHidden` (the renderer stops in the background) |
| [x] | Speed controls in the HUD, by keyboard, mouse and touch | 4 | `gameUi.test.js › game screens › the HUD shows the new zoo…`; keys 0–3 and F; `docs/game/m04/walk-desktop.jpg`, `night-phone.jpg` (skip to morning) |
| [x] | The game pauses automatically while a full-screen menu is open on a phone | 4 | `bun scripts/game-shots.js` checks `shopPauses` (phone: true, desktop: false) and `menuPauses`; `docs/game/m04/shop-phone.jpg` |
| [x] | Visitors leave in the evening; animals sleep at night and nocturnal species are active | 5 | `care.test.js › behaviour (PRD §6.9) › animals sleep at night; nocturnal ones are active at night and sleep by day`; `docs/game/m05/night-desktop.jpg`. Visitors come in M8 |
| [x] | Only staff with staff quarters work night shifts | 8 | `staff.test.js › capacity, zones and shifts › night shifts need staff quarters, with a bed each` |
| [x] | Wages and loan interest are charged monthly | 6 | `economy.test.js › the books › loan interest is charged monthly (PRD §2, §11.4)`; wages go through the same monthly step once staff exist (M8; the simulation charges its stand-in caretakers there) |

## §3 World and map

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Each zoo is generated from a seed: terrain, hills, a river or lake, trees and rocks | 1 | `map.test.js › map generation › every map has hills, a river or a lake, trees and rocks`; `› the same seed gives the same map`; `› known seeds still give the maps they always gave`; `__pawprint.map(seed)` |
| [x] | The starting area is flat enough for the entrance and the first two enclosures | 1 | `map.test.js › map generation › the start area is flat, dry and clear, with a margin of gentle land around it` |
| [x] | The map is a grid; land unlocks plot by plot | 1 | `paths.test.js › plots › a new zoo owns the 2×2 start plots; their neighbours can be bought`; `› plots unlock next to owned land only, and each costs more stars` |
| [x] | Paths are automatic: placing something connects it to the network on its viewing or entrance side | 1 | `paths.test.js › automatic paths › a new enclosure gets a route from its viewing side to the network`; `› removing a placement keeps every other one connected` |
| [x] | Start: entrance gate with a sign, two Farmyard enclosures, a small storehouse | 1 | `paths.test.js › starting layout › gate, storehouse, two Farmyard enclosures, the wall and the trophy shelf sit in the start area without overlapping`; `› every starting placement connects to the gate on the same paths for every seed` |
| [x] | One enclosure is empty; the other holds a neglected sheep (dirty, empty feeder and water, low happiness, mild illness) | 1 | `state.test.js › a new zoo › holds a neglected sheep next to an empty enclosure (PRD §3)` |
| [x] | The player names the zoo ("Pawprint Park" by default) | 1 | `state.test.js › a new zoo › starts with 2,000 Z, the default name and the start plots` (core); naming UI: `docs/game/m04/new-zoo-desktop.jpg` |
| [x] | The world scene: terrain, water, trees, rocks, plots and paths drawn from the world state | 4 | `gameUi.test.js › the world view frees what it drops › …`; `docs/game/m04/overview-desktop.jpg`, `placed-desktop.jpg` |
| [x] | The new-zoo flow asks for the name; the name shows on the entrance sign and in awards | 4 | `docs/game/m04/new-zoo-desktop.jpg`, `build-desktop.jpg` (the sign); `__pawprint.newZoo(seed, name)`. In awards from M12: `gameUi.test.js › economy and progression screens (milestone 6) › the awards tab names the zoo that won them (PRD §3)`; the award toast names it too |
| [x] | Land plots are bought with stars | 6 | `build.test.js › land › a plot next to the zoo can be bought with stars, and then built on`; `docs/game/m04/land-desktop.jpg` |
| [x] | The entrance gate can be decorated | 8 | Decorations need no path, so they go right beside the gate (`visitors.test.js › … › decorations need no path; facilities connect to one`), and the jungle gate landmark is the themed gate; `docs/game/m08/entrance-desktop.jpg`. See "Decisions to review" (M8) |

## §4 The keeper, camera and controls

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | A 3/4 camera follows the keeper; zooming out gives the overview; rotation in 90° steps | 4 | `src/game/camera.js`; `docs/game/m04/walk-desktop.jpg`, `overview-desktop.jpg`; `__pawprint.view('overview' | 'left' | 'right')` |
| [x] | Movement by WASD/arrows, an on-screen joystick, and tap/click to walk | 4 | `session.test.js › the keeper › …` (walls, sliding, routes, walking to a spot); `docs/game/m04/walk-phone.jpg` (joystick); `__pawprint.walk(x, z)` |
| [x] | Quick-travel to alerts, listed animals and enclosures | 5 | `session.travelTo` (2.5× walk); alert feed, "Go to" list (T) and "Go there" in the panels; `docs/game/m05/hungry-desktop.jpg`, `travel-desktop.jpg`; `__pawprint.travel(id)` |
| [x] | An unlockable golf cart makes the keeper faster | 6 | `economy.test.js › moving animals and the golf cart › the golf cart unlocks with a level and makes quick-travel faster`; `docs/game/m06/cart-desktop.jpg` |
| [x] | Chores: walk up and press E, Space, click or tap; a 1–2 s progress ring | 5 | `care.test.js › chores and the keeper (PRD §4) › every chore takes one to two seconds`; `docs/game/m05/chore-desktop.jpg`, `chore-phone.jpg` (ring on the action button); `__pawprint.chore(true)` |
| [x] | Chores: fill feeder, fill water, pick up poop, clean, give medicine, pet/brush/treat, repair fence | 5 | `care.test.js › chores and the keeper › the feeder and the water point are filled from beside them…`; `› enclosures… › animals leave poop piles…`, `› fences wear down…`, `› personality and interaction › petting gives a boost…`, `› illness and the vet › mild: the keeper gives medicine…` |
| [x] | Build mode from the overview: pick a shop item, ghost preview shows valid spots | 4 | `build.test.js › placing › …`; `docs/game/m04/shop-desktop.jpg`, `build-desktop.jpg`, `build-invalid-desktop.jpg`, `placed-desktop.jpg`; `__pawprint.build(size, biome)` |
| [x] | Items can be rotated, moved and sold back; the keeper doesn't need to walk there | 4 | `build.test.js › moving, turning and selling › …`; `docs/game/m04/select-desktop.jpg`, `select-phone.jpg` |
| [x] | Everything works by keyboard, mouse and touch | 4, 11 | Keys, mouse and touch for every M4 action in `src/game/game.js` and the controls sheet (`gameUi.test.js`); camera buttons for touch (`docs/game/m04/*-phone.jpg`). The M11 audit: see §19 |

## §5 Enclosures and habitats

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Enclosure sizes S (6×6), M (10×10), L (14×14), XL (20×20) | 1 | `src/data/world.js` `ENCLOSURE_SIZES`; `paths.test.js › automatic paths › a new enclosure gets a route…` (M footprint) |
| [x] | Enclosures are bought with stars as biome + size, then placed and rotated | 6 | `build.test.js › costs › enclosures cost stars…`, `› placing › a valid spot builds…`; `economy.test.js › XP and levels › levels unlock… (biomes by level)`; `docs/game/m04/build-desktop.jpg`, `docs/game/m06/shop-enclosures-desktop.jpg` |
| [x] | Adjacent enclosures of the same biome can be joined into one (and split again) | 5 | Milestone 5b. `joining.test.js` (which can join, one enclosure for care, needs, chores and the keeper, splitting, refusals, saves); `worldScene.test.js › enclosures › a joined enclosure has no fence where its parts meet…`; `gameUi.test.js › care screens › build mode offers Join and Split…`; `docs/game/m05/join-select-*.jpg`, `join-pick-*.jpg`, `joined-*.jpg`, `joined-animals-*.jpg`, `joined-panel-*.jpg`; `docs/mockups/world/joined-{high,low}.jpg`; `__pawprint.join(a, b)`, `.split(id)` |
| [x] | The 8 v1 biomes, each drawn distinctly | 2 | `docs/mockups/world/biome-*-{high,low}.jpg`; `worldScene.test.js › enclosures › every v1 biome builds, with a spot for each resident` |
| [x] | The Reptile & Amphibian House is a building with indoor tanks | 5 | Built in M2 (`worldScene.test.js › enclosures › every v1 biome builds…`); its fixed 28 °C indoors: `care.test.js › needs… › temperature…`; no extra equipment (`care.reason.house`) |
| [x] | Every enclosure has a feeder and a water point; more can be installed | 5 | `care.test.js › enclosures… › every enclosure has a feeder and a water point; more equipment fits up to its slots`; `docs/game/m05/enclosure-desktop.jpg` |
| [x] | Equipment: shelters, heaters, coolers, pools, climbing frames, enrichment toys, feeding chutes | 5 | `src/data/animals.js` `EQUIPMENT`; shop Equipment section; `care.test.js › needs… › enrichment…`, `› temperature…`, `› water…` |
| [x] | Habitat upgrades: 3 levels for coins, each more attractive to visitors | 5 | `care.test.js › enclosures… › habitat upgrades: three levels at 1×, 2× and 4× the enclosure price`; enclosure panel; appeal to visitors counts in M6/M8 |
| [x] | Fences wear down and can break; janitors or the keeper repair them | 5 | `care.test.js › enclosures… › fences wear down, look worn, can break, and a repair makes them new`. Janitors in M8 |
| [x] | Animals leave poop piles, seen and cleaned one at a time | 5 | `care.test.js › enclosures… › animals leave poop piles; each one is picked up on its own…`; `docs/game/m05/dirty-desktop.jpg` |
| [x] | Cleanliness % (and water quality % with water); low cleanliness raises disease risk | 5 | `care.test.js › enclosures… › low cleanliness raises the risk of parasites and infections`; `docs/game/m05/enclosure-desktop.jpg` |

## §6 Animals

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | The 30 v1 species and 8 biomes (PRD §20) | 1, 5 | `species.test.js › species catalogue › 30 species are v1, and v1 uses exactly the 12 v1 body plans`; `src/data/world.js` `BIOMES` (the first 8 are v1) |
| [x] | Species data: biome, space per animal, group size, temperature range, water need, diet, enrichment | 5 | `src/data/animals.js` `NEEDS`; `care.test.js › species data (PRD §6.1) › every v1 species has…` |
| [x] | Each need scores 0–100% into happiness; mismatches never block placing | 5 | `care.test.js › needs and soft scoring (PRD §6.1, §6.2) › …` (one test per need) |
| [x] | The details panel says exactly what's missing ("Too small: needs 40 more tiles") | 5 | `care.test.js › needs… › space: too many animals for the ground says how many tiles are missing…`; `docs/game/m05/details-desktop.jpg` |
| [x] | Four stats: happiness, health, hunger, thirst | 5 | `care.test.js › the four stats, feeding and water (PRD §6.2, §6.4) › …`; `docs/game/m05/details-desktop.jpg` |
| [x] | Happiness breakdown: space, biome, group, enrichment, cleanliness, temperature, visitors, personality, petting | 5 | `core/needs.js` `drivers`; `docs/game/m05/details-desktop.jpg`; the visitors driver reacts to the crowd from M12: `v1Gaps.test.js › the visitors driver (PRD §6.2) › calm with nobody in; crowding hurts, shy animals more…` |
| [x] | Warning icons float above animals and differ in shape, not only colour | 5 | `care.test.js › alerts and warnings › alerts warn before…` (`warningsOf`); the approved M3 icons; `docs/game/m05/hungry-desktop.jpg` |
| [x] | Details panel: name (editable), species, sex, age and life stage | 5 | `gameUi.test.js › care screens › …`; `docs/game/m05/details-desktop.jpg` |
| [x] | Details panel: personality, illness history, breeding status, parents (family tree) | 5 | `docs/game/m05/sick-desktop.jpg`, `baby-panel-desktop.jpg`; `__pawprint.panel(id, 'care')` |
| [x] | Details panel: compatibility (good with, neutral, never with) | 5 | `care.test.js › fights and death › species that must never share fight…` (`compatibility`); the About tab |
| [x] | Details panel: fact card and link to the Zoopedia | 11 | The About tab: one of the species' three Zoopedia facts (picked by the animal) and "Open in the Zoopedia" (`care.js` `animalScreen`); `docs/game/m11/animal-about-desktop.jpg` |
| [x] | Details panel actions: rename, toggle breeding, move, sell, transfer | 6 | `economy.test.js › moving animals… › an animal moves to another enclosure…`; `economy.test.js › the market, selling and transfers › selling pays…`; `docs/game/m06/tut-treat-desktop.jpg` (Move, Sell, Partner zoo), `sell-desktop.jpg` |
| [x] | N portions per day of the species' diet type; feeder shows portions vs need (3/4) | 5 | `care.test.js › the four stats… › animals eat their portions from the feeder; the feeder shows portions against today's need (3/4)` |
| [x] | Overfeeding for several days raises illness risk | 5 | `care.test.js › the four stats… › eating well above the need for several days brings overfeeding` |
| [x] | Uneaten food goes stale, then rots after about 2 days; rotten food causes food poisoning | 5 | `care.test.js › the four stats… › food goes stale after a day and rots after two…` |
| [x] | Water points drain and get dirty; dirty water causes illness | 5 | `care.test.js › the four stats… › water points drain and get dirty; dirty water makes animals ill` |
| [x] | Food is bought and kept in the storehouse, which has an upgradable capacity; stored food expires slowly | 6 | `economy.test.js › the storehouse and conservation › the storehouse has a capacity that upgrades with levels and coins; food spoils slowly`; `docs/game/m06/shop-food-desktop.jpg` |
| [x] | The keeper and caretakers take food from the storehouse | 5 | `care.test.js › the four stats… › filling the feeder takes food from the storehouse…`; shop Food and Medicine (`docs/game/m05/shop-food-desktop.jpg`). Caretakers in M8 |
| [x] | About 12 named illnesses, each mild, serious or critical | 5 | `care.test.js › illness and the vet (PRD §6.5) › there are 12 illnesses…` |
| [x] | Illness causes: dirt, rotten food, overfeeding, visitor feeding, fights, temperature, old age, chance | 5 | `care.test.js › illness and the vet › heat and cold, old age, fights and plain bad luck…` and the dirt, rot, water and overfeeding tests. Visitor feeding gives a `stomach-bug` (`visitors.js` `incidentsHour`, M8) |
| [x] | Mild: the keeper treats with shop medicine; serious: a vet on staff or a delayed, costly call-out | 5 | `care.test.js › illness and the vet › mild: the keeper gives medicine…`; `› the vet call-out costs coins, arrives later…`; `docs/game/m05/sick-desktop.jpg`, `vet-desktop.jpg`. Vets on staff in M8 |
| [x] | Serious illnesses take several visits; "next check due" | 5 | `care.test.js › illness and the vet › the vet call-out … needs several visits for serious cases and books the next check`; `docs/game/m05/vet-desktop.jpg` |
| [x] | Critical for too long leads to death | 5 | `care.test.js › illness and the vet › untreated illness gets worse, and critical for too long is fatal` |
| [x] | Lifespan, gestation, litter size and maturity follow real biology scaled to the calendar | 5 | `care.test.js › species data › biology is scaled to the calendar…`; `› breeding… › life stages follow maturity and lifespan` |
| [x] | Mating needs adult male and female, same enclosure, happy, breeding allowed; hearts show | 5 | `care.test.js › breeding… › mating needs an adult male and female, happy, allowed, in the same enclosure`; hearts on `mated` and petting events |
| [x] | Breeding toggle per animal; overcrowding lowers everyone's happiness | 5 | `care.test.js › breeding… › mating needs…` (toggle); `› needs… › space: … for everyone there`; `docs/game/m05/sick-desktop.jpg` (the toggle) |
| [x] | Lineage recorded; inbreeding has a health penalty and a UI warning; market animals bring new bloodlines | 5 | `care.test.js › breeding… › breeding close relatives harms the babies' health, and the UI can warn about it` |
| [x] | Newborns get a name prompt with a suggested name; male, female and baby versions | 5 | `care.test.js › breeding… › a pregnancy lasts the species' gestation; the litter is born with parents, names and baby looks`; `docs/game/m05/baby-name-desktop.jpg`, `baby-desktop.jpg` |
| [x] | Deaths from old age, critical illness, or fights; a respectful notice; the Remembered list | 5 | `care.test.js › fights and death (PRD §6.7) › …`; `docs/game/m05/death-desktop.jpg`; Remembered in the pause menu |
| [x] | Reputation drops for preventable deaths, not for old age | 6 | `economy.test.js › visitors, prices and reputation › preventable deaths cost reputation for a year; old age doesn’t` |
| [x] | 1–2 traits per animal changing behaviour, needs and visitor appeal | 5 | `care.test.js › personality and interaction (PRD §6.8) › one or two traits…`; greedy: `› the four stats… › hunger and thirst drain…`; shy, social, lazy, playful, grumpy, curious in `drivers` and `activityOf`. visitor appeal and where it hangs out from M12: `v1Gaps.test.js › traits (PRD §6.8) › playful and curious animals appeal more…`, `› where an animal hangs out: shy at the back…` (the view's `wanderPoint`) |
| [x] | Pet, brush or treat tame species (boost with cooldown, hearts); dangerous ones only via a feeding chute | 5 | `care.test.js › personality and interaction › tame animals are petted and brushed…`; `› petting gives a boost and hearts, then a cooldown` |
| [x] | Animations for every body plan: idle, walk, run, eat, drink, sleep, play, mating hearts | 5 | `care.test.js › behaviour (PRD §6.9) › …`; the four built poses driven by `activityOf` (run = a faster walk, drink = eat at the water point, play = dashes around the toy); `docs/game/m05/baby-desktop.jpg`, `night-desktop.jpg`. See Decisions |

## §9 Staff

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Caretakers, janitors, guards and vets with their duties | 8 | `staff.test.js › staff work through the keeper’s chores` (caretakers; janitors repair fences and pick up litter; vets treat without a call-out fee); `› guards cover enclosures nearest their post`; `docs/game/m08/staff-team-desktop.jpg`; equipment repairs, bins and vandalism from M12: `v1Gaps.test.js › equipment wears and janitors repair it (PRD §9) › …`, `› bins fill and get emptied (PRD §9) › …`, `› vandalism and guards (PRD §9) › over a busy season it damages fences and equipment, far less with guards…` |
| [x] | Candidates have work quality, speed and wage; the hiring list refreshes weekly | 8 | `staff.test.js › hiring (PRD §9) › the list has candidates for every role, the same all week, and a new list the next week`; `› better and faster staff cost more…`; `docs/game/m08/staff-hire-desktop.jpg` |
| [x] | Work zones: chosen enclosures or the whole zoo (areas: the next line) | 8 | `staff.test.js › capacity, zones and shifts › a zone is chosen enclosures or the whole zoo; a caretaker works only inside it`; `docs/game/m08/zones-desktop.jpg`. Named areas shared by several people come in milestone 8b |
| [x] | Work areas: named, coloured groups of enclosures shared by several people | 8b | `areas.test.js` (editing areas, several people sharing one, an area or picked enclosures or the whole zoo, deleting an area, guards, sold and joined enclosures, saves and older saves); `gameUi.test.js › staff, visitors and buildings (milestone 8) › work areas: the sheet lists every area…`; `docs/game/m08b/areas-desktop.jpg` (an area outlined), `areas-second-*`, `team-*`, `zone-area-*`; `__pawprint.area(name, enclosures, { staff })`, `.open('areas', id)` |
| [x] | Capacity in work points per day; workload vs capacity per role with hiring hints | 8 | `staff.test.js › workload against capacity (PRD §9, §11.8)`; `gameUi.test.js › staff, visitors and buildings (milestone 8) › the statistics page shows each role’s workload…`; `docs/game/m08/stats-staff-desktop.jpg` |
| [x] | Uncovered work is left for the keeper and shows as alerts | 8 | `staff.test.js › … › without staff the same zoo goes hungry: uncovered work is left for the keeper and shows as alerts`; `› a workload above capacity raises an alert with the hint` |
| [x] | Night shifts need staff quarters | 8 | `staff.test.js › capacity, zones and shifts › night shifts need staff quarters, with a bed each`; the team tab says so (`gameUi.test.js › … › the staff sheet lists candidates…`) |
| [x] | A missed payday makes staff unpaid (morale drops, warning); a second one makes them quit | 8 | `staff.test.js › wages and missed paydays (PRD §9, §11.4) › a missed payday makes staff unpaid (they work less, and an alert warns); a second one and they quit` |

## §10 Visitors

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | The core tracks visitor count, spending, needs and happiness for the whole crowd | 8 | `visitors.test.js › the crowd (PRD §10.1)` (count, stands' sales and goods), `› needs and happiness (PRD §10.2)`; `docs/game/m08/stats-visitors-desktop.jpg` |
| [x] | A capped sample walks around (about 40 on phones, 150 on desktop, by tier) | 8 | M7 mockup: `visitorCap` in `quality.js`, `docs/mockups/people/crowd-*.jpg` and its cost per tier. In the game: `gameView.test.js`; `docs/game/m08/busy-desktop.jpg`, `busy-phone.jpg`; halved on phones from M12: `v1Gaps.test.js › walking visitors on phones (PRD §10.1) › the tier’s cap, halved on a phone` (`isPhone` in platform.js) |
| [x] | Emotion icons: happy, hungry, thirsty, toilet, tired, bored, disgusted, wowed | 8 | M7 mockup: `docs/mockups/people/emotions-*.jpg`; `peopleMockup.test.js › people: emotion icons`. In the game: `visitors.test.js › … › the emotion mix follows the needs…`; `docs/game/m08/emotions-desktop.jpg` |
| [x] | Needs: food and drink stands, clean toilets, benches and shade, fun and souvenirs | 8 | `visitors.test.js › needs and happiness (PRD §10.2) › each need rises from its floor to 100 as facilities meet it`; `› dirty toilets meet the need less; trees give shade…`; `docs/game/m08/facilities-desktop.jpg`, `shop-facilities-desktop.jpg` |
| [x] | Unmet needs lower happiness, which feeds reputation | 8 | `visitors.test.js › needs and happiness (PRD §10.2) › unmet needs and litter lower happiness and name the reasons; happiness feeds reputation` |
| [x] | Hourly incident chance per enclosure, growing with visitors and dropping with guard coverage | 8 | `visitors.test.js › incidents and guards (PRD §10.3)` (the odds, a season's count with and without guards, the animal keeps the cause); `docs/game/m08/incident-desktop.jpg` |
| [x] | Incidents notify the player, and the animal's details show the cause | 9 | A toast and an alert (M8: `game.js` `onEvents`, `alertsOf`); `gameUi.test.js › events (milestone 9) › a visitor incident shows in the alerts and in the animal’s details with its cause`; `events.test.js › visitor incidents (PRD §10.3, §13.1) › each one counts toward the year’s safety…`; `docs/game/m08/incident-desktop.jpg`; `__pawprint.incident(id, kind)` |

## §11 Economy

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | All economy numbers in one file, with simulation tests | 6 | `src/data/economy.js`; `economy.test.js › one economy file (economy.md) › …` (both); `economy.test.js › the pacing simulation on the real core › bun run sim plays the real core…`; `bun run sim` (economy.md §7) |
| [x] | ZooCoins with their symbol; income and spending categories from §11.1 | 6 | `economy.test.js › the books › income and expenses go into categories…`; `docs/game/m06/stats-money-desktop.jpg` |
| [x] | Stars from level-ups, goals, first births, awards, inspections and the happy-zoo day bonus | 6 | `economy.test.js › XP and levels › XP fills levels…`, `› the keeper’s chores… (first birth)`; `economy.test.js › goals… › always 3 active goals…`, `› yearly awards…`; `economy.test.js › the clock’s work… › the happy-zoo star…`; inspections (M9): `events.test.js › the welfare inspector (PRD §13.3) › a good grade gives stars, reputation and XP…` |
| [x] | Stars exchange for coins at a fixed rate; never the other way | 6 | `economy.test.js › loans, the exchange and a broke zoo › stars exchange for 100 Z each; coins never buy stars`; `docs/game/m06/stars-desktop.jpg` |
| [x] | 5-step price sliders with a live visitor prediction, by touch and arrow keys | 6 | `gameUi.test.js › economy and progression screens (milestone 6) › the price slider is a 0–4 range…`; `economy.test.js › visitors, prices and reputation › the 5-step slider predicts…`; `docs/game/m06/prices-desktop.jpg`. Stand prices come with the stands (M8) |
| [x] | A price slider per stand type | 8b | `visitors.test.js › a price per stand type and attraction tickets (PRD §11.2, milestone 8b) › each stand type has its own step…`, `› a save with one stands step gives every type that step…`, `› each slider predicts…`; `gameUi.test.js › … › the statistics page shows each role’s workload…` (a slider per stand type built); `docs/game/m08b/prices-stands-*.jpg`; `__pawprint.price('stands', step, kind)` |
| [x] | Attraction tickets with their own price slider; ticket income in the books | 8b | `visitors.test.js › … › attractions sell tickets: income under its own category, riders and fun follow the price`; `docs/game/m08b/prices-rides-*.jpg`, `stats-money-*.jpg` (Attraction tickets in the month's income); `__pawprint.price('tickets', step, kind)` |
| [x] | The fair price rises with reputation and star animals; neglect lowers it | 6 | `economy.test.js › visitors, prices and reputation › visitors = 14 × Appeal^0.5… the fair fee rises with appeal and reputation`; neglect from M12: `v1Gaps.test.js › neglect lowers the fair fee (PRD §11.2) › a well-kept zoo has no reasons; filth, litter, sickness, unhappiness and no stands each cut it` |
| [x] | Reputation 0–100 as paw icons, from welfare, visitors, variety, cleanliness, deaths and inspections | 6 | `economy.test.js › visitors, prices and reputation › reputation heads for welfare, visitors, variety, cleanliness and inspections…`; `docs/game/m06/stats-reputation-desktop.jpg`; the HUD's paws |
| [x] | Bank loan with monthly interest; the limit grows with zoo value | 6 | `economy.test.js › loans, the exchange and a broke zoo › the bank lends up to 5,000 + 20% of the zoo’s value…`; `economy.test.js › the books › loan interest is charged monthly…` |
| [x] | The game never ends; a broke zoo can always recover | 6 | `economy.test.js › loans, the exchange and a broke zoo › the game never ends…` |
| [x] | Shop sections: animals, food, medicine, enclosures & land, equipment, facilities, decorations, conservation, stars | 6 | `gameUi.test.js › economy and progression screens (milestone 6) › the shop has every section…`; `docs/game/m06/shop-animals-desktop.jpg`, `shop-food-desktop.jpg`, `shop-enclosures-desktop.jpg`, `shop-conservation-desktop.jpg`, `stars-desktop.jpg`. Facilities and decorations from M8: `docs/game/m08/shop-facilities-desktop.jpg`, `shop-decorations-desktop.jpg` |
| [x] | The "Get stars" dialog adds stars for free; no payments | 6 | `docs/game/m06/stars-desktop.jpg` (with the exchange); `__pawprint.open('stars')` |
| [x] | Selling animals (price from rarity, age, health, happiness) and transferring them (stars, reputation) | 6 | `economy.test.js › the market, selling and transfers › selling pays base × condition × age × 0.6…`; `docs/game/m06/sell-desktop.jpg` |
| [x] | The market refreshes weekly; bred animals can be sold | 6 | `economy.test.js › the market… › listings come from the seed and the week, refresh weekly…`, `› babies stay with their mothers… bred animals can be sold`; `docs/game/m06/shop-animals-desktop.jpg`, `market-desktop.jpg` |
| [x] | Statistics page: visitors and happiness, income and expenses (12-month charts), reputation, staff workload, food stock, welfare | 6 | `gameUi.test.js › economy and progression screens (milestone 6) › every economy screen renders…`; `docs/game/m06/stats-money-desktop.jpg`, `stats-visitors-desktop.jpg`, `stats-reputation-desktop.jpg`, `stats-staff-desktop.jpg`, `stats-food-desktop.jpg`, `stats-welfare-desktop.jpg`. The staff tab shows the work per role and the keeper until staff exist (M8) |
| [x] | Landmarks: 15–20 showpieces, 50k–500k Z, unlocked by level, capped happiness bonus | 8 | `visitors.test.js › facilities, decorations and landmarks…` (18 at 50,000–500,000 Z, levels, one of each), `› landmarks add a capped happiness bonus…`; `docs/game/m08/landmark-desktop.jpg`, `shop-decorations-desktop.jpg` |
| [x] | Conservation projects: 1,000 Z × level, reputation, a fact card, the conservation wall | 8 | M6: `economy.test.js › the storehouse and conservation (PRD §6.4, §11.9) › a conservation project costs 1,000 Z × level and gives reputation, never stars`; the wall with one pin and plaque per project funded: `gameView.test.js`; `docs/game/m08/wall-desktop.jpg` |
| [x] | Locked "Coming soon" silhouettes for species not yet built in the market (§8) | 6 | `economy.test.js › the market… › listings come from the seed and the week…` (locked and coming); `docs/game/m06/shop-animals-desktop.jpg` |

## §12 Progression

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Keeper chores earn small XP; staff work doesn't; births, new species, goals, awards and inspections earn more | 6 | `economy.test.js › XP and levels › the keeper’s chores earn small XP; births, new species and goals earn more`; `economy.test.js › goals… › yearly awards…`. Staff (M8) use `doChore` without `gainXp`; inspections (M9): `events.test.js › the welfare inspector (PRD §13.3) › a good grade gives stars, reputation and XP…` |
| [x] | Levels unlock species tiers, equipment, facilities, biomes and staff upgrades | 6 | `economy.test.js › XP and levels › levels unlock species tiers, biomes and equipment…`; facility levels: `facilityUnlock` in `economy.js` (M8); staff upgrades: better candidates by level from M12, `v1Gaps.test.js › better staff with levels (PRD §12.1) › the best quality on the hiring list rises with the level, and the level-up card lists it` |
| [x] | Level-up celebration: confetti, fanfare, unlock card; a new biome gets a ribbon-cutting | 6, 11 | `docs/game/m06/levelup-desktop.jpg`, `ribbon-desktop.jpg`; `__pawprint.levelUp(level)`. The fanfare plays with the card since M11 (`music.js` `FANFARE`) |
| [x] | A level cap once everything is unlocked; endless play after | 6 | `economy.test.js › XP and levels › a level cap at 50; XP still counts after it (endless play)` |
| [x] | Always 3 active goals giving stars and XP, replaced to fit the zoo | 6 | `economy.test.js › goals… › always 3 active goals that fit the zoo…`, `› the same zoo gets the same goals`; `docs/game/m06/goals-desktop.jpg` |
| [x] | A permanent achievements list | 6 | `economy.test.js › goals… › achievements are earned once and stay on the list`; `docs/game/m06/achievements-desktop.jpg`; landmarks and Zoopedia pages at gold count from M12 (PRD §11.9, §12.3): `v1Gaps.test.js › achievements for landmarks and the Zoopedia… › landmarks built and pages at gold (owned, bred and photographed) count` |
| [x] | Yearly zoo awards with stars and a trophy at the entrance | 6 | `economy.test.js › goals… › yearly awards grade the year: stars, 150 XP and a trophy each`; `docs/game/m06/awards-desktop.jpg`. The trophy shows in the Awards tab; the trophy shelf by the gate is mocked up in M7 and built in M8: `gameView.test.js`, `docs/game/m08/shelf-desktop.jpg` |

## §13 Events

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Escapes through broken fences: visitors panic and leave, reputation drops | 9 | `events.test.js › escapes (PRD §13.2) › only a broken fence lets animals out…`, `› one animal at a time: it waits on the path in front, reputation drops and visitors leave`, `› an animal on the loose eats and drinks nothing…`, `› a zoo left alone with broken fences has escapes…`, `› an animal on the loose is saved and loaded…`; `docs/game/m09/escape-desktop.jpg`, `escape-panel-desktop.jpg` (and phone); `__pawprint.escape(id)` |
| [x] | Catching: walk up and hold the action button; dangerous species need a guard or vet with a tranquilliser | 9 | `events.test.js › escapes (PRD §13.2) › the keeper catches it by walking up and holding the action button…`, `› guards on shift catch any animal in their zone; staff vets catch with a tranquilliser`, `› the vet called out with a tranquilliser…`; `gameUi.test.js › events (milestone 9) › an animal on the loose: its details say so…`; `docs/game/m09/catch-desktop.jpg`, `caught-desktop.jpg`, `escape-lion-desktop.jpg` (and phone); `__pawprint.catch(id, { by, ring })`, `.tranquillise(id)` |
| [x] | The yearly welfare inspector grades welfare, cleanliness and safety; stars and reputation or a fine | 9 | `events.test.js › the welfare inspector (PRD §13.3) › comes once a year…`, `› a year of play brings exactly one visit…`, `› grades welfare, cleanliness and safety…`, `› a good grade gives stars, reputation and XP; a bad one a fine…`, `› the dev helper brings the inspector now…`; `gameUi.test.js › events (milestone 9) › the inspector’s report…`; `docs/game/m09/inspector-desktop.jpg`, `inspection-desktop.jpg`, `inspection-fine-desktop.jpg` (and phone); `__pawprint.inspector({ now })` |
| [x] | Seasons change temperature; weather (sun, rain, snow, heat wave) changes visitor numbers | 9 | `events.test.js › seasons and weather (PRD §13.4) › the weather is one kind a day from the seed…`, `› seasons drive it…`, `› the weather shifts the temperature…`, `› the weather changes how many visitors come…`; `care.test.js › … › the outdoor temperature follows the months and the hour`; `docs/game/m09/snow-desktop.jpg`, `heat-desktop.jpg` (and phone); economy.md §2.7; `__pawprint.weather(id)` |
| [x] | Animals outside their comfort range lose happiness and can get heatstroke or frostbite unless sheltered | 9 | `events.test.js › seasons and weather (PRD §13.4) › animals feel it: a heat wave is too hot…; rain chills them without a shelter`, `› heatstroke and frostbite come from extremes, and the right equipment prevents them`; `care.test.js › needs and soft scoring… › temperature: outside the comfort range scores low…` |
| [x] | Real-world holidays from the device date: at least Halloween and Christmas | 9 | `events.test.js › real-world holidays (PRD §13.5) › Halloween and Christmas follow the device’s date…`; `game.js` (`holidayOfDate(new Date())`, `holiday=` in the URL); `docs/game/m09/halloween-desktop.jpg`, `christmas-desktop.jpg` (and phone); `__pawprint.holiday(id)` |
| [x] | Limited holiday decorations stay for good; visitors wear themed outfits | 9 | `events.test.js › real-world holidays (PRD §13.5) › holiday decorations are sold only during their holiday, and stay in the zoo for good`; `gameUi.test.js › events (milestone 9) › the HUD shows the day’s weather…; the shop sells holiday decorations only during the holiday`; the approved M7 outfits (`visitorLook(seed, { holiday })`) in the game (`zoo-people.js` `setHoliday`); `docs/game/m09/shop-halloween-desktop.jpg`, `halloween-desktop.jpg`, `christmas-desktop.jpg` (and phone) |

## §14 Zoopedia and photo mode

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | All 233 species listed; owned ones show facts, range, diet, lifespan, status and sound | 11 | `zoopedia.test.js › the Zoopedia (PRD §14) › lists all 233 species…`, `› an owned species’ page has its status, range, diet, lifespan, pregnancy and three facts, in English and Czech`; the page's "Hear its call" plays the species' call (`audio.play`); `docs/game/m11/zoopedia-desktop.jpg`, `zoopedia-owned-desktop.jpg`, `species-owned-desktop.jpg` (and phone); `__pawprint.zoopedia(species)` |
| [x] | Species not owned show the silhouette and where they unlock | 11 | `zoopedia.test.js › … › lists all 233 species: owned ones open, the rest with where they unlock or coming soon`; `docs/game/m11/species-locked-desktop.jpg` (level and biome), `species-soon-desktop.jpg` (coming in a later update), the grid's silhouettes in `zoopedia-desktop.jpg` |
| [x] | Bronze, silver and gold marks: own, breed, photograph | 11 | `zoopedia.test.js › … › bronze for owning (it stays after the last one leaves), silver for breeding, gold for a photo`; `docs/game/m11/species-owned-desktop.jpg`; `__pawprint.marks(species, o)` |
| [x] | Photo mode: free camera, HUD hidden; photos saved to the Zoopedia; download or share | 11 | `zoopedia.test.js › photo mode (PRD §14) › …` (the subject nearest the middle of the frame, the gold mark, the photos kept and saved, photos kept with the slot); the free camera (`camera.js` `setFree`, `turnBy`, `tiltBy`: any heading, eye level to straight down, 3–100 m); Download and Share (`platform.js` `sharePicture`: the apps' share sheet, the browser's, or a download); `docs/game/m11/photo-desktop.jpg`, `photo-taken-desktop.jpg`, `photo-dusk-desktop.jpg` (and phone); `__pawprint.photo({ shoot })` |

## §15 Onboarding and UI

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Tutorial: walk to the sheep, clean, feed and water, name it, treat it, buy a goat, set the entrance fee | 6 | `economy.test.js › the tutorial › a new zoo runs the neglected-sheep tutorial…`, `› doing each step ticks it…`; `docs/game/m06/tut-walk-desktop.jpg`, `tut-clean-…`, `tut-feed-…`, `tut-name-…`, `tut-treat-…`, `tut-goat-…`, `tut-fee-…`, `tut-done-…` |
| [x] | Tutorial reward 1,000 Z, also when skipped; the tutorial can be skipped | 6 | `economy.test.js › the tutorial › doing each step ticks it; the last one pays 1,000 Z…`, `› skipping pays the 1,000 Z all the same, once` |
| [x] | One-off tips when later features unlock | 6 | `economy.test.js › goals… › one-off tips appear when their feature unlocks, and only once`; `docs/game/m06/tip-desktop.jpg` |
| [x] | HUD: coins, stars, level and XP, date and time, speed, reputation, buttons for alerts, shop, stats, Zoopedia, menu | 4 | `gameUi.test.js › game screens › the HUD shows the new zoo…`; `docs/game/m04/walk-desktop.jpg`, `walk-phone.jpg` (level, XP and reputation are real since M6: `gameUi.test.js › economy and progression screens (milestone 6) › the HUD shows the real level, XP and reputation…`) |
| [x] | The alert feed warns before things become critical; tapping an alert quick-travels there | 5 | `care.test.js › alerts and warnings (PRD §6.2, §15.2) › alerts warn before things become critical, and point at the place`; `docs/game/m05/hungry-desktop.jpg` |

## §16 Audio

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | All audio synthesized, no files | 11 | `src/engine/audio.js`, `src/data/music.js`, `src/data/calls.js`: oscillators, a noise buffer, filters and envelopes; no audio files in the repo; `audio.test.js` |
| [x] | Positional animal calls relative to the keeper, a synth voice per body plan tuned per species | 11 | `audio.test.js` (every v1 species has a call, every plan its own voice, species of a plan differ, size lowers the pitch, call timing from a hash); the game sets the listener at the keeper facing the camera's way and plays calls through a panner that fades out by 70 m (`game.js` `sound`); the review page `/mockups/audio/` (every call, the positional demo; `docs/mockups/audio/`) |
| [x] | Calm ambient music that changes between day and night | 11 | `audio.test.js` (`compileSong`; the night song sparser and softer); `DAY` (76 bpm) and `NIGHT` (62 bpm) in `music.js`, crossfading at dusk and dawn (`game.js` `sound`); `/mockups/audio/` |
| [x] | UI sounds and a level-up fanfare | 11 | `audio.test.js` (the fanfare and every UI sound exist and are short); the game plays click, toggle, open, close, buy, error, chore, place, shutter and alert, and the fanfare with the level-up card; `/mockups/audio/` |

## §17 Art direction and drawing a big zoo

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Warm pastel palette, low warm sun, gentle haze | 2 | `docs/mockups/world/*.jpg` (day, dawn, dusk, night, rain, snow, heat); `worldScene.test.js › atmosphere › …` |
| [x] | Toy-like animals, guests, staff and props; faceted scenery | 2, 7 | M2: keeper, cart, props and scenery in `docs/mockups/world/` (`keeper-*.jpg`, `equipment-*.jpg`). M7: visitors, staff, facilities and landmarks in `docs/mockups/people/` (`visitors-*.jpg`, `staff-*.jpg`, `food-*.jpg`, `landmarks-*.jpg`); `peopleMockup.test.js` |
| [x] | Coat patterns drawn per pixel by the animal shader, crisp at any mesh density | 2 | `animals.test.js › buildAnimal › the material reads the seed from the skeleton and paints per pixel`, `› coat paint: zebra stripes, giraffe patches, lion cub spots; markings on both sides of their edges`; the body-plan mockup `/mockups/body-plans/` |
| [ ] | Quality tiers: pixel ratio, shadows, best animal mesh, visitor count; foliage sway and post-processing on High only | 10 | `src/data/quality.js` (`maxDpr`, `shadows`/`shadowMapSize`, `bestMesh`, `visitorCap`, `sway`); `drawing.test.js › detail by distance… › high close up…; the tier caps the best`; `gameView.test.js › drawing a big zoo… › full models up to the tier’s budget…` (Medium never high, Low only low); the swaying crowns (`kit.js` `SWAY_UNIFORMS`, High only). Post-processing: proposed on the world mockup in M12, awaiting review (Problems) |
| [x] | Full-detail animals up to a budget per tier (~40/80/150); staff with a smaller budget | 10 | `drawing.test.js › the budget and the priority › full models up to the tier’s budget…`, `› staff follow the same rule with a smaller budget…`; `gameView.test.js › drawing a big zoo (milestone 10, PRD §17.1) › full models up to the tier’s budget…`, `› the view of staff… › staff on shift walk…`; The perf report of a late-game zoo (1,100 animals, 110 staff; `bun scripts/big-zoo.js --phone`, `docs/game/m10/README.md`, `perf.json`): High near 945k triangles, 135 draws, shadow pass 40% of triangles; mid 1.26M, 226, 44%; overview 2.15M, 459, 54%. Medium near 638k, 133, 36%; mid 963k, 224, 43%; overview 1.84M, 458, 54%. Low near 298k, 90; mid 437k, 141; overview 753k, 240 (no shadows). Animals: 80k triangles for 14 models close up on High, none in the overview; `__pawprint.fillZoo()`, `.drawn()`, `.perf()` |
| [x] | Detail by distance with a margin; the tier caps the best resolution | 10 | `drawing.test.js › detail by distance and the margins (PRD §17.1) › high close up, then medium, then low…`, `› a resolution holds until its switch is crossed by the margin…`, `› an animal pacing across the edge of the full range doesn’t flicker…`, `› two animals at nearly the same distance… don’t swap`; `docs/game/m10/near-high.jpg` (high 3, medium 11) |
| [x] | Shadows always from the low mesh; small shadow map | 10 | `gameView.test.js › drawing a big zoo… › … the shadow comes from the low mesh` (the shadow mesh on `SHADOW_LAYER`, the drawn mesh casts none); `quality.js` (1,024 on Medium and High); the shadow pass's share in the perf report (`docs/game/m10/README.md`) |
| [x] | Priority: selected, warnings, babies, then nearest | 10 | `drawing.test.js › the budget and the priority › priority: the selected animal, then active warnings, then babies, then the nearest`; `› from the world state › animal items carry the warnings, babies and the selected animal…` |
| [x] | Instanced stand-ins further away; overview badges with icon, count and warnings | 10 | `src/scene/animals/standins.js`; `gameView.test.js › drawing a big zoo… › full models up to the tier’s budget, the rest stand-ins…`; `gameUi.test.js › drawing a big zoo (milestone 10) › the overview shows a badge per enclosure…`; `docs/game/m10/mid-*.jpg` (stand-ins), `overview-*.jpg` (badges) |
| [x] | Models fade in and out; no flicker at the edge of the detail range | 10 | `gameView.test.js › drawing a big zoo… › zoomed out to the overview no animal is drawn; zooming back in fades them in again…`; `drawing.test.js › … › an animal pacing across the edge of the full range doesn’t flicker…`; the dithered fade (`material.js` `setAnimalFade`, the stand-ins' `aFade`) |
| [x] | Sounds only from drawn animals | 11 | `view.audibleAnimals()`, `audibleOf` (`drawing.test.js › from the world state › … sounds come only from full models`); the game plays a call only for an animal drawn in full and within 70 m of the keeper (`game.js` `sound`) |
| [x] | Choosing what to draw is a pure, tested function | 10 | `src/core/drawing.js` (`chooseDrawn`, `animalItems`, `resolutionAt`, `inFrustum`); `tests/drawing.test.js` (11 tests: selection, priority, budgets, frustum, overview, hysteresis, determinism, sounds) |

## §18 Saves

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | Unlimited save slots, one zoo each, with name, date and thumbnail in the index | 1 | `slots.test.js › slot store › saves any number of zoos and lists them newest first`; `› saving into a slot overwrites it; thumbnails are kept apart from the index`; `__pawprint.slots()` |
| [x] | Saves store seeds and decisions, not generated content | 1 | `state.test.js › saves › round-trip exactly, and the world regenerates from the seed`; `› a save holds seeds and decisions only: it stays small` |
| [x] | Older saves keep loading; damaged and foreign saves are refused | 1 | `state.test.js › saves › older saves missing fields load with defaults`; `› damaged, foreign and future saves are refused with a reason` |
| [x] | Storage use is reported and the picker warns when nearly full (core) | 1 | `slots.test.js › slot store › reports storage use and warns when nearly full` |
| [x] | A full or blocked storage never crashes the game | 1 | `slots.test.js › slot store › a full or blocked storage returns an error instead of throwing` |
| [x] | Slots can be deleted, exported and imported as a file (core) | 1 | `slots.test.js › slot store › deleting a slot removes its save and thumbnail`; `› exports a slot as a file and imports it into a new slot`; `› refuses imports that are not saves` |
| [x] | Autosave every in-game day and when the app goes to the background | 4 | `session.test.js › the clock in the loop › a day boundary is reported once (for the autosave)…`; `bun scripts/game-shots.js` checks `autosaveAtMidnight` and `autosaveInBackground`; reload identical |
| [x] | The slot picker shows name, date, thumbnail and storage use | 4 | `gameUi.test.js › game screens › render…`; `docs/game/m04/slots-desktop.jpg`, `slots-phone.jpg` |
| [x] | Export, import and delete in the picker UI; the near-full warning on screen | 11 | Export, import and delete in the slot picker (since M4), now with the Zoopedia's photos (`zoopedia.test.js › photo mode › photos are kept with their slot, count toward storage, go with an export and are deleted with the slot`); the near-full warning in the picker, the pause menu and a toast after a save (`gameUi.test.js › game screens › render…` with `nearlyFull`); `docs/game/m11/slots-full-desktop.jpg`, `pause-full-desktop.jpg`, `saved-full-desktop.jpg`; `__pawprint.storage(0.86)` |
| [x] | Saves are mirrored to native storage in the apps | `tests/mirror.test.js` (copied, updated, removed, restored after a wipe, never emptied by one) | The iOS app (`mobile/`, `src/engine/mirror.js`): files under Library/saves; on a real iPad only once TestFlight runs |

## §19 Languages, settings and accessibility

| ✓ | Requirement | M | Proof |
|---|---|---|---|
| [x] | All UI text lives in a strings table, with placeholders and plurals | 1 | `strings.test.js › strings table › fills placeholders`; `› picks plural forms by count, per language rules`; `› falls back to English, then to the key` |
| [x] | English and Czech at launch, every key in both | 11 | `strings.test.js › English and Czech (PRD §19) › every key exists in both languages…`, `› each translation has the same placeholders, and Czech plurals have one, few and other forms`, `› Czech reads Czech…`; `gameUi.test.js › game screens › render in Czech with every key in the Czech table`; species names and Zoopedia facts in both (`species-strings.js`); `docs/game/m11/*-cs-desktop.jpg` |
| [x] | Settings: quality (auto-picked, changeable), music and sound volume and mute, language, controls help | 11 | `zoopedia.test.js › settings (PRD §19) › …`; `src/core/settings.js` (kept per device), the settings sheet (`zoopedia.js` `settingsSheet`) and the controls help (`gameUi.test.js › … › the controls help lists every hotkey…`); `docs/game/m11/settings-desktop.jpg`, `settings-cs-desktop.jpg`, `controls-desktop.jpg`; `__pawprint.settings(patch)` |
| [x] | Warning icons are colour-blind safe (shapes as well as colours) | 3 | `uiMockup.test.js › warning kinds each have their own shape, and critical differs from warning by fill`; `docs/mockups/ui/cvd-*-warnings-desktop.jpg` |
| [x] | Every action works by keyboard, mouse and touch (audit) | 11 | `gameUi.test.js › game screens › accessibility: every control is a real button or field with a name…`, `› accessibility, across every UI builder: actions sit only on buttons and fields…`; in every dialog the arrows move the focus by screen position (`focus.js` `spatialStep`, `zoopedia.test.js › keyboard focus by screen position`); new hotkeys Z and C, photo mode by keys, mouse (right-drag turns and tilts) and touch (buttons and sliders); the audit's findings under "Decisions to review" (M11) |

---

## Decisions to review

The milestone 1 decisions below were approved on 2026-11-07.

- **Calendar start** (M1): a new zoo starts on 1 March, year 1, at 7:00. Months carry real names and seasons
  (Dec–Feb winter, Mar–May spring, Jun–Aug summer, Sep–Nov autumn).
- **Day phases** (M1): night 20:00–5:00, dawn 5–6, day 6–19, dusk 19–20. The zoo is open 8:00–18:00. A night
  skip runs time 12× faster and stops at 6:00.
- **Map size** (M1): 240×240 tiles in 10×10 plots of 24×24. The start area is the 2×2 plots in the middle of the
  south edge (48×48 tiles), with the entrance gate facing the road in from the south. The sim assumes about 6
  enclosures per plot; check this in M6.
- **Water** (M1): 60% of seeds get a river (from the north edge, leaving by the west or east edge), 40% a lake.
  Water never comes within reach of the start area.
- **Paths** (M1): paths are derived from the placements, not stored. The gate starts the network with a
  12-tile avenue into the zoo. Footprints can't be placed over existing paths. Trees and rocks under a footprint
  are cleared, so the scene hides them; nothing is stored for that.
- **Starting layout** (M1): both Farmyard enclosures are size S, as in the economy simulation.
- **The neglected sheep** (M1): a three-year-old ewe with a mild cold. Happiness 22, health 64, food 8, water 5.
  Her enclosure has 12% cleanliness and 7 poop piles. These numbers are placeholders until the M5 animal model.
- **Animal stat bars** (M1): stored as 0–100, where 100 is full and good (`food`, `water` rather than
  hunger/thirst). The UI can still label them Hunger and Thirst.

The milestone 2 decisions below were approved on 2026-11-08.

- **Tile size** (M2): one tile is 2 m. Paths are 2 m wide, an S enclosure is 12×12 m and an XL 40×40 m; hills
  rise to 12 m.
- **Camera** (M2): the 3/4 view looks across the grid at 45° and turns in 90° steps. It looks down at about 35°
  up close and 62° in the overview. The overview draws no animal models (PRD §17.1).
- **Fences per biome** (M2):
  - Farmyard: white post and rail.
  - African Savanna: log posts with wires.
  - Asian Jungle: bamboo.
  - Polar & Tundra and Coast & Sea: a low wall with glass.
  - Wetland & Rivers: dark boardwalk rails.
  - Aviary: a net on posts.
  - Reptile & Amphibian House: the building's walls.
- **Wear** (M2):
  - A worn fence turns weathered grey; posts lean and some top rails are missing.
  - A broken fence has also lost one front section, which lies inside the enclosure.
  - A worn Aviary net turns grey-brown; a broken one has a torn flap.
- **Habitat levels** (M2):
  - Level 0: bare, trampled ground.
  - Level 1: a few biome plants.
  - Level 2: more plants and trees, glass viewing panes beside the keeper gate, and an info board.
  - Level 3: a lush habitat with a viewing deck, flower beds and a small pond.
- **Buildings** (M2):
  - The Reptile & Amphibian House has glass tanks along its back and sides and a walkway down the middle. Its roof
    lifts when the camera comes close; the game could also lift it when the keeper goes inside.
  - The Aviary is a net tent: 6 m walls and a 9.5 m mast, with birds on perches.
- **Weather and night** (M2):
  - Snow whitens every upward face. Paths keep only a dusting, as if swept, and the Reptile House floor stays dry.
  - Rain darkens and greys the world.
  - A heat wave turns grass to straw.
  - Night is blue moonlight. Path lamps glow but light nothing around them, because real lights cost too much on
    phones.
- **Bigger enclosures** (M2 review): adjacent enclosures of the same biome can be joined into one, which is how
  they grow past XL; there is no XXL (PRD §5).
- **Keeper height** (M2 review): 1.8 m.
- **The road in** (M2): a road leads off the map from the gate's outer side.
- **Mockup page text** (M2): labels in the world come from the strings table. The page's own control panel is
  dev-only English, like the body-plan mockup.

The milestone 3 decisions below were approved on 2026-11-09.

- **HUD layout** (M3):
  - Top left: level with its XP bar, coins, stars (with a + for "Get stars") and reputation as five paws. Phones show
    one paw with the number instead.
  - Top right: weather, temperature, date and time, then pause/1×/2×/3×.
  - The dock (alerts, shop, stats, Zoopedia, menu) sits bottom centre with labels on tablets and desktops, and is an
    icon column on the right on phones.
  - The three goals are listed top left; phones show only the first.
  - On touch screens the joystick is bottom left and the action button bottom right. The chore ring fills around the
    action button and over the keeper's head.
- **Layouts** (M3): the layout follows the screen's size, not the device. Phone portrait is narrower than 600 px,
  phone landscape is shorter than 500 px, tablet is narrower than 1280 px, and anything bigger is desktop. Touch
  controls are on for phone and tablet layouts. Panels open as bottom sheets on phones, as right-hand panels on
  phone landscape, tablets and desktops, and full-screen for the shop, stats, staff and Zoopedia on phones.
- **Hotkeys** (M3):
  - Movement (WASD and the arrows), the action (E and Space) and the camera (Q and R) are taken.
  - The panels are N alerts, B shop, I stats, Z Zoopedia, T quick-travel ("Go to"), C photo mode, K staff, G goals
    and M overview badges.
  - Esc or P opens the menu, or closes what's open. 0–3 set the speed.
  - Key hints show only without touch.
- **Warning icons** (M3): one shape per kind.
  - Hunger is a circle and thirst or dirty water a drop.
  - Illness is a cross and unhappiness a heart.
  - Dirt is a hexagon and a wearing fence a triangle.
  - An escape is an octagon and temperature a diamond.
  - News is a rounded square.

  A warning is outlined on a pale fill. A critical one is filled solid with a double ring, so severity reads by
  lightness as well as by hue.
- **Long text** (M3): the long-text switch stretches every word by about 35%, adds Czech accents, and formats numbers
  the Czech way (`18 450`). The real check comes when Czech arrives in milestone 11.
- **Species names and pictures** (M3):
  - Names come from `species.js` until milestone 11 moves them into the strings table.
  - Pictures are rendered from the real animal models.
  - Locked species show a silhouette of the same model.
  - Species not built yet show a silhouette of a built species with the same body plan.
  - Body plans with no builder yet (primates, snakes, fish and others) show a paw.
- **Enclosure names** (M3): a new enclosure is called "{short biome} {number}", e.g. "Savanna 2", until the player
  renames it.
- **"Get stars"** (M3, PRD §21): the dialog says "Free for now: there are no payments in Pawprint Park". It sits as
  the last shop section and also opens from the + next to the stars. The once-a-day limit and the
  achievements question stay open.
- **Selling an enclosure** (M3): only an empty enclosure can be sold; the dialog says so and shows the refund.
- **Quick-travel** (M3): tapping an alert, a badge's "Go there" or a place in the "Go to" list (T) shows a "Going to …"
  banner with Stop, and a pin on the destination seen from the overview.
- **Statistics charts** (M3): income is blue and expenses orange. Those two, plus aqua, passed the colour-vision
  check on the panel colour. Every chart has a legend or a title, and each value has a hover title.
- **Slot thumbnails** (M3): the mockup draws a small map of each zoo's seed. The game will save a real screenshot
  with each slot (`thumbnail` in the slot store).
- **Mockup page text** (M3): the dev panel is English only, like the other mockups. Everything inside the stage comes
  from the strings table.

The milestone 4 decisions below were approved on 2026-11-17.

- **Starting a game** (M4): the game continues the zoo played last. Without one, it asks for the zoo's name over a
  preview of the new zoo, whose seed is picked at random. "New zoo" in the slot picker does the same. The title screen
  (and the pause menu's "Back to the title") is gone; the pause menu leads to the slot picker instead.
- **Where the keeper walks** (M4): on the zoo's own land (unlocked, dry, slopes up to 1.2 height per tile) and outside
  every footprint, so not into enclosures until milestone 5 opens their keeper gates. The keeper walks at 5 m/s in real
  time whatever the game speed, also while paused at speed 0; only the menus stop everything. The keeper starts on the
  avenue, eight tiles in from the gate, and the position is saved (`keeper` in the state).
- **Camera** (M4): close up the camera is 34 m from the keeper. Past 110 m it is the overview: it lets go of the keeper,
  WASD and the joystick pan instead of walking, and a tap picks an enclosure instead of walking. V (or the map button)
  jumps between the keeper and a 300 m overview. Dragging pans at any distance; walking brings the camera back.
- **Camera buttons** (M4): turn left, overview and turn right sit in a small group bottom right on desktops and tablets
  (above the action button on touch) and in a column on the left on phones, because touch has no Q and R. The mockup
  had no camera buttons.
- **Build mode keys** (M4): R rotates the ghost (as in the mockup), so in build mode the camera turns with Q and E.
  M moves and X sells the picked enclosure; Enter places or finishes; Esc cancels.
- **Placing by mouse and touch** (M4): with a mouse the ghost follows the pointer and a click places it. On touch the
  ghost stays in the middle of the view as you drag the map, a tap moves it to the tapped spot, and the Place button
  builds it. Keys pan the view under the ghost.
- **Picking things** (M4): in the overview, a tap or click on an enclosure (or Enter on the one in the middle) picks it,
  showing rotate, move, sell and done. The entrance gate can't move; only enclosures can be sold.
- **Moving** (M4): moving or turning is free. A moved placement goes last in the path replay order, and a move or a sale
  that would leave something without a path is refused ("Something would lose its path").
- **Selling** (M4): an empty enclosure pays back half its coin price (`sellRefund` 0.5 in `economy.js`); its stars are
  not paid back. Milestone 6 may change this.
- **Prices** (M4): enclosures and plots cost what economy.md §3.5 says. A new zoo has no stars, so the "Get stars"
  dialog (approved in M3) is in now with its free packs (25, 100, 500); the exchange to coins waits for milestone 6.
- **The shop** (M4): only the Enclosures section (biome, size, land) and "Get stars" are in; the other sections come
  with their systems. The dock's Alerts, Statistics and Zoopedia buttons are there but disabled ("Coming soon"), and so
  is Settings in the pause menu.
- **HUD placeholders** (M4): level 1 with 0 of 30 XP, reputation 50, sunny weather and a temperature by season (spring
  14 °C) until milestones 6 and 9.
- **Day and night** (M4): the colours blend between the approved dawn, day, dusk and night looks by the hour (night
  until 4:48, dawn at 5:36, day 6:48–18:36, dusk at 19:24, night from 20:12). The sun travels one arc through the
  day: it rises in the east, passes 66° high in the south around 12:30 and sets in the west. The arc passes through
  the dawn and dusk looks' directions and close to the approved afternoon one (around 17:00). The moon keeps the
  night look's direction. The light dims almost to nothing at 5:12 and 19:48 while it passes from the moon to the
  sun and back, so shadows never jump (review: before this, they swung across in a few seconds at dawn and dusk).
  "Skip to morning" (F, or the moon button next to the speeds) shows only at night.
- **Pausing** (M4): the pause menu, slots, naming and controls stop the clock everywhere; the shop and "Get stars" stop
  it on phones, where they fill the screen.
- **Autosave** (M4): every in-game day, when the app goes to the background, and when the page closes. Each save keeps a
  192×120 JPEG of the view as the slot's thumbnail (about 5–8 KB). The slot picker shows "Day N", counted from the day
  the zoo opened.
- **The map's edge** (M4): where the edge stands above the land outside, a 40 m grassy slope now runs down to it,
  instead of an upright earth wall. From the game's 300 m overview the walls showed as a speckled dark seam (seen
  almost edge-on). Where the edge dips below (a river leaving the map) the wall stays.


The milestone 5 decisions below were approved on 2026-11-17.

- **Species numbers** (M5): `src/data/animals.js` holds each v1 species' space, group size, comfort temperature,
  drink or swim, food and portions, enrichment, lifespan, maturity, gestation, litter and contact, written from
  general zoo knowledge; check them with the species texts in M11. Time scales one real month to one in-game month
  (a lion carries 3.6 months, about 50 minutes of play; an elephant 21 months). Big litters are capped (pigs 4–8,
  iguanas 4–8, chickens 3–6 eggs).
- **Compatibility** (M5, PRD §21): the same species always gets along; a predator (lion, tiger, polar bear, Komodo
  dragon, arctic fox) never shares with another species; other species from the same biome are "good with", from
  different biomes "neutral". In a "never" pair a fight can break out each hour (4%): the weaker animal (size, then
  predator, then health) is injured, or dies if already weak.
- **The care simulation** (M5): it runs once per in-game hour (every 5 seconds at 1×), with a daily part at
  midnight. Every rate is in `CARE`. Animals eat when their food bar is below 60% (below 85% when the feeder holds
  more than 1.5 days' food, which is how they get overfed); food is fresh for a day, stale until two, then rotten. A
  starving, thirsty, ill animal dies in about four days (8 minutes at 1×).
- **The tutorial keeps animals alive** (M5): while `flags.tutorial` is `active`, illnesses don't get worse and health
  stays above 15%, so a new player can't lose the neglected sheep while learning. M6 ends the tutorial.
- **Feeding** (M5): "Fill the feeder" tops each food up to today's need. Pressing it again on a full feeder adds
  another day's worth (up to three days), shown as "Add more food" and offered last. Food comes straight from the
  storehouse; the keeper doesn't carry it. A new zoo's storehouse holds 20 hay, 10 vegetables, 10 pellets and one cold
  remedy. The shop's Food and Medicine sections are in now (bulk +10 and +50); storehouse capacity and expiry come in
  M6.
- **Medicine** (M5): six over-the-counter medicines (the mockup's five plus a first-aid kit for injuries,
  infections, heatstroke, frostbite and stiff joints), 30 Z a dose. Only mild cases take them.
- **The vet** (M5): a call-out costs 250 + 50 × tier and arrives 4 in-game hours later. Each visit counts toward the
  visits the illness needs (1–2, one more if it was critical); a critical case drops to serious at the first visit.
  Between visits the next check is due a day later, and the illness doesn't worsen while it is less than a day
  overdue. Every visit is a new call-out until vets on staff arrive (M8).
- **Death** (M5): from health reaching zero, from three days critical without a vet, from old age (past the lifespan,
  8% a day), or in a fight. The notice names the cause; the Remembered list is in the pause menu until the zoo records
  arrive (M6).
- **The keeper inside enclosures** (M5): enclosures open to the keeper through their keeper gate; the fence ring of
  tiles and the pool block. Chores need the keeper within 1.7 tiles of the feeder, water point or pile, inside the
  enclosure for cleaning, medicine and petting, and within reach of the fence (inside or out) for repairs. In the
  Reptile House the bowls are anywhere inside. The keeper also enters the enclosures of dangerous animals; they only
  take treats through a chute.
- **Chore controls** (M5): one press of E, Space or the action button starts the most urgent chore in reach; the ring
  fills over 1–2 seconds and walking cancels it. The mockup's "Hold E" prompt became "E Fill the feeder" (or why it
  can't be done), because holding a key for every chore was tiring. Pet, brush, treat and medicine are also buttons
  in the animal's panel.
- **Equipment** (M5): bought in the shop's Equipment section for one enclosure (the one picked with "Add equipment"
  in its panel) and placed automatically: the first feeder and water point in the back corners, a chute on the back
  fence, everything else on a grid of free spots. Slots: S 4, M 6, L 8, XL 9. A pool costs 700 Z, a climbing frame
  500 and a chute 300 (economy.md had no price). Water biomes already have a pool; the Reptile House takes no
  equipment. Equipment can't be sold yet.
- **Temperature** (M5): the outdoor temperature follows monthly means (1 °C in January to 24 °C in July) with a daily
  swing of ±4 °C; the HUD shows it. Polar enclosures feel 8 °C colder, coast 2 °C; the Reptile House is 28 °C.
  Heaters warm by 12 °C, coolers cool by 10, shelters 4 either way, pools cool by 3. Weather adds to it in M9.
  *Done in M9:* the day's weather shifts it (Decisions, M9).
- **The enclosure panel** (M5): there was no enclosure panel in the mockup. It is a side sheet built from the
  approved parts (stat bars, chips, the place list): animals, care, the feeder, equipment and the habitat level, with
  Go there, Add equipment and Upgrade. It opens from an animal's panel, the "Details" button (I) in the overview, and
  the "Go to" list.
- **Behaviour** (M5): the four built poses are driven by `activityOf`. Running is the walk played twice as fast,
  drinking is the eat pose at the water point, and playing is short dashes around the toy. Diurnal animals sleep
  21:00–5:00, nocturnal ones (Malayan tapir, red panda) 7:00–17:00; babies nap.
- **Life stages** (M5): babies for the first 35% of the time to maturity (the baby model), juveniles until mature
  (the adult model at 75% size), elderly in the last fifth of the lifespan.
- **Alerts** (M5): derived every in-game hour; critical ones first. The feed lists up to 40. Visitors' happiness
  driver is a calm placeholder (90%, 75% for shy animals) until visitors arrive in M8.
- **Breeding** (M5): eligible pairs (both adult, happiness 60% or more, allowed, not seriously ill) mate with a 20%
  chance a day; the mother rests a week after a birth. The player names the first baby of a litter; the others keep
  their suggested names.

The milestone 5b decisions below were approved on 2026-11-17.

- **What is stored** (M5b): only the decision. Every part but the first carries `joined` (the first part's id). The
  first part, the head, holds the shared care, name and habitat level, and its id is the joined enclosure's id for the
  animals, alerts, chores and panels. Each part keeps its own footprint, door, path and equipment (where each piece
  stands). Saves from before load unchanged; a part whose head is missing stands on its own again.
- **Which enclosures join** (M5b): the same biome; any part of one sharing at least 4 tiles of a side with any part
  of the other (a corner doesn't count; an S has 6); not the Reptile House or the Aviary (their walls and nets are
  buildings); and no animals that must never live together (a predator and another species). Joining is free. Three
  or more join one at a time, which is how enclosures grow past XL.
- **The path rules** (M5b): unchanged. Two footprints can already be built side by side (`canPlace` only refuses
  overlaps and path tiles), and each part keeps its own door and route. Joined parts can't move or be sold
  (`build.reason.joined`: split it first); moving one would have to move or break the other.
- **Merging** (M5b): the first enclosure picked leads (its id and name; the other's name if it had none).
  Cleanliness, water and water quality are averaged by ground; the fence is as good as the weaker one, and broken if
  either is; the feeders' food adds up (the older food's time counts); the poop piles move over and scatter over the
  whole ground (a pile picks its part from its number, weighted by area). The habitat level is the bigger
  enclosure's (equal ground: the first picked), so joining a small new pen to an upgraded one doesn't lose the
  upgrade. The other's animals move in.
- **One enclosure** (M5b): needs use the whole ground (space, overcrowding), the equipment of every part (enrichment,
  heaters and coolers, pools), and its places add up. New equipment goes into the first part with a free place. An
  upgrade costs 1×, 2× or 4× the parts' prices added up. The feeders, water points and piles of every part are in
  reach for chores. The keeper walks across: the shared fence's tiles open up, except the corners where the outer
  fence still runs.
- **Splitting** (M5b): Split takes the joined enclosure apart into all its parts (not one part off; joining again is
  quick). Each part keeps its own equipment and gets the shared cleanliness, water and fence and the habitat level;
  the piles stay where they lie; the food divides by feeders; the head keeps the name. The animals stay in the first
  part when they fit its ground; otherwise each species moves as one group, the roomiest first, to the part with the
  most room left. A split is refused when a part has no feeder or water point of its own, or a species fits nowhere.
  Every part keeping the level means a small pen joined to an upgraded one and split again gains its level cheaply
  (at most 2,100 Z for an S); not guarded against.
- **The look** (M5b): the fence comes down along the shared side; where a fence runs into the opening it goes on to
  the edge to meet the neighbour's, so there's no gap at the seam; the trampled edge of a level-0 ground stops there.
  Each part keeps its own ground pattern. Animals spawn and wander over every part and use every part's feeders,
  water points and toys. The selection highlights every part. Proof: the world mockup's `focus=joined` (above).
- **Controls** (M5b): picking an enclosure in build mode offers Join (J) and, for a joined one, Split (U). Join picks
  the first neighbour that can join; J (or Next) steps through the neighbours, each green with "Can join" or red with
  the reason; Enter or the Join button joins. A mouse points at the neighbour and clicks to join; a tap picks it and
  the Join button confirms. Rotate and Move are disabled for a joined part; Sell explains why it can't.
- **The enclosure panel** (M5b): a line under the title gives the ground in m², and for a joined enclosure its parts
  ("Joined from 2 enclosures (Small + Small) · 288 m²").

The milestone 6 decisions below were approved on 2026-11-17.

- **The economy file** (M6): every number is in `src/data/economy.js` and matches economy.md, which now explains
  the new ones: per-species animal prices inside the tier bands, unlock levels for biomes (Farmyard 1, Savanna 2,
  Wetland 3, Polar and the Reptile House 4, Asian Jungle 5, Coast 6, Aviary 8), equipment (shelter 2, climbing frame
  3, chute and pool 4, heater and cooler 6), facilities (for M8), the golf cart (8), conservation (6) and four
  storehouse upgrades (3, 7, 12, 20); goals, achievements and awards. A species needs its tier's level and its biome's.
- **Pacing on the real core** (M6, PRD §21): `bun run sim` now plays the real zoo. Results and gaps are in
  economy.md §7: the first 10 hours meet the targets except the first tier 3 species (4.9 h instead of 1 h); later,
  levels run about 20% late and the big species wait on coins. Not tuned yet: staff and stands (M8) change both, so
  the numbers stay as economy.md had them until the M8 rerun (see Problems).
- **The care fixes the simulation found** (M6): an animal that eats one portion a day used to eat whenever it fell
  below 60% and so ate about 2.5 portions a day, which counted as overfeeding; now only snacks (eating when not
  hungry, from an overflowing feeder or greed) count. Topping up a feeder now freshens it by portions (before, food
  topped up every day still went rotten two days after the first fill). Both changed what M5 approved.
- **Visitors before M8** (M6): the whole crowd is a count: economy.md's visitors a day, a tenth arriving each open
  hour and paying the fee at the gate. Visitor happiness is 60 plus the price step until visitors get needs (M8);
  the last inspection counts as 50 until inspections (M9); every day is sunny until weather (M9). *Done in M9:* the
  inspector's score and the day's weather (Decisions, M9).
- **The fair price** (M6, PRD §11.2): economy.md's 4 + 0.15 × √Appeal, times a small reputation factor (0.9 at
  reputation 0, 1.1 at 100, exactly economy.md's fee at 50), so the fee rises with reputation as the PRD says. Appeal
  carries rare animals and happiness, so neglect lowers it. Fees are whole coins.
- **Prices** (M6): there was no prices screen in the mockup. The entrance fee's slider is a dialog built from the
  approved parts (the settings slider, the price rows): 5 steps from very cheap to expensive, a live prediction of
  visitors a day and the change against now, and every step's fee and visitors. It opens from the statistics page's
  Money tab ("Set prices") and the tutorial's last step; touch, mouse and the arrow keys move it, Enter sets it.
- **Reputation** (M6): starts at 30 (the neglected zoo). Welfare is each animal's happiness or health, whichever is
  lower. Conservation projects and transfers add their reputation at once and keep it in the target for a year,
  fading, so the daily drift doesn't take it back. In debt the target is 15 lower; that's the "reputation sinks" of
  PRD §11.4.
- **Bankruptcy** (M6): coins can go below zero (upkeep and interest still come); buying stops; the zoo recovers by
  exchanging stars, selling or transferring animals, or borrowing (500 Z steps, from the Money tab). Staff leaving
  comes with staff (M8).
- **The market** (M6): 8 listings a week (a week is 7 days, the same as a month), weighted toward common species,
  plus the next two species to unlock and one species not built yet, as silhouettes ("Coming soon", with its level).
  Listing names come from a seeded shuffle, none twice a week. During the tutorial the first two listings are a goat
  pair. Buying asks which enclosure, each with its fit (good, another biome, never, Reptile House only); "never" and
  the wrong side of the Reptile House are refused. Market animals are juveniles (10% dearer) or adults.
- **Moving, selling, transferring** (M6): the animal panel's Move, Sell and Partner zoo buttons now work. Babies
  can't leave their mothers and the tutorial's sheep stays while the tutorial runs. Zoo-born animals old enough to
  leave are listed in the shop's Animals section with Sell and Transfer.
- **The shop** (M6): every section from the mockup is there; Facilities and Decorations are disabled ("Coming soon")
  until M8 builds them. Locked biomes, equipment and storehouse upgrades show "Level N". The storehouse upgrade sits in
  the Food section. The Conservation section opens at level 6. "Get stars" now has the exchange (a stepper, then
  "Get N Z").
- **Free star packs** (M6, PRD §21): still free and unlimited, as M3 decided. Not changed.
- **Goals** (M6): three at once, picked by the seed from what fits the zoo (owning, breeding and opening a biome
  most often), never two of a kind; 3–5 stars and 60 + 10 × level XP each. A goal still open after 21 days makes way
  for a new one: in the simulation, goals out of reach (a monthly profit, reputation 90) otherwise blocked all three
  slots for hours.
- **Achievements and awards** (M6): 20 achievements; four yearly awards (welfare, visitors, conservation,
  cleanliness) with bronze, silver and gold by the year's averages. Both live in the goals sheet (G), whose tabs are
  Goals, Achievements and Awards; the HUD's level button opens the achievements.
- **The tutorial** (M6): its seven steps (from the M3 mockup) in a panel top left while it runs, each ticked as
  soon as it's true, in any order; the panel highlights the first not done. A pointer marks the sheep's pen, her
  feeder or the sheep; for the goat and the fee the Shop or Statistics button in the dock glows. Skip pays the same
  1,000 Z. Animals stay alive while it runs (M5).
- **Tips** (M6): ten one-off tips (goals, the market, joining, upgrades, the storehouse, the exchange, a loan, the
  transfer, conservation, the golf cart), each once, when its feature unlocks; never during the first seconds of a
  session or while the keeper is busy.
- **Level-ups** (M6): several level-ups at once show as one card (the last level, all the stars, every unlock). A new
  biome's "Great!" leads to its ribbon cutting, whose button opens the shop's Enclosures section on that biome. The
  fanfare comes with the audio (M11).
- **The golf cart** (M6): at level 8 quick-travel goes by cart, 1.6× faster, with the keeper seated (the approved M2
  cart model). Walking stays on foot.
- **XP** (M6): the keeper's chores give the XP in `CHORES` (economy.md §5); the toast shows it ("+2 XP"). Staff (M8)
  will use the same chores without XP.


### Milestone 7: people and buildings mockup

- **How people are drawn** (M7): one rounded figure for everyone, sized by age (kids are about 0.6 of an adult's
  height with a 1.4× head), thickened by girth, coloured per person (skin, top, bottom, hair, shoes, accent), plus
  the items they wear or carry. The crowd is one instanced mesh for the figure and one per item kind, with the limbs
  posed in the vertex shader. So a crowd costs about 14 draw calls per pass whatever its size, and walking costs no
  CPU per person. The figure is 1,422 triangles on High and 826 on Low.
- **Visitor caps** (M7, PRD §10.1): 40 on Low, 80 on Medium, 150 on High (`visitorCap` in `quality.js`). The mix of
  visitors: 26% kids, 10% teens, 48% adults, 16% older visitors.
- **Poses** (M7): walk, idle and sit, plus `cheer` (both arms up, for a wowed visitor) and `work` (an arm sweeps or
  scoops, for staff at a chore). A tired visitor sits.
- **Emotion icons** (M7, PRD §10.1): a speech bubble with a dark outline and a glyph that differs per emotion, so it
  reads without colour. Happy is a smile, wowed starry eyes, hungry a bowl, thirsty a drop, toilet "WC", tired a
  moon, bored a flat face, disgusted a wavy mouth. Bubbles grow with the camera's distance (up to 3.2×) so they stay
  readable over a crowd.
- **Holiday outfits** (M7, PRD §13.5): about three in four visitors dress up (older visitors less often).
  - Halloween: witch hats, pumpkin heads (kids), cat ears, horns, skeleton tops and capes.
  - Christmas: Santa and elf hats, antlers, beanies, scarves and jumpers in red, green and white.
- **Staff uniforms** (M7, PRD §9): each role has its own colour and something in hand.
  - Caretaker: olive shirt, green overalls, a bush hat and a bucket.
  - Janitor: blue, with a hi-vis vest, a broom and a bin bag.
  - Guard: navy, with a peaked cap, a badge and a radio.
  - Vet: a white coat over teal scrubs, a stethoscope and a bag with a green cross (not red, which is a protected
    emblem).
  - The welfare inspector: a grey suit, a bowler hat, a red tie, glasses, a lanyard and a clipboard.
- **Kids' attractions** (M7, PRD §11.5): the playground (slide, swings, seesaw, climbing dome, spring rider) and a
  new **carousel** facility: 3,000 Z, 150 Z a month, level 8 (added to `economy.js`).
- **Stands wear giant signs** (M7): a cup on the coffee stand, a hotdog, a lemonade cup, an ice cream cone, a plate
  on the restaurant, a plush panda on the souvenir shop, so each reads without text. The show arena is a sea lion
  pool with a curved stand, and a real sea lion on its stage.
- **Landmarks** (M7, PRD §11.9): 18, priced from 50,000 to 500,000 Z with unlock levels 10–45, in `ECONOMY.landmarks`.
  They are: clock tower, topiary garden, jungle gate, windmill, fountain plaza, lighthouse, lookout tower, bronze
  giraffe, pagoda garden, dinosaur skeleton, giant panda statue, palm house, elephant fountain, balloon ride, rainbow
  bridge, big wheel, light show and the golden ark. The four from the M3 shop mockup keep their prices. Statues use
  the animal builder's own models in stone, bronze, gold or clipped hedge; the panda statue keeps its black and
  white coat. M8 sets the happiness bonus and its cap.
- **Decorations** (M7): ten everyday ones (flower bed, bush, tree, planter, hedge, boulders, fountain, lion statue,
  elephant statue, bird bath) and six per holiday:
  - Halloween: pumpkin pile, spooky lantern, scarecrow, graves, spooky tree, bat arch.
  - Christmas: tree, snowman, presents, candy canes, light arch, light-up reindeer.
  The M3 shop's single "Statue" becomes the lion and elephant statues. Lights are unlit colours, so they glow at
  night.
- **Trophies** (M7, PRD §12.4): a cup on a wooden base. The award's emblem sits on top (a heart for welfare, a
  person for visitors, a leaf for conservation, a sparkle for the cleanest zoo), with a band of its colour on the
  base. Bronze, silver and gold differ in metal and size.
- **The trophy shelf** (M7): a roofed, glass-fronted cabinet by the gate with three shelves of four. Proposed for
  M8: when there are more than 12, it shows the 12 newest.
- **The conservation wall** (M7, PRD §11.9): a stone wall with a painted world map, a numbered pin at each funded
  project and a plaque naming it. Proposed for M8: one pin and one plaque per project, however often it was funded.
- **Litter** (M7): napkins, cups, cans, paper, banana peels and wrappers at 1.6× life size, so they read from the
  game's camera; an overflowing bin spills over.
- **Footprints** (M7): facilities and landmarks have footprints in tiles (`FACILITY_SIZES`, `LANDMARK_SIZES`) from
  1×1 (bin, bench) to 9×8 (the show arena). M8 moves them into `FOOTPRINTS`, so the path rules place them.
  *Done in M7b:* they are in `FOOTPRINTS` now (see M7b).

### Milestone 7b: people and buildings mockup follow-up

- **Triangle budgets** (M7b), per piece on High and Low, statues included (`PIECE_BUDGETS` in `landmarks.js`, a test
  per kind; Medium stays within High's):
  - landmarks 8,000 and 4,000 (the milestone's numbers); the heaviest is now the topiary garden, 6,420 and 3,156;
  - facilities 3,000 and 2,000 (the show arena with its sea lion is the heaviest, 2,529 and 1,604);
  - decorations 600 and 400; holiday decorations 800 and 600; trophies 900 and 600;
  - the trophy shelf 5,000 with its 12 trophies, on every tier (4,470).
- **Statues** (M7b): the animal builder's Low-detail model (about 2,400–3,700 triangles), posed standing, frozen into
  a plain mesh (no skeleton, no skinning, culled by its bounds) and thinned with meshoptimizer's simplifier, which
  ships inside three (`three/examples/jsm/libs`), so there is no new dependency. Each statue asks for its triangles
  on Low; High gets twice that and Medium one and a half times, capped at the full model: 550 each for the ark's four
  animals, 600 for each topiary, 700 for the sea lion, 2,200 for the bronze giraffe and elephant, 2,400 for the
  panda. Geometry is cached per species and count, so the ark's two giraffes share one. The panda keeps its coat
  (the animal material works without a skeleton). The simplifier's WebAssembly loads asynchronously, so a page
  awaits `statuesReady` once before building; building itself stays synchronous.
- **Fewer segments** (M7b): pieces use `shapes.js`, whose round shapes scale their segments with the tier: 0.8 of
  the asked count on High, 0.65 on Medium, 0.5 on Low, never below 6 (counts of 6 or fewer are shapes of their own:
  square posts, three-sided cones). The trophies on the shelf use 0.35 on every tier (small, behind glass). An
  icosahedron of detail 1 drops to 0 below High (the topiary's hedges: 80 faces to 20). The rainbow bridge's steps
  thin out the same way (16 on the asked count). Faces lying on the ground and facing down are removed.
- **The palm house's front wing** (M7b): glass walls in a white frame (rails top and bottom, posts along the sides),
  like the dome; the door stays white.
- **Footprints and lamps** (M7b): `FOOTPRINTS` holds the gate, the 14 facilities and the 18 landmarks, each with a
  `group` (`gate`, `facility`, `landmark`); `kindsOf(group)` lists a group in the shop's order and `FACILITIES` and
  `LANDMARKS` come from it. A placement's `kind` is the facility's or landmark's id (like `storehouse` already was),
  so the path rules route to their doors with no change. The world scene draws the enclosures, the gate and the
  storehouse; other facilities and landmarks only take their tiles there (trees and lamps keep clear, lamps keep off
  their doors), and `buildPiece` draws them. Things that aren't placements in the mockup (trophies, the wall, the
  shelf, decorations, the plaza's benches) are passed as `reserved` tiles. The lamps show again, and the screenshots
  add `food-night` and `landmarks-night`.
- **Open for M8**: decorations, holiday decorations, trophies, the wall and the shelf have no footprints yet. M8
  decides whether decorations sit on the grid (footprints in `FOOTPRINTS`) or freely between paths.

### Milestone 8: staff and visitors

The milestone 8 decisions below were approved on 2026-11-28.

- **Work zones** (M8, PRD §9): each person works in chosen enclosures or the whole zoo, picked in a side sheet
  (Whole zoo, then a switch per enclosure). The M3 mockup's named, coloured zones shared by several people are left
  for later. Janitors clean the toilets and pick up litter zoo-wide; their zone limits fence repairs. A guard covers
  the enclosures nearest the first one in their zone (or the gate), as many as their capacity.
  *Done in M8b:* named, coloured work areas shared by several people (see M8b).
- **Shifts** (M8): day 6:00–18:00, night 18:00–6:00. Each staff quarters has 6 beds for night staff; selling the
  quarters puts the extra night staff back on days.
- **Candidates** (M8, economy.md §3.3): 3 per role a week from the seed and the week, quality 1–5 (25%, 30%, 25%,
  14%, 6%), speed 0.8–1.25. The wage is the role's band by quality, ±10% for speed, in 5s. Hiring is free; the wage
  is paid on the 1st of each month (a part month for someone new), in hiring order while the coins last. Roles
  unlock at levels 3 (caretaker), 4 (janitor), 6 (guard) and 9 (vet).
- **Capacity** (M8): caretakers and janitors do 30–70 work points a day by quality, times speed, spread over their
  shift (a carry-over of at most half a day). Guards cover 4–7 enclosures, vets look after 25–55 animals. Unpaid staff
  work at 60%. The workload is a daily estimate per role (feeding, water, poop, cleaning; fence wear, litter,
  toilets; enclosures with animals; animals), and the hint asks for enough of a typical candidate to cover it.
- **Staff do the keeper's chores** (M8): through `doChore` (and the vet's `vetVisit`, with no call-out fee), so food
  comes from the storehouse and nothing earns XP. The keeper gets two new chores for the visitors' mess: cleaning the
  toilets (at their door) and picking up litter (10 pieces, anywhere outside an enclosure).
- **The crowd** (M8, PRD §10): visitors stay 3 hours; the crowd in the zoo is the last three hours' arrivals. Each
  need scores from a floor (food 40, drinks 40, toilets 35, rest 45, fun 55: animals alone are some fun) up to 100 when
  the facilities serve the day's visitors: a stand 250 a day (a restaurant 500), a toilet 300 (less when dirty), a
  bench 40, a tree or bush 25, a playground or carousel 300, the show arena 800. Happiness is their weighted average
  (food and drinks 20% each, toilets 20%, rest 15%, fun 25%) plus the prices, less litter, plus landmarks (+1 each,
  at most +5) and decorations (+0.2 each, at most +3). It replaces the flat 60 in the reputation.
- **Stands** (M8, economy.md §2.4): one price slider for all the stands, next to the entrance fee's (PRD §11.2 asks
  for one per stand type; one is simpler and the M3 mockup has a single Prices dialog). Its step changes how many
  buy and half its happiness effect. 40% of each sale is the goods (a new expense, "Stock for the stands").
  *Done in M8b:* a slider per stand type, and attraction tickets (see M8b).
- **Litter and toilets** (M8): 0.08 pieces per visitor, 85% caught where bins serve the crowd (150 visitors a bin);
  a tenth of the litter blows away each night. Litter lowers visitor happiness and the zoo's cleanliness. Toilets
  lose 12 points of cleanliness per 100 visits per toilet.
- **Incidents** (M8, PRD §10.3): each open hour, each enclosure with animals has 0.4% × (visitors in the zoo / 100)
  of a chance, at most 4%, cut by 85% where a guard covers it. Feeding (health −8, sometimes a stomach bug), litter
  thrown in (cleanliness −15) or banging on the glass (happiness −15); the animal keeps the cause (`incident`), the
  alert feed and a notice say what happened.
- **Emotion icons** (M8): the walking sample shows the crowd's mix (unmet needs, litter, rare animals and babies for
  wowed); about 45% of the sample shows an icon at a time.
- **Decorations** (M8, the M7b open question): on the grid, 1×1 (a hedge 2×1, the fountain and the elephant statue
  2×2), with no path, so they fit anywhere free. Prices 30–3,000 Z, unlocking at levels 1–9.
- **Decorating the gate** (M8, PRD §3): decorations need no path, so they can go right beside the gate, and the
  jungle gate landmark is the themed gate. A style picker for the gate itself would be a new visual with no mockup.
- **The entrance** (M8): the conservation wall and the trophy shelf stand west of the gate's avenue, facing it, in
  every new zoo; they can't move or be sold. Older zoos get them when they load, where the ground is still free.
- **Holiday decorations** stay in the mockup until M9 brings the holidays. *Done in M9:* in the shop during their
  holiday (Decorations, M9).
- **Tuning** (M8, the M6 Problem "Pacing gaps"): goal XP 100 + 20 × level (was 60 + 10 × level), the visitor
  constant 14 (was 12), the happy-zoo star on every second happy day (was every one). economy.md §7 has the run and
  §8 the variants tried.

### Milestone 8b: work areas, stand prices and attraction tickets

The milestone 8b decisions below were approved on 2026-11-29.

- **Work areas** (M8b, PRD §9, the approved M3 zones screen): up to 8 areas, one per colour (the mockup's orange,
  blue and purple first), each with a name of up to 24 characters. An enclosure may be in several areas. A person
  works in one area, in enclosures picked just for them (M8's picker, now under "Or on their own"), or in the whole
  zoo; choosing one drops the others. An area with no enclosures works like the whole zoo, and its sheet says so.
  The sheet is titled "Work areas" (the mockup said "Work zones", which the person's own sheet keeps). It opens over
  the overview, centred on the area being edited (shifted up on phones, where the sheet covers the lower half), with
  that area tinted strongly and the others faintly; Done or Back returns to the close-up view if that's where it
  started. Enclosures are tapped on the map or switched in the sheet's list (keyboard). Deleting an area is at once,
  without a confirmation, and a toast says its people now work in the whole zoo.
- **Enclosures that go** (M8b): a sold enclosure leaves every area and everyone's picked enclosures; an enclosure
  joined into another leaves its areas, and the joined enclosure stays in the head's. A split doesn't put the parts
  back into areas.
- **A price per stand type** (M8b, PRD §11.2): the Prices dialog has three tabs, Entrance, Stands and Rides, each
  with a slider per kind built (none built: a hint to build them). Each slider shows the price, about how many buy a
  day and the change against today's step, and for stands the happiness it makes. The stands' effect on happiness is
  half the step's, averaged over the stands built. A version-4 save's one stands step goes to every type.
- **Fair prices follow reputation** (M8b, PRD §11.2 "the fair price rises with reputation"): stand and ticket prices
  are × (1 + 0.1 × (reputation − 50) / 50), ±10% like the entrance fee. Star animals raise only the entrance fee
  (through appeal).
- **Attraction tickets** (M8b, economy.md §2.4): fair tickets 2 Z (playground), 3 Z (carousel) and 6 Z (show arena);
  40%, 35% and 30% of visitors ride at the fair price, up to what each one entertains a day. The step changes how
  many ride and, with them, the fun the ride gives (its effect on happiness goes through the fun need, not directly).
  Tickets have no goods. Their income is its own category, "Attraction tickets" (`rides`).
- **The simulation** (M8b): the greedy profile sets every stand type and ride to its price step too. Tickets bring
  level 50 forward from 82 to 74 hours; nothing was tuned (economy.md §7, §8).

### Milestone 9: events

The milestone 9 decisions below were approved on 2026-11-29.

- **Weather** (M9, PRD §13.4): one kind a day from the zoo's seed: sun, rain, snow (only in months with a mean of 4 °C
  or less) or a heat wave (in 3-day spells in early summer to late summer); the odds by month are in economy.md §2.7.
  It shifts the outdoor temperature (rain −2 °C, snow −3, heat wave +8) and the visitors (economy.md §2.2's factors).
  Animals without a shelter feel rain and snow 3 °C colder; heaters, coolers, shelters and pools work as in M5, so a
  heat wave or snow is what brings heatstroke and frostbite. The seasons are M1's monthly temperatures. The day's
  weather fills the sky, the ground and the falling rain or snow with the approved M2 looks, all day, with no
  change-over; the HUD shows its icon (the moon on a clear night) and the temperature; a rainy, snowy or hot day
  starts with a toast.
- **Escapes** (M9, PRD §13.2): an enclosure with a broken fence lets one animal out at a time, with a chance of 6% an
  hour; never from the Reptile House, and not while the tutorial runs. The animal waits on the path in front of its
  enclosure, pacing within a couple of tiles; it doesn't roam the zoo. Reputation drops 3 (6 for a dangerous animal,
  fading over a year), a quarter of the visitors in the zoo leave at once (half), and those still there are 12 (25)
  points less happy while it's out. In the world, visitors within about 9 m are gone and those within 18 m hurry
  away from it. The animal eats and drinks nothing and its happiness heads 25 lower; it can't be sold, moved or sent
  to a partner zoo until it's back.
- **Catching** (M9): the keeper walks up (within 2.4 tiles, outside the enclosures) and holds the action button for
  2 seconds (8 XP); letting go stops the ring (E or Space held on a keyboard, the action button pressed and held on
  touch). Dangerous animals (lion, Bengal tiger, Asian elephant, polar bear, Komodo dragon: the `dangerous` contact)
  can't be caught by hand: a guard on shift catches any animal from their zone within the hour, a staff vet too, and
  the animal's details offer the vet with a tranquilliser (1.5 × the call-out fee, arriving 4 hours later). We read
  "the vet with a tranquilliser" as either a staff vet or the vet called out. A caught animal goes home; with the
  fence still broken it can get out again.
- **The welfare inspector** (M9, PRD §13.3): once a year on a day and hour from the seed (not in a new zoo's first 7
  days, not in a year the tutorial is still running at their visit), for 4 hours. They walk the zoo from enclosure to
  enclosure in the approved M7 inspector's suit, and a toast says they're there (they don't warn ahead). The grades,
  letters, rewards and fines are economy.md §6.1; the score is the reputation's "Last inspection". The report is a
  card built from the approved level-up card and stat bars: the letter in the burst (gold A, green B, grey C, red D
  and F), the three grades, what cost safety points, and the stars, reputation and XP or the fine. Fines are their own
  expense, "Fines".
- **Holidays** (M9, PRD §13.5): Halloween from 15 October to 2 November and Christmas from 1 December to 6 January,
  by the device's local date (`holiday=` in the URL tries one out). Easter and other holidays are PRD §20's "More
  holidays", after v1. The six decorations of each from the approved M7 mockup cost 120–900 Z with no upkeep, at
  every level; they count as decorations for the visitors' happiness. During the holiday the shop's Decorations
  section shows them between the decorations and the landmarks, as the approved M3 shop does; afterwards they aren't
  sold, and the ones built stay, and move and sell like decorations. Visitors wear the approved M7 outfits during the
  holiday. A toast says the holiday is here, once each year.
- **Incidents** (M9, PRD §13.1): M8 already raised the notice (a toast and an alert) and showed the cause in the
  animal's details; M9 counts each one toward the inspector's safety grade.
- **Saves** (M9): version 6. Animals carry `escape` (where they are and since when), vet calls a `kind`
  (`tranquilliser`), the progress the inspector's visits (`inspections`, the last 10) and the year's `escapes` and
  `incidents`; `flags.holidaySeen` remembers the toast. The dev helpers' forced weather and inspector visit are flags
  too. Older saves load with every animal at home.
- **The simulation** (M9): the scripted keeper catches animals on the loose with the chores and calls the vet with a
  tranquilliser for dangerous ones. With the weather, level 50 comes at 83 hours (74) and the first tier 3 species
  at 4.9 hours (3.5); the inspector gave A and B, never a fine; no animal escaped, since fences are repaired before
  they break. Nothing was tuned (economy.md §7, §8).

### Milestone 10: drawing a big zoo

The milestone 10 decisions below were approved on 2026-11-30.

- **What is drawn** (M10, PRD §17.1): `chooseDrawn` (core/drawing.js) each frame, from the animals' positions, the
  camera (its eye, its focus, its distance and the six frustum planes) and the tier. Full, animated models up to the
  tier's budget (40, 80, 150) within 95 m of the camera's eye; stand-ins for the rest on screen within 420 m; nothing
  off screen. Priority: the animal whose details are open, animals with an active warning, babies, then the nearest
  to the camera's focus. The selected animal gets its model even beyond 95 m.
- **The overview** (M10): from the camera's own overview distance (110 m, where taps start picking enclosures) no
  animal is drawn, and each enclosure with animals shows the approved M3 badge: its most numerous species' portrait,
  the animal count and up to three warnings (critical first). Tapping a badge opens the approved popover with the
  animals (their stage, hunger and worst warning; tap one for its details), Go there and Enclosure; Esc or the cross
  closes it. M (the approved M3 hotkey) toggles the overview like V. Badges show in play only: build mode's ghost and
  picking keep the overview clear. Build mode's view (130 m) is an overview too, so it shows no animals.
- **Detail by distance** (M10): the high mesh within 42 m of the eye, medium within 70 m, low beyond; the tier caps it
  (Low: low only; Medium: up to medium; High: up to high). Every switch has an 8 m margin, and when the budget is full
  a model already drawn counts 6 m nearer, so two animals at nearly the same distance don't swap. A resolution switch
  swaps the mesh at once (the shape stays: the resolutions sample the same surface); only coming and going fades.
- **Shadows** (M10): a full model casts its shadow from its low mesh, a second skinned mesh on the same skeleton that
  only the sun's shadow camera sees (a render layer), so the shadow pass never draws the high or medium mesh. The
  shadow map is 1,024 on Medium and High (High had 2,048), softened by the PCF filter. Stand-ins cast no shadow.
- **Stand-ins** (M10): one instanced mesh per species: the Low model of a standing adult female, posed and frozen like
  the landmark statues and thinned to 160, 240 or 320 triangles by tier, in the animal material (its coat painted per
  pixel, a seed per instance). They bob up and down by 3.5% of their height, out of step with each other (still with
  reduced motion). Babies and juveniles are the adult stand-in, smaller.
- **No popping** (M10): models and stand-ins fade in and out over 0.45 s with an ordered dither (no transparency to
  sort), crossing over between model and stand-in; with reduced motion they switch at once.
- **Staff** (M10): the same selection with the tier's staff budget (12, 24, 40) and no stand-ins: the inspector
  first, then the nearest the focus, on screen, up to the stand-ins' range (staff are cheap instanced figures). Staff
  coming into view appear where they're heading, without a fade (the figures are instances of one mesh).
- **Sounds** (M10): `view.audibleAnimals()` lists the animals drawn in full, nearest first; the audio (milestone 11)
  plays animal sounds only from them.
- **Trees and rocks** (M10): split into the terrain's 48-tile chunks (up to 25), four instanced meshes each at most.
  On High the tree crowns sway gently in the breeze (not with reduced motion); see Problems for post-processing.
- **The late-game zoo** (M10): `__pawprint.fillZoo()` buys every plot and builds XL then L enclosures of every v1
  biome wherever they fit, 1,100 animals (one species per enclosure, a few babies) and 110 staff from the weekly
  lists of the weeks ahead, everyone fed. `bun scripts/big-zoo.js` measures it (the perf report under §17).

### Milestone 11: Zoopedia, photo mode, audio, settings and languages

- **The Zoopedia** (M11, PRD §14, the approved M3 screens): all 233 species in catalogue order, with tabs (All, In
  your zoo), a chip per v1 biome and a search that matches the name in the player's language or the scientific name,
  ignoring case and accents. A species is *owned* once it has ever been in the zoo: its page stays open after the last
  one leaves ("0 in your zoo"). An unlocked species never owned shows its portrait, "Unlocked: look for it in the
  market" and a To the market button; a locked one its silhouette, the level and the biome; one not built yet its body
  plan's silhouette and "Coming in a later update". Added to the approved screens: the totals of each mark in the
  header, and the previous and next species at the foot of a page (in the list it was opened from).
- **The marks** (M11): bronze for owning the species (the tutorial's sheep gives the first), silver for breeding it
  (a birth in the zoo), gold for a photo of it in photo mode. Marks stay once earned, also when the photo is deleted.
- **Species texts written from memory** (M11, PRD §21): every v1 species' range and its three facts, in English and
  Czech, and the Czech names of all 233 species (`src/data/species-strings.js`) were written from memory and need a
  fact-check. The ones to check first:
  - facts: the lion's roar heard 8 km away and resting up to 20 hours a day (sources say 16–20), the gentoo
    penguin's 36 km/h, the reindeer's clicking knees keeping the herd together (written as "may"), why macaws eat
    clay (written as "may"), an ostrich egg weighing about two dozen hen's eggs, the elephant's pregnancy being the
    longest of any mammal, the leopard tortoise being one of Africa's biggest, pigs playing video games (one study,
    2021), the meerkat's eye patches as sunglasses, the donkey tamed over 5,000 years ago;
  - Czech names: spotted garden eel, cownose ray, lined seahorse, Hercules beetle, blue morpho, keel-billed toucan,
    mountain goat (least sure); superb starling, sulphur-crested cockatoo, Senegal bushbaby, North Island brown kiwi,
    Goliath birdeater, quokka, arctic hare, rock hyrax, Sunda pangolin, Bengal slow loris, takin; and choices to
    confirm: Tur domácí (or Skot domácí) for the cow, Kur domácí for the chicken, Irbis horský (or Levhart sněžný),
    Šimpanz bonobo, Bongo, Sitatunga, Buvol africký;
  - IUCN statuses: the 30 v1 species' statuses in species.md were checked from memory again and left as they are;
    the reticulated giraffe (EN) was assessed as a subspecies and may need rechecking.
  Two English texts from the M3 mockup changed: the lion lives in "big family groups, called prides" (male cheetahs
  live in groups too), and the zebra's migration no longer gives a distance (sources differ).
- **Photo mode** (M11, the approved M3 screen): C or the new camera button beside the turn buttons (the approved HUD
  had only the hotkey) opens it over the view where it was; Esc, C or Exit leaves. The camera is free: it pans with
  WASD, the arrows or a drag, turns to any heading (Q/E, the turn buttons, a right-button or Shift drag), tilts
  from eye level to straight down (R/F, a tilt slider under the zoom slider, added to the approved toolbar) and zooms
  from 3 to 100 m (wheel, pinch, +/−, the slider), never as far as the overview so the animals stay drawn. The light
  button cycles the clock's own light, dawn, day, dusk and night without moving the clock; the clock keeps running
  (animals move) and the visitors' emotion icons hide with the HUD.
- **A photo** (M11): its subject is the drawn animal nearest the middle of the frame (its centre within the middle
  80%, at most 70 m away). A photo without one isn't kept in the Zoopedia, but can still be downloaded or shared
  (the toast says so). One photo per press, at most one every 0.6 s. The Zoopedia keeps a 480×300 JPEG of each
  photo with the zoo's slot (about 18,000 characters, 36 KB of storage; the newest 3 of a species and 24 in all), which goes with an export.
  Download and Share right after the shot use the full-size picture (up to 1,920×1,200); from the Zoopedia they use
  the kept one. Share opens the apps' share sheet, or the browser's where it can share files (phones), else
  downloads.
- **Audio** (M11, PRD §16; the page to listen to is `/mockups/audio/`): one voice per body plan, tuned per species
  (pitch, length, syllables, brightness, noise, vibrato; bigger animals lower; each animal ±6% pitch from its seed):
  hoof bleat (sheep baa, goat meh-eh, pig grunt-oink, donkey hee-haw, zebra kwa-ha, giraffe a soft snort), cat roar,
  dog yip, bear growl (panda honk), small squeak, pachy trumpet, pinniped bark, bird-walk cluck, bird-perch squawk,
  penguin bray, lizard hiss, turtle puff, and cheap voices for the plans not built yet. An animal calls every 30 s
  to 5 min by species (nocturnal ones more at night), at moments from a hash of its seed; only animals drawn in full
  within 70 m of the keeper are heard, at most 6 calls at once, panned and fading by distance from the keeper with
  the listener facing the way the camera looks. The day song (76 bpm, marimba, plucks, pad, soft drums) and the
  night song (62 bpm, kalimba, pad, distant bells, crickets) crossfade over 3 s when night starts and ends, and also
  play behind the menus. UI sounds: click, toggle (tabs, switches), open and close (sheets), buy (whenever a click
  spends coins or stars), error (a refusal toast), chore (a chore done, a gold mark), place, shutter, and a chime for
  a new critical alert (not during the tutorial); the fanfare plays with the level-up card and ducks the music.
  Volumes are squared for a natural slider; a compressor limits the output.
- **Settings** (M11, PRD §19, the approved M3 screen): they belong to the device, not to a zoo (`pawprint.settings`).
  Graphics gained an Auto choice beside Low, Medium and High (the approved screen had the three and the device's
  pick as a hint): Auto follows the device, a tier sticks. The language starts as the device's (Czech or Slovak read
  Czech, anything else English); `lang=` in the URL sets it. Changing the tier or reduced motion rebuilds the world.
  "Replay the tutorial" opens a new zoo's name dialog: the tutorial runs in a new zoo. The version is the package's.
- **Czech** (M11): the player is addressed informally (tykání), with a glossary kept across the table (výběh,
  ošetřovatel for the keeper, chovatel for the caretaker, pověst, Zoopedie, fotorežim…). Months in dates are
  genitive ("1. března roku 1"), short months three letters ("1. bře"); percentages "60 %". Czech verbs show gender
  and a name doesn't say which, so sentences with an animal's name avoid gendered past tenses ("Zvíře Rex…"). Strings
  read as: `animal.escaped` a relative time, `death.body` "Zvíře {name} ({species}, {age}) zemřelo {cause}",
  `animal.relatives` one name, `tutorial.reward` "Odměna za dokončení", `inspection.pass` "Ucházející zpráva", the
  marks "Měj ho v zoo", "Odchovej mládě", "Vyfoť ho".
- **The accessibility audit** (M11, PRD §19): every screen was checked for keys, mouse and touch. Found and fixed: the
  arrow keys did nothing in dialogs (they now move the focus by screen position; Tab works as before; Enter or Space
  presses, and Enter on a focused button presses that button rather than the dialog's default), Settings was greyed
  out in the pause menu (it now stops the clock like the menu), the controls help listed only part of the keys (now every
  hotkey and the keys of build mode, photo mode and dialogs, and the touch controls), and the Zoopedia and photo mode
  had no keys (Z and C). A test checks that only buttons and fields carry actions and that every control has a name.
  The warning icons stay the approved colour-blind-safe shapes, shown in Settings.
- **Storage nearly full** (M11, PRD §18): from 80% of the quota the slot picker and the pause menu show the warning,
  and after a save a toast says it once a session. The Zoopedia's photos count toward it.

### Milestone 12: the wrap-up

**The fresh-context review** of the v1 diff since 65649fc (five reviewers, one dimension each, every finding traced
or reproduced) and the checklist audit against the PRD. Each confirmed finding is fixed, with a test where the logic
is testable (`tests/v1Gaps.test.js`, `tests/gpuDispose.test.js` and new tests in the existing files):

- *Correctness:* joining the tutorial's pen crashed the game (the tutorial now follows the pen's head); buying a 50 Z
  animal and transferring it at once turned coins into stars (only animals born in the zoo can be transferred); joining
  then splitting copied a habitat level for free (each part keeps `ownUpgrade`); firing someone before payday skipped
  their wage (`fire` pays the days worked); the week's market reshuffled on a level-up or the tutorial's end (the week
  keeps the level and tutorial it was drawn for); moving the tutorial's sheep out made the tutorial unfinishable;
  joined-in enclosures dropped out of work areas and zones (now replaced by the head); animals on the loose still
  fought, were treated by staff vets and blocked an illness call; snow odds fell through to rain in mild months; a
  failed thumbnail write left the old one uncounted.
- *Pure core and determinism:* no violations; goals took their time from the frame instead of the hour (the session
  and the simulation disagreed); the holiday toast's key used the calendar year (Christmas over New Year toasted
  twice); an animal's history grew without limit (now the newest 20).
- *Saves:* every system round-trips and play continues identically after a reload (checked over 730 in-game days);
  loading or starting another zoo, or exporting the current one, didn't save it first; notices of one zoo carried into
  the next; a last zoo that failed to load dropped the player into naming a new one; photos and the save could get
  out of step when a save failed.
- *Dispose and context loss:* a quality change made a second WebGLRenderer on the same context, so nothing was freed
  after it (one renderer now); portraits, thumbnails and photos taken while the context was lost were blank (and a
  blank photo gave the gold mark); disposing a crowd or stand-in layer freed the shared figure buffers; instanced
  lamps and mood icons weren't disposed; the environment light was wrong after a restore.
- *Input parity:* a mouse-only desktop player couldn't do most chores (the chore prompt is now a button, held for a
  catch); P dropped naming dialogs and notices and on the first launch could leave a zoo that never saved; a held
  catch wasn't let go on blur, after a long touch, or only for its own pointer; the action button did nothing over a
  side panel; quick-travel's list had no button (the dock's Go to); Enter on a focused button in build mode ran the
  mode's default; the focus was lost on every redraw; Tab left modal dialogs; text fields popped the soft keyboard on
  touch; dragging a price slider stopped after one step; the Zoopedia search broke IME typing; a pinch didn't move
  photo mode's zoom slider.
- *Audit (PRD gaps built):* janitors' equipment repairs and bins and guards' vandalism (PRD §9); the visitors driver
  reacts to the crowd (§6.2); traits change visitor appeal and where an animal hangs out (§6.8); neglect lowers the
  fair fee (§11.2); landmarks and Zoopedia pages at gold count toward achievements (§11.9, §12.3); better staff
  candidates with levels (§12.1); about 40 walking visitors on phones (§10.1); the zoo's name in its awards (§3);
  checklist lines for the 30 v1 species and the per-pixel coat; proofs that no longer matched their test titles fixed;
  the PRD's "not built yet" notes updated.

**The first hour** played through the dev helpers and the keeper's real chores (`bun scripts/game-shots.js
--set=m12`, `docs/game/m12/`): every tutorial step, days of play until the first expansion and the first hire, rain,
an escape caught by hand, the inspector, and a mid-game zoo from `__pawprint.midGame()` loaded after a reload. It
found one bug: brushing an animal threw on its toast (the chore asked for an icon that didn't exist); fixed, and
`gameUi.test.js › icons the game asks for (milestone 12) › every chore’s icon exists…` checks every chore.

**Decisions to review (M12):**
- **Equipment condition** is one value per enclosure (`care.kit`), not per piece; it only wears where there is
  equipment beyond the feeder and water point, and the keeper mends it with a separate `fix` chore (wrench icon)
  rather than the fence's `repair`. Worn below 50 it gives less enrichment, broken none.
- **Bins** are one total for the whole zoo (30 pieces a bin); janitors empty them once half full; without janitors the
  keeper's litter chore at a bin empties its share.
- **Vandalism** hits a fence (−8) or the equipment (−20) half and half, at 0.2% an open hour per 100 visitors (at most
  2%); guard coverage stops 85% of it.
- **The visitors driver:** a comfortable 12 visitors per enclosure with animals; shy animals mind crowds twice as much
  (and lose 10 whenever anyone's in), curious and social half as much; calm at night and when closed.
- **Traits and appeal:** playful and curious +10%, social +5%, shy −10%, lazy −5%. Shy animals keep to the back half of
  the enclosure, curious and social ones to the front (shy wins).
- **Neglect and the fair fee:** filthy enclosures (average cleanliness under 35) up to −15%, litter up to −10%, sick
  animals up to −15%, unhappy ones (average under 60) up to −10%, no food or no drinks −5% each once the zoo has 100
  visitors a day; the Prices dialog lists the reasons. The thresholds sit below where dirt makes animals ill, so a
  zoo kept by its staff isn't cut (a higher one slowed the first hire in the simulation).
- **A Zoopedia page "at gold"** for the achievements means bred and photographed (every mark), not photographed only.
- **Staff upgrades by level:** the best candidate's quality is 3 at first, 4 from level 10 and 5 from level 18
  (capped after the draw, so the names and the list don't change); the level-up card lists it.
- **Phones:** a phone (a coarse pointer and a screen under 600 px on its short side) walks half the tier's visitors
  (40 on the default Medium).
- **Transfers:** only animals born in the zoo, founders included (the tutorial's sheep can't be transferred either).
  Firing pays the days worked this month, as far as the coins go, with no back pay.
- **An upgrade bought while joined** goes to every part on a split; old saves joined before M12 split to the joined
  level once.
- **The market:** if the tutorial ends mid-week, the goat pair stays listed until the week ends.
- **Weather:** rain odds in March and November are now the table's, so every seed's weather in those months changed.
- **Focus:** only a keyboard focus (or a text field) survives a redraw; a mouse-clicked button still loses it, so Space
  keeps doing the chore. Side panels, the goals sheet and photo mode aren't modal, so Tab isn't trapped there. A save
  that fails before loading another zoo doesn't stop the load (a full storage can't trap the player).
- **Antialiasing** belongs to the WebGL context: switching to a tier with it keeps the first tier's until a reload.
- **Shadows in a late-game zoo** (the M10 proposal): enclosures further than 150 m (plus half the camera's distance)
  from the focus and, from 120 m out, the crowd cast no shadows (`DRAW.enclosureShadow`, `DRAW.crowdShadow`).
- **Post-processing on High:** proposed on the world mockup (`/mockups/world/?post=1&quality=high`, P toggles): a light
  bloom only the brightest things reach (lamps and lit windows at night) and a soft vignette
  (`docs/mockups/world/post-*.jpg`). Approve it and it goes into the game on High; drop it and "post-processing" leaves
  PRD §17.

## Problems

- **Trees are never culled** (M2): each tree part is one instanced mesh over the whole map, so every tree is
  drawn every frame, close up too. That is 252k triangles on High and 52k on Low (`docs/mockups/world/README.md`).
  Proposed change: split the scatter into instanced chunks by plot group in M10, as the terrain already is.
  *Planned 2026-11-21:* milestone 10's prompt now includes it and resolves this entry.
  *Resolved in milestone 10:* the scatter is split into the terrain's 48-tile chunks, each chunk's trees and rocks
  their own instanced meshes with their own bounds, so the camera culls the chunks it can't see
  (`worldScene.test.js › … › trees and rocks come in chunks…`; the perf report under §17).
- **Skinned animals skip frustum culling** (M2): the animal builder sets `frustumCulled = false`. The world
  mockup checks each animal against the camera's frustum itself, which cut the keeper close-up from 1.47M to
  0.37M triangles on High. Proposed change: M10's draw selection does the same check.
  *Planned 2026-11-21:* milestone 10's prompt now includes it and resolves this entry.
  *Resolved in milestone 10:* the draw selection (`chooseDrawn`, core/drawing.js) checks every animal against the
  camera's six frustum planes, and an animal off screen gets no model and no stand-in (`drawing.test.js › … › off
  screen is never drawn…`).
- **Joining enclosures isn't built** (M5). *Resolved in milestone 5b:* enclosures join and split (`src/core/joining.js`);
  the path rules needed no change, because two footprints can already share a side; the fence builder takes the
  fence down along the shared side; the animal model treats a joined enclosure as one. Its choices are under
  "Decisions to review" (M5b).
- **Escapes through broken fences** (M5): fences break now, but escapes are PRD §13.2. Proposed: M9 (events) lets
  animals out through a broken fence. *Planned 2026-11-21:* milestone 9's prompt builds escapes and resolves this
  entry.
  *Resolved in milestone 9:* a broken fence lets animals out (`src/core/escapes.js`); the keeper, guards and the vet
  catch them (Decisions to review, M9).
- **Trophies at the entrance** (M6, PRD §12.4): awards are won and their trophies listed in the goals sheet's Awards
  tab, but a 3D trophy at the entrance is a new visual without an approved mockup. Proposed change: add trophies (and
  a trophy shelf by the gate) to the M7 people and buildings mockup next to the conservation wall, and place them in M8.
  *Accepted 2026-11-17:* milestones.md now lists the trophies and the shelf in M7's mockup and their placement in M8.
- **Pacing gaps on the real core** (M6, economy.md §7): (1) the first tier 3 species at 4.9 hours instead of 1 hour,
  and the expensive species later than planned, because income is tickets only until stands exist; (2) levels about
  20% late after 5 hours because goals finish about every 39 days instead of every 6; (3) stars pile up and get
  exchanged because a well-run zoo is happy almost every day. Proposed change: rerun after M8 adds stands and staff;
  if the gaps stay, raise goal XP or the visitor constant, and consider the happy-zoo star every second day (economy.md
  §4.1 tried it once). *Planned 2026-11-21:* milestone 8's prompt reruns the simulation and resolves this entry,
  tuning `economy.js` if the gaps stay.
  *Resolved in milestone 8:* with stands and staff in, coins stopped limiting progress (income about 3× by 5 hours),
  but levels came later, since staff do the chores the keeper earned XP from. The proposed tuning is applied in
  `economy.js` and economy.md (§4.1, §5, §8): goal XP 100 + 20 × level, the visitor constant 14, the happy-zoo star on
  every second happy day. Level 50 now comes at 82 hours, level 32 at 46, every v1 species by 80 hours, the first
  tier 3 species at 3.5 hours, and 2,308 stars are exchanged by 100 hours instead of 3,626 (economy.md §7). What is
  left is the next entry.
- **GPU memory in build mode on the phone** (M6). *Resolved 2026-11-17, not a leak:* three.js counts a geometry when
  it is first drawn, so things already in the scene that came into view later (a terrain chunk as the camera settled,
  animals the view had hidden outside the camera) raised the count, and more so in the phone's narrow view. Traced
  object by object, nothing outlived its rebuild. The check now uses `__pawprint.memory({ all: true })` (a frame with
  culling off and hidden things shown before counting), and both devices stay flat at 63 geometries and 11 textures
  (`docs/game/m06/README.md`).
- **Statues are heavy** (M7): landmark statues are full skinned animal models at the tier's detail. In the crowd
  view on High, the landmarks are 326k triangles with their shadows. Proposed change: M8 builds statues at Low detail
  and freezes them into plain meshes, so they skip skinning too. *Planned 2026-11-21 (review):* landmarks don't need
  many triangles. Milestone 7b gives each landmark a budget (8,000 triangles on High, 4,000 on Low, statues
  included), freezes statues at Low detail, slims the other pieces too, and resolves this entry.
  *Resolved in milestone 7b:* statues are frozen, thinned static meshes, and every piece has a budget with a test.
  The heaviest landmark went from 57,052 triangles on High (the golden ark) to 6,420 (the topiary garden). The cost
  before and after is in `docs/mockups/people/README.md`.
- **Lamps don't know facilities yet** (M7): the path lamps are placed by the game's rules, which only know
  enclosures and the gate and storehouse. The mockup hides them. Proposed change: M8 adds facilities and landmarks to
  `FOOTPRINTS`, and the lamps keep clear of them like any placement. *Planned 2026-11-21:* moved forward to
  milestone 7b, which moves the footprints, shows the lamps on the mockup again and resolves this entry.
  *Resolved in milestone 7b:* facilities and landmarks are in `FOOTPRINTS`, the mockup's pieces are placements, and
  the lamps show again, clear of every piece (`peopleMockup.test.js › footprints and lamps`).
- **The palm house's front wing reads as a solid block** (M7 art note): the wing in front of the glass dome is
  solid white. Proposed change: glass with white frames, like the dome. *Planned 2026-11-21:* milestone 7b.
  *Resolved in milestone 7b:* glass in a white frame (`landmark-glasshouse-*.jpg`).
- **The early game is slower than the targets** (M8, economy.md §7): level 15 at 8.7 hours (target 5), level 20 at
  16.3 (target 10), the first tier 3 species at 3.5 hours (target 1) and 2 staff at 5 hours (target 5–6). Staff take
  over the chores that gave the keeper most of the early XP, goals are few at first, and a small zoo's work fits one
  caretaker. Proposed change for milestone 12's tuning: more XP for the first goals (a flat bonus below level 15) or
  for the keeper's chores while the zoo is small, and a look at whether the 5-hour targets still fit a game where
  staff do the routine work; the coin side may close by itself once weather and events (M9) are in.
  *Reviewed 2026-11-28:* a slower game is fine for v1. Pacing is tuned after the release, with real testers;
  milestone 12 logs the gaps instead of retuning for them.
  *Logged in milestone 12* (economy.md §7, `bun run sim --v1`): L15 at 8.3 hours, L20 at 16.3, the first tier 3
  species at 4.9 hours, 2 staff at 5 hours; L7 (42 minutes), the first hire (21 minutes) and L50 (73.7 hours) are on
  time. No stall and no bankruptcy for any profile or seed tried, so nothing was retuned.
- **Proposals in the M7 decisions** (the trophy shelf shows the 12 newest; one plaque per project on the
  conservation wall; the carousel and the landmarks' prices and levels): *Planned 2026-11-21:* milestone 8's prompt
  builds them as proposed, unless the M7 review changes them.
  *Resolved in milestone 8:* built as proposed (the review kept them): the shelf shows the 12 newest trophies, the wall
  one pin and one plaque per project funded at least once, and the carousel and the landmarks sell at their M7 prices
  and levels (`gameView.test.js`, `visitors.test.js`; `docs/game/m08/shelf-*.jpg`, `wall-*.jpg`).
- **Post-processing on High** (M10, PRD §17: "Swaying foliage and post-processing are high tier only"). Foliage sway
  is built (the tree crowns on High). Post-processing isn't: no effect has an approved look (the M2 world mockup has
  none, and PRD §17 says not to copy summer-afternoon's heavy post-processing), and a pass that changes nothing would
  only cost the frame. Proposed change: try one subtle effect (a light bloom on the lamps and the light arch at night,
  or a soft vignette) on the world mockup page, approve or drop it there, and add it on High in milestone 12 if it's
  approved; otherwise drop "post-processing" from PRD §17.
  *Milestone 12:* built on the world mockup (`post=1`, `src/engine/post.js`: a bloom only the brightest things reach
  and a soft vignette), awaiting review; the checklist line stays open until it's approved or dropped.
- **What's left heavy in a late-game zoo** (M10): with the animals drawn by the budget, they are a small part of a
  frame (none in the overview; 80k triangles for 14 models close up on High). What's left is outside PRD §17.1's
  animal rules: the enclosures (fences, ground and equipment of 103 enclosures: 1.4M triangles in the overview on
  High, half of it the shadow pass) and, on High, the crowd (150 visitors and their shadows, about 550k triangles in
  any view; 45k on Low). Proposed change: in milestone 12, draw enclosures beyond the stand-ins' range without their
  fence posts' shadows (or a coarser fence), and let the crowd's shadows go past a distance; measure again with
  `bun scripts/big-zoo.js`.
  *Done in milestone 12:* enclosures far from the focus and, zoomed out, the crowd cast no shadows
  (`DRAW.enclosureShadow`, `DRAW.crowdShadow`; `gameView.test.js › … › far enclosures and, zoomed out, the crowd cast
  no shadows…`). Measured again on High (`bun scripts/big-zoo.js --tiers=high`, 103 enclosures, 1,100 animals): the
  overview went from 2.15M triangles (shadow pass 1.16M) to 1.89M (875k), with 449 draws (459); near and mid moved
  by under 5% (1.0M and 1.3M), as their enclosures are close enough to keep their shadows. The fences themselves
  stay as they are; a coarser fence far out is left for after v1 if real devices need it.
