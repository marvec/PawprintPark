// The Zoopedia, photo mode and settings (PRD §14, §19), built from the approved UI mockup (milestone 3: the
// `zoopedia`, `species`, `photo` and `settings` screens). Pure HTML builders: the game passes view models, so they
// render under `bun test`. All text comes through the strings table.

import { SPECIES } from '../data/species.js';
import { icon, warningIcon, WARNING_KINDS } from './icons.js';
import { btn, esc, num, sheet, speciesName } from './widgets.js';

const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
/** The v1 biomes, as the Zoopedia's filter chips (the other 8 come with their species, PRD §20). */
export const ZOOPEDIA_BIOMES = ['all', 'farmyard', 'african-savanna', 'asian-jungle', 'polar', 'coast', 'wetland', 'reptile-house', 'aviary'];
const MARKS = ['bronze', 'silver', 'gold'];

const portrait = (id, { size = 64, silhouette = false } = {}) =>
  `<img class="portrait ${silhouette ? 'silhouette' : ''}" data-portrait="${id}" ${silhouette ? 'data-silhouette="1"' : ''} width="${size}" height="${size}" alt="">`;

const marks = (ctx, m) => `<span class="marks" aria-label="${MARKS.filter((k) => m[k]).map((k) => ctx.t(`mark.${k}`)).join(', ')}">${MARKS.map((k) => `<i class="mark ${k} ${m[k] ? 'on' : ''}" title="${ctx.t(`mark.${k}`)}: ${ctx.t(`mark.${k}.how`)}"></i>`).join('')}</span>`;

/** What a card says under the name. */
function entryLine(ctx, e) {
  if (e.status === 'owned') return ctx.t('zoopedia.owned', { count: e.count });
  if (e.status === 'available') return ctx.t('zoopedia.available');
  if (e.status === 'soon') return ctx.t('zoopedia.soon');
  return ctx.t('ui.unlocksAt', { level: e.unlockLevel });
}

/**
 * The Zoopedia: all 233 species, owned ones with their marks, the rest as silhouettes with where they unlock.
 * @param {import('./widgets.js').Ctx} ctx
 * @param {{ entries: import('../core/zoopedia.js').Entry[], totals: ReturnType<typeof import('../core/zoopedia.js').zoopediaTotals>,
 *   tab: 'all' | 'owned', biome: string, query: string }} m `entries` already filtered
 */
export function zoopediaSheet(ctx, m) {
  const cards = m.entries
    .map((e) => {
      const known = e.status === 'owned' || e.status === 'available';
      const lock = e.status === 'soon' || e.status === 'locked' ? icon('lock', { size: 12 }) : '';
      return `<li><button type="button" class="sp-card ${e.status}" data-act="species" data-arg="${e.id}">${portrait(e.id, { size: 64, silhouette: !known })}<b>${speciesName(ctx, e.id)}</b><small>${lock}${entryLine(ctx, e)}</small>${e.status === 'owned' ? marks(ctx, e.marks) : ''}</button></li>`;
    })
    .join('');
  const chips = ZOOPEDIA_BIOMES.map(
    (b) => `<button type="button" class="biome-chip small" data-act="zp-biome" data-arg="${b}" aria-pressed="${b === m.biome}">${b === 'all' ? ctx.t('zoopedia.allBiomes') : `<span class="swatch b-${b}"></span>${ctx.t(`biome.short.${b}`)}`}</button>`,
  ).join('');
  const tabs = ['all', 'owned'].map((id) => `<button type="button" role="tab" class="tab" data-act="zp-tab" data-arg="${id}" aria-selected="${id === m.tab}">${ctx.t(`zoopedia.tab.${id}`)}</button>`).join('');
  const t = m.totals;
  return sheet(ctx, {
    title: ctx.t('hud.zoopedia'),
    cls: 'full zoopedia',
    icon: icon('book'),
    body: `<div class="zp-top"><label class="search">${icon('search', { size: 18 })}<input type="search" data-input="zp-search" value="${esc(m.query)}" placeholder="${ctx.t('zoopedia.search')}" aria-label="${ctx.t('zoopedia.search')}"></label><span class="progress-text">${ctx.t('zoopedia.progress', { owned: num(ctx, t.owned), total: num(ctx, t.total) })}</span>
      <span class="zp-marks">${MARKS.map((k) => `<span class="zp-mark" title="${ctx.t(`mark.${k}.how`)}"><i class="mark ${k} on"></i>${num(ctx, t[k])}</span>`).join('')}</span></div>
    <nav class="tabs" role="tablist">${tabs}</nav>
    <div class="biome-filter">${chips}</div>
    ${cards ? `<ul class="sp-grid">${cards}</ul>` : `<p class="hint">${ctx.t(m.tab === 'owned' && !m.query ? 'zoopedia.noneOwned' : 'zoopedia.noMatch')}</p>`}`,
  });
}

