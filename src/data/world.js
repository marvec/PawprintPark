// World layout data: the grid, plots, the start area and the footprints of things placed on the grid.
// One tile is one grid square (PRD §3); the scene decides how big a tile is in metres.

/** Tiles per side of a land plot. */
export const PLOT_SIZE = 24;
/** Plots per side of the map. */
export const PLOTS_ACROSS = 10;
/** Tiles per side of the map. */
export const MAP_SIZE = PLOT_SIZE * PLOTS_ACROSS;

/**
 * The start area: the plots unlocked in a new zoo, at the middle of the map's south edge so the entrance gate faces
 * the road in. Plot coordinates, inclusive.
 */
export const START_PLOTS = { px0: 4, pz0: 8, px1: 5, pz1: 9 };

/** Enclosure sizes (PRD §5): tiles per side. */
export const ENCLOSURE_SIZES = { S: 6, M: 10, L: 14, XL: 20 };

/** The 16 biomes in PRD order; v1 ships the first 8. Houses are buildings with indoor tanks. */
export const BIOMES = [
  { id: 'farmyard', v1: true },
  { id: 'african-savanna', v1: true },
  { id: 'asian-jungle', v1: true },
  { id: 'polar', v1: true },
  { id: 'coast', v1: true },
  { id: 'wetland', v1: true },
  { id: 'reptile-house', v1: true, house: true },
  { id: 'aviary', v1: true },
  { id: 'temperate-forest', v1: false },
  { id: 'desert', v1: false },
  { id: 'tropical-rainforest', v1: false },
  { id: 'mountain', v1: false },
  { id: 'outback', v1: false },
  { id: 'aquarium', v1: false, house: true },
  { id: 'nocturnal-house', v1: false, house: true },
  { id: 'bug-house', v1: false, house: true },
];

/**
 * Footprints of placeable things, in tiles at rotation 0 (`w` along x, `d` along z). The front faces +z at rotation 0
 * and is where the path connects (an enclosure's viewing side, a building's door). Enclosures take their size from
 * `ENCLOSURE_SIZES`. `group` sorts the rest: the gate, facilities (PRD §11.5), landmarks (PRD §11.9), decorations
 * and the entrance's trophy shelf and conservation wall, each group in the shop's order (landmarks cheapest first).
 */
