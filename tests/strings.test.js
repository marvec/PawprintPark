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

  test('Czech reads Czech: dates, counts and numbers', () => {
    const cs = createStrings('cs');
    expect(formatDate(calendarOf(START_MINUTE), cs.t)).toBe('1. března roku 1');
    expect([1, 3, 5].map((count) => cs.t('calendar.days', { count }))).toEqual(['1 den', '3 dny', '5 dní']);
    expect(cs.t('hud.zoopedia')).toBe('Zoopedie');
  });
});
