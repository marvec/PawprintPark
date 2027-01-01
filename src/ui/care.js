// The game's animal and care screens (milestone 5), in the approved mockup's markup and classes (ui.css): the alert
// feed, the animal details panel, the enclosure panel, the chore prompt and ring, warning icons over the world,
// quick-travel, naming a newborn, the death notice and the Remembered list, and the shop's Food, Medicine and
// Equipment sections. Pure HTML builders over the view models in model.js.

import { icon, warningIcon } from './icons.js';
import { ago, btn, coins, esc, kbd, num, placeName, sheet, speciesName, stars } from './widgets.js';

/** The ring that fills while a chore is done: over the keeper's head and on the action button (PRD §4). */
export function choreRing(ctx, { progress, chore }) {
  const r = 26;
  const len = 2 * Math.PI * r;
  return `<div class="chore" data-anchor="keeper">
    <svg class="chore-ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="${r}" class="ring-track"/><circle cx="32" cy="32" r="${r}" class="ring-fill" data-ring="${len.toFixed(1)}" stroke-dasharray="${len.toFixed(1)}" stroke-dashoffset="${(len * (1 - progress)).toFixed(1)}"/></svg>
    <span class="chore-icon">${icon(chore.icon, { size: 22 })}</span>
  </div>`;
}

/**
 * The chore the action button would do, as a prompt: "E Fill the feeder" (or why it can't be done). It is a button
 * too, so a mouse can do the chore: a click does it, and a chore that must be held is held down on it.
 */
export function chorePrompt(ctx, m) {
  if (!m) return '';
  const text = m.ok ? m.label : `${m.label} · ${m.reason}`;
  return `<button type="button" class="key-prompt ${m.ok ? '' : 'off'}" data-act="action" aria-live="polite">${ctx.touch ? icon(m.icon, { size: 16 }) : kbd('e')}<span>${esc(text)}</span></button>`;
}

/** Warning icons floating over animals and enclosures (PRD §6.2): one shape per kind. */
export const floatingWarnings = (ctx, list) =>
  list.map((w) => `<div class="float-warn" data-anchor="${w.anchor}">${warningIcon(w.kind, w.level, { size: 30, label: ctx.t(`warning.${w.kind}`) })}</div>`).join('');

/** Hearts over an animal after petting or mating. */
export const hearts = (list) => list.map((h) => `<div class="hearts-pop" data-anchor="${h.anchor}">${icon('hearts', { size: 30 })}</div>`).join('');

/** The alert feed (PRD §15.2): tapping an alert quick-travels there. */
export function alertsScreen(ctx, rows) {
  const list = rows.length
    ? `<ul class="alert-list">${rows
        .slice(0, 40)
        .map(
          (a) => `<li><button type="button" class="alert ${a.level}" data-act="go-alert" data-arg="${esc(a.id)}">
        ${warningIcon(a.kind, a.level, { size: 30, label: ctx.t(`warning.${a.kind}`) })}
        <span class="alert-text"><b>${esc(a.text)}</b><small>${placeName(ctx, a.place)} · ${ago(ctx, a.ago)}</small></span>
        <span class="alert-go">${icon('walk', { size: 18 })}</span>
      </button></li>`,
        )
        .join('')}</ul>`
    : `<p class="hint">${ctx.t('alerts.none')}</p>`;
  return sheet(ctx, { title: ctx.t('alerts.title'), cls: 'side alerts-sheet', icon: icon('bell'), body: `${rows.length ? `<p class="hint">${ctx.t('alerts.hint')}</p>` : ''}${list}` });
}

/** A stat bar: 0–100, coloured by how good it is, with its value in text. */
function statBar(ctx, label, value, ic = '') {
  const tone = value < 25 ? 'bad' : value < 50 ? 'low' : 'good';
  return `<div class="stat ${tone}"><span class="stat-label">${ic}${label}</span><span class="stat-track"><span class="stat-fill" style="width:${value}%"></span></span><span class="stat-value">${ctx.t('ui.percent', { value })}</span></div>`;
}

const portrait = (id, size = 56) => `<img class="portrait" data-portrait="${id}" width="${size}" height="${size}" alt="">`;
const sexMark = (ctx, sex) => `<span class="sex ${sex}" title="${ctx.t(`sex.${sex}`)}">${sex === 'male' ? '♂' : '♀'}</span>`;

