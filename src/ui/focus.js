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
