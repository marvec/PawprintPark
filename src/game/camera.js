// The 3/4 camera (PRD §4, approved in milestone 2): it follows the keeper, zooms out to the overview, and turns in
// 90° steps. Close up it looks across the zoo; from far away it looks down. Dragging or panning lets go of the keeper
// until the keeper walks again.

import * as THREE from 'three';
import { groundY, TILE } from '../scene/world/index.js';

export const NEAR_DIST = 34;
export const MIN_DIST = 8;
export const MAX_DIST = 620;
/** Further than this the camera is in the overview: it lets go of the keeper and taps pick things. */
export const OVERVIEW_DIST = 110;
/** Where the overview button zooms to. */
export const OVERVIEW_VIEW = 300;
/** Build mode looks at the ghost from here. */
export const BUILD_DIST = 130;
/** Photo mode's free camera (PRD §14): closer than play, never as far as the overview (animals stay drawn), and from eye level to straight down. */
export const PHOTO = { minDist: 3, maxDist: 100, minPitch: 0.08, maxPitch: 1.45 };

const yawOf = (step) => Math.PI / 4 + (step * Math.PI) / 2;
/** Steeper from far away: close views look across, the overview looks down. */
export const pitchFor = (d) => THREE.MathUtils.lerp(0.62, 1.08, THREE.MathUtils.smoothstep(d, 25, 420));

/**
 * @param {THREE.PerspectiveCamera} camera
 * @param {import('../core/map.js').GameMap} map
 */