/**
 * One species' page. Owned: the portrait with "hear its call", the marks, status, range, diet, lifespan, pregnancy,
 * facts and the photos. Not owned: the silhouette, where and when it unlocks, and the marks to earn.
 * @param {import('./widgets.js').Ctx} ctx
 * @param {{ entry: import('../core/zoopedia.js').Entry, facts: ReturnType<typeof import('../core/zoopedia.js').speciesFacts>,
 *   photos: { id: number, src: string | null, minute: number }[], photo?: number | null, prev?: string | null, next?: string | null }} m
 *   `photo`: the photo shown large; `prev`/`next`: the neighbouring species in the list the page was opened from
 */
export function speciesPage(ctx, m) {
  const { entry: e, facts: f } = m;
  const owned = e.status === 'owned';
  const markRow = MARKS.map(
    (k) => `<li class="mark-row ${e.marks[k] ? 'on' : ''}"><i class="mark ${k} ${e.marks[k] ? 'on' : ''}"></i><span><b>${ctx.t(`mark.${k}`)}</b><small>${ctx.t(`mark.${k}.how`)}</small></span>${e.marks[k] ? icon('check', { size: 18 }) : ''}</li>`,
  ).join('');
  const biome = ctx.t(`biome.${f.biome}`);
  let body;
  if (!owned) {
    const how =
      e.status === 'soon' ? ctx.t('zoopedia.soonHow', { biome }) : e.status === 'available' ? ctx.t('zoopedia.availableHow', { biome }) : ctx.t('zoopedia.lockedHow', { level: e.unlockLevel, biome });
    body = `<div class="sp-hero locked">${portrait(e.id, { size: 200, silhouette: e.status !== 'available' })}</div>
       <h3>${speciesName(ctx, e.id)}</h3><p class="sub"><i>${esc(f.scientific)}</i></p>
       <div class="callout">${icon(e.status === 'available' ? 'shop' : 'lock')}<span>${how}</span>${e.status === 'available' ? btn(ctx.t('zoopedia.toMarket'), { icon: 'shop', cls: 'small', act: 'zp-market' }) : ''}</div>
       <ul class="mark-list">${markRow}</ul>`;
  } else {
    const shown = m.photos.find((p) => p.id === m.photo);
    const photos = m.photos.length
      ? `<div class="photos">${m.photos
          .map(
            (p, i) =>
              `<button type="button" class="photo-thumb p${i % 3}" data-act="zp-photo" data-arg="${p.id}" aria-pressed="${p.id === m.photo}" aria-label="${ctx.t('zoopedia.photoOpen', { n: i + 1 })}">${p.src ? `<img src="${p.src}" width="96" height="60" alt="">` : portrait(e.id, { size: 72 })}</button>`,
          )
          .join('')}</div>
        ${
          shown
            ? `<figure class="photo-large">${shown.src ? `<img src="${shown.src}" alt="${esc(ctx.t('zoopedia.photoAlt', { species: speciesName(ctx, e.id) }))}">` : ''}<figcaption>${btn(ctx.t('photo.download'), { icon: 'download', cls: 'small', act: 'photo-download', arg: shown.id })}${btn(ctx.t('photo.share'), { icon: 'share', cls: 'small', act: 'photo-share', arg: shown.id })}${btn(ctx.t('zoopedia.photoDelete'), { icon: 'trash', iconOnly: true, cls: 'ghost round small bad', act: 'photo-delete', arg: shown.id })}</figcaption></figure>`
            : ''
        }`
      : `<p class="hint">${ctx.t('zoopedia.noPhotos')}</p>`;
    const status = f.status === 'Dom' ? `<span class="iucn i-Dom">${ctx.t('iucn.short.Dom')}</span> ${ctx.t('iucn.Dom')}` : `<span class="iucn i-${f.status}">${f.status}</span> ${ctx.t(`iucn.${f.status}`)}`;
    body = `<div class="sp-hero">${portrait(e.id, { size: 200 })}${btn(ctx.t('zoopedia.listen'), { icon: 'volume', cls: 'round listen', iconOnly: true, act: 'listen', arg: e.id })}</div>
       <h3>${speciesName(ctx, e.id)}</h3><p class="sub"><i>${esc(f.scientific)}</i> · ${biome}</p>
       <p class="sub">${ctx.t('zoopedia.owned', { count: e.count })}</p>
       <ul class="mark-list">${markRow}</ul>
       <dl class="facts">
         <dt>${ctx.t('zoopedia.status')}</dt><dd>${status}</dd>
         <dt>${ctx.t('zoopedia.range')}</dt><dd>${ctx.t(f.range)}</dd>
         <dt>${ctx.t('zoopedia.diet')}</dt><dd>${ctx.t(`diet.${f.diet}`)}${f.portions ? ` · ${ctx.t('zoopedia.portions', { count: f.portions })}` : ''}</dd>
         ${f.lifespan ? `<dt>${ctx.t('zoopedia.lifespan')}</dt><dd>${ctx.t('zoopedia.years', { count: f.lifespan })}</dd>` : ''}
         ${f.gestationDays ? `<dt>${ctx.t('zoopedia.gestation')}</dt><dd>${ctx.t('zoopedia.days', { count: f.gestationDays })}</dd>` : ''}
       </dl>
       <h4>${ctx.t('zoopedia.facts')}</h4><ul class="fact-list">${f.facts.map((k) => `<li>${icon('sparkle', { size: 16 })}<span>${ctx.t(k)}</span></li>`).join('')}</ul>
       <h4>${ctx.t('zoopedia.photos')}</h4>${photos}`;
  }
  const nav = m.prev || m.next ? `<nav class="sp-nav">${m.prev ? btn(speciesName(ctx, m.prev), { icon: 'back', cls: 'ghost small', act: 'species', arg: m.prev }) : '<span></span>'}${m.next ? btn(speciesName(ctx, m.next), { icon: 'next', cls: 'ghost small', act: 'species', arg: m.next }) : ''}</nav>` : '';
  return sheet(ctx, { title: ctx.t('hud.zoopedia'), cls: 'full species', icon: icon('book'), back: m.back ?? 'zoopedia', body: `<div class="sp-page">${body}${nav}</div>` });
}

