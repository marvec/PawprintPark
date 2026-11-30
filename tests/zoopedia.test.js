// The Zoopedia and photo mode (PRD §14), settings (PRD §19), photos kept with a slot (PRD §18) and keyboard focus by
// screen position (PRD §19). Pure: no DOM, no WebGL.

import { describe, expect, test } from 'bun:test';
import { createAnimal } from '../src/core/animals.js';
import { noteSpecies } from '../src/core/progression.js';
import { createSettingsStore, defaultSettings, languageFor, normalizeSettings, qualityOf, volumesOf } from '../src/core/settings.js';
import { createSlotStore } from '../src/core/slots.js';
import { createWorld, deserialize, serialize } from '../src/core/state.js';
import { createStrings } from '../src/core/strings.js';
import { deletePhoto, filterEntries, goldNeeded, photoSubject, PHOTOS, photosOf, speciesFacts, takePhoto, zoopediaOf, zoopediaTotals } from '../src/core/zoopedia.js';
import { NEEDS } from '../src/data/animals.js';
import { SPECIES } from '../src/data/species.js';
import { STRINGS } from '../src/data/strings.js';
import { spatialStep } from '../src/ui/focus.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};

describe('the Zoopedia (PRD §14)', () => {
  test('lists all 233 species: owned ones open, the rest with where they unlock or coming soon', () => {
    const s = createWorld({ seed: 4 });
    const list = zoopediaOf(s);
    expect(list).toHaveLength(233);
    expect(list.map((e) => e.id)).toEqual(SPECIES.map((sp) => sp.id));
    const by = Object.fromEntries(list.map((e) => [e.id, e]));
    // A new zoo owns its tutorial sheep.
    expect(by['domestic-sheep']).toMatchObject({ status: 'owned', count: 1, marks: { bronze: true, silver: false, gold: false } });
    // Goats are unlocked at level 1 but not owned; lions need a higher level; the 203 others aren't built yet.
    expect(by['domestic-goat'].status).toBe('available');
    expect(by.lion.status).toBe('locked');
    expect(by.lion.unlockLevel).toBeGreaterThan(1);
    expect(by['snow-leopard'].status).toBe('soon');
    expect(list.filter((e) => e.status === 'soon')).toHaveLength(203);
    expect(zoopediaTotals(list)).toMatchObject({ total: 233, owned: 1, bronze: 1, silver: 0, gold: 0 });
  });

  test('bronze for owning (it stays after the last one leaves), silver for breeding, gold for a photo', () => {
    const s = createWorld({ seed: 4 });
    s.flags.tutorial = 'done';
    const pen = s.placements.filter((p) => p.kind === 'enclosure')[1];
    const goat = createAnimal(s, { species: 'domestic-goat', sex: 'female', enclosure: pen.id });
    noteSpecies(s, 'domestic-goat');
    let e = zoopediaOf(s).find((x) => x.id === 'domestic-goat');
    expect(e.marks).toEqual({ bronze: true, silver: false, gold: false });
    s.progress.bred.push('domestic-goat');
    takePhoto(s, 'domestic-goat');
    s.animals = s.animals.filter((a) => a.id !== goat.id);
    e = zoopediaOf(s).find((x) => x.id === 'domestic-goat');
    expect(e).toMatchObject({ status: 'owned', count: 0, marks: { bronze: true, silver: true, gold: true }, photos: 1 });
  });

  test('an owned species’ page has its status, range, diet, lifespan, pregnancy and three facts, in English and Czech', () => {
    for (const sp of SPECIES.filter((x) => x.v1)) {
      const f = speciesFacts(sp.id);
      expect(f).toMatchObject({ status: sp.iucn, diet: sp.diet, lifespan: NEEDS[sp.id].lifespan, gestationDays: NEEDS[sp.id].gestation });
      for (const lang of ['en', 'cs']) {
        const { t } = createStrings(lang);
        for (const key of [f.range, ...f.facts, `species.${sp.id}`, `diet.${f.diet}`, f.status === 'Dom' ? 'iucn.Dom' : `iucn.${f.status}`]) {
          expect(key in STRINGS[lang], `${lang} ${key}`).toBe(true);
          expect(t(key).length).toBeGreaterThan(2);
        }
      }
    }
    // Every species has its name in both languages; Czech names differ from the English ones.
    for (const sp of SPECIES) for (const lang of ['en', 'cs']) expect(STRINGS[lang][`species.${sp.id}`]).toBeString();
    expect(createStrings('cs').t('species.lion')).not.toBe('Lion');
  });

  test('the tabs, biome chips and search filter the list; the search ignores case and accents', () => {
    const s = createWorld({ seed: 4 });
    const list = zoopediaOf(s);
    expect(filterEntries(list, { tab: 'owned' }).map((e) => e.id)).toEqual(['domestic-sheep']);
    expect(filterEntries(list, { biome: 'polar' }).every((e) => e.biome === 'polar')).toBe(true);
    expect(filterEntries(list, { query: 'ZEBRA' }).map((e) => e.id)).toContain('plains-zebra');
    // By the scientific name, and by a Czech name typed without its háček.
    expect(filterEntries(list, { query: 'panthera leo' }).map((e) => e.id)).toEqual(['lion']);
    const cs = createStrings('cs').t;
    const name = (id) => cs(`species.${id}`);
    const zirafa = filterEntries(list, { query: 'zirafa', name }).map((e) => e.id);
    expect(zirafa).toContain('reticulated-giraffe');
  });
});

