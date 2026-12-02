// Keyboard focus by screen position (PRD §19, handbook §7): the arrow keys move between a dialog's controls by
// where they are on screen, so any layout works without knowing its columns. Pure: it takes rectangles.

/**
 * The control to move to from `from` in a direction: the nearest one whose middle lies that way, preferring ones in
 * line (a row for left and right, a column for up and down). With nothing focused yet (`from` < 0), the first one.
 * @param {{ x: number, y: number, w: number, h: number }[]} rects
 * @param {number} from the index focused now, or -1
 * @param {'up' | 'down' | 'left' | 'right'} dir
 * @returns {number} the index to focus, or -1 (stay)
 */
export function spatialStep(rects, from, dir) {
  if (!rects.length) return -1;
  if (from < 0 || from >= rects.length) return 0;
  const a = rects[from];
  const ax = a.x + a.w / 2;
  const ay = a.y + a.h / 2;
  const [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  let best = -1;
  let bestScore = Infinity;
  rects.forEach((b, i) => {
    if (i === from) return;
    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    const along = (bx - ax) * dx + (by - ay) * dy;
    if (along <= 1) return;
    // How far off the line: overlapping rows or columns count as in line.
    const across = dx
      ? Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h) > 0 ? Math.abs(by - ay) : 0)
      : Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w) > 0 ? Math.abs(bx - ax) : 0);
    const score = along + across * 3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** Controls the keyboard can reach in a screen (the arrows, Tab and the focus kept across a render). */
export const FOCUSABLE = 'button:not([disabled]), input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

const quote = (v) => `"${String(v).replace(/["\\]/g, '\\$&')}"`;

/**
 * A selector that finds the same control again after the UI is drawn anew (render swaps the whole UI's HTML): its id,
 * else its action and argument, its screen link, its input key or its price slider. Null when it has none of them.
 * @param {{ id?: string, tagName: string, dataset?: Record<string, string | undefined> }} el
 * @returns {string | null}
 */
export function focusSelector(el) {
  if (!el?.tagName) return null;
  if (el.id) return `[id=${quote(el.id)}]`;
  const d = el.dataset ?? {};
  const tag = el.tagName.toLowerCase();
  if (d.act) return `${tag}[data-act=${quote(d.act)}]${d.arg !== undefined ? `[data-arg=${quote(d.arg)}]` : ':not([data-arg])'}`;
  if (d.go) return `${tag}[data-go=${quote(d.go)}]`;
  if (d.input) return `[data-input=${quote(d.input)}]`;
  return null;
}

/**
 * Tab inside a modal dialog: the index to focus next, wrapping round, so the focus never leaves for the HUD behind.
 * @param {number} count the dialog's controls
 * @param {number} from the index focused now, or -1 (outside the dialog)
 * @param {boolean} back Shift+Tab
 * @returns {number} the index to focus, or -1 (nothing to focus)
 */
export function tabStep(count, from, back) {
  if (count <= 0) return -1;
  if (from < 0 || from >= count) return back ? count - 1 : 0;
  return (from + (back ? count - 1 : 1)) % count;
}
