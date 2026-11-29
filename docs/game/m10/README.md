# Milestone 10: drawing a big zoo

A late-game zoo (`__pawprint.fillZoo()`: every plot, 103 enclosures of every v1 biome, 1,100 animals, 110 staff;
economy.md §7's size) on seed 7, seen from near (34 m), mid (80 m) and the overview (300 m) at each quality tier on
desktop (1440×900) and at Medium on a phone (390×844 at 2×). Taken, with the costs below, by
`bun scripts/big-zoo.js --phone` in headless Chrome against the agents' dev server (port 5428); `perf.json` has every
number, per part of the scene.

| Shot | What it shows |
|---|---|
| `near-<tier>` | Close up: full, animated models (High: the nearest at the high mesh, the rest medium; Medium: medium; Low: low), their shadows from the low mesh |
| `mid-<tier>` | Further out: the nearest animals still in full, the rest as instanced stand-ins that bob gently |
| `overview-<tier>` | The overview: no animal models; a badge per enclosure with its species, count and warnings |
| `*-medium-phone` | The same on a phone at Medium |

## The cost of a frame

Software rendering (SwiftShader), so only the counts mean anything, not the time. Triangles and draw calls are the
whole frame, the shadow pass included.

| Tier | View | Triangles | Draw calls | Shadow pass (tris / draws) | Full models (by mesh) | Stand-ins | Staff drawn |
|---|---|---|---|---|---|---|---|
| Low | near | 297,653 | 90 | none (no shadows on Low) | 14 (low 14) | 0 | 4 of 110 |
| Low | mid | 437,239 | 141 | none | 25 (low 25) | 41 | 12 of 110 |
| Low | overview | 753,445 | 240 | none | 0 | 0 | 0 of 110 |
| Medium | near | 638,348 | 133 | 36% / 31% | 14 (medium 14) | 0 | 4 of 110 |
| Medium | mid | 963,274 | 224 | 43% / 37% | 25 (medium 10, low 15) | 41 | 13 of 110 |
| Medium | overview | 1,843,392 | 458 | 54% / 47% | 0 | 0 | 0 of 110 |
| High | near | 945,300 | 135 | 40% / 31% | 14 (high 3, medium 11) | 0 | 4 of 110 |
| High | mid | 1,258,992 | 226 | 44% / 37% | 25 (medium 10, low 15) | 41 | 13 of 110 |
| High | overview | 2,152,210 | 459 | 54% / 47% | 0 | 0 | 0 of 110 |
| Medium (phone) | near | 549,344 | 107 | 42% / 38% | 8 (medium 8) | 0 | 3 of 110 |
| Medium (phone) | mid | 772,280 | 160 | 49% / 45% | 13 (medium 4, low 9) | 6 | 5 of 110 |
| Medium (phone) | overview | 1,496,886 | 327 | 67% / 66% | 0 | 0 | 0 of 110 |

The animals are a small part of every frame: on High, 80k triangles for the 14 models close up (shadows from the
low mesh included), 132k for the 25 models and 13k for the 41 stand-ins at mid, and none in the overview. Before
milestone 10 every one of the 1,100 animals had a full model at the tier's detail; on the body-plan mockup that was
99% of a frame's 1.8M triangles for 71 animals, with the shadow pass drawing each again at full resolution. What is
left heavy is the enclosures (fences, ground and equipment: 1.4M triangles of the High overview, half in the shadow
pass) and High's crowd of 150 visitors with their shadows (about 550k in any view, 45k on Low): see Problems in
`docs/v1-checklist.md`.