function tabs(ctx, list, current) {
  return `<nav class="tabs" role="tablist">${list
    .map((id) => `<button type="button" role="tab" class="tab" data-act="animal-tab" data-arg="${id}" aria-selected="${id === current}">${ctx.t(`animal.tab.${id}`)}</button>`)
    .join('')}</nav>`;
}

/** Driver params in words (biome names, equipment, plural counts). */
function driverNote(ctx, d) {
  if (!d.note) return '';
  const params = { ...d.params };
  if (params.item) params.item = ctx.t(`equipment.${params.item}`).toLowerCase();
  if (params.biome) params.biome = ctx.t(`biome.${params.biome}`);
  if (d.id === 'cleanliness') params.count = params.piles;
  return ctx.t(d.note, params);
}

/**
 * The animal details panel (PRD §6.3), in the mockup's three tabs: overview (stats, what drives happiness,
 * personality, care), health & family (illness and the vet, breeding, the family tree, history) and about
 * (compatibility).
 */
/**
 * An animal on the loose (PRD §13.2): how long it's been out, how to catch it, and for a dangerous one the vet with a
 * tranquilliser.
 */
function escapeCallout(ctx, a) {
  const e = a.escape;
  const tr = e.tranquilliser;
  const vet = !e.dangerous
    ? ''
    : tr.arriveHours
      ? `<p class="hint">${icon('clock', { size: 14 })}${ctx.t('animal.vetComing', { count: tr.arriveHours })}</p>`
      : btn(ctx.t('animal.tranquilliser', { cost: num(ctx, tr.cost) }), { icon: 'cross', cls: 'bad small', act: 'call-tranq', arg: a.id, disabled: !tr.ok, title: tr.ok ? '' : ctx.t(`vet.reason.${tr.reason}`) });
  return `<div class="callout bad" data-escape>${warningIcon('escape', 'critical', { size: 22 })}<span>${ctx.t('animal.escaped', { time: ago(ctx, e.minutes) })} <small>${ctx.t(e.dangerous ? 'animal.escapedDangerousHint' : 'animal.escapedHint')}</small></span></div>
    <div class="actions">${btn(ctx.t('animal.goCatch'), { icon: 'pin', cls: e.dangerous ? 'small' : 'primary small', act: 'go-animal', arg: a.id })}${vet}</div>`;
}

