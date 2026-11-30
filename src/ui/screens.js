// The game's screens (milestone 4) as pure HTML builders, in the approved mockup's markup and classes (ui.css): the
// shop's enclosures and land, "Get stars", the build bar, the sell and land dialogs, naming the zoo, the slot picker,
// the pause menu and the controls. Each takes the context (`t`, layout, touch) and a small view model, so they all
// render under bun test. Buttons carry `data-go` (open a screen) or `data-act` (an action for src/game/ui.js).

import { ENCLOSURE_SIZES } from '../data/world.js';
import { careShopSection } from './care.js';
import { animalsSection, conservationSection } from './economy.js';
import { piecesSection } from './staff.js';
import { icon, starIcon } from './icons.js';
import { ago, btn, coins, esc, num, placeName, sheet, stars } from './widgets.js';

/** Why a build or sale is refused, for the ghost tag and the bar. */
export const reasonText = (ctx, reason) => ctx.t(`build.reason.${reason}`);

/** The shop's sections in the mockup's order (PRD §11.5); "Get stars" opens its own dialog. */
export const SHOP_SECTIONS = ['animals', 'food', 'medicine', 'enclosures', 'equipment', 'facilities', 'decorations', 'conservation'];
/** Sections that don't exist yet: none since milestone 8. */
export const SHOP_LATER = [];
const SECTION_ICONS = { animals: 'heart', food: 'food', medicine: 'pill', enclosures: 'grid', equipment: 'wrench', facilities: 'home', decorations: 'leaf', conservation: 'shield' };

/**
 * The shop: Animals (the market), Food and Medicine for the storehouse, Enclosures (pick a biome, then a size, which
 * starts build mode; or buy land), Equipment for an enclosure, Facilities and Decorations (with the landmarks; each
 * starts build mode too), Conservation, and "Get stars". Things still locked show the level they open at.
 * @param {{ biome: string, biomes: string[], sizes: { size: string, stars: number, coins: number, short: string | null }[],
 *   plot: { stars: number, buyable: number, short: string | null }, coins: number, stars: number }} m
 * @param {string} [section]
 * @param {ReturnType<typeof import('./model.js').careShopModel>} [care]
 * @param {{ market: ReturnType<typeof import('./model.js').marketModel>, conservation: ReturnType<typeof import('./model.js').conservationModel>,
 *   pieces?: ReturnType<typeof import('./model.js').piecesModel> }} [more]
 */
