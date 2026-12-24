// Moves the eyes into the sockets of a skull that came from elsewhere.
//
// HuBMAP set the eyes to match the face modelled on its skin. The sockets of
// the scanned skull are lower and closer together, so the eyes, left alone,
// would cut into the rim. Each eyeball is moved as it is, never resized. What
// lies behind it (muscles, vessels, nerve) follows the eyeball at the front
// and the back of the socket at the back, and is bent a little in between.
import { applyToPoint, denseSurface, insideTester, pointGrid } from './align.mjs';

export const EYE_LIMIT = 0.018; // metres; an eye that would need more is not moved
const ROOM = 0.002; // metres an eyeball must keep from bone all round
const steps = (from, to, by) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const long = (v) => Math.hypot(...v);

function ballOf(geos) {
  const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
  for (const { positions: p } of geos) for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); }
  return { centre: a.map((v, k) => (v + b[k]) / 2), radius: Math.max(b[0] - a[0], b[1] - a[1]) / 2, back: a[2] };
}

function sample(geos, most) {
  const all = [];
  for (const { positions: p } of geos) for (let i = 0; i < p.length; i += 3) all.push([p[i], p[i + 1], p[i + 2]]);
  const by = Math.max(1, Math.floor(all.length / most));
  return all.filter((_, i) => i % by === 0);
}

/**
 * How one eye has to move. `ball`: the eyeball's outer shell; `cords`: the
 * muscles behind it; `depth(x, y, z)`: metres under the skin. Returns `front`
 * (the eyeball's move), `back` (the move at the back of the socket), the depth
 * range over which one turns into the other, and what was measured before and
 * after; or null if no move within the limit leaves the eyeball clear of bone.
 */
export function seatEye({ ball, cords, skull, depth }) {
  const eye = ballOf(ball);
  const near = pointGrid(denseSurface(skull, 0.0015).positions, 0.01).nearest;
  const inBone = insideTester([skull]);
  const clear = (m) => near(eye.centre[0] + m[0], eye.centre[1] + m[1], eye.centre[2] + m[2], 5, 0.05).d - eye.radius;
  const skinDepth = (m) => depth(eye.centre[0] + m[0], eye.centre[1] + m[1], eye.centre[2] + m[2] + eye.radius);
  const was = clear([0, 0, 0]);
  const cover = skinDepth([0, 0, 0]);
  let front = null, room = -Infinity;
  for (const z of steps(-0.006, 0.002, 0.001)) for (const x of steps(-0.012, 0.012, 0.001)) for (const y of steps(-0.016, 0.004, 0.001)) {
    const m = [x, y, z];
    if (long(m) > EYE_LIMIT || skinDepth(m) < cover - 0.0005) continue; // as deep under the skin as it was
    const got = clear(m) - 0.05 * long(m);
    if (got > room && !inBone(...eye.centre.map((v, k) => v + m[k]))) { room = got; front = m; }
  }
  if (!front || clear(front) < ROOM) return null;

  const points = sample(cords, 900);
  const from = eye.back, to = Math.min(...points.map((p) => p[2]));
  const at = (z, back) => mix(back, front, Math.min(1, Math.max(0, (z - to) / (from - to))));
  const caught = (back) => points.filter((p) => { const m = at(p[2], back); return inBone(p[0] + m[0], p[1] + m[1], p[2] + m[2]); }).length / points.length;
  let back = front, least = Infinity;
  for (const x of steps(-0.012, 0.012, 0.002)) for (const y of steps(-0.016, 0.004, 0.002)) {
    const m = [x, y, front[2]];
    const got = caught(m) + 4 * long(m.map((v, k) => v - front[k]));
    if (got < least) { least = got; back = m; }
  }
  return {
    front, back, from, to, was, room: clear(front),
    caughtBefore: points.filter((p) => inBone(...p)).length / points.length, caught: caught(back),
  };
}

/**
 * The move for a point of the eye at depth `z`. A nerve runs on past the back
 * of the socket; there it goes over from `back` to `end`, a fit for whatever
 * the nerve joins (the brain), by depth `join`.
 */
export function eyeMove({ front, back, from, to }, [x, y, z], end, join) {
  if (z >= to || !end) return mix(back, front, Math.min(1, Math.max(0, (z - to) / (from - to))));
  const there = applyToPoint(end, [x, y, z]);
  return mix([there[0] - x, there[1] - y, there[2] - z], back, Math.min(1, Math.max(0, (z - join) / (to - join))));
}

export function moveGeo(geo, moveOf) {
  const p = Float32Array.from(geo.positions);
  for (let i = 0; i < p.length; i += 3) {
    const m = moveOf([p[i], p[i + 1], p[i + 2]]);
    for (let k = 0; k < 3; k++) p[i + k] += m[k];
  }
  return { ...geo, positions: p };
}