export function animalScreen(ctx, a, tab = 'overview') {
  const head = `<div class="animal-head">
    ${portrait(a.species, 72)}
    <div class="animal-id">
      <div class="name-row"><h3>${esc(a.name)}</h3>${btn(ctx.t('animal.rename'), { icon: 'edit', act: 'rename', arg: a.id, iconOnly: true, cls: 'ghost round small' })}</div>
      <div class="sub">${speciesName(ctx, a.species)} ${sexMark(ctx, a.sex)} · ${ctx.t('animal.age', { count: a.ageYears })} · ${ctx.t(`stage.${a.stage}`)}</div>
      <div class="sub"><button type="button" class="link" data-act="open-enclosure" data-arg="${a.enclosure}">${icon('pin', { size: 14 })}${placeName(ctx, a.place)}</button></div>
    </div>
  </div>`;
  let body = '';
  if (tab === 'overview') {
    const s = a.stats;
    const rows = a.drivers
      .map((d) => `<li class="${d.score < 50 ? 'low' : d.score < 70 ? 'mid' : ''}"><span>${ctx.t(`driver.${d.id}`)}</span><span class="mini"><span style="width:${d.score}%"></span></span><b>${ctx.t('ui.percent', { value: d.score })}</b>${d.note ? `<small>${esc(driverNote(ctx, d))}</small>` : ''}</li>`)
      .join('');
    const care = a.care
      .filter((c) => c.possible)
      .map((c) => {
        const ok = c.chore?.ok;
        const why = !c.chore ? ctx.t('animal.goThere') : !ok ? ctx.t('animal.cooldown') : '';
        return btn(ctx.t(`animal.${c.kind}`), { icon: { pet: 'hand', brush: 'sparkle', treat: 'gift' }[c.kind], act: c.chore ? 'care' : 'go-animal', arg: c.chore ? `${c.kind}:${a.id}` : a.id, disabled: !!c.chore && !ok, cls: ok ? 'primary small' : 'small', title: why });
      })
      .join('');
    const chuteOnly = a.care.some((c) => c.chute) || !a.care.some((c) => c.possible);
    body = `<div class="stat-bars">
      ${statBar(ctx, ctx.t('stat.happiness'), s.happiness, icon('heart', { size: 16 }))}
      ${statBar(ctx, ctx.t('stat.health'), s.health, icon('cross', { size: 16 }))}
      ${statBar(ctx, ctx.t('stat.hunger'), s.food, icon('food', { size: 16 }))}
      ${statBar(ctx, ctx.t('stat.thirst'), s.water, icon('water', { size: 16 }))}
    </div>
    ${a.escape ? escapeCallout(ctx, a) : ''}
    ${a.incident ? `<div class="callout warn">${warningIcon('info', 'warn', { size: 22 })}<span>${ctx.t(`animal.incident.${a.incident.kind}`)} <small>${ago(ctx, a.incident.ago)} · ${ctx.t('animal.incidentHint')}</small></span></div>` : ''}
    <h4>${ctx.t('animal.happinessWhy')}</h4><ul class="drivers">${rows}</ul>
    <h4>${ctx.t('animal.traits')}</h4><div class="chips">${a.traits.map((t) => `<span class="trait">${ctx.t(`trait.${t}`)}<small>${ctx.t(`trait.${t}.effect`)}</small></span>`).join('')}</div>
    <h4>${ctx.t('animal.care')}</h4><div class="actions care-actions">${care}</div>${chuteOnly ? `<p class="hint">${icon('shield', { size: 14 })}${ctx.t('animal.chute')}</p>` : ''}`;
  } else if (tab === 'care') {
    const b = a.breeding;
    const ill = a.illness;
    let health = `<p class="hint">${ctx.t('animal.healthy')}</p>`;
    if (ill) {
      const sev = `<span class="sev ${ill.severity}">${ctx.t(`severity.${ill.severity}`)}</span>`;
      const check = ill.nextCheckHours == null ? '' : ill.nextCheckHours > 0 ? ctx.t('animal.nextCheck', { count: ill.nextCheckHours }) : ctx.t('animal.checkOverdue');
      const med = a.medicine;
      const medBtn = med?.ok
        ? btn(ctx.t('animal.giveMedicine', { medicine: ctx.t(`medicine.${med.id}`) }), { icon: 'pill', cls: 'primary small', act: med.chore ? 'care' : 'go-animal', arg: med.chore ? `medicine:${a.id}` : a.id })
        : '';
      const medWhy = med && !med.ok ? `<p class="hint">${med.reason === 'vet' ? ctx.t('animal.needsVet') : ctx.t('animal.noMedicine', { medicine: ctx.t(`medicine.${med.id}`) })}</p>` : '';
      const vet = a.vet.arriveHours
        ? `<p class="hint">${icon('clock', { size: 14 })}${ctx.t('animal.vetComing', { count: a.vet.arriveHours })}</p>`
        : btn(ctx.t('animal.callVet', { cost: num(ctx, a.vet.cost) }), { icon: 'cross', cls: ill.severity === 'mild' ? 'small' : 'bad small', act: 'call-vet', arg: a.id, disabled: !a.vet.ok, title: a.vet.ok ? '' : ctx.t(`vet.reason.${a.vet.reason}`) });
      health = `<div class="callout ${ill.severity === 'mild' ? 'warn' : 'bad'}">${warningIcon('health', ill.severity === 'mild' ? 'warn' : 'critical', { size: 22 })}<span>${sev} ${ctx.t(`illness.${ill.id}`)}${check ? `<small>${check}</small>` : ''}</span></div>
      ${medWhy}<div class="actions">${medBtn}${vet}</div>`;
    }
    const tree = (p, label) => `<span class="person">${p ? sexMark(ctx, p.sex) : ''}<small>${label}</small><b>${p ? esc(p.name) : ctx.t('animal.unknownParent')}</b></span>`;
    const names = (list) => (list.length ? list.map((p) => esc(p.name)).join(', ') : ctx.t('animal.none'));
    const hist = a.history.length
      ? `<ul class="history">${a.history.map((h) => `<li><span class="sev ${h.severity}">${ctx.t(`severity.${h.severity}`)}</span><span>${ctx.t(`illness.${h.illness}`)}</span><small>${h.daysAgo ? ctx.t('time.daysAgo', { count: h.daysAgo }) : ctx.t('time.justNow')} · ${ctx.t(`outcome.${h.outcome}`)}</small></li>`).join('')}</ul>`
      : '';
    body = `<h4>${ctx.t('animal.history')}</h4>${health}${hist}
    <h4>${ctx.t('animal.breeding')}</h4>
    <label class="toggle"><input type="checkbox" data-act="breeding" data-arg="${a.id}" ${b.allowed ? 'checked' : ''}><span class="switch"></span><span>${ctx.t('animal.breedingAllowed')}</span></label>
    ${b.pregnant ? `<div class="callout good">${icon('baby')}<span>${ctx.t('animal.pregnant', { count: b.dueDays, litter: ctx.t('animal.litter', { min: b.litter[0], max: b.litter[1] }) })}</span></div>` : ''}
    <h4>${ctx.t('animal.family')}</h4>
    <div class="tree">
      <div class="tree-row">${tree(a.family.mother, ctx.t('animal.mother'))}${tree(a.family.father, ctx.t('animal.father'))}</div>
      <div class="tree-row"><span class="person me">${sexMark(ctx, a.sex)}<b>${esc(a.name)}</b><small>${ctx.t(`animal.origin.${a.origin}`)}</small></span><span class="person"><small>${ctx.t('animal.mate')}</small><b>${a.family.mate ? esc(a.family.mate.name) : ctx.t('animal.none')}</b></span><span class="person"><small>${ctx.t('animal.siblings')}</small><b>${names(a.family.siblings)}</b></span><span class="person"><small>${ctx.t('animal.children')}</small><b>${names(a.family.children)}</b></span></div>
    </div>
    ${a.relatives.length ? `<div class="callout warn">${warningIcon('info', 'warn', { size: 22 })}<span>${ctx.t('animal.inbreeding')} ${ctx.t('animal.relatives', { names: a.relatives.map(esc).join(', ') })}</span></div>` : ''}
    ${a.inbred ? `<p class="hint">${ctx.t('animal.inbred')}</p>` : ''}`;
  } else {
    const c = a.compatibility;
    const group = (kind) => `<div class="compat ${kind}"><b>${ctx.t(`compat.${kind}`)}</b>${c[kind].map((id) => `<span class="chip-sp">${portrait(id, 28)}${speciesName(ctx, id)}</span>`).join('') || ctx.t('animal.none')}</div>`;
    // The fact card (one of the species' Zoopedia facts, picked by the animal) and the way to its Zoopedia page.
    const fact = `fact.${a.species}.${((a.seed ?? a.id) % 3) + 1}`;
    body = `<div class="fact">${icon('sparkle')}<p>${ctx.t(fact)}</p></div>
    ${btn(ctx.t('animal.zoopedia'), { icon: 'book', act: 'species', arg: a.species, cls: 'link' })}
    <h4>${ctx.t('animal.compatibility')}</h4>${group('good')}${group('neutral')}${group('never')}`;
  }
  const actions = `<div class="actions">
    ${btn(ctx.t('animal.move'), { icon: 'move', act: 'move-animal', arg: a.id })}
    ${btn(ctx.t('animal.sell'), { icon: 'sell', act: 'part', arg: `sell:${a.id}` })}
    ${btn(ctx.t('animal.transfer'), { icon: 'heart', cls: 'good', act: 'part', arg: `transfer:${a.id}` })}
  </div>`;
  return sheet(ctx, {
    title: ctx.t('animal.title'),
    cls: 'side animal',
    body: `${head}${tabs(ctx, ['overview', 'care', 'about'], tab)}<div class="tab-body">${body}</div>`,
    footer: actions,
  });
}

