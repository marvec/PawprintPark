// Primitive shapes for the zoo's pieces (facilities, decorations, landmarks, trophies), with their round parts' segment
// counts scaled by the quality tier's detail. A piece builder asks for "a cylinder of 16 segments" once; on High it
// gets 13, on Low 8, so the shapes keep their look and Low pays half. Small counts (6 or fewer: square posts,
// three-sided cones, hexagonal stalks) are shapes in their own right and never change.
//
// `buildPiece` sets the detail around one build with `withShapeDetail`; the builders just call the helpers.

import * as THREE from 'three';

/** Segment scale per tier, from the tier's `detail` (QUALITY in data/quality.js). */
export function shapeFactor(detail = 1) {
  if (detail >= 0.9) return 0.8;
  if (detail >= 0.7) return 0.65;
  if (detail >= 0.5) return 0.5;
  // Below Low: small things seen through glass or from afar (the trophies on the shelf).
  return 0.35;
}

let factor = shapeFactor(1);

/** Runs `fn` with shapes at `detail`, then restores the previous detail. */
export function withShapeDetail(detail, fn) {
  const was = factor;
  factor = shapeFactor(detail);
  try {
    return fn();
  } finally {
    factor = was;
  }
}

/**
 * A round shape's segments around (also any count that should thin out with the tier, like a bridge's steps): counts
 * of 6 or fewer are kept, others scale down to no fewer than 6.
 */
export const around = (n) => (n <= 6 ? n : Math.max(6, Math.round(n * factor)));
/** Segments along a curve (a sphere's rings, a torus's tube, a capsule's caps): no fewer than `min`. */
const along = (n, min = 2) => (n <= min ? n : Math.max(min, Math.round(n * factor)));

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** A cylinder or cone frustum; the extra arguments are three's (height segments, open ends, a slice). */
export const cyl = (rt, rb, h, seg = 10, hSeg = 1, open = false, thetaStart = 0, thetaLength = Math.PI * 2) =>
  new THREE.CylinderGeometry(rt, rb, h, around(seg), hSeg, open, thetaStart, thetaLength);

/** A sphere, or a slice of one (three's phi and theta arguments). */
export const sph = (r, w = 12, h = 8, ...slice) => new THREE.SphereGeometry(r, around(w), along(h, 3), ...slice);

export const cone = (r, h, seg = 8, ...rest) => new THREE.ConeGeometry(r, h, around(seg), ...rest);

/** A torus or an arc of one: `tube` segments around the tube, `seg` along the ring. */
export const torus = (r, tube, tubeSeg = 6, seg = 12, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, along(tubeSeg, 3), around(seg), arc);

export const capsule = (r, len, capSeg = 3, radial = 8) => new THREE.CapsuleGeometry(r, len, along(capSeg, 2), around(radial));

export const lathe = (points, seg = 12) => new THREE.LatheGeometry(points, around(seg));

/** An icosahedron: `detail` 1 (80 faces) drops to 0 (20 faces) below High. */
export const ico = (r, detail = 0) => new THREE.IcosahedronGeometry(r, factor < shapeFactor(1) ? Math.max(0, detail - 1) : detail);

export const octa = (r) => new THREE.OctahedronGeometry(r, 0);