export function shopScreen(ctx, m, section = 'enclosures', care = null, more = null) {
  const locks = m.biomeLocks ?? {};
  const biomes = m.biomes
    .map((id) => `<button type="button" class="biome-chip" data-act="biome" data-arg="${id}" aria-pressed="${id === m.biome}" ${locks[id] ? 'aria-disabled="true"' : ''}><span class="swatch b-${id}"></span>${ctx.t(`biome.${id}`)}${locks[id] ? `<span class="lock">${icon('lock', { size: 14 })}${ctx.t('ui.unlocksAt', { level: locks[id] })}</span>` : ''}</button>`)
    .join('');
  const biomeLocked = !!locks[m.biome];
  const item = ({ title, sub, art, price, act, arg, short }) =>
    `<li class="item ${short ? 'short' : ''}"><button type="button" class="item-btn" data-act="${act}" data-arg="${arg}">
      <span class="item-art">${art}</span><span class="item-text"><b>${title}</b><small>${sub}</small>${short ? `<small class="short-of">${ctx.t(`build.reason.${short}`)}</small>` : ''}</span>
      <span class="item-price">${price}</span></button></li>`;
  const sizes = m.sizes
    .map((e) =>
      item({
        title: ctx.t(`size.${e.size}`),
        sub: ctx.t('size.tag', { size: e.size, tiles: ENCLOSURE_SIZES[e.size] }),
        art: `<span class="size-art" style="--k:${ENCLOSURE_SIZES[e.size] / 20}"></span>`,
        price: `${stars(ctx, e.stars)}${coins(ctx, e.coins)}`,
        act: 'build',
        arg: e.size,
        short: biomeLocked ? 'level' : e.short,
      }),
    )
    .join('');
  const plot = item({
    title: ctx.t('shop.land.plot'),
    sub: ctx.t('shop.land.buyable', { count: m.plot.buyable }),
    art: `<span class="art">${icon('map', { size: 26 })}</span>`,
    price: stars(ctx, m.plot.stars),
    act: 'plots',
    arg: '',
    short: m.plot.short,
  });
  const sections = care ? SHOP_SECTIONS : ['enclosures'];
  const tab = `<nav class="shop-tabs" role="tablist">${sections
    .map((id) => `<button type="button" role="tab" class="tab" data-act="shop-section" data-arg="${id}" aria-selected="${id === section}" ${SHOP_LATER.includes(id) ? `disabled title="${ctx.t('hud.comingSoon')}"` : ''}>${icon(SECTION_ICONS[id], { size: 18 })}<span>${ctx.t(`shop.section.${id}`)}</span></button>`)
    .join('')}
    <button type="button" role="tab" class="tab" data-go="stars" aria-selected="false">${icon('sparkle', { size: 18 })}<span>${ctx.t('shop.section.stars')}</span></button></nav>`;
  const body =
    section === 'enclosures' || !care
      ? `<h4>${ctx.t('shop.enclosures.biome')}</h4><div class="biomes">${biomes}</div>
      <h4>${ctx.t('shop.enclosures.size')}</h4><ul class="items grid sizes">${sizes}</ul>
      <p class="hint">${icon('grid', { size: 14 })}${ctx.t('shop.enclosures.joining')}</p>
      <h4>${ctx.t('shop.land')}</h4><ul class="items">${plot}</ul>`
      : section === 'animals' && more
        ? animalsSection(ctx, more.market)
        : section === 'conservation' && more
          ? conservationSection(ctx, more.conservation)
          : (section === 'facilities' || section === 'decorations') && more?.pieces
            ? piecesSection(ctx, section, more.pieces)
            : careShopSection(ctx, section, care);
  return sheet(ctx, {
    title: ctx.t('hud.shop'),
    cls: 'full shop',
    icon: icon('shop'),
    body: `${tab}<div class="shop-body"><div class="balance">${coins(ctx, m.coins)} ${stars(ctx, m.stars)}</div>${body}</div>`,
  });
}

/**
 * Build mode's banner, ghost tag and bar (PRD §4).
 * @param {{ mode: 'place' | 'move' | 'select' | 'plots', item?: { biome: string, size: string }, cost?: { stars: number, coins: number },
 *   check?: { ok: boolean, reason?: string }, place?: object, canMove?: boolean, canSell?: boolean }} m
 */