/** The enclosure panel: animals, care, equipment and the habitat level. */
export function enclosureScreen(ctx, e) {
  const bar = (label, value, ic) => statBar(ctx, label, value, icon(ic, { size: 16 }));
  const residents = e.residents.length
    ? `<ul class="places">${e.residents
        .map((r) => `<li><button type="button" class="place" data-act="open-animal" data-arg="${r.id}">${portrait(r.species, 32)}<span>${esc(r.name)} ${sexMark(ctx, r.sex)}<small> · ${ctx.t(`stage.${r.stage}`)}</small></span>${r.warn ? warningIcon(r.warn.kind, r.warn.level, { size: 22, label: ctx.t(`warning.${r.warn.kind}`) }) : `<small>${ctx.t('ui.percent', { value: r.happiness })}</small>`}</button></li>`)
        .join('')}</ul>`
    : `<p class="hint">${ctx.t('enclosure.empty')}</p>`;
  // Animals come from the market; this opens it with this enclosure picked.
  const addAnimals = `<div class="actions">${btn(ctx.t('enclosure.addAnimals'), { icon: 'heart', cls: e.residents.length ? 'small' : 'small primary', act: 'shop-animals', arg: e.id })}</div>`;
  const c = e.care;
  const feeder = c.feeder.length
    ? c.feeder.map((f) => `<span class="chip feed ${f.have < f.need ? 'low' : ''}">${icon('food', { size: 14 })}${ctx.t('enclosure.feederRow', { food: ctx.t(`food.${f.food}`), have: f.have, need: f.need })}</span>`).join('')
    : `<span class="chip">${ctx.t('enclosure.feederEmpty')}</span>`;
  const eq = e.equipment.map((id) => `<span class="chip">${ctx.t(`equipment.${id}`)}</span>`).join('');
  const up = e.upgrade;
  return sheet(ctx, {
    title: placeName(ctx, e.place),
    cls: 'side enclosure',
    icon: icon('fence'),
    body: `<p class="hint">${e.parts.length > 1 ? ctx.t('enclosure.joined', { count: e.parts.length, sizes: e.parts.map((q) => ctx.t(`size.${q.size}`)).join(' + '), area: num(ctx, e.area) }) : ctx.t('enclosure.area', { area: num(ctx, e.area) })}</p>
    <h4>${ctx.t('enclosure.residents')}</h4>${residents}${addAnimals}
    <h4>${ctx.t('enclosure.care')}</h4>
    <div class="stat-bars">
      ${bar(ctx.t('enclosure.cleanliness'), c.cleanliness, 'broom')}
      ${bar(ctx.t('enclosure.water'), c.water, 'bucket')}
      ${bar(ctx.t('enclosure.waterQuality'), c.waterQuality, 'water')}
      ${bar(ctx.t('enclosure.fence'), c.fence, 'fence')}
      ${c.kit != null ? bar(ctx.t('enclosure.kit'), c.kit, 'wrench') : ''}
    </div>
    ${c.broken ? `<div class="callout bad">${warningIcon('fence', 'critical', { size: 22 })}<span>${ctx.t('enclosure.fenceBroken')}</span></div>` : ''}
    ${c.kit != null && c.kit <= 0 ? `<div class="callout bad">${warningIcon('fence', 'critical', { size: 22 })}<span>${ctx.t('enclosure.kitBroken')}</span></div>` : ''}
    <div class="chips"><b>${ctx.t('enclosure.feeder')}</b>${feeder}${c.freshness ? `<small>${ctx.t(`enclosure.fresh.${c.freshness}`)}</small>` : ''}${c.poop ? `<span class="chip">${ctx.t('enclosure.poop', { count: c.poop })}</span>` : ''}${e.temperature != null ? `<span class="chip">${icon('heat', { size: 14 })}${ctx.t('enclosure.temperature', { degrees: e.temperature })}</span>` : ''}</div>
    <h4>${ctx.t('enclosure.equipment')}</h4><div class="chips">${eq}</div>
    <p class="hint">${ctx.t('enclosure.slots', { used: e.equipment.length, count: e.slots })}</p>
    <h4>${ctx.t('enclosure.habitat')}</h4><p class="hint">${ctx.t('enclosure.level', { level: up.level })} · ${ctx.t('enclosure.upgradeHint')}</p>`,
    footer: `<div class="actions">
      ${e.here ? '' : btn(ctx.t('animal.goThere'), { icon: 'walk', act: 'go-enclosure', arg: e.id })}
      ${e.house ? '' : btn(ctx.t('enclosure.addEquipment'), { icon: 'wrench', act: 'shop-equipment', arg: e.id })}
      ${up.cost == null ? `<span class="hint">${ctx.t('enclosure.upgradeMax')}</span>` : btn(ctx.t('enclosure.upgrade', { cost: num(ctx, up.cost) }), { icon: 'sparkle', cls: 'primary', act: 'upgrade', arg: e.id, disabled: up.short, title: up.short ? ctx.t('care.reason.coins') : '' })}
    </div>`,
  });
}

