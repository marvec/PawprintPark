// Quality tiers (CLAUDE.md: from day one). The default is picked from the device; players can change it.
// `visitorCap` is how many visitors walk around as figures (PRD §10.1: about 40 on phones, 150 on desktop).
// Drawing a big zoo (PRD §17.1, milestone 10): `animalBudget` animals get full, animated models, `staffBudget` staff
// are drawn as figures, `bestMesh` caps the animal mesh resolution, `standinTriangles` is a distant stand-in's size,
// and `sway` lets the trees sway (High only).

export const QUALITY = {
  low: { maxDpr: 1, shadows: false, shadowMapSize: 0, detail: 0.6, antialias: false, animalBudget: 40, staffBudget: 12, bestMesh: 'low', standinTriangles: 160, visitorCap: 40, sway: false },
  medium: { maxDpr: 1.5, shadows: true, shadowMapSize: 1024, detail: 0.8, antialias: true, animalBudget: 80, staffBudget: 24, bestMesh: 'medium', standinTriangles: 240, visitorCap: 80, sway: false },
  high: { maxDpr: 2, shadows: true, shadowMapSize: 1024, detail: 1, antialias: true, animalBudget: 150, staffBudget: 40, bestMesh: 'high', standinTriangles: 320, visitorCap: 150, sway: true },
};

export const QUALITY_NAMES = /** @type {const} */ (['low', 'medium', 'high']);

/**
 * How many visitors walk around as figures (PRD §10.1: about 40 on phones and 150 on desktop, scaled by the tier):
 * the tier's `visitorCap`, halved on a phone.
 */
export const visitorCapFor = (tier, { phone = false } = {}) => {
  const cap = (QUALITY[tier] ?? QUALITY.medium).visitorCap;
  return phone ? Math.round(cap / 2) : cap;
};

/** Default tier: touch devices start on medium, desktops on high. */
export const defaultQuality = (isTouch) => (isTouch ? 'medium' : 'high');

/** The animal builder's detail for each mesh resolution (the builder's own tiers: high subdivides twice). */
export const MESH_DETAIL = { high: 1, medium: 0.8, low: 0.6 };
export const MESH_ORDER = /** @type {const} */ (['low', 'medium', 'high']);

/**
 * Distances (metres) for drawing a big zoo (PRD §17.1). From the camera's eye: full models up to `full`, the high
 * mesh up to `high`, medium up to `medium`; stand-ins up to `standin`. Each switch has a `margin` a model must cross
 * before it changes back, so animals near a switch don't flicker. With the camera further than `overview` from its
 * focus, no animal is drawn: the overview shows badges. `keep` is how much nearer a model already drawn in full counts
 * when the budget is full, so two animals at the same distance don't swap.
 */
export const DRAW = {
  full: 95,
  high: 42,
  medium: 70,
  standin: 420,
  margin: 8,
  keep: 6,
  /** The camera's own overview distance (game/camera.js `OVERVIEW_DIST`): badges instead of animals from there on. */
  overview: 110,
  /** Seconds a model takes to fade in or out. */
  fade: 0.45,
  /**
   * The late-game shadow pass (milestone 12, the M10 Problems entry): enclosures further than this (metres, centre
   * to the camera's focus) cast no shadow, and the crowd casts none once the camera is further than `crowdShadow` from
   * its focus. Their shadows are a few pixels there.
   */
  enclosureShadow: 150,
  crowdShadow: 120,
};
