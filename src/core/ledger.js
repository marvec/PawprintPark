// The zoo's books (PRD §11.1, §11.8): every coin earned or spent goes through `earn` or `spend` with its category,
// so the statistics page can show income and expenses by category for the last 12 months, and visitors for the
// last four weeks.

/**
 * Income: tickets, food and drinks, souvenirs, animal sales, refunds (sold enclosures and pieces), exchange (stars),
 * rewards (the tutorial). Expenses: wages, animal food, goods (what the stands sold), upkeep, vet and medicine, building (enclosures, land, upgrades,
 * the storehouse), equipment, animals, conservation, loan interest, fines (the welfare inspector).
 * @typedef {'tickets' | 'food' | 'souvenirs' | 'animalSales' | 'refunds' | 'exchange' | 'rewards'} IncomeKind
 * @typedef {'wages' | 'food' | 'goods' | 'upkeep' | 'vet' | 'building' | 'equipment' | 'animals' | 'conservation' | 'loan' | 'fines'} ExpenseKind
 * @typedef {{ income: Record<string, number>, expenses: Record<string, number> }} MonthBook
 * @typedef {{ month: MonthBook, months: (MonthBook & { index: number, reputation: number })[], days: { day: number, visitors: number,
 *   happiness: number }[], today: { visitors: number } , carry: number }} Ledger
 *   `months` holds the last 12 closed months, oldest first, with the reputation at the month's end; `days` the last 28 days; `carry` the fraction of a
 *   visitor not yet counted.
 */

export const MONTHS_KEPT = 12;
export const DAYS_KEPT = 28;

/** @returns {Ledger} */
export const newLedger = () => ({ month: { income: {}, expenses: {} }, months: [], days: [], today: { visitors: 0 }, carry: 0 });

const book = (state) => (state.ledger ??= newLedger());

const add = (o, k, v) => {
  o[k] = (o[k] ?? 0) + v;
};

/** Coins in. */
export function earn(state, kind, amount) {
  if (!(amount > 0)) return;
  state.coins += amount;
  add(book(state).month.income, kind, amount);
}

/** Coins out. The balance can go below zero (upkeep, interest); buying checks the balance first. */
export function spend(state, kind, amount) {
  if (!(amount > 0)) return;
  state.coins -= amount;
  add(book(state).month.expenses, kind, amount);
}

/** Ends a month: it goes into the 12-month history. */
export function closeMonth(state, index) {
  const l = book(state);
  l.months.push({ index, ...l.month, reputation: Math.round(state.reputation ?? 0) });
  if (l.months.length > MONTHS_KEPT) l.months.splice(0, l.months.length - MONTHS_KEPT);
  l.month = { income: {}, expenses: {} };
}

/** Ends a day: its visitors and their happiness go into the 4-week history. */
export function closeDay(state, day, happiness) {
  const l = book(state);
  l.days.push({ day, visitors: l.today.visitors, happiness: Math.round(happiness) });
  if (l.days.length > DAYS_KEPT) l.days.splice(0, l.days.length - DAYS_KEPT);
  l.today = { visitors: 0 };
}

export const total = (o) => Object.values(o).reduce((s, v) => s + v, 0);