/** Quick-travel's list (PRD §4; the T key), and the banner while a trip runs. */
export function travelScreen(ctx, rows) {
  const list = rows.length
    ? `<ul class="places">${rows
        .map((p) => `<li><button type="button" class="place" data-act="go-enclosure" data-arg="${p.id}">${p.warn ? warningIcon(p.warn, p.level, { size: 26, label: ctx.t(`warning.${p.warn}`) }) : `<span class="place-dot">${icon(p.building ? 'home' : 'pin', { size: 16 })}</span>`}<span>${placeName(ctx, p.place)}</span><small>${ctx.t('travel.distance', { metres: num(ctx, p.metres) })}</small></button></li>`)
        .join('')}</ul>`
    : `<p class="hint">${ctx.t('travel.none')}</p>`;
  return sheet(ctx, { title: ctx.t('travel.title'), cls: 'side small', icon: icon('map'), body: list });
}

export function travelBanner(ctx, { place, seconds }) {
  return `<div class="banner" role="status">${icon('walk')}<span>${ctx.t('travel.going', { place: placeName(ctx, place), count: Math.max(1, Math.ceil(seconds)) })}</span>${btn(ctx.t('travel.stop'), { act: 'travel-stop', cls: 'small' })}</div>`;
}

/** Naming an animal: renaming one, or a newborn (with a suggested name). */
export function animalNameScreen(ctx, { variant, value, max, species, mother }) {
  const baby = variant === 'baby';
  return `<div class="modal-back"></div><section class="dialog naming" role="dialog" aria-label="${ctx.t(baby ? 'name.baby.title' : 'name.animal.title')}">
    <span class="art big">${icon(baby ? 'baby' : 'edit', { size: 40 })}</span>
    <h2>${ctx.t(baby ? 'name.baby.title' : 'name.animal.title')}</h2>
    <p class="sub">${baby ? ctx.t(mother ? 'name.baby.sub' : 'name.baby.subNoMother', { species: speciesName(ctx, species).toLowerCase(), mother: esc(mother) }) : ctx.t('name.animal.sub', { species: speciesName(ctx, species).toLowerCase() })}</p>
    <div class="name-field"><input type="text" id="animal-name" value="${esc(value)}" maxlength="${max}" aria-label="${ctx.t('name.label')}" autocomplete="off" spellcheck="false">${btn(ctx.t('name.random'), { icon: 'dice', iconOnly: true, cls: 'ghost round', act: 'animal-name-idea' })}</div>
    <div class="dialog-actions">${baby ? '' : btn(ctx.t('ui.cancel'), { act: 'back', key: 'escape' })}${btn(ctx.t('name.save'), { cls: 'primary', act: 'animal-name-save', icon: 'check', key: 'enter' })}</div>
  </section>`;
}