describe('photo mode (PRD §14)', () => {
  const camera = { eye: { x: 0, y: 2, z: 0 }, dir: { x: 0, y: 0, z: -1 }, fov: 0.7, aspect: 1.6 };

  test('a photo is of the animal nearest the middle of the frame, in front and within reach', () => {
    const items = [
      { id: 1, species: 'lion', x: 6, y: 0, z: -20, r: 1.5 },
      { id: 2, species: 'plains-zebra', x: 0.5, y: 1, z: -18, r: 1.4 },
      { id: 3, species: 'meerkat', x: 0, y: 1.5, z: 5, r: 0.6 },
      { id: 4, species: 'chicken', x: 0, y: 1.5, z: -200, r: 0.6 },
    ];
    expect(photoSubject(items, camera)).toEqual({ id: 2, species: 'plains-zebra' });
    // Off to the edge of the frame doesn't count; behind or too far doesn't either.
    expect(photoSubject([{ id: 1, species: 'lion', x: 30, y: 0, z: -20 }], camera)).toBeNull();
    expect(photoSubject([items[2], items[3]], camera)).toBeNull();
  });

  test('photos earn the gold mark once and keep the newest few per species and in all', () => {
    const s = createWorld({ seed: 4 });
    const first = takePhoto(s, 'domestic-sheep');
    expect(first.gold).toBe(true);
    expect(takePhoto(s, 'domestic-sheep').gold).toBe(false);
    for (let i = 0; i < PHOTOS.perSpecies; i++) takePhoto(s, 'domestic-sheep');
    expect(photosOf(s, 'domestic-sheep')).toHaveLength(PHOTOS.perSpecies);
    expect(photosOf(s, 'domestic-sheep').map((p) => p.id)).not.toContain(first.photo.id);
    // Past the total, the oldest overall go first.
    const v1 = SPECIES.filter((x) => x.v1).map((x) => x.id);
    let dropped = [];
    for (let i = 0; i < PHOTOS.total + 2; i++) dropped = dropped.concat(takePhoto(s, v1[i % v1.length]).dropped);
    expect(s.progress.photos.length).toBeLessThanOrEqual(PHOTOS.total);
    expect(dropped.length).toBeGreaterThan(0);
    expect(s.progress.photographed).toContain('domestic-sheep');
    // Deleting a photo keeps the mark; photos survive a save.
    const one = s.progress.photos[0].id;
    expect(deletePhoto(s, one)).toBe(true);
    const back = deserialize(serialize(s));
    expect(back.progress.photos).toEqual(s.progress.photos);
    expect(back.progress.photographed).toEqual(s.progress.photographed);
  });

  test('older saves load without photos; the hint names the most numerous species still without gold', () => {
    const s = createWorld({ seed: 4 });
    const data = JSON.parse(serialize(s));
    delete data.progress.photos;
    delete data.progress.photographed;
    delete data.progress.nextPhoto;
    const old = deserialize(JSON.stringify(data));
    expect(zoopediaOf(old).find((e) => e.id === 'domestic-sheep').marks.gold).toBe(false);
    expect(takePhoto(old, 'domestic-sheep').photo.id).toBe(1);
    const fresh = createWorld({ seed: 4 });
    expect(goldNeeded(fresh)).toBe('domestic-sheep');
    takePhoto(fresh, 'domestic-sheep');
    expect(goldNeeded(fresh)).toBeNull();
  });

  test('photos are kept with their slot, count toward storage, go with an export and are deleted with the slot', () => {
    const storage = memory();
    const store = createSlotStore(storage);
    const s = createWorld({ seed: 4 });
    const { id } = /** @type {{ id: number }} */ (store.save(serialize(s), { name: 'A', savedAt: 1, day: 1 }));
    const before = store.usage().bytes;
    const pic = `data:image/jpeg;base64,${'A'.repeat(4000)}`;
    expect(store.savePhoto(id, 1, pic).ok).toBe(true);
    expect(store.photo(id, 1)).toBe(pic);
    expect(store.usage().bytes).toBeGreaterThan(before + 8000);
    // Saving the zoo again keeps its photos.
    store.save(serialize(s), { id, name: 'A', savedAt: 2, day: 1 });
    expect(store.photo(id, 1)).toBe(pic);
    const file = store.exportSlot(id);
    const r = store.importSlot(file, 3);
    expect(r.ok).toBe(true);
    expect(store.photo(/** @type {{ id: number }} */ (r).id, 1)).toBe(pic);
    expect(store.removePhoto(id, 1)).toBe(true);
    expect(store.photo(id, 1)).toBeNull();
    store.savePhoto(id, 2, pic);
    store.remove(id);
    expect([...storage.m.keys()].filter((k) => k.startsWith(`pawprint.photo.${id}.`))).toEqual([]);
    expect(store.savePhoto(999, 1, pic)).toEqual({ ok: false, error: 'slot' });
  });
});