/**
 * Photo mode: no HUD, a frame with thirds, the tools (turn, time of day, grid, zoom, tilt), the shutter and the last
 * photo; after a shot, a toast with Download and Share.
 * @param {import('./widgets.js').Ctx} ctx
 * @param {{ grid: boolean, zoom: number, tilt: number, time: string, goal: string | null, last: { species: string | null, src: string | null } | null,
 *   count: number, taken: { species: string | null, gold: boolean, src: string | null } | null, flash: boolean }} m
 */
export function photoLayer(ctx, m) {
  const frame = `<div class="photo-frame ${m.grid ? '' : 'no-grid'}" aria-hidden="true">${m.grid ? '<i class="third v1"></i><i class="third v2"></i><i class="third h1"></i><i class="third h2"></i>' : ''}<span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span></div>`;
  const hint = m.goal ? `<span class="photo-hint glass">${icon('sparkle', { size: 16 })}${ctx.t('photo.goal', { species: speciesName(ctx, m.goal) })}</span>` : `<span class="photo-hint glass">${icon('sparkle', { size: 16 })}${ctx.t('photo.allGold')}</span>`;
  const keys = ctx.touch ? '' : `<span class="photo-keys glass">${ctx.t('photo.keys')}</span>`;
  const gallery = m.last
    ? `<button type="button" class="gallery" data-act="photo-gallery" aria-label="${ctx.t('photo.gallery')}">${m.last.src ? `<img src="${m.last.src}" width="44" height="44" alt="">` : portrait(m.last.species ?? 'domestic-sheep', { size: 44 })}<span class="count">${num(ctx, m.count)}</span></button>`
    : '<span class="photo-spacer"></span>';
  const taken = m.taken
    ? `<section class="toast photo-saved" role="status">${m.flash ? '<span class="flash"></span>' : ''}${m.taken.src ? `<img class="snap" src="${m.taken.src}" width="72" height="45" alt="">` : ''}<div><b>${m.taken.species ? ctx.t('photo.saved', { species: speciesName(ctx, m.taken.species) }) : ctx.t('photo.savedZoo')}</b>${m.taken.gold ? `<small><i class="mark gold on"></i>${ctx.t('photo.gold')}</small>` : ''}</div><div class="toast-actions">${btn(ctx.t('photo.download'), { icon: 'download', cls: 'small', act: 'photo-download', arg: 'last' })}${btn(ctx.t('photo.share'), { icon: 'share', cls: 'small', act: 'photo-share', arg: 'last' })}</div></section>`
    : '';
  return `${frame}
  <div class="photo-top">${btn(ctx.t('photo.exit'), { icon: 'close', cls: 'glass', act: 'photo-exit', key: 'escape' })}${hint}${keys}</div>
  <div class="photo-tools glass" role="toolbar" aria-label="${ctx.t('photo.tools')}">
    ${btn(ctx.t('photo.rotateLeft'), { icon: 'rotate', iconOnly: true, cls: 'round cam-left', act: 'photo-turn', arg: -1 })}
    ${btn(ctx.t('photo.rotate'), { icon: 'rotate', iconOnly: true, cls: 'round cam-right', act: 'photo-turn', arg: 1 })}
    ${btn(ctx.t('photo.time'), { icon: 'sunrise', iconOnly: true, cls: 'round', act: 'photo-time', title: ctx.t(`photo.time.${m.time}`) })}
    ${btn(ctx.t('photo.grid'), { icon: 'frame', iconOnly: true, cls: 'round', act: 'photo-grid', pressed: m.grid })}
    <label class="zoom">${icon('zoomin', { size: 18 })}<input type="range" min="0" max="100" value="${m.zoom}" data-input="photo-zoom" aria-label="${ctx.t('photo.zoom')}"></label>
    <label class="zoom tilt">${icon('compass', { size: 18 })}<input type="range" min="0" max="100" value="${m.tilt}" data-input="photo-tilt" aria-label="${ctx.t('photo.tilt')}"></label>
  </div>
  <div class="photo-shoot">
    ${gallery}
    <button type="button" class="shutter" data-act="photo-take" aria-label="${ctx.t('photo.take')}"><span></span></button>
    <span class="photo-spacer"></span>
  </div>
  ${taken}`;
}

