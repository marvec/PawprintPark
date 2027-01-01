import { describe, expect, test } from 'bun:test';
import { createStrings, formatDate, formatTime } from '../src/core/strings.js';
import { calendarOf, START_MINUTE } from '../src/core/time.js';
import { BIOMES } from '../src/data/world.js';
import { STRINGS } from '../src/data/strings.js';

describe('strings table', () => {
  const { t } = createStrings('en');

  test('fills placeholders', () => {
    expect(t('slots.storage', { percent: 42 })).toBe('Storage used: 42%');
  });

  test('picks plural forms by count, per language rules', () => {
    expect(t('calendar.days', { count: 1 })).toBe('1 day');
    expect(t('calendar.days', { count: 3 })).toBe('3 days');
    const table = { en: {}, cs: { k: { one: '{count} den', few: '{count} dny', other: '{count} dní' } } };
    const cs = createStrings('cs', table).t;
    expect([1, 3, 5].map((count) => cs('k', { count }))).toEqual(['1 den', '3 dny', '5 dní']);
  });

  test('falls back to English, then to the key', () => {
    const table = { en: { a: 'March' }, cs: {} };
    const cs = createStrings('cs', table);
    expect(cs.t('a')).toBe('March');
    expect(cs.has('a')).toBe(false);
    expect(cs.t('no.such.key')).toBe('no.such.key');
  });

  test('formats the date and time', () => {
    const cal = calendarOf(START_MINUTE + 65);
    expect(formatDate(cal, t)).toBe('1 March, year 1');
    expect(formatTime(cal, t)).toBe('8:05');
  });

  test('every biome and month has a name', () => {
    for (const b of BIOMES) expect(STRINGS.en[`biome.${b.id}`]).toBeString();
    for (let m = 1; m <= 12; m++) expect(STRINGS.en[`calendar.month.${m}`]).toBeString();
  });
});

