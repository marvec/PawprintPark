# People and buildings mockup (milestones 7 and 7b)

The art-direction mockup of people and buildings is at `/mockups/people/` on the dev server (`bun run dev`, then
http://localhost:5427/mockups/people/). It shows a flat piece of land with the entrance gate and promenades, and
everything new beside a path:

- visitors, their emotion icons and holiday outfits;
- the four staff uniforms and the welfare inspector;
- walking, standing and sitting;
- the facilities, decorations and 18 landmarks;
- the conservation wall, the award trophies and the trophy shelf by the gate;
- Halloween and Christmas decorations, and litter;
- a crowd at each tier's visitor cap.

No game systems run on the page.

Every view below is at High (`-high.jpg`) and Low (`-low.jpg`), 1280×800. To regenerate them, run
`bun scripts/people-mockup-shots.js` while a dev server runs on port 5428. `--perf` prints the crowd view's cost per
tier instead. The URL parameters are in CLAUDE.md.

## Views

| File | What it shows | URL parameters |
|---|---|---|
| `overview` | The whole showcase from above, with the section names | `focus=overview` |
| `entrance` | The gate, the conservation wall and the trophy shelf by the avenue, and the trophies | `focus=entrance` |
| `trophies`, `trophy-shelf`, `trophies-gold` | The trophies, bronze to gold for each award; the shelf holding ten of them; a close-up | `focus=trophies`, `piece=shelf:shelf`, `piece=trophy:conservation:2` |
| `wall` | The conservation wall: a world map with a numbered pin and a plaque for each funded project | `focus=wall` |
| `visitors`, `visitors-close` | Kids, teens, adults and older visitors (four of each), then 30 seeded visitors | `focus=visitors` |
| `emotions` | The eight emotion icons over visitors: happy, wowed (cheering), hungry, thirsty, needs a toilet, tired (sitting), bored, disgusted by litter | `focus=emotions` |
| `outfits` | Halloween and Christmas outfits, 14 visitors each | `focus=holidays` |
| `staff` | Two of each role (one at work) and the inspector | `focus=staff` |
| `poses` | Walking, standing, sitting on benches | `focus=poses` |
| `crowd`, `crowd-close` | The crowd at the tier's cap (40 on Low, 150 on High), walking the promenade and the avenue | `focus=crowd` |
| `crowd-halloween`, `crowd-christmas`, `crowd-dusk` | The crowd in holiday outfits, and at dusk | `holiday=…`, `time=dusk` |
| `food`, `facilities`, `fun` | The stands, toilets and souvenir shop; bins, benches, staff quarters and the storehouse; the restaurant, playground, carousel and show arena | `focus=…` |
| `food-night`, `landmarks-night` | The path lamps lit at night, clear of every building | `focus=…&time=night` |
| `decorations` | Flowers, a bush, a tree, a planter, a hedge, boulders, a fountain, lion and elephant statues, a bird bath | `focus=decorations` |
| `landmarks`, `landmark-<id>` | All 18 landmarks, then each one close up | `focus=landmarks`, `landmark=<id>` |
| `halloween`, `halloween-night` | Halloween decorations by day and by night (lit pumpkins, lanterns, lights) | `focus=halloween` |
| `christmas`, `christmas-night`, `christmas-snow` | Christmas decorations by day, by night and in snow | `focus=christmas` |
| `litter` | Litter on the promenade and an overflowing bin | `focus=litter` |

## How people are drawn

Every person is the same rounded figure: body, big head, two legs and two arms. Their look comes from a seed
(`src/scene/world/people-looks.js`):

- the age group, which sets height and head size;
- the girth, which thickens the body and limbs;
- skin, clothes, hair, shoes and an accent colour;
- the items they wear or carry.

The crowd (`src/scene/world/crowd.js`) draws the figure as one instanced mesh and each item kind as one more. Colours,
shape and pose are per instance, and the vertex shader swings the limbs, so a pose costs no CPU work per frame. A crowd
therefore costs one draw call per item kind in use (about 14), however many people it holds. Emotion icons are one
more instanced mesh of camera-facing bubbles that grow with distance, so they stay readable over a crowd.

## What the crowd costs

These numbers come from `__people.perf()` in headless Chrome at 1280×800, in the crowd view (camera 103 m away,
`focus=crowd`). Its software renderer makes the milliseconds meaningless, but draw calls and triangles are what a real
GPU would get. The totals include the shadow pass (Medium and High only).

| Tier | Walking visitors | Crowd: draws / triangles | Triangles per visitor per pass | Whole frame |
|---|---|---|---|---|
| Low | 40 | 13 / 41k | 1,040 | 197 / 410k |
| Medium | 80 | 28 / 267k | 1,670 | 375 / 1.05M |
| High | 150 | 28 / 552k | 1,840 | 375 / 1.78M |

The figure alone is 1,422 triangles on High, 1,316 on Medium and 826 on Low; hair, hats and bags add the rest.

The other parts of the High frame:

- landmarks: 70 draws, 326k triangles;
- trees: 332k triangles (the M2 problem: the trees aren't culled);
- the plaza's people: 75 draws, 389k triangles. Every item kind appears on the plaza, so it has about 36 layers,
  each drawn in both passes.

The landmarks' statues are full skinned animal models at High detail (see Problems in the checklist).

## Milestone 7b: lean pieces, footprints and lamps

Landmarks are showpieces seen from the game's camera, so they don't need many triangles. Every piece now has a
triangle budget on High and on Low, statues included (`PIECE_BUDGETS` in `src/scene/world/landmarks.js`), and
`tests/peopleMockup.test.js` builds every piece at each tier against it:

| Kind | Budget High / Low | Heaviest now, High / Low |
|---|---|---|
| Landmark | 8,000 / 4,000 | 6,420 / 3,156 (topiary garden) |
| Facility | 3,000 / 2,000 | 2,529 / 1,604 (show arena) |
| Decoration | 600 / 400 | 446 / 310 |
| Holiday decoration | 800 / 600 | 700 / 550 |
| Trophy | 900 / 600 | 874 / 538 |
| Trophy shelf, with 12 trophies | 5,000 / 5,000 | 4,470 |

How:

- **Statues** are the animal builder's Low-detail model, posed, frozen into a plain mesh (no skeleton, no skinning,
  culled by its bounds) and thinned with meshoptimizer's simplifier, which ships inside three
  (`src/scene/world/statues.js`). Each asks for its triangles on Low (550 for each of the ark's animals up to 2,400
  for the panda); High gets twice that. Geometry is shared per species and count.
- **Round shapes** come from `src/scene/world/shapes.js`, whose segments scale with the tier (0.8 of the asked count
  on High, 0.65 on Medium, 0.5 on Low, never below 6). The trophies on the shelf use 0.35 on every tier.
- **Hidden faces**: faces lying on the ground and facing down are dropped.

### Each landmark alone

The landmark's own triangles, from the pieces' geometry (`bun test` logs the heaviest per kind):

| Landmark | Before, High / Low | After, High / Low |
|---|---|---|
| Clock tower | 2,866 / 2,866 | 2,356 / 1,748 |
| Topiary garden | 55,324 / 15,100 | 6,420 / 3,156 |
| Jungle gate | 1,864 / 1,864 | 1,316 / 1,064 |
| Windmill | 872 / 872 | 810 / 786 |
| Fountain plaza | 1,904 / 1,904 | 1,492 / 1,344 |
| Lighthouse | 1,204 / 1,204 | 1,023 / 835 |
| Lookout tower | 516 / 516 | 508 / 508 |
| Bronze giraffe | 15,024 / 4,032 | 3,998 / 2,516 |
| Pagoda garden | 1,144 / 1,144 | 1,013 / 1,013 |
| Dinosaur skeleton | 1,800 / 1,800 | 1,440 / 1,332 |
| Giant panda statue | 12,048 / 3,264 | 3,190 / 2,644 |
| Palm house | 2,984 / 2,984 | 2,309 / 1,768 |
| Elephant fountain | 14,472 / 4,200 | 3,900 / 2,570 |
| Balloon ride | 1,200 / 1,200 | 942 / 620 |
| Rainbow bridge | 3,092 / 3,092 | 2,460 / 1,512 |
| Big wheel | 2,908 / 2,908 | 2,074 / 1,522 |
| Light show | 1,408 / 1,408 | 1,077 / 776 |
| The golden ark | 57,052 / 14,524 | 4,714 / 2,490 |

### In the page: `__people.perf()`

Rerun at each tier in headless Chrome at 1280×800 (`bun scripts/people-mockup-shots.js --perf` and
`--perf=landmarks`), before (the M7 code) and after. Draw calls / triangles per frame, both passes.

The crowd view (`focus=crowd`):

| Tier | Frame before | Frame after | Landmarks before | Landmarks after | Shadow pass before | Shadow pass after | Lamps (new) |
|---|---|---|---|---|---|---|---|
| Low | 195 / 407k | 198 / 370k | 46 / 56k | 46 / 22k | — | — | 3 / 18k |
| Medium | 367 / 1.03M | 371 / 953k | 63 / 92k | 63 / 38k | 171 / 454k | 172 / 419k | 4 / 24k |
| High | 367 / 1.68M | 371 / 1.48M | 63 / 235k | 63 / 45k | 171 / 763k | 172 / 680k | 4 / 24k |

Each landmark's close-up (`landmark=<id>`): the landmark alone (the frame with it minus the frame without it, both
passes), and the whole frame. All 18 close-ups added up, the landmarks alone went from 351k triangles to 79k on High
and from 64.5k to 27.9k on Low.

