// What a scroll or a pinch means, and the sums behind zooming, moving and
// fitting the view. Nothing here touches the page, so it can be tested alone.
//
// Zoom amounts are natural logarithms: 0 is no change, ln 2 is twice as close,
// and amounts add up, so ten small steps equal one big one.

/** The parts of a wheel event that tell what made it. */
export interface Scroll {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
  /** Not in the standard, but every current browser fills it in. */
  wheelDeltaY?: number;
}

export type Vec = readonly [number, number, number];

/** One notch of a wheel. Five notches bring the view five times closer. */
export const NOTCH = Math.log(5) / 5;

/** Zoom for each pixel two fingers slide while Cmd is held. */
const SLIDE_ZOOM = 0.005;
/** Browsers send a trackpad pinch as 100 times the logarithm of its scale; a little more than life feels right. */
const PINCH_ZOOM = 0.013;

/**
 * Whether a scroll came from a wheel with notches. Browsers do not say, but
 * the older `wheelDeltaY` gives it away: a trackpad always reports three
 * times the pixels moved, a wheel reports 120 for each notch.
 */
export function fromWheel(e: Scroll): boolean {
  if (e.deltaMode !== 0) return true;
  if (e.deltaX !== 0 && e.deltaY !== 0) return false;
  const wd = e.wheelDeltaY;
  if (wd === undefined) return Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY);
  if (Math.abs(wd + 3 * e.deltaY) < 1) return false;
  return wd !== 0 && wd % 120 === 0;
}

/** How many notches a wheel turned, towards the user counting as positive. */
function notches(e: Scroll): number {
  const n = e.wheelDeltaY ? -e.wheelDeltaY / 120 : e.deltaMode === 1 ? e.deltaY / 3 : e.deltaMode === 2 ? e.deltaY : e.deltaY / 100;
  // A fast spin can arrive as one huge step.
  return Math.min(Math.max(n, -3), 3);
}

export type Meaning = { zoom: number } | { dx: number; dy: number };

/** What a scroll asks for: a zoom, or moving the view by some pixels. */
export function meaning(e: Scroll, wheel: boolean): Meaning {
  if (wheel) return { zoom: -notches(e) * NOTCH };
  // Browsers mark a trackpad pinch with the Ctrl key, pressed or not.
  if (e.ctrlKey) return { zoom: -e.deltaY * PINCH_ZOOM };
  if (e.metaKey) return { zoom: -e.deltaY * SLIDE_ZOOM };
  return { dx: e.deltaX, dy: e.deltaY };
}

/**
 * Reads scrolls one after another. A slide keeps its kind until it stops, so
 * one odd event in the middle of it cannot turn it into a zoom.
 */
export class ScrollReader {
  private wheel = false;
  private last = -Infinity;

  read(e: Scroll, now: number): Meaning {
    if (now - this.last > 180) this.wheel = fromWheel(e);
    this.last = now;
    return meaning(e, this.wheel);
  }
}

/** How much of what is left to go is covered in a frame, whatever the frame rate. */
export const ease = (seconds: number, time: number) => 1 - Math.exp(-seconds / time);

/** A point moved towards or away from a fixed one: `factor` is what is left of the distance. */
export const scaleAbout = (p: Vec, fixed: Vec, factor: number): [number, number, number] =>
  [0, 1, 2].map((k) => fixed[k] + (p[k] - fixed[k]) * factor) as [number, number, number];

/** The nearest point inside a box, which is first made larger by `spare` of its size on every side. */
export function keepInside(p: Vec, min: Vec, max: Vec, spare = 0): [number, number, number] {
  return [0, 1, 2].map((k) => {
    const more = (max[k] - min[k]) * spare;
    return Math.min(Math.max(p[k], min[k] - more), max[k] + more);
  }) as [number, number, number];
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * How far away a camera must be for a whole box to be in view. `dir` points
 * from the middle of the box to the camera, with +y up; `tanX` and `tanY` are
 * the tangents of half the angles the view spans.
 */
export function fitBox(min: Vec, max: Vec, dir: Vec, tanX: number, tanY: number): number {
  const side = cross([0, 1, 0], dir);
  const length = Math.hypot(...side) || 1;
  const right: Vec = [side[0] / length, side[1] / length, side[2] / length];
  const up = cross(dir, right);
  let far = 0;
  for (let i = 0; i < 8; i++) {
    const v = [0, 1, 2].map((k) => ((i >> k) & 1 ? 1 : -1) * (max[k] - min[k]) / 2) as unknown as Vec;
    const near = dot(v, dir);
    far = Math.max(far, near + Math.abs(dot(v, right)) / tanX, near + Math.abs(dot(v, up)) / tanY);
  }
  return far;
}