/**
 * Settings: graphics quality (with the device's pick), music and sound volume, mute, language, reduced motion, the
 * warning shapes, and the controls help.
 * @param {import('./widgets.js').Ctx} ctx
 * @param {import('../core/settings.js').Settings} s
 * @param {{ auto: string, version: string }} o
 */
export function settingsSheet(ctx, s, { auto, version }) {
  const seg = (name, act, list, cur, labelKey) =>
    `<div class="seg" role="radiogroup" aria-label="${name}">${list.map((id) => `<button type="button" role="radio" data-act="${act}" data-arg="${id}" aria-checked="${id === cur}">${ctx.t(`${labelKey}.${id}`)}</button>`).join('')}</div>`;
  const slider = (label, key, value, ic) =>
    `<label class="slider">${icon(ic, { size: 18 })}<span>${label}</span><input type="range" min="0" max="100" step="5" value="${value}" data-input="${key}" aria-label="${label}"><b data-out="${key}">${ctx.t('ui.percent', { value })}</b></label>`;
  const toggle = (label, act, on) => `<label class="toggle"><input type="checkbox" data-act="${act}" ${on ? 'checked' : ''}><span class="switch"></span><span>${label}</span></label>`;
  return `<div class="modal-back"></div>${sheet(ctx, {
    title: ctx.t('settings.title'),
    cls: 'center settings',
    icon: icon('gear'),
    back: 'pause',
    body: `<section class="set-group"><h4>${icon('sparkle', { size: 16 })}${ctx.t('settings.graphics')}</h4>${seg(ctx.t('settings.graphics'), 'set-quality', ['auto', 'low', 'medium', 'high'], s.quality, 'quality')}<p class="hint">${ctx.t('settings.auto', { quality: ctx.t(`quality.${auto}`) })}</p></section>
    <section class="set-group"><h4>${icon('volume', { size: 16 })}${ctx.t('settings.audio')}</h4>${slider(ctx.t('settings.music'), 'set-music', s.music, 'music')}${slider(ctx.t('settings.sound'), 'set-sound', s.sound, 'volume')}${toggle(ctx.t('settings.mute'), 'set-mute', s.muted)}</section>
    <section class="set-group"><h4>${icon('globe', { size: 16 })}${ctx.t('settings.language')}</h4>${seg(ctx.t('settings.language'), 'set-language', ['en', 'cs'], s.language, 'language')}</section>
    <section class="set-group"><h4>${icon('eye', { size: 16 })}${ctx.t('settings.accessibility')}</h4>${toggle(ctx.t('settings.reducedMotion'), 'set-motion', s.reducedMotion)}<p class="hint">${ctx.t('settings.warningShapes')}</p><div class="shape-row">${WARNING_KINDS.slice(0, 6)
      .map((k) => warningIcon(k, 'warn', { size: 24, label: ctx.t(`warning.${k}`) }))
      .join('')}</div></section>
    <section class="set-group">${btn(ctx.t('settings.controls'), { icon: 'keyboard', go: 'controls' })}${btn(ctx.t('settings.tutorial'), { icon: 'restart', act: 'replay-tutorial' })}</section>
    <p class="version">${ctx.t('settings.version', { version })}</p>`,
  })}`;
}

/** The species' scientific name, for places that show it beside the common name. */
export const scientificName = (id) => SPECIES_BY_ID[id]?.scientific ?? '';
