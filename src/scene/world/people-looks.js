// What people look like (PRD §9, §10, §13.3, §13.5): seeded visitors of every age, body shape and colour, their
// Halloween and Christmas outfits, the four staff uniforms and the welfare inspector. Pure data from a seed, so the
// same visitor always looks the same; the crowd (crowd.js) draws them.

import { createRng } from '../../core/rng.js';

export const AGES = /** @type {const} */ (['kid', 'teen', 'adult', 'elderly']);
export const HOLIDAYS = /** @type {const} */ (['none', 'halloween', 'christmas']);
export const STAFF_ROLES = /** @type {const} */ (['caretaker', 'janitor', 'guard', 'vet']);

const SKIN = [0xf6d2b0, 0xeec09a, 0xd9a47a, 0xb8825a, 0x8f5e3c, 0x6a4430];
const HAIR = [0x2a2220, 0x4a3226, 0x6a4a32, 0x8a5a32, 0xd8b06a, 0xc8642c, 0x2a2a2a];
const GREY_HAIR = [0xd8d4cc, 0xbab4aa, 0xf0ece4, 0x9a948a];
const TOPS = [0xe8665a, 0xf2a03c, 0xf2d04a, 0x7ac06a, 0x4aa8c8, 0x5a7ad8, 0xb07ad8, 0xf08ab0, 0xf7f3ea, 0x3a4a6a, 0x5ac0a8, 0xe8c8a0];
const BOTTOMS = [0x4a6a9a, 0x3a5a8a, 0x2e3440, 0x8a7a5a, 0xc8b48a, 0x5a5a62, 0x6a4a3a, 0xa8c8e0, 0xe8a0a0];
const SHOES = [0xf7f3ea, 0x2e2a28, 0x6a4a32, 0xd8402c, 0x4a6ad0, 0x8a8a8a];
const ACCENTS = [0xe8402c, 0xf2c23c, 0x3a9ad8, 0x4ab06a, 0xf08ab0, 0x8a5ad8, 0xf28a2c, 0x2ac0c0];
const HAIRDOS = ['hair-short', 'hair-long', 'hair-bun', 'hair-ponytail', 'hair-curly'];

/** Body shape ranges per age: height scale, girth, head size. */
const SHAPES = {
  kid: { height: [0.58, 0.68], girth: [0.95, 1.1], head: [1.34, 1.42] },
  teen: { height: [0.84, 0.92], girth: [0.92, 1.1], head: [1.18, 1.24] },
  adult: { height: [0.94, 1.06], girth: [0.95, 1.45], head: [1.12, 1.18] },
  elderly: { height: [0.88, 0.96], girth: [1.0, 1.4], head: [1.12, 1.16] },
};

/** Share of each age group in a crowd. */
const AGE_WEIGHTS = { kid: 0.26, teen: 0.1, adult: 0.48, elderly: 0.16 };

/**
 * A visitor's look from a seed.
 * @param {number} seed
 * @param {{ holiday?: typeof HOLIDAYS[number], age?: typeof AGES[number] }} [opts]
 * @returns {import('./crowd.js').PersonLook}
 */