describe('settings (PRD §19)', () => {
  test('quality is picked for the device until the player picks one; volumes, mute, language and motion are kept', () => {
    expect(defaultSettings()).toEqual({ quality: 'auto', music: 60, sound: 80, muted: false, language: 'en', reducedMotion: false });
    expect(qualityOf(defaultSettings(), 'medium')).toBe('medium');
    const storage = memory();
    const store = createSettingsStore(storage, ['cs-CZ']);
    expect(store.get().language).toBe('cs');
    store.set({ quality: 'low', music: 35, muted: true, reducedMotion: true });
    const again = createSettingsStore(storage, ['en-GB']).get();
    expect(again).toEqual({ quality: 'low', music: 35, sound: 80, muted: true, language: 'cs', reducedMotion: true });
    expect(qualityOf(again, 'high')).toBe('low');
    expect(volumesOf(again)).toEqual({ music: 0.35, sound: 0.8, muted: true });
  });

  test('the language follows the device (Czech and Slovak read Czech); damaged settings fall back to defaults', () => {
    expect(languageFor(['sk', 'en'])).toBe('cs');
    expect(languageFor(['de-DE', 'en-US'])).toBe('en');
    expect(languageFor(['fr'])).toBe('en');
    expect(normalizeSettings({ quality: 'ultra', music: 400, sound: -3, muted: 'yes', language: 'de' })).toEqual({ ...defaultSettings(), music: 100, sound: 0 });
    const broken = memory();
    broken.setItem('pawprint.settings', '{not json');
    expect(createSettingsStore(broken).get()).toEqual(defaultSettings());
    // A blocked storage keeps the settings for the session.
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    const s = createSettingsStore(blocked);
    expect(s.set({ sound: 10 }).sound).toBe(10);
  });
});

describe('keyboard focus by screen position (PRD §19)', () => {
  // A 3×2 grid of buttons and a wide one under it.
  const rects = [
    { x: 0, y: 0, w: 100, h: 40 },
    { x: 120, y: 0, w: 100, h: 40 },
    { x: 240, y: 0, w: 100, h: 40 },
    { x: 0, y: 60, w: 100, h: 40 },
    { x: 120, y: 60, w: 100, h: 40 },
    { x: 240, y: 60, w: 100, h: 40 },
    { x: 0, y: 120, w: 340, h: 40 },
  ];
  test('the arrows move to the nearest control that way, in line first; nothing focused starts at the first', () => {
    expect(spatialStep(rects, -1, 'down')).toBe(0);
    expect(spatialStep(rects, 0, 'right')).toBe(1);
    expect(spatialStep(rects, 1, 'down')).toBe(4);
    expect(spatialStep(rects, 4, 'left')).toBe(3);
    expect(spatialStep(rects, 5, 'down')).toBe(6);
    expect(spatialStep(rects, 6, 'up')).toBe(3);
    // At the edge, nothing further: the focus stays.
    expect(spatialStep(rects, 2, 'right')).toBe(-1);
    expect(spatialStep(rects, 0, 'up')).toBe(-1);
  });
});