export const FOOTPRINTS = {
  // The gate starts the path network with a straight avenue into the zoo, `avenue` tiles long.
  'entrance-gate': { w: 6, d: 2, avenue: 12, group: 'gate' },
  // Facilities.
  bin: { w: 1, d: 1, group: 'facility' },
  bench: { w: 1, d: 1, group: 'facility' },
  toilet: { w: 3, d: 2, group: 'facility' },
  drinks: { w: 2, d: 2, group: 'facility' },
  coffee: { w: 2, d: 2, group: 'facility' },
  'ice-cream': { w: 2, d: 2, group: 'facility' },
  hotdog: { w: 2, d: 2, group: 'facility' },
  restaurant: { w: 5, d: 4, group: 'facility' },
  playground: { w: 5, d: 4, group: 'facility' },
  carousel: { w: 4, d: 4, group: 'facility' },
  souvenir: { w: 3, d: 3, group: 'facility' },
  quarters: { w: 4, d: 3, group: 'facility' },
  'show-arena': { w: 9, d: 8, group: 'facility' },
  storehouse: { w: 4, d: 4, group: 'facility' },
  // Landmarks.
  'clock-tower': { w: 3, d: 3, group: 'landmark' },
  'topiary-garden': { w: 5, d: 4, group: 'landmark' },
  'jungle-gate': { w: 5, d: 2, group: 'landmark' },
  windmill: { w: 5, d: 3, group: 'landmark' },
  'fountain-plaza': { w: 6, d: 6, group: 'landmark' },
  lighthouse: { w: 3, d: 3, group: 'landmark' },
  'observation-tower': { w: 3, d: 3, group: 'landmark' },
  'giraffe-statue': { w: 3, d: 3, group: 'landmark' },
  pagoda: { w: 4, d: 4, group: 'landmark' },
  'dino-skeleton': { w: 5, d: 3, group: 'landmark' },
  'panda-statue': { w: 3, d: 3, group: 'landmark' },
  glasshouse: { w: 6, d: 5, group: 'landmark' },
  'elephant-fountain': { w: 5, d: 5, group: 'landmark' },
  balloon: { w: 4, d: 4, group: 'landmark' },
  'rainbow-bridge': { w: 6, d: 3, group: 'landmark' },
  'ferris-wheel': { w: 6, d: 4, group: 'landmark' },
  'light-show': { w: 5, d: 5, group: 'landmark' },
  'golden-ark': { w: 8, d: 5, group: 'landmark' },
  // Decorations: small, and they need no path (`path: false`), so they can stand anywhere free, next to the gate too.
  flowers: { w: 1, d: 1, group: 'decoration', path: false },
  bush: { w: 1, d: 1, group: 'decoration', path: false },
  tree: { w: 1, d: 1, group: 'decoration', path: false },
  planter: { w: 1, d: 1, group: 'decoration', path: false },
  hedge: { w: 2, d: 1, group: 'decoration', path: false },
  rock: { w: 1, d: 1, group: 'decoration', path: false },
  'bird-bath': { w: 1, d: 1, group: 'decoration', path: false },
  fountain: { w: 2, d: 2, group: 'decoration', path: false },
  'statue-lion': { w: 1, d: 1, group: 'decoration', path: false },
  'statue-elephant': { w: 2, d: 2, group: 'decoration', path: false },
  // Holiday decorations (PRD §13.5): in the shop only during their real-world holiday (`holiday`), and they stay for
  // good once bought. Like decorations they need no path.
  pumpkins: { w: 1, d: 1, group: 'seasonal', path: false, holiday: 'halloween' },
  lantern: { w: 1, d: 1, group: 'seasonal', path: false, holiday: 'halloween' },
  scarecrow: { w: 1, d: 1, group: 'seasonal', path: false, holiday: 'halloween' },
  gravestones: { w: 2, d: 1, group: 'seasonal', path: false, holiday: 'halloween' },
  'spooky-tree': { w: 1, d: 1, group: 'seasonal', path: false, holiday: 'halloween' },
  'bat-arch': { w: 3, d: 1, group: 'seasonal', path: false, holiday: 'halloween' },
  'christmas-tree': { w: 2, d: 2, group: 'seasonal', path: false, holiday: 'christmas' },
  snowman: { w: 1, d: 1, group: 'seasonal', path: false, holiday: 'christmas' },
  presents: { w: 1, d: 1, group: 'seasonal', path: false, holiday: 'christmas' },
  'candy-canes': { w: 2, d: 1, group: 'seasonal', path: false, holiday: 'christmas' },
  'light-arch': { w: 3, d: 1, group: 'seasonal', path: false, holiday: 'christmas' },
  reindeer: { w: 1, d: 1, group: 'seasonal', path: false, holiday: 'christmas' },
  // By the gate, facing the avenue: the trophy shelf (PRD §12.4) and the conservation wall (PRD §11.9). They come
  // with every zoo and stay put.
  'trophy-shelf': { w: 3, d: 1, group: 'entrance' },
  'conservation-wall': { w: 6, d: 2, group: 'entrance' },
};

/** The kinds in one footprint group, in order. */
export const kindsOf = (group) => Object.keys(FOOTPRINTS).filter((k) => FOOTPRINTS[k].group === group);

// ---- Events (PRD §13) ------------------------------------------------------------------------------------------

/**
 * The weather (PRD §13.4), one kind a day from the zoo's seed. `rain` and `snow` are the chances per day in each
 * month (January first); snow falls only in months with a mean of `snowBelow` °C or less (otherwise it rains).
 * Heat waves come in spells of `heatSpell` days, at `heat` chance per spell in each month. `temp` shifts the outdoor
 * temperature; animals in rain or snow without a shelter feel `wetChill` °C colder.
 */
export const WEATHER = {
  rain: [0.2, 0.2, 0.3, 0.35, 0.3, 0.25, 0.2, 0.2, 0.3, 0.35, 0.35, 0.25],
  snow: [0.45, 0.35, 0.1, 0, 0, 0, 0, 0, 0, 0, 0.15, 0.4],
  heat: [0, 0, 0, 0, 0.05, 0.3, 0.45, 0.4, 0.05, 0, 0, 0],
  heatSpell: 3,
  snowBelow: 4,
  temp: { sun: 0, rain: -2, snow: -3, heat: 8 },
  wetChill: 3,
};

/**
 * Real-world holidays (PRD §13.5) by the device's date: the first and last day (month 1–12, day) of each. Christmas
 * runs over the new year.
 */
export const HOLIDAYS = {
  halloween: { from: [10, 15], to: [11, 2] },
  christmas: { from: [12, 1], to: [1, 6] },
};