export function buildScreen(ctx, m) {
  const banner = `<div class="build-mode">${icon(m.mode === 'plots' ? 'map' : 'grid', { size: 18 })}${ctx.t(m.mode === 'plots' ? 'build.landMode' : 'build.mode')}</div>`;
  if (m.mode === 'plots') {
    const bar = `<div class="build-bar" role="toolbar"><div class="build-item"><b>${ctx.t('shop.land.plot')}</b><small>${ctx.t('build.landHint')}</small></div>${btn(ctx.t('build.done'), { icon: 'check', act: 'done', cls: 'primary', key: 'escape' })}</div>`;
    return `${banner}${bar}`;
  }
  if (m.mode === 'join') {
    // Joining (PRD §5): pick the neighbour; it shows green when it can join, red with the reason when not.
    const ok = !!m.check?.ok;
    const tag = m.target
      ? `<div class="ghost-tag ${ok ? 'ok' : 'bad'}" data-anchor="join">${icon(ok ? 'check' : 'close', { size: 16 })}${ok ? ctx.t('build.joinValid') : reasonText(ctx, m.check?.reason ?? 'apart')}</div>`
      : '';
    const bar = `<div class="build-bar" role="toolbar">
      <div class="build-item"><b>${ctx.t('build.joining')}</b><small>${m.target ? `${placeName(ctx, m.place)} + ${placeName(ctx, m.target)}` : ctx.t('build.joinHint')}</small></div>
      ${btn(ctx.t('build.joinNext'), { icon: 'next', key: 'j', act: 'join-next', disabled: !m.candidates })}
      ${btn(ctx.t('ui.cancel'), { icon: 'close', act: 'cancel', key: 'escape' })}
      ${btn(ctx.t('build.join'), { icon: 'check', cls: 'primary', disabled: !ok, key: 'enter', act: 'join-confirm' })}
    </div>`;
    return `${banner}${tag}${bar}`;
  }
  if (m.mode === 'select') {
    const bar = `<div class="build-bar" role="toolbar">
      <div class="build-item"><b>${placeName(ctx, m.place)}</b><small>${ctx.t('build.selected')}</small></div>
      ${m.details ?? m.canSell ? btn(ctx.t('enclosure.details'), { icon: 'info', key: 'i', act: 'details' }) : ''}
      ${m.canJoin ? btn(ctx.t('build.join'), { icon: 'plus', key: 'j', act: 'join' }) : ''}
      ${m.joined ? btn(ctx.t('build.split'), { icon: 'minus', key: 'u', act: 'split' }) : ''}
      ${btn(ctx.t('build.rotate'), { icon: 'rotate', key: 'r', act: 'rotate', disabled: !m.canMove })}
      ${btn(ctx.t('build.move'), { icon: 'move', key: 'm', act: 'move', disabled: !m.canMove })}
      ${btn(ctx.t('build.sell'), { icon: 'sell', key: 'x', act: 'sell', cls: 'bad', disabled: !m.canSell })}
      ${btn(ctx.t('build.done'), { icon: 'check', act: 'done', cls: 'primary', key: 'enter' })}
    </div>`;
    return `${banner}<div class="ghost-tag ok" data-anchor="selected">${icon('move', { size: 16 })}${ctx.t('build.selected')}</div>${bar}`;
  }
  const ok = !!m.check?.ok;
  const tag = ok
    ? `<div class="ghost-tag ok" data-anchor="ghost">${icon('check', { size: 16 })}${ctx.t('build.valid')}</div>`
    : `<div class="ghost-tag bad" data-anchor="ghost">${icon('close', { size: 16 })}${reasonText(ctx, m.check?.reason ?? 'overlap')}</div>`;
  const title = m.mode === 'move' ? placeName(ctx, m.place) : m.item.kind === 'piece' ? placeName(ctx, { building: m.item.id }) : `${ctx.t(`biome.${m.item.biome}`)} · ${ctx.t(`size.${m.item.size}`)}`;
  const sub = m.mode === 'move' ? ctx.t('build.moving') : m.cost.stars ? `${stars(ctx, m.cost.stars)} ${coins(ctx, m.cost.coins)}` : coins(ctx, m.cost.coins);
  const bar = `<div class="build-bar" role="toolbar">
    <div class="build-item"><b>${title}</b><small>${sub}</small></div>
    ${btn(ctx.t('build.rotate'), { icon: 'rotate', key: 'r', act: 'rotate' })}
    ${btn(ctx.t('ui.cancel'), { icon: 'close', act: 'cancel', key: 'escape' })}
    ${btn(ctx.t('build.place'), { icon: 'check', cls: 'primary', disabled: !ok, key: 'enter', act: 'place' })}
  </div>`;
  return `${banner}${tag}${bar}`;
}

/** Selling an enclosure (only an empty one) or a facility, decoration or landmark, with the refund shown. */
export function sellDialog(ctx, { place, refund, reason = null }) {
  const body = reason ? `<p>${reasonText(ctx, reason)}</p>` : `<p>${ctx.t('build.sellBody', { place: placeName(ctx, place) })}</p><p class="refund">${ctx.t('build.refund')} ${coins(ctx, refund)}</p>`;
  return `<div class="modal-back"></div><section class="dialog" role="alertdialog" aria-label="${ctx.t('build.sellTitle')}"><h2>${ctx.t('build.sellTitle')}</h2>${body}<div class="dialog-actions">${btn(ctx.t('ui.cancel'), { act: 'back', key: 'escape' })}${reason ? '' : btn(ctx.t('build.sellConfirm'), { cls: 'bad', act: 'sell-confirm', key: 'enter' })}</div></section>`;
}