export function createCameraRig(camera, map) {
  const rig = {
    target: new THREE.Vector3(),
    dist: NEAR_DIST,
    yaw: yawOf(0),
    step: 0,
    goal: { target: new THREE.Vector3(), dist: NEAR_DIST },
    /** Follows the keeper (true) or stays where it was panned to. */
    follow: true,
    /** Photo mode's free camera: any heading (`goalYaw`) and tilt (`pitch`, radians above the ground). */
    free: false,
    goalYaw: yawOf(0),
    pitch: 0.6,
  };
  const max = map.size * TILE;

  function place() {
    const p = rig.free ? rig.pitch : pitchFor(rig.dist);
    camera.position.set(
      rig.target.x + Math.sin(rig.yaw) * Math.cos(p) * rig.dist,
      rig.target.y + Math.sin(p) * rig.dist,
      rig.target.z + Math.cos(rig.yaw) * Math.cos(p) * rig.dist,
    );
    // A low free camera stays above the ground.
    if (rig.free) camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 0.6);
    camera.lookAt(rig.target);
    // The near plane moves out with the camera, so depth precision follows the zoom (no flicker in the overview).
    const near = THREE.MathUtils.clamp(rig.dist * 0.03, 0.3, 20);
    if (camera.near !== near) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
  }

  const ground = (x, z) => groundY(map, THREE.MathUtils.clamp(x, 0, max), THREE.MathUtils.clamp(z, 0, max));

  return {
    rig,
    get overview() {
      return rig.goal.dist > OVERVIEW_DIST;
    },
    /** Eases towards the goal; `keeper` is the keeper's position in metres. */
    update(dt, keeper) {
      if (rig.follow) rig.goal.target.set(keeper.x, keeper.y + 1, keeper.z);
      const ease = 1 - Math.pow(0.0015, dt);
      rig.target.lerp(rig.goal.target, ease);
      rig.dist = Math.exp(THREE.MathUtils.lerp(Math.log(rig.dist), Math.log(rig.goal.dist), ease));
      let dy = (rig.free ? rig.goalYaw : yawOf(rig.step)) - rig.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      rig.yaw += dy * ease;
      place();
    },
    /** Jumps straight to the goal (loading, screenshots). */
    snap(keeper) {
      if (rig.follow && keeper) rig.goal.target.set(keeper.x, keeper.y + 1, keeper.z);
      rig.target.copy(rig.goal.target);
      rig.dist = rig.goal.dist;
      rig.yaw = rig.free ? rig.goalYaw : yawOf(rig.step);
      place();
    },
    turn(delta) {
      rig.step = (rig.step + delta + 4) % 4;
    },
    zoomBy(k) {
      rig.goal.dist = rig.free ? THREE.MathUtils.clamp(rig.goal.dist * k, PHOTO.minDist, PHOTO.maxDist) : THREE.MathUtils.clamp(rig.goal.dist * k, MIN_DIST, MAX_DIST);
    },
    setDist(d) {
      rig.goal.dist = rig.free ? THREE.MathUtils.clamp(d, PHOTO.minDist, PHOTO.maxDist) : THREE.MathUtils.clamp(d, MIN_DIST, MAX_DIST);
    },
    /**
     * Photo mode's free camera: it lets go of the keeper, keeps the view it had, and then turns to any heading and
     * tilts from eye level to straight down. `false` goes back to the 3/4 camera, at the nearest of its four turns.
     */
    setFree(on) {
      if (on === rig.free) return;
      if (on) {
        rig.follow = false;
        rig.goalYaw = rig.yaw;
        rig.pitch = pitchFor(rig.dist);
        rig.goal.dist = THREE.MathUtils.clamp(rig.goal.dist, PHOTO.minDist, PHOTO.maxDist);
        rig.free = true;
        return;
      }
      rig.free = false;
      rig.step = ((Math.round((rig.yaw - Math.PI / 4) / (Math.PI / 2)) % 4) + 4) % 4;
      rig.goal.dist = THREE.MathUtils.clamp(rig.goal.dist, MIN_DIST, MAX_DIST);
    },
    get free() {
      return rig.free;
    },
    /** Turns the free camera (radians, positive to the right as the arrows on the turn buttons). */
    turnBy(a) {
      rig.goalYaw += a;
    },
    /** Tilts the free camera (radians; positive looks down more). */
    tiltBy(a) {
      rig.pitch = THREE.MathUtils.clamp(rig.pitch + a, PHOTO.minPitch, PHOTO.maxPitch);
    },
    setTilt(p) {
      rig.pitch = THREE.MathUtils.clamp(p, PHOTO.minPitch, PHOTO.maxPitch);
    },
    /** Looks at a point (metres) from a distance, letting go of the keeper. */
    focus(x, z, dist = rig.goal.dist) {
      rig.follow = false;
      rig.goal.target.set(x, ground(x, z), z);
      rig.goal.dist = THREE.MathUtils.clamp(dist, MIN_DIST, MAX_DIST);
    },
    followKeeper(dist) {
      rig.follow = true;
      if (dist) rig.goal.dist = dist;
    },
    /** Pans by screen pixels along the ground as the camera sees it. */
    panBy(dx, dy, height) {
      rig.follow = false;
      const k = (rig.dist * 1.6) / height;
      const sy = 1 / Math.sin(Math.max(0.35, rig.free ? rig.pitch : pitchFor(rig.dist)));
      const fx = -Math.sin(rig.yaw);
      const fz = -Math.cos(rig.yaw);
      const rx = Math.cos(rig.yaw);
      const rz = -Math.sin(rig.yaw);
      const g = rig.goal.target;
      g.x = THREE.MathUtils.clamp(g.x + (-dx * rx + dy * fx * sy) * k, 0, max);
      g.z = THREE.MathUtils.clamp(g.z + (-dx * rz + dy * fz * sy) * k, 0, max);
      g.y = ground(g.x, g.z);
    },
    /** Map axes for "forward" and "right" as the camera faces now, for walking by keys and the joystick. */
    axes() {
      const yaw = rig.free ? rig.yaw : yawOf(rig.step);
      return { fx: -Math.sin(yaw), fz: -Math.cos(yaw), rx: Math.cos(yaw), rz: -Math.sin(yaw) };
    },
    place,
  };
}