describe('English and Czech (PRD §19)', () => {
  const placeholders = (v) => [...new Set(String(v).match(/\{\w+\}/g) ?? [])].sort();
  const forms = (v) => (typeof v === 'object' ? Object.values(v) : [v]);

  test('every key exists in both languages, and nothing extra in Czech', () => {
    const en = Object.keys(STRINGS.en);
    const cs = Object.keys(STRINGS.cs);
    expect(en.filter((k) => !(k in STRINGS.cs))).toEqual([]);
    expect(cs.filter((k) => !(k in STRINGS.en))).toEqual([]);
    expect(en.length).toBeGreaterThan(1500);
  });

  test('each translation has the same placeholders, and Czech plurals have one, few and other forms', () => {
    const bad = [];
    for (const [key, en] of Object.entries(STRINGS.en)) {
      const cs = STRINGS.cs[key];
      const want = placeholders(forms(en).join(' '));
      for (const f of forms(cs)) if (placeholders(f).some((p) => !want.includes(p))) bad.push(`${key}: ${f}`);
      // Every placeholder the English uses shows up in the Czech (in at least one form).
      if (want.some((p) => !placeholders(forms(cs).join(' ')).includes(p))) bad.push(`${key}: missing ${want}`);
      if (typeof en === 'object' && typeof cs === 'object') for (const form of ['one', 'few', 'other']) if (!(form in cs)) bad.push(`${key}: no ${form}`);
      if (typeof cs === 'string' && !cs.trim() && String(en).trim()) bad.push(`${key}: empty`);
    }
    expect(bad).toEqual([]);
  });

  test('a count picks the zero form for 0 when there is one, and a count formatted for display still picks its form', () => {
    const table = { en: {}, cs: { k: { zero: 'žádný druh', one: '{count} druh', few: '{count} druhy', other: '{count} druhů' }, n: { one: '{count} druh', few: '{count} druhy', other: '{count} druhů' } } };
    const cs = createStrings('cs', table).t;
    expect([0, 1, 2, 4, 5, 22].map((count) => cs('k', { count }))).toEqual(['žádný druh', '1 druh', '2 druhy', '4 druhy', '5 druhů', '22 druhů']);
    // Without a zero form, 0 reads like 5.
    expect(cs('n', { count: 0 })).toBe('0 druhů');
    // `num` output: "1 500" (a narrow space) and "3".
    expect(cs('k', { count: '1 500' })).toBe('1 500 druhů');
    expect(cs('k', { count: '3' })).toBe('3 druhy');
    expect(createStrings('en').t('stars.pack', { count: '1' })).toBe('1 star');
  });

  test('Czech numbers agree with their nouns: 1 druh, 2–4 druhy, 5 druhů, and žádný for none where it can show', () => {
    const { t } = createStrings('cs');
    expect([1, 2, 3, 4, 5, 12].map((count) => t('goal.species', { count }))).toEqual(['Chovej 1 druh', 'Chovej 2 druhy', 'Chovej 3 druhy', 'Chovej 4 druhy', 'Chovej 5 druhů', 'Chovej 12 druhů']);
    expect([1, 3, 10].map((count) => t('goal.animals', { count }))).toEqual(['Starej se o 1 zvíře', 'Starej se o 3 zvířata', 'Starej se o 10 zvířat']);
    expect([1, 2, 50].map((count) => t('goal.visitors', { count }))).toEqual(['Přilákej 1 návštěvníka za den', 'Přilákej 2 návštěvníky za den', 'Přilákej 50 návštěvníků za den']);
    expect([1, 3, 12].map((count) => t('market.tiles', { count }))).toEqual(['1 políčko na zvíře', '3 políčka na zvíře', '12 políček na zvíře']);
    expect([1, 2, 7].map((count) => t('driver.space.short', { count }))).toEqual(['Málo místa: chybí 1 políčko', 'Málo místa: chybí 2 políčka', 'Málo místa: chybí 7 políček']);
    expect([0, 1, 2, 9].map((count) => t('shop.food.stock', { stock: 8, count }))).toEqual([
      'Skladem 8 · dojde ještě dnes',
      'Skladem 8 · vydrží 1 den',
      'Skladem 8 · vydrží 2 dny',
      'Skladem 8 · vydrží 9 dní',
    ]);
    expect([0, 1, 5].map((count) => t('stats.work.animals', { count }))).toEqual(['žádné zvíře', '1 zvíře', '5 zvířat']);
    expect([0, 1, 2].map((count) => t('staff.zoneCount', { count }))).toEqual(['žádný výběh', '1 výběh', '2 výběhy']);
    expect(t('goals.done', { count: 0 })).toBe('Zatím žádný splněný cíl.');
    expect(t('shop.conservation.hint', { count: 0 })).toBe('Tvoje zoo zatím nepodpořila žádný projekt.');
  });

  test('no Czech text puts a number before a noun without plural forms', () => {
    // A number placeholder may be followed by a unit, a preposition or a mass noun, which don't change with it;
    // anything else is a counted noun and needs { one, few, other }.
    const NUMBERS = /\{(count|tiles|days|beds|capacity|max|total|used|have|n|owned|left|points|hours|minutes|min|kb|metres|area|level|xp|next|coins|amount|price|cost|fee|fair|limit|stars|score|percent|degrees|litter|rep)\}\s*([\p{L}°×%][^\s{}.,:;!?()]*)/gu;
    const FINE = new Set(['Z', 'XP', '°C', 'm', 'm²', 'kB', 'MB', '×', '%', 'z', 'ze', 'za', 'v', 'spokojenosti']);
    // The Zoopedia's total is always the whole catalogue.
    const FIXED = new Set(['zoopedia.progress']);
    const bad = [];
    for (const [key, cs] of Object.entries(STRINGS.cs)) {
      if (typeof cs !== 'string' || FIXED.has(key)) continue;
      for (const m of cs.matchAll(NUMBERS)) if (!FINE.has(m[2])) bad.push(`${key}: ${cs}`);
    }
    expect(bad).toEqual([]);
  });

  test('a string with a zero form in one language has it in the other', () => {
    const zero = (v) => typeof v === 'object' && 'zero' in v;
    const bad = Object.keys(STRINGS.en).filter((k) => zero(STRINGS.en[k]) !== zero(STRINGS.cs[k]));
    expect(bad).toEqual([]);
  });

  test('Czech reads Czech: dates, counts and numbers', () => {
    const cs = createStrings('cs');
    expect(formatDate(calendarOf(START_MINUTE), cs.t)).toBe('1. března roku 1');
    expect([1, 3, 5].map((count) => cs.t('calendar.days', { count }))).toEqual(['1 den', '3 dny', '5 dní']);
    expect(cs.t('hud.zoopedia')).toBe('Zoopedie');
  });
});
