// Staff and the zoo's pieces in the game's UI (milestone 8), in the approved mockup's markup (ui.css): the staff
// sheet (K) with this week's candidates and the team, the work-zone picker, and the shop's Facilities and Decorations
// sections (with the landmarks). Pure HTML builders over the view models in model.js; buttons carry `data-act` for
// the game's click handler.

import { icon, warningIcon } from './icons.js';
import { btn, coins, esc, num, placeName, sheet } from './widgets.js';

export const STAFF_TABS = ['hire', 'team'];
export const ROLE_ICONS = { caretaker: 'bucket', janitor: 'broom', guard: 'shield', vet: 'cross' };

/** Quality or speed as 1–5 pips. */
const pips = (n, max = 5) => `<span class="pips" aria-label="${n}/${max}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const lockTag = (ctx, level) => `<span class="lock">${icon('lock', { size: 14 })}${ctx.t('ui.unlocksAt', { level })}</span>`;
const tabs = (ctx, list, current) =>
  `<nav class="tabs" role="tablist">${list.map((id) => `<button type="button" role="tab" class="tab" data-act="staff-tab" data-arg="${id}" aria-selected="${id === current}">${ctx.t(`staff.tab.${id}`)}</button>`).join('')}</nav>`;

/** What one person manages a day, in the role's unit. */
const capacityText = (ctx, p) => ctx.t(`staff.capacity.${p.role}`, { count: p.capacity });

/** A zone in words: a work area's name, the whole zoo, one enclosure's name, or how many. */
function zoneText(ctx, zone, area = null) {
  if (area) return esc(area.name);
  if (!zone) return ctx.t('zone.all');
  return zone.length === 1 ? placeName(ctx, zone[0]) : ctx.t('staff.zoneCount', { count: zone.length });
}

/** An area's colour swatch (the approved M3 zones screen). */
const swatch = (color) => `<i class="swatch" style="background:${color}"></i>`;

/**
 * The staff sheet (PRD §9): Hire lists this week's candidates (quality, speed, wage, what they manage); Your team
 * shows everyone with their zone and shift, and lets them go. The worst workload's hint sits on top.
 * @param {ReturnType<typeof import('./model.js').staffModel>} m
 */
export function staffScreen(ctx, m, tab = 'hire') {
  const t = STAFF_TABS.includes(tab) ? tab : 'hire';
  const worst = m.workload.filter((w) => w.hire && w.unlocked).sort((a, b) => b.hire - a.hire)[0];
  const hint = worst
    ? `<div class="callout warn">${warningIcon('info', 'warn', { size: 20 })}<span>${worst.capacity ? ctx.t('alert.workload', { role: ctx.t(`role.${worst.role}.plural`), percent: Math.round((worst.work / worst.capacity) * 100) }) : ''} ${ctx.t('stats.hireHint', { count: worst.hire, role: ctx.t(`role.${worst.role}.${worst.hire > 1 ? 'plural' : 'one'}`) })}</span></div>`
    : '';
  const card = (p, side, extra = '') => `<li class="person-card${p.unpaid ? ' unpaid' : ''}">
    <span class="avatar r-${p.role}">${icon(ROLE_ICONS[p.role], { size: 22 })}</span>
    <div class="pc-main"><b>${esc(p.name)}</b><small>${ctx.t(`role.${p.role}.one`)} · ${capacityText(ctx, p)}</small>
      <div class="pc-stats"><span>${ctx.t('staff.quality')} ${pips(p.quality)}</span><span>${ctx.t('staff.speed')} ${pips(p.speed)}</span></div>
      ${extra}
    </div>
    <div class="pc-side">${side}</div>
  </li>`;
  let body;
  if (t === 'hire') {
    const rows = m.candidates
      .map((c) =>
        card(
          c,
          `<span>${coins(ctx, c.wage)}<small>${ctx.t('staff.perMonth')}</small></span>${c.locked ? lockTag(ctx, c.locked) : btn(ctx.t('staff.hireOne'), { cls: 'primary small', act: 'hire', arg: c.id, disabled: c.short, title: c.short ? ctx.t('build.reason.coins') : '' })}`,
        ),
      )
      .join('');
    body = `<p class="hint">${icon('clock', { size: 14 })}${ctx.t('staff.refresh', { count: m.refreshDays })}</p>${hint}<ul class="people">${rows}</ul>`;
  } else {
    const rows = m.team
      .map((p) =>
        card(
          p,
          `<span>${coins(ctx, p.wage)}<small>${ctx.t('staff.perMonth')}</small></span>
          ${btn(zoneText(ctx, p.zone, p.area), { cls: `small${p.area ? ' in-area' : ''}`, icon: 'map', act: 'zone', arg: p.id, title: p.area ? p.area.name : ctx.t('staff.zone') }).replace('<span>', p.area ? `${swatch(p.area.color)}<span>` : '<span>')}
          ${btn(ctx.t(p.night ? 'staff.night' : 'staff.day'), { cls: 'small', icon: p.night ? 'moon' : 'sun', act: 'shift', arg: p.id, pressed: p.night, disabled: !p.night && m.nights >= m.beds, title: !m.beds ? ctx.t('staff.needsQuarters') : '' })}
          ${btn(ctx.t('staff.fire'), { cls: 'small bad', icon: 'close', act: 'fire', arg: p.id })}`,
          p.unpaid ? `<div class="callout warn small">${warningIcon('info', 'critical', { size: 18 })}<span>${ctx.t('staff.unpaid')}</span></div>` : '',
        ),
      )
      .join('');
    body = `<p class="hint">${ctx.t('staff.wages', { amount: num(ctx, m.wages) })} ${m.beds ? ctx.t('staff.beds', { used: m.nights, count: m.beds }) : ctx.t('staff.needsQuarters')}</p>
      <div class="team-tools">${btn(ctx.t('area.open'), { cls: 'small', icon: 'map', act: 'areas' })}<small>${ctx.t('area.count', { count: m.areas ?? 0 })}</small></div>
      ${rows ? `<ul class="people">${rows}</ul>` : `<p class="hint">${ctx.t('staff.none')}</p>`}`;
  }
  return sheet(ctx, { title: ctx.t('staff.title'), cls: 'full staff', icon: icon('people'), body: `${tabs(ctx, STAFF_TABS, t)}<div class="tab-body">${body}</div>` });
}

/**
 * Where one person works (PRD §9): the whole zoo, or the enclosures switched on. Guards cover the enclosures nearest
 * the first one picked.
 * @param {ReturnType<typeof import('./model.js').zonesModel>} m
 */
export function zonesSheet(ctx, m) {
  const toggle = (arg, on, label, sub = '') =>
    `<li><label class="toggle"><input type="checkbox" data-act="zone-toggle" data-arg="${arg}" ${on ? 'checked' : ''}><span class="switch"></span><span>${label}${sub ? ` <small>${sub}</small>` : ''}</span></label></li>`;
  const rows = m.enclosures.map((e) => toggle(e.id, e.on, placeName(ctx, e.place), ctx.t('stats.work.animals', { count: e.animals }))).join('');
  const areas = (m.areas ?? [])
    .map((a) => `<li><button type="button" class="zone" data-act="zone-area" data-arg="${a.id}" aria-pressed="${a.on}">${swatch(a.color)}<span><b>${esc(a.name)}</b><small>${ctx.t('staff.zoneCount', { count: a.enclosures })}</small></span></button></li>`)
    .join('');
  return sheet(ctx, {
    title: ctx.t('zone.title'),
    cls: 'side small zones',
    icon: icon('map'),
    back: 'staff',
    close: 'staff',
    body: `<p class="hint">${ctx.t('zone.for', { name: esc(m.name), role: ctx.t(`role.${m.role}.one`) })}</p>
      ${areas ? `<h4>${ctx.t('area.title')}</h4><ul class="zone-list">${areas}</ul><h4>${ctx.t('zone.own')}</h4>` : ''}
      <ul class="checks">${toggle('all', m.all, ctx.t('zone.all'))}${rows}</ul>`,
    footer: btn(ctx.t('build.done'), { icon: 'check', cls: 'primary', act: 'zone-done', key: 'enter' }),
  });
}

/**
 * Work areas (PRD §9), as on the approved M3 zones screen: over the overview, with the area being edited outlined in
 * the world. Every area with its colour and how many work there; the one picked with its name, colour, the people
 * working in it, and its enclosures (tap them in the world, or switch them here). New area and Done at the bottom.
 * @param {ReturnType<typeof import('./model.js').areasModel>} m
 */
export function areasSheet(ctx, m) {
  const list = m.areas
    .map((a) => `<li><button type="button" class="zone" data-act="area-pick" data-arg="${a.id}" aria-pressed="${a.id === m.selected?.id}">${swatch(a.color)}<span><b>${esc(a.name)}</b><small>${ctx.t('zone.staff', { count: a.staff })} · ${ctx.t('staff.zoneCount', { count: a.enclosures })}</small></span></button></li>`)
    .join('');
  const toggle = (act, arg, on, label, sub = '') =>
    `<li><label class="toggle"><input type="checkbox" data-act="${act}" data-arg="${arg}" ${on ? 'checked' : ''}><span class="switch"></span><span>${label}${sub ? ` <small>${sub}</small>` : ''}</span></label></li>`;
  let edit = '';
  const a = m.selected;
  if (a) {
    const colors = m.colors
      .map((c, i) => `<button type="button" class="color-pick" data-act="area-color" data-arg="${i}" aria-pressed="${i === a.color}" aria-label="${ctx.t('area.color', { n: i + 1 })}" style="background:${c}"></button>`)
      .join('');
    const people = a.staff.length
      ? a.staff.map((p) => toggle('area-staff', p.id, p.on, `${esc(p.name)} · ${ctx.t(`role.${p.role}.one`)}`, p.elsewhere ? esc(p.elsewhere) : '')).join('')
      : `<li class="hint">${ctx.t('staff.none')}</li>`;
    const pens = a.enclosures.map((e) => toggle('area-enclosure', e.id, e.on, placeName(ctx, e.place), ctx.t('stats.work.animals', { count: e.animals }))).join('');
    edit = `<div class="area-edit">
      <div class="name-field"><input type="text" id="area-name" maxlength="24" value="${esc(a.name)}" aria-label="${ctx.t('area.name')}" autocomplete="off" spellcheck="false"></div>
      <div class="color-row" role="group" aria-label="${ctx.t('area.colour')}">${colors}</div>
      <h4>${ctx.t('zone.assigned', { zone: esc(a.name) })}</h4>
      <ul class="checks">${people}</ul>
      <h4>${ctx.t('area.enclosures')}</h4>
      <p class="hint">${ctx.t(a.enclosures.some((e) => e.on) ? 'area.hint' : 'area.empty')}</p>
      <ul class="checks">${pens}</ul>
      ${btn(ctx.t('area.delete'), { cls: 'small bad', icon: 'close', act: 'area-delete', arg: a.id })}
    </div>`;
  }
  return `<div class="build-mode">${icon('map', { size: 18 })}${ctx.t('area.mode')}</div>
  ${sheet(ctx, {
    title: ctx.t('area.title'),
    cls: 'side small zones areas',
    icon: icon('map'),
    back: 'staff',
    close: 'staff',
    body: list ? `<p class="hint">${ctx.t('area.listHint')}</p><ul class="zone-list">${list}</ul>${edit}` : `<p class="hint">${ctx.t('area.none')}</p>`,
    footer: `${btn(ctx.t('area.new'), { icon: 'plus', act: 'area-new', disabled: m.full, title: m.full ? ctx.t('area.full') : '' })}${btn(ctx.t('build.done'), { icon: 'check', cls: 'primary', act: 'areas-done', key: 'enter' })}`,
  })}`;
}

const FACILITY_ICONS = { bin: 'trash', bench: 'home', toilet: 'door', drinks: 'water', coffee: 'food', 'ice-cream': 'snow', hotdog: 'food', playground: 'sparkle', carousel: 'sparkle', souvenir: 'gift', quarters: 'moon', restaurant: 'food', 'show-arena': 'ticket' };
const DECORATION_ICONS = { flowers: 'leaf', bush: 'leaf', tree: 'tree', planter: 'leaf', hedge: 'leaf', rock: 'compass', 'bird-bath': 'water', fountain: 'water', 'statue-lion': 'trophy', 'statue-elephant': 'trophy' };
const SEASONAL_ICONS = { pumpkins: 'gift', lantern: 'sparkle', scarecrow: 'leaf', gravestones: 'moon', 'spooky-tree': 'tree', 'bat-arch': 'moon', 'christmas-tree': 'tree', snowman: 'snow', presents: 'gift', 'candy-canes': 'sparkle', 'light-arch': 'sparkle', reindeer: 'sparkle' };

/**
 * The shop's Facilities or Decorations section (PRD §11.5, §11.9): pick one and build mode places it. Decorations
 * end with the landmarks: one of each, and a built one shows as Built.
 * @param {ReturnType<typeof import('./model.js').piecesModel>} m
 */
export function piecesSection(ctx, section, m) {
  const art = (name, tone = '') => `<span class="art ${tone}">${icon(name, { size: 26 })}</span>`;
  const item = (kind, p, ic, tone = '', cls = '') => {
    const sub = kind === 'landmark' ? '' : ctx.t(`${kind}.${p.id}.what`);
    const price = p.owned ? `<span class="owned">${icon('check', { size: 14 })}${ctx.t('shop.owned')}</span>` : p.locked ? lockTag(ctx, p.locked) : coins(ctx, p.price);
    return `<li class="item ${cls} ${p.locked ? 'locked' : ''} ${p.short ? 'short' : ''}"><button type="button" class="item-btn" data-act="build-piece" data-arg="${p.id}" ${p.locked || p.owned ? 'aria-disabled="true"' : ''}>
      <span class="item-art">${art(ic, tone)}</span><span class="item-text"><b>${ctx.t(`${kind}.${p.id}`)}</b>${sub ? `<small>${sub}</small>` : ''}${p.short ? `<small class="short-of">${ctx.t('build.reason.coins')}</small>` : ''}</span>
      <span class="item-price">${price}</span></button></li>`;
  };
  if (section === 'facilities') {
    return `<p class="hint">${ctx.t('shop.facilities.hint')}</p><ul class="items grid">${m.facilities.map((f) => item('facility', f, FACILITY_ICONS[f.id] ?? 'home')).join('')}</ul>`;
  }
  // During a real-world holiday its decorations, as the approved M3 shop shows them (PRD §13.5).
  const seasonal = m.seasonal?.length
    ? `<h4>${icon('gift', { size: 16 })}${ctx.t('shop.seasonal', { holiday: ctx.t(`holiday.${m.holiday}`) })}</h4>
    <p class="hint">${ctx.t('shop.seasonal.hint')}</p>
    <ul class="items grid">${m.seasonal.map((d) => item('decoration', d, SEASONAL_ICONS[d.id] ?? 'gift', 'seasonal', 'seasonal')).join('')}</ul>`
    : '';
  return `<p class="hint">${ctx.t('shop.decorations.hint')}</p><ul class="items grid">${m.decorations.map((d) => item('decoration', d, DECORATION_ICONS[d.id] ?? 'leaf')).join('')}</ul>
    ${seasonal}
    <h4>${icon('trophy', { size: 16 })}${ctx.t('shop.landmarks')}</h4>
    <p class="hint">${ctx.t('shop.landmarks.hint')}</p>
    <ul class="items grid">${m.landmarks.map((l) => item('landmark', l, 'trophy', 'gold')).join('')}</ul>`;
}