/** Buying a land plot. */
export function plotDialog(ctx, { cost, short }) {
  return `<div class="modal-back"></div><section class="dialog" role="alertdialog" aria-label="${ctx.t('land.title')}"><h2>${ctx.t('land.title')}</h2><p>${ctx.t('land.body')}</p>
    <p class="refund">${ctx.t('land.cost')} ${stars(ctx, cost)}</p>${short ? `<p class="short-of">${reasonText(ctx, short)}</p>` : ''}
    <div class="dialog-actions">${btn(ctx.t('ui.cancel'), { act: 'back', key: 'escape' })}${short ? btn(ctx.t('stars.title'), { go: 'stars', cls: 'primary', icon: 'sparkle' }) : btn(ctx.t('land.buy'), { cls: 'primary', act: 'plot-confirm', icon: 'check', key: 'enter' })}</div></section>`;
}

/** Naming the zoo: the first step of a new game. `first` hides Cancel when there's no zoo to go back to. */
export function nameScreen(ctx, { value, max, first }) {
  return `<div class="modal-back"></div><section class="dialog naming" role="dialog" aria-label="${ctx.t('name.zoo.title')}">
    <span class="art big">${icon('flag', { size: 40 })}</span>
    <h2>${ctx.t('name.zoo.title')}</h2><p class="sub">${ctx.t('name.zoo.sub')}</p>
    <div class="name-field"><input type="text" id="zoo-name" value="${esc(value)}" maxlength="${max}" aria-label="${ctx.t('name.label')}" autocomplete="off" spellcheck="false">${btn(ctx.t('name.random'), { icon: 'dice', iconOnly: true, cls: 'ghost round', act: 'name-idea' })}</div>
    <small class="count" data-count>${ctx.t('name.count', { n: value.length, max })}</small>
    <div class="dialog-actions">${first ? '' : btn(ctx.t('ui.cancel'), { act: 'back', key: 'escape' })}${btn(ctx.t('name.zoo.start'), { cls: 'primary', act: 'new-zoo', icon: 'check', key: 'enter' })}</div>
  </section>`;
}

/**
 * The slot picker: each zoo with its thumbnail, day, when it was saved and its size, and how full the storage is.
 * @param {{ slots: { id: number, name: string, day: number, level: number, savedAgo: number, bytes: number, thumb: string | null, current: boolean }[],
 *   usage: { bytes: number, quota: number, nearlyFull: boolean }, confirm?: number | null, error?: string | null, canClose: boolean }} m
 */
