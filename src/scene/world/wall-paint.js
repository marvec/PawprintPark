// Paints the conservation wall's face (PRD §11.9): a world map with a pin for every funded project, and a row of
// plaques under it naming each project. Browser only (canvas), like sign.js; landmarks.js builds the wall.

import * as THREE from 'three';
import { PROJECT_PINS, WALL_FACE, wallMapRect } from './landmarks.js';

/** Continents, as rough outlines in longitude and latitude: enough to read as a world map on a zoo wall. */
const CONTINENTS = [
  // North America.
  [[-165, 68], [-140, 70], [-95, 72], [-80, 64], [-62, 58], [-55, 50], [-66, 44], [-76, 35], [-81, 25], [-90, 29], [-97, 26], [-97, 18], [-88, 15], [-83, 9], [-79, 8], [-86, 12], [-92, 15], [-105, 20], [-112, 30], [-117, 33], [-124, 40], [-124, 48], [-135, 57], [-150, 60], [-165, 60]],
  // Greenland.
  [[-55, 82], [-30, 83], [-20, 75], [-40, 64], [-50, 62], [-58, 72]],
  // South America.
  [[-80, 9], [-72, 12], [-62, 10], [-50, 2], [-35, -6], [-39, -15], [-48, -26], [-58, -38], [-66, -46], [-68, -55], [-74, -50], [-73, -38], [-71, -25], [-76, -14], [-81, -5]],
  // Europe.
  [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 57], [5, 62], [14, 68], [28, 71], [40, 67], [45, 55], [40, 46], [30, 45], [26, 40], [20, 40], [15, 38], [10, 44], [3, 43], [-5, 36]],
  // Africa.
  [[-17, 21], [-10, 30], [-5, 35], [10, 37], [20, 32], [32, 31], [35, 27], [43, 12], [51, 12], [42, 0], [40, -10], [40, -16], [35, -25], [27, -34], [19, -34], [13, -20], [12, -6], [9, 4], [-8, 5], [-15, 11]],
  // Asia.
  [[28, 41], [36, 36], [35, 30], [44, 12], [55, 18], [58, 24], [67, 25], [73, 20], [78, 8], [81, 16], [88, 22], [92, 21], [98, 12], [103, 1], [105, 10], [109, 12], [107, 20], [118, 24], [122, 31], [121, 40], [128, 35], [130, 43], [140, 48], [143, 55], [158, 60], [170, 62], [180, 67], [180, 72], [140, 74], [110, 77], [80, 74], [60, 70], [45, 67], [40, 66], [45, 55], [48, 45], [40, 42]],
  // Japan.
  [[130, 31], [136, 34], [141, 38], [142, 43], [140, 44], [138, 38], [131, 34]],
  // Indonesia and the Philippines, as a few islands.
  [[95, 5], [103, -3], [106, -6], [98, 0]],
  [[109, 1], [117, 6], [119, 1], [115, -3], [110, -2]],
  [[105, -7], [115, -8], [114, -9], [106, -8]],
  [[131, -1], [141, -3], [150, -10], [143, -9], [136, -4]],
  [[120, 18], [124, 18], [126, 7], [122, 7], [120, 14]],
  // Australia.
  [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -26], [150, -37], [140, -38], [132, -32], [115, -34]],
  // New Zealand, Madagascar, the UK.
  [[172, -35], [178, -38], [174, -42], [167, -46], [171, -41]],
  [[44, -13], [50, -15], [47, -25], [44, -22]],
  [[-5, 50], [1, 51], [-1, 54], [-3, 58], [-6, 57], [-5, 54]],
  // Antarctica's coast along the bottom.
  [[-180, -78], [-120, -73], [-60, -64], [0, -70], [60, -67], [120, -66], [180, -78], [180, -90], [-180, -90]],
];

/**
 * Paints the wall: the sea and continents, a pin for each funded project, and its plaque under the map.
 * @param {string[]} projects funded project ids
 * @param {(key: string) => string} t strings
 */
export function paintConservationWall(projects, t) {
  const W = 1800;
  const H = Math.round((W * WALL_FACE.h) / WALL_FACE.w);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.fillStyle = '#e8dcc0';
  g.fillRect(0, 0, W, H);
  const r = wallMapRect();
  const mx = r.x * W;
  const my = r.y * H;
  const mw = r.w * W;
  const mh = r.h * H;
  const at = (lon, lat) => [mx + ((lon + 180) / 360) * mw, my + ((90 - lat) / 180) * mh];
  // The sea, with rounded corners and a frame.
  g.fillStyle = '#8fc8dc';
  g.beginPath();
  g.roundRect(mx, my, mw, mh, 26);
  g.fill();
  g.save();
  g.clip();
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 2;
  for (let lon = -150; lon <= 150; lon += 30) {
    g.beginPath();
    g.moveTo(...at(lon, 90));
    g.lineTo(...at(lon, -90));
    g.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    g.beginPath();
    g.moveTo(...at(-180, lat));
    g.lineTo(...at(180, lat));
    g.stroke();
  }
  g.fillStyle = '#a8c878';
  g.strokeStyle = '#7a9a58';
  g.lineWidth = 3;
  g.lineJoin = 'round';
  for (const poly of CONTINENTS) {
    g.beginPath();
    poly.forEach(([lon, lat], i) => (i ? g.lineTo(...at(lon, lat)) : g.moveTo(...at(lon, lat))));
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
  g.strokeStyle = '#7a5a3a';
  g.lineWidth = 10;
  g.beginPath();
  g.roundRect(mx, my, mw, mh, 26);
  g.stroke();
  // The title.
  g.fillStyle = '#4a3a2a';
  g.font = '800 44px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t('conservation.wall'), W / 2, my + mh + 50);
  // Numbered pins on the map, and the plaques with the same numbers.
  const n = Math.max(1, projects.length);
  const pw = Math.min(280, (W - 60) / n - 16);
  projects.forEach((id, i) => {
    const [px, py] = at(...(PROJECT_PINS[id] ?? [0, 0]));
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(px + 22, py - 22, 18, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c83a2c';
    g.font = '800 24px system-ui, sans-serif';
    g.fillText(String(i + 1), px + 22, py - 21);
    const x = W / 2 - (n * (pw + 16)) / 2 + i * (pw + 16) + 8;
    const y = my + mh + 90;
    const h = H - y - 20;
    g.fillStyle = '#b8844a';
    g.beginPath();
    g.roundRect(x, y, pw, h, 12);
    g.fill();
    g.strokeStyle = '#8a5a2a';
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = '#c83a2c';
    g.beginPath();
    g.arc(x + 30, y + 30, 18, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff8ec';
    g.font = '800 22px system-ui, sans-serif';
    g.fillText(String(i + 1), x + 30, y + 31);
    g.fillStyle = '#3b2a1a';
    g.font = '700 21px system-ui, sans-serif';
    g.textAlign = 'left';
    wrap(g, t(`project.${id}`), x + 56, y + 30, pw - 66, 25);
    g.textAlign = 'center';
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function wrap(g, text, x, y, w, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > w && line) {
      g.fillText(line, x, yy);
      line = word;
      yy += lh;
    } else line = next;
  }
  g.fillText(line, x, yy);
}
