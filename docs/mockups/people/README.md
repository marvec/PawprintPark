# People and buildings mockup (milestone 7)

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

## Open art questions

These are under "Decisions to review" (M7) in [v1-checklist.md](../../v1-checklist.md).