/** The respectful notice when an animal dies (PRD §6.7). */
export function deathDialog(ctx, d) {
  return `<div class="modal-back"></div><section class="dialog death" role="alertdialog" aria-label="${ctx.t('death.title', { name: esc(d.name) })}">
    <span class="art big">${icon('leaf', { size: 40 })}</span>
    <h2>${ctx.t('death.title', { name: esc(d.name) })}</h2>
    <p>${ctx.t('death.body', { name: esc(d.name), species: speciesName(ctx, d.species).toLowerCase(), age: ctx.t('death.age', { count: d.ageYears }), cause: ctx.t(`death.cause.${d.cause}`) })}</p>
    <p class="hint">${ctx.t('death.remembered', { name: esc(d.name) })}</p>
    <div class="dialog-actions">${btn(ctx.t('death.ok', { name: esc(d.name) }), { cls: 'primary', act: 'death-ok', key: 'enter' })}</div>
  </section>`;
}

/** The Remembered list in the zoo's records. */
export function rememberedScreen(ctx, rows) {
  const body = rows.length
    ? `<ul class="history">${rows.map((r) => `<li><span>${icon('leaf', { size: 16 })}</span><span><b>${esc(r.name)}</b></span><small>${ctx.t('remembered.row', { species: speciesName(ctx, r.species), cause: ctx.t(`death.cause.${r.cause}`) })} · ${ctx.t('time.daysAgo', { count: r.daysAgo })}</small></li>`).join('')}</ul>`
    : `<p class="hint">${ctx.t('remembered.none')}</p>`;
  return sheet(ctx, { title: ctx.t('remembered.title'), cls: 'side small', icon: icon('leaf'), body, close: 'pause' });
}