export function slotsScreen(ctx, m) {
  const pct = Math.round((m.usage.bytes / m.usage.quota) * 100);
  const rows = m.slots
    .map((s) => {
      const thumb = s.thumb ? `<img class="thumb" src="${s.thumb}" alt="">` : `<span class="thumb" aria-hidden="true"></span>`;
      const actions =
        m.confirm === s.id
          ? `<span class="confirm">${ctx.t('slots.deleteConfirm')}</span>${btn(ctx.t('ui.cancel'), { cls: 'small', act: 'slot-keep' })}${btn(ctx.t('slots.delete'), { cls: 'small bad', act: 'slot-delete', arg: s.id })}`
          : `${btn(ctx.t(s.current ? 'slots.playing' : 'slots.load'), { cls: s.current ? 'small' : 'primary small', disabled: s.current, act: 'slot-load', arg: s.id })}${btn(ctx.t('slots.export'), { icon: 'download', iconOnly: true, cls: 'ghost round small', act: 'slot-export', arg: s.id })}${btn(ctx.t('slots.delete'), { icon: 'trash', iconOnly: true, cls: 'ghost round small bad', act: 'slot-ask', arg: s.id, disabled: s.current })}`;
      return `<li class="slot ${s.current ? 'current' : ''}">${thumb}
      <div class="slot-main"><b>${esc(s.name)}</b><small>${ctx.t('slots.meta', { day: s.day, level: s.level })}</small><small>${ctx.t('slots.saved', { when: ago(ctx, s.savedAgo) })} · ${ctx.t('slots.size', { kb: num(ctx, Math.max(1, Math.round(s.bytes / 1024))) })}</small></div>
      <div class="slot-actions">${actions}</div></li>`;
    })
    .join('');
  return `<div class="modal-back"></div>${sheet(ctx, {
    title: ctx.t('slots.title'),
    cls: 'center slots',
    icon: icon('save'),
    back: m.canClose ? 'pause' : '',
    close: m.canClose ? 'hud' : 'slots',
    body: `<div class="storage ${m.usage.nearlyFull ? 'nearly' : ''}"><span class="storage-label">${icon('storage', { size: 16 })}${ctx.t('slots.storage', { percent: pct })}</span><span class="storage-bar"><span style="width:${Math.min(100, pct)}%"></span><i style="left:80%"></i></span><small>${ctx.t('slots.storageOf', { used: (m.usage.bytes / 1048576).toFixed(1), total: (m.usage.quota / 1048576).toFixed(0) })}</small></div>
    ${m.usage.nearlyFull ? `<div class="callout warn">${icon('info', { size: 20 })}<span>${ctx.t('slots.nearlyFull')}</span></div>` : ''}
    ${m.error ? `<div class="callout warn" role="alert">${icon('info', { size: 20 })}<span>${ctx.t(m.error)}</span></div>` : ''}
    ${rows ? `<ul class="slot-list">${rows}</ul>` : `<p class="hint">${ctx.t('slots.empty')}</p>`}`,
    footer: `${btn(ctx.t('slots.new'), { icon: 'plus', cls: 'primary', act: 'new' })}${btn(ctx.t('slots.import'), { icon: 'upload', act: 'import' })}`,
  })}`;
}

/** The pause menu (Esc). The clock stands still while it's open. */
export function pauseScreen(ctx, { name, autosavedAgo, nearlyFull = false }) {
  const items = [
    ['resume', 'play', { go: 'hud', cls: 'primary', key: 'escape' }],
    ['save', 'save', { act: 'save' }],
    ['slots', 'storage', { go: 'slots' }],
    ['settings', 'gear', { act: 'settings' }],
    ['controls', 'keyboard', { go: 'controls' }],
    ['remembered', 'leaf', { act: 'remembered' }],
  ];
  return `<div class="modal-back dark"></div><section class="pause" role="dialog" aria-label="${ctx.t('pause.title')}">
    <span class="paused-tag">${icon('pause', { size: 16 })}${ctx.t('pause.paused')}</span>
    <h2>${esc(name)}</h2>
    ${autosavedAgo === null ? '' : `<p class="sub">${ctx.t('pause.autosaved', { when: ago(ctx, autosavedAgo) })}</p>`}
    ${nearlyFull ? `<div class="callout warn" role="alert">${icon('storage', { size: 20 })}<span>${ctx.t('slots.nearlyFull')}</span></div>` : ''}
    <div class="pause-list">${items.map(([id, ic, o]) => btn(ctx.t(`pause.${id}`), { icon: ic, ...o, cls: `wide ${o.cls ?? ''}` })).join('')}</div>
  </section>`;
}

