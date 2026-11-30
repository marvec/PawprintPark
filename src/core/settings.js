// Settings (PRD §19): graphics quality (picked for the device, can be changed), music and sound volume, mute,
// language and reduced motion. They belong to the device, not to a zoo, so they live under their own storage key
// rather than in a save. Pure: the caller passes the storage, and what the device suggests.

import { LANGUAGES } from '../data/strings.js';
import { QUALITY_NAMES } from '../data/quality.js';

const KEY = 'pawprint.settings';

/**
 * @typedef {{ quality: 'low' | 'medium' | 'high' | 'auto', music: number, sound: number, muted: boolean,
 *   language: 'en' | 'cs', reducedMotion: boolean }} Settings
 *   `quality` 'auto' follows the device's pick; `music` and `sound` are volumes 0–100.
 */

/** The language for a device's preferred languages (`navigator.languages`): Czech or Slovak read Czech, else English. */
export function languageFor(preferred = []) {
  for (const l of preferred) {
    const base = String(l).toLowerCase().split('-')[0];
    if (base === 'cs' || base === 'sk') return 'cs';
    if (base === 'en') return 'en';
  }
  return 'en';
}

/** @returns {Settings} */
export const defaultSettings = (preferred = []) => ({ quality: 'auto', music: 60, sound: 80, muted: false, language: languageFor(preferred), reducedMotion: false });

/**
 * Settings from anything stored, with every field checked (a damaged value falls back to its default).
 * @returns {Settings}
 */
export function normalizeSettings(raw, preferred = []) {
  const d = defaultSettings(preferred);
  const o = raw && typeof raw === 'object' ? raw : {};
  const vol = (v, def) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(100, Math.max(0, v))) : def);
  return {
    quality: o.quality === 'auto' || QUALITY_NAMES.includes(o.quality) ? o.quality : d.quality,
    music: vol(o.music, d.music),
    sound: vol(o.sound, d.sound),
    muted: typeof o.muted === 'boolean' ? o.muted : d.muted,
    language: LANGUAGES.includes(o.language) ? o.language : d.language,
    reducedMotion: typeof o.reducedMotion === 'boolean' ? o.reducedMotion : d.reducedMotion,
  };
}

/** The quality tier to use: the player's pick, or the device's. */
export const qualityOf = (settings, auto) => (settings.quality === 'auto' ? auto : settings.quality);

/** The audio engine's volumes (0–1). */
export const volumesOf = (s) => ({ music: s.music / 100, sound: s.sound / 100, muted: s.muted });

/**
 * Reads and writes the settings in a localStorage-like store. Storage errors are swallowed: the settings then last
 * only until the page closes.
 * @param {{ getItem(k: string): string | null, setItem(k: string, v: string): void }} storage
 */
export function createSettingsStore(storage, preferred = []) {
  let current;
  try {
    current = normalizeSettings(JSON.parse(storage.getItem(KEY) ?? 'null'), preferred);
  } catch {
    current = defaultSettings(preferred);
  }
  return {
    get: () => ({ ...current }),
    /** Changes some settings and stores them; returns the new settings. */
    set(patch) {
      current = normalizeSettings({ ...current, ...patch }, preferred);
      try {
        storage.setItem(KEY, JSON.stringify(current));
      } catch {
        // Kept for this session only.
      }
      return { ...current };
    },
  };
}