| Landmark | Alone, Low | Alone, High | Frame, Low | Frame, High |
|---|---|---|---|---|
| Clock tower | 2.8k → 1.7k | 5.6k → 4.6k | 128k → 138k | 477k → 415k |
| Topiary garden | 15k → 3.2k | 111k → 13k | 139k → 143k | 532k → 427k |
| Jungle gate | 1.9k → 1.1k | 3.7k → 2.6k | 148k → 150k | 545k → 438k |
| Windmill | 872 → 786 | 1.7k → 1.6k | 149k → 149k | 791k → 670k |
| Fountain plaza | 1.9k → 1.3k | 3.0k → 2.5k | 190k → 191k | 1.09M → 978k |
| Lighthouse | 872 → 562 | 1.6k → 1.4k | 173k → 185k | 976k → 973k |
| Lookout tower | 500 → 492 | 1.0k → 1.0k | 183k → 193k | 998k → 983k |
| Bronze giraffe | 4.0k → 2.5k | 30k → 8.0k | 192k → 202k | 1.07M → 1.00M |
| Pagoda garden | 1.1k → 944 | 2.1k → 1.9k | 196k → 205k | 1.07M → 999k |
| Dinosaur skeleton | 1.8k → 1.3k | 3.6k → 2.9k | 110k → 128k | 462k → 406k |
| Giant panda statue | 3.3k → 2.6k | 24k → 6.4k | 118k → 134k | 469k → 413k |
| Palm house | 3.0k → 1.8k | 5.6k → 4.4k | 127k → 141k | 496k → 428k |
| Elephant fountain | 4.2k → 2.6k | 28k → 7.4k | 128k → 142k | 498k → 429k |
| Balloon ride | 1.2k → 620 | 2.4k → 1.9k | 130k → 140k | 445k → 423k |
| Rainbow bridge | 3.1k → 1.5k | 5.9k → 4.7k | 174k → 186k | 966k → 900k |
| Big wheel | 2.9k → 1.5k | 5.5k → 3.9k | 176k → 188k | 1.05M → 982k |
| Light show | 1.6k → 848 | 2.0k → 1.6k | 182k → 190k | 1.05M → 980k |
| The golden ark | 15k → 2.5k | 114k → 9.4k | 199k → 202k | 1.09M → 996k |

The Low frames grew a little because the lamps are back (about 18k triangles in view). What is left of a frame is
mostly the trees, which aren't culled yet (the M2 problem, planned for milestone 10), and the plaza's people.

### Footprints and lamps

Facilities and landmarks have their footprints in `FOOTPRINTS` (`src/data/world.js`), so the path rules place them
and route a path to their doors. The showcase's facilities and landmarks are the game's placements
(`PLACEMENTS` in `layout.js`), and its other pieces pass their tiles as `reserved`, so the path lamps show again and
keep clear of every piece (`food-night`, `landmarks-night`).

## Open art questions

These are under "Decisions to review" (M7) in [v1-checklist.md](../../v1-checklist.md).