export function visitorLook(seed, { holiday = 'none', age } = {}) {
  const rng = createRng(seed);
  const pick = (list) => list[Math.floor(rng.next() * list.length)];
  const chance = (p) => rng.next() < p;
  if (!age) {
    let r = rng.next();
    age = /** @type {any} */ (AGES.find((a) => (r -= AGE_WEIGHTS[a]) < 0) ?? 'adult');
  } else rng.next();
  const s = SHAPES[age];
  const shape = { height: rng.range(...s.height), girth: rng.range(...s.girth), head: rng.range(...s.head) };
  const colors = {
    skin: pick(SKIN),
    top: pick(TOPS),
    bottom: pick(BOTTOMS),
    hair: age === 'elderly' ? pick(GREY_HAIR) : pick(HAIR),
    shoes: pick(SHOES),
    accent: pick(ACCENTS),
  };
  const items = [];
  let hair = age === 'elderly' && chance(0.25) ? null : pick(HAIRDOS);
  if (age === 'adult' && hair === 'hair-short' && chance(0.2)) items.push('beard');
  let hat = null;
  if (age === 'elderly' && chance(0.35)) hat = 'sunhat';
  else if (chance(0.18)) hat = age === 'kid' ? 'cap' : pick(['cap', 'sunhat']);
  if (age !== 'kid' && chance(age === 'elderly' ? 0.55 : 0.15)) items.push('glasses');
  if ((age === 'kid' || age === 'teen') && chance(0.3)) items.push('backpack');
  else if (age === 'adult' && chance(0.12)) items.push('backpack');
  if (age !== 'kid' && chance(0.18)) items.push('skirt');
  if (age === 'kid' && chance(0.3)) items.push('balloon');
  if (age === 'elderly' && chance(0.3)) items.push('cane');

  if (holiday === 'halloween' && chance(age === 'elderly' ? 0.35 : 0.75)) {
    colors.top = pick([0xf08a24, 0x2c2438, 0x6a3a9a, 0x3a3a3a, 0x8ac04a]);
    colors.accent = pick([0xf08a24, 0x8a4ac8, 0x8ac04a]);
    const costume = pick(age === 'kid' ? ['pumpkin-head', 'witch-hat', 'cat-ears', 'horns'] : ['witch-hat', 'cat-ears', 'horns', 'ribs']);
    if (costume === 'pumpkin-head') hair = null;
    if (costume === 'ribs') {
      colors.top = 0x2c2438;
      colors.bottom = 0x2c2438;
    }
    if (costume.endsWith('hat') || costume === 'pumpkin-head') hat = costume;
    else {
      items.push(costume);
      if (costume !== 'ribs') hat = null;
    }
    if (costume !== 'ribs' && chance(0.4)) items.push('cape');
  } else if (holiday === 'christmas' && chance(age === 'elderly' ? 0.5 : 0.75)) {
    colors.top = pick([0xd8302c, 0x3a8a4a, 0xf7f3ea, 0x2a5a9a, 0xb02a3a]);
    colors.accent = pick([0xd8302c, 0xf7f3ea, 0x3a8a4a, 0xf2c23c]);
    hat = pick(['santa-hat', 'elf-hat', 'beanie', 'antlers', null]);
    if (chance(0.55)) items.push('scarf');
    if (chance(0.4)) items.push('jumper-band');
  }
  if (hair && hat !== 'pumpkin-head') items.unshift(hair);
  if (hat) items.push(hat);
  return { colors, shape, items, age };
}

/** Staff uniforms (PRD §9): each role reads by its colour and what it carries. */
const UNIFORMS = {
  caretaker: { top: 0x8aa860, bottom: 0x4a6a3a, shoes: 0x3a5a32, accent: 0x4a6a3a, items: ['bush-hat', 'overalls', 'bucket'] },
  janitor: { top: 0x4a7ab0, bottom: 0x34486a, shoes: 0x2e2a28, accent: 0xe8e040, items: ['work-cap', 'hi-vis', 'broom', 'bin-bag'] },
  guard: { top: 0x2c3e66, bottom: 0x23345a, shoes: 0x1a1a1a, accent: 0xe8c040, items: ['peaked-cap', 'badge'] },
  vet: { top: 0x5ab8b0, bottom: 0x4aa8a0, shoes: 0xf7f3ea, accent: 0x4aa8a0, items: ['vet-coat', 'stethoscope', 'vet-bag'] },
  inspector: { top: 0x4a4a54, bottom: 0x44444c, shoes: 0x2e2a28, accent: 0xc83a3a, items: ['bowler', 'tie', 'clipboard', 'glasses', 'lanyard'] },
};

/**
 * A staff member's (or the inspector's) look: the role's uniform on a seeded person.
 * @param {typeof STAFF_ROLES[number] | 'inspector'} role
 * @param {number} seed
 * @returns {import('./crowd.js').PersonLook}
 */
export function staffLook(role, seed) {
  const u = UNIFORMS[role];
  const rng = createRng(seed);
  const pick = (list) => list[Math.floor(rng.next() * list.length)];
  const shape = { height: rng.range(0.96, 1.04), girth: rng.range(1.0, 1.25), head: 1.15 };
  const colors = { skin: pick(SKIN), top: u.top, bottom: u.bottom, hair: pick(HAIR), shoes: u.shoes, accent: u.accent };
  const hair = role === 'vet' ? pick(['hair-bun', 'hair-ponytail', 'hair-short']) : pick(['hair-short', 'hair-short', 'hair-curly', 'hair-ponytail']);
  const coveredHead = u.items.some((i) => /hat|cap|bowler/.test(i));
  const items = [...(coveredHead && hair !== 'hair-ponytail' ? [] : [hair]), ...u.items];
  return { colors, shape, items, role };
}

/** Every role with a look: the four staff roles and the inspector. */
export const UNIFORM_ROLES = /** @type {const} */ ([...STAFF_ROLES, 'inspector']);