/** The shop's Food, Medicine and Equipment sections (PRD §11.5), in the mockup's item rows. */
export function careShopSection(ctx, section, m) {
  const art = (name, tone = '') => `<span class="art ${tone}">${icon(name, { size: 26 })}</span>`;
  const row = ({ title, sub, artHtml, price, extra = '', cls = '' }) =>
    `<li class="item ${cls}"><div class="item-btn"><span class="item-art">${artHtml}</span><span class="item-text"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}${extra}</span><span class="item-price">${price}</span></div></li>`;
  if (section === 'food') {
    const st = m.store;
    const up = st.upgrade;
    const store = `<div class="callout">${icon('storage')}<span>${ctx.t('shop.food.storehouse', { used: num(ctx, st.used), count: num(ctx, st.capacity) })}</span>${
      up ? (st.level >= up.level ? btn(ctx.t('shop.store.upgrade', { capacity: num(ctx, up.capacity), price: num(ctx, up.price) }), { cls: 'small', act: 'upgrade-store', disabled: m.coins < up.price }) : `<span class="lock">${icon('lock', { size: 14 })}${ctx.t('shop.store.locked', { level: up.level })}</span>`) : ''
    }</div>`;
    return `<p class="hint">${ctx.t('shop.food.hint')}</p>${store}<ul class="items">${m.food
      .map((f) =>
        row({
          title: ctx.t(`food.${f.id}`),
          sub: f.perDay ? ctx.t('shop.food.stock', { stock: num(ctx, f.stock), count: Math.floor(f.stock / f.perDay) }) : ctx.t('shop.food.stockOnly', { count: num(ctx, f.stock) }),
          artHtml: art('food', f.perDay && f.stock < f.perDay * 2 ? 'bad' : ''),
          price: `<span class="per">${coins(ctx, f.price)}<small>${ctx.t('shop.food.perPortion')}</small></span><span class="bulk">${m.bulk.map((n) => `<button type="button" class="btn tiny" data-act="buy-food" data-arg="${f.id}:${n}" ${m.coins < f.price * n || st.capacity - st.used < n ? 'disabled' : ''}>+${n}</button>`).join('')}</span>`,
        }),
      )
      .join('')}</ul>`;
  }
  if (section === 'medicine') {
    return `<p class="hint">${ctx.t('shop.medicine.hint')}</p><ul class="items">${m.medicine
      .map((x) =>
        row({
          title: ctx.t(`medicine.${x.id}`),
          sub: ctx.t('shop.inStock', { count: x.stock }),
          artHtml: art('pill'),
          price: `${coins(ctx, x.price)}<span class="bulk"><button type="button" class="btn tiny" data-act="buy-medicine" data-arg="${x.id}" ${m.coins < x.price ? 'disabled' : ''}>+1</button></span>`,
        }),
      )
      .join('')}</ul><div class="callout">${icon('info')}<span>${ctx.t('shop.medicine.vet')}</span></div>`;
  }
  const eqIcon = { feeder: 'food', water: 'water', shelter: 'home', heater: 'heat', cooler: 'snow', pool: 'water', 'climbing-frame': 'tree', toy: 'sparkle', chute: 'shield' };
  // Which enclosure the equipment goes into: picked right here, so the section works when opened from the shop too.
  const picker = (m.enclosures ?? []).length
    ? `<div class="chips equip-for">${m.enclosures
        .map((e) => `<button type="button" class="biome-chip small" data-act="equip-for" data-arg="${e.id}" aria-pressed="${e.id === m.enclosure?.id}"><span class="swatch b-${e.place.biome}"></span>${placeName(ctx, e.place)}</button>`)
        .join('')}</div>`
    : '';
  const head = m.enclosure
    ? `<p class="hint">${ctx.t((m.enclosures ?? []).length > 1 ? 'shop.equipment.hint' : 'shop.equipment.for', { place: placeName(ctx, m.enclosure.place) })}</p>${picker}`
    : `<p class="hint">${ctx.t((m.enclosures ?? []).length ? 'shop.equipment.pick' : 'shop.equipment.none')}</p>${picker}`;
  return `${head}<ul class="items grid">${m.equipment
    .map(
      (e) => `<li class="item ${e.locked ? 'locked' : e.ok ? '' : 'short'}"><button type="button" class="item-btn" data-act="buy-equipment" data-arg="${e.id}" ${e.ok ? '' : 'aria-disabled="true"'}>
      <span class="item-art">${art(eqIcon[e.id])}</span><span class="item-text"><b>${ctx.t(`equipment.${e.id}`)}</b><small>${ctx.t(`equipment.${e.id}.what`)}</small>${e.reason && e.reason !== 'pick' && e.reason !== 'locked' ? `<small class="short-of">${ctx.t(`care.reason.${e.reason}`)}</small>` : ''}</span>
      <span class="item-price">${e.locked ? `<span class="lock">${icon('lock', { size: 14 })}${ctx.t('ui.unlocksAt', { level: e.locked })}</span>` : coins(ctx, e.price)}</span></button></li>`,
    )
    .join('')}</ul>`;
}