/** The controls help (PRD §19): every action by keyboard, mouse and touch, in play, build mode, photo mode and dialogs. */
export function controlsScreen(ctx, { back = 'pause' } = {}) {
  const groups = [
    [
      'controls.play',
      [
        ['WASD · ↑←↓→', 'controls.move'],
        ['E · Space', 'controls.actionKey'],
        ['Q · R', 'controls.rotate'],
        ['+ · − · V · M', 'controls.zoom'],
        ['0 · 1 · 2 · 3', 'hud.speed'],
        ['F', 'hud.skipNight'],
        ['N', 'hud.alerts'],
        ['T', 'controls.travel'],
        ['B', 'hud.shop'],
        ['I', 'hud.stats'],
        ['K', 'hud.staff'],
        ['G', 'goals.title'],
        ['Z', 'hud.zoopedia'],
        ['C', 'hud.photo'],
        ['Esc · P', 'hud.menu'],
      ],
    ],
    [
      'controls.build',
      [
        ['Enter', 'controls.place'],
        ['R', 'controls.buildRotate'],
        ['M · X · I', 'controls.buildEdit'],
        ['J · U', 'controls.buildJoin'],
        ['Esc', 'controls.buildDone'],
      ],
    ],
    [
      'controls.photo',
      [
        ['WASD · ↑←↓→', 'controls.photoPan'],
        ['Q · E', 'controls.photoTurn'],
        ['R · F', 'controls.photoTilt'],
        ['+ · −', 'controls.zoom'],
        ['Space · Enter', 'photo.take'],
        ['G · T', 'controls.photoTools'],
        ['Esc · C', 'photo.exit'],
      ],
    ],
    [
      'controls.dialogs',
      [
        ['↑←↓→ · Tab', 'controls.focus'],
        ['Enter · Space', 'controls.press'],
        ['Esc', 'controls.close'],
      ],
    ],
  ];
  const table = ([title, keys]) => `<h4>${ctx.t(title)}</h4><table class="keys">${keys.map(([k, l]) => `<tr><td><kbd>${k}</kbd></td><td>${ctx.t(l)}</td></tr>`).join('')}</table>`;
  const mouse = ['controls.clickWalk', 'controls.dragPan', 'controls.pinch', 'controls.pick', 'controls.photoMouse', 'controls.touch'];
  return sheet(ctx, {
    title: ctx.t('controls.title'),
    cls: 'side small controls-help',
    icon: icon('keyboard'),
    back,
    body: `<p class="hint">${ctx.t('controls.hint')}</p>${groups.map(table).join('')}
      <h4>${icon('hand', { size: 16 })}${ctx.t('controls.pointer')}</h4><ul class="plain">${mouse.map((k) => `<li>${ctx.t(k)}</li>`).join('')}</ul>`,
  });
}

/** The camera buttons: turn left and right, and the overview (for mouse and touch; Q, R and V on keys). */
export function cameraButtons(ctx, { overview }) {
  return `<div class="cam-buttons" role="group" aria-label="${ctx.t('camera.title')}">
    ${btn(ctx.t('camera.left'), { icon: 'rotate', iconOnly: true, cls: 'round cam-left', act: 'turn', arg: -1 })}
    ${btn(ctx.t(overview ? 'camera.keeper' : 'camera.overview'), { icon: overview ? 'walk' : 'map', iconOnly: true, cls: 'round', act: 'overview', pressed: overview })}
    ${btn(ctx.t('camera.right'), { icon: 'rotate', iconOnly: true, cls: 'round cam-right', act: 'turn', arg: 1 })}
    ${overview ? '' : btn(ctx.t('camera.photo'), { icon: 'camera', iconOnly: true, cls: 'round', act: 'photo', key: 'c' })}
  </div>`;
}

/** A short message at the top (saved, built, sold, errors). */
export const toast = (ctx, text, ic = 'check') => `<div class="toast" role="status">${icon(ic, { size: 20 })}<span>${text}</span></div>`;

/** The hint shown in the overview: things can be picked to move or sell. */
export const overviewHint = (ctx) => `<div class="pick-hint">${icon('hand', { size: 16 })}<span>${ctx.t('build.pickHint')}</span></div>`;

/** The price tags over land that can be bought, placed by the page (`data-anchor="plot:<index>"`). */
export const plotTags = (ctx, plots) =>
  plots.map((p) => `<button type="button" class="plot-tag ${p.short ? 'short' : ''}" data-anchor="plot:${p.index}" data-act="plot" data-arg="${p.index}" aria-label="${ctx.t('land.title')}">${starIcon(16)}${num(ctx, p.stars)}</button>`).join('');

