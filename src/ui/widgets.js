// Small HTML builders shared by the game's UI and the UI mockup: buttons, sheets, money, key hints. Pure strings, so
// everything built from them renders under `bun test`. All text comes in through the strings table's `t`.

import { stretchText } from '../core/strings.js';
import { SPECIES } from '../data/species.js';
import { FOOTPRINTS } from '../data/world.js';
import { coinIcon, icon, starIcon } from './icons.js';

/**
 * @typedef {{ t: (key: string, params?: Record<string, string | number>) => string, long: boolean, data: any,
 *   variant?: string, layout: 'phone' | 'phone-land' | 'tablet' | 'desktop', touch: boolean }} Ctx
 */

const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Numbers in the UI language's style (Czech groups thousands with a space). */
export const num = (ctx, n) => new Intl.NumberFormat(ctx.lang ?? (ctx.long ? 'cs' : 'en')).format(n);

/** A species' name in the player's language (the strings table's `species.<id>`; the catalogue's as a fallback). */
export function speciesName(ctx, id) {
  const key = `species.${id}`;
  const v = ctx.t(key);
  if (v !== key) return v;
  const name = SPECIES_BY_ID[id]?.name ?? id;
  return ctx.long ? stretchText(name) : name;
}

export const coins = (ctx, n) => `<span class="money">${coinIcon(16)}${num(ctx, n)}</span>`;
export const stars = (ctx, n) => `<span class="money">${starIcon(16)}${num(ctx, n)}</span>`;

/** A key hint, shown only with a keyboard (touch layouts hide them). */
export const kbd = (k) => (k ? `<kbd>${k === 'escape' ? 'Esc' : k.toUpperCase()}</kbd>` : '');

/**
 * A button. `go` opens a screen (and `variant`); `act` names an action for the game's click handler.
 * @param {string} label
 * @param {{ icon?: string, cls?: string, go?: string, variant?: string, act?: string, arg?: string | number, key?: string,
 *   title?: string, pressed?: boolean, disabled?: boolean, iconOnly?: boolean }} [o]
 */
export function btn(label, o = {}) {
  const attrs = [
    o.go ? `data-go="${o.go}"` : '',
    o.variant ? `data-variant="${o.variant}"` : '',
    o.act ? `data-act="${o.act}"` : '',
    o.arg !== undefined ? `data-arg="${esc(o.arg)}"` : '',
    o.pressed !== undefined ? `aria-pressed="${o.pressed}"` : '',
    o.disabled ? 'disabled' : '',
    o.iconOnly ? `aria-label="${esc(label)}" title="${esc(label)}"` : o.title ? `title="${esc(o.title)}"` : '',
  ].join(' ');
  const body = o.iconOnly ? icon(o.icon) : `${o.icon ? icon(o.icon) : ''}<span>${label}</span>`;
  return `<button type="button" class="btn ${o.cls ?? ''}" ${attrs}>${body}${kbd(o.key)}</button>`;
}

/** A dialog or sheet with a title bar and a close button. `close` is the close button's screen (`go`). */
export function sheet(ctx, { title, body, cls = '', icon: ic = '', back = '', footer = '', close = 'hud' }) {
  return `<section class="sheet ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header class="sheet-head">
      ${back ? btn(ctx.t('ui.back'), { icon: 'back', go: back, iconOnly: true, cls: 'ghost round' }) : ''}
      ${ic ? `<span class="sheet-icon">${ic}</span>` : ''}
      <h2>${title}</h2>
      ${btn(ctx.t('ui.close'), { icon: 'close', go: close, iconOnly: true, cls: 'ghost round', key: '' })}
    </header>
    <div class="sheet-body">${body}</div>
    ${footer ? `<footer class="sheet-foot">${footer}</footer>` : ''}
  </section>`;
}

/** How long ago, in game time (minutes). */
export const ago = (ctx, minutes) => (minutes < 1 ? ctx.t('time.justNow') : minutes < 60 ? ctx.t('time.minutesAgo', { count: minutes }) : minutes < 60 * 24 ? ctx.t('time.hoursAgo', { count: Math.round(minutes / 60) }) : ctx.t('time.daysAgo', { count: Math.round(minutes / 1440) }));

/** An enclosure's or building's display name, e.g. "Savanna 2" (`p.n` is its number within the biome). */
export const placeName = (ctx, p) => (p ? (p.building ? buildingName(ctx, p.building) : ctx.t('place.enclosure', { biome: ctx.t(`biome.short.${p.biome}`), n: p.n })) : ctx.t('place.wholeZoo'));

/** A building's name: facilities, decorations and landmarks by their shop names, the rest (the gate…) as buildings. */
export function buildingName(ctx, kind) {
  const group = FOOTPRINTS[kind]?.group;
  if (group === 'seasonal') return ctx.t(`decoration.${kind}`);
  return ctx.t(group === 'facility' || group === 'decoration' || group === 'landmark' ? `${group}.${kind}` : `building.${kind}`);
}