export { stars };

// ---- The overview's badges (PRD §17.1, the approved M3 badges) ---------------------------------------------------

/**
 * A badge over each enclosure with animals: its species' portrait, the count and its warnings. Tapping one lists the
 * animals.
 * @param {ReturnType<typeof import('./model.js').badgesModel>} list
 */
export function overviewBadges(ctx, list, open = null) {
  return `<div class="badges">${list
    .map(
      (b) => `<button type="button" class="badge" data-anchor="enclosure:${b.id}" data-act="badge" data-arg="${b.id}" aria-pressed="${b.id === open}" aria-label="${esc(speciesName(ctx, b.species))} ×${b.count}">
      ${portrait(b.species, 30)}<b>${b.count}</b>${b.warnings.map((w) => warningIcon(w.kind, w.level, { size: 20, label: ctx.t(`warning.${w.kind}`) })).join('')}
    </button>`,
    )
    .join('')}</div>`;
}

/**
 * A badge's animal list, over its enclosure: each animal with its life stage, hunger and worst warning (tap: its
 * details), and Go there or the enclosure's panel.
 * @param {ReturnType<typeof import('./model.js').badgeListModel>} m
 */
export function badgePopover(ctx, m) {
  if (!m) return '';
  const rows = m.animals
    .map(
      (a) => `<li><button type="button" class="animal-row" data-act="open-animal" data-arg="${a.id}">${portrait(a.species, 40)}<span><b>${esc(a.name)} ${sexMark(ctx, a.sex)}</b><small>${ctx.t(`stage.${a.stage}`)}</small></span>
      <span class="mini-stats"><span class="mini" title="${ctx.t('stat.hunger')}"><span style="width:${a.food}%"></span></span></span>${a.warn ? warningIcon(a.warn.kind, a.warn.level, { size: 22, label: ctx.t(`warning.${a.warn.kind}`) }) : ''}${icon('next', { size: 18 })}</button></li>`,
    )
    .join('');
  return `<div class="popover" data-anchor="enclosure:${m.id}" role="dialog" aria-label="${esc(placeName(ctx, m.place))}">
    <header><b>${placeName(ctx, m.place)}</b><small>${m.mixed ? ctx.t('badge.count', { count: m.count, species: speciesName(ctx, m.species) }) : ctx.t('badge.species', { count: m.count, species: speciesName(ctx, m.species) })}</small>${btn(ctx.t('ui.close'), { icon: 'close', iconOnly: true, act: 'badge-close', cls: 'ghost round small', key: 'escape' })}</header>
    <ul class="animal-rows">${rows}</ul>
    <footer>${btn(ctx.t('badge.goThere'), { icon: 'walk', act: 'go-enclosure', arg: m.id, cls: 'small' })}${btn(ctx.t('badge.enclosure'), { icon: 'info', act: 'open-enclosure', arg: m.id, cls: 'small' })}</footer>
  </div>`;
}
