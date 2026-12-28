// Journeys: a story told step by step through the body, such as what happens
// to a bite of food. Each journey is defined in pipeline/journeys/<id>.mjs.
// This file turns a definition into what the viewer needs: the parts to show,
// the line something travels along, and the steps with their text.
//
// The line is measured from the shapes of the organs (see centreline.mjs).
// Where no part exists to measure, the definition gives the points, and that
// stretch is marked `dotted` so the viewer can show it is not from the data.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { insideTester } from './align.mjs';
import { centreline, lengthOf, nearestVertex, outerPiece, resample, shellLine, smooth, splice, surfaceGraph, tubeEnds, wallsRound } from './centreline.mjs';
import { mergeGeometries, sentence, simplify, toneOf, writeGlb } from './lib/mesh.mjs';
import { SOURCES } from './journeys/sources.mjs';

// ---------- what a definition is written with ----------

/**
 * A part that is a tube: travelled from one end to the other. A part in several pieces is put in order.
 * `shell: true` is for one modelled as a hollow wall; `outer: true` keeps only the outer face of one that has two.
 * `enterAt` and `leaveAt` are for a vessel joined part-way along: the line starts or stops where it passes nearest that place.
 */
export const tube = (name, options = {}) => ({ kind: 'tube', name, id: options.id ?? name, ...options });
/** A part that is a bag or a chamber: entered and left wherever its neighbours on the route touch it. */
export const bag = (name, options = {}) => ({ kind: 'bag', name, id: options.id ?? name, ...options });
/**
 * A hollow room with walls, such as a room of a heart modelled as its muscle. The line goes through the given places,
 * and counts as measured only if walls lie all round it. `walls` names the other parts that close the room.
 */
export const room = (name, places, options = {}) => ({ kind: 'room', name, id: options.id ?? name, places, ...options });
/** A stretch with no part to measure: a line through the given places. It is shown dotted, as not from the data. */
export const via = (id, places, options = {}) => ({ kind: 'via', id, places, dotted: true, ...options });
/** A place the route starts or ends near. It adds nothing to the line; it only settles which way round a tube is taken. */
export const near = (place) => ({ kind: 'near', id: '', places: [place] });

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const vertex = (geo, v) => [geo.positions[v * 3], geo.positions[v * 3 + 1], geo.positions[v * 3 + 2]];

/** Looks parts up by name. A string must match one part exactly; a pattern may match many. */
export function finder(records) {
  const byName = new Map(records.map((r) => [r.name.toLowerCase(), r]));
  const find = (what) => {
    if (typeof what === 'string') {
      const r = byName.get(what.toLowerCase());
      if (!r) throw new Error(`No part is named “${what}”`);
      return [r];
    }
    const found = records.filter((r) => what.test(r.name.toLowerCase()));
    if (!found.length) throw new Error(`No part matches ${what}`);
    return found;
  };
  /** Every part any of the given names or patterns stands for, once each. */
  find.all = (list) => [...new Set([list].flat(Infinity).flatMap(find))];
  return find;
}

/** The box round some parts. */
function boxOf(records) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const r of records) for (const g of r.geos) {
    for (let i = 0; i < g.positions.length; i += 3) for (let k = 0; k < 3; k++) {
      const v = g.positions[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  return { min, max };
}

/**
 * A place given relative to parts: `at` is how far across their box the place
 * lies on each axis, from 0 to 1 (x toward the body's left, y up, z forward),
 * and `nudge` moves it by so many millimetres.
 *
 * With `peak: [axis, way]` the place is instead the middle of the points that
 * reach furthest along an axis (`way` 1) or against it (-1), to within
 * `within` millimetres. `where` keeps to part of the box, as a range from 0
 * to 1 on each axis. With `middle` the place is the middle of all the points.
 */
export function placeOf(find, { of, at = [0.5, 0.5, 0.5], nudge = [0, 0, 0], peak = null, within = 4, where = null, middle = false }) {
  const records = find.all(of);
  const { min, max } = boxOf(records);
  // The middle of all the part's points: for a rounded part, a place inside it.
  if (middle) {
    const sum = [0, 0, 0];
    let n = 0;
    for (const r of records) for (const g of r.geos) for (let i = 0; i < g.positions.length; i += 3, n++) for (let k = 0; k < 3; k++) sum[k] += g.positions[i + k];
    return sum.map((v, k) => v / n + nudge[k] * 0.001);
  }
  if (!peak) return [0, 1, 2].map((k) => min[k] + (max[k] - min[k]) * at[k] + nudge[k] * 0.001);
  const [axis, way] = peak;
  const points = [];
  for (const r of records) for (const g of r.geos) {
    for (let i = 0; i < g.positions.length; i += 3) {
      const p = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
      if (where && p.some((v, k) => v < min[k] + (max[k] - min[k]) * where[k][0] || v > min[k] + (max[k] - min[k]) * where[k][1])) continue;
      points.push(p);
    }
  }
  if (!points.length) throw new Error('No point of the part lies where the place is looked for');
  const top = Math.max(...points.map((p) => p[axis] * way));
  const near = points.filter((p) => p[axis] * way >= top - within * 0.001);
  return [0, 1, 2].map((k) => near.reduce((a, p) => a + p[k], 0) / near.length + nudge[k] * 0.001);
}

// ---------- putting the pieces of a route in order ----------

/** How far a point is from the nearest vertex of some surfaces. */
function reachOf(geos, p) {
  let best = Infinity;
  for (const g of geos) for (let i = 0; i < g.positions.length; i += 3) {
    const d = (g.positions[i] - p[0]) ** 2 + (g.positions[i + 1] - p[1]) ** 2 + (g.positions[i + 2] - p[2]) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** The two vertices, one on each set of surfaces, that are closest together. */
function closestPair(geosA, geosB) {
  let best = Infinity, pa = null, pb = null;
  for (const a of geosA) for (let i = 0; i < a.positions.length; i += 3) {
    for (const b of geosB) for (let j = 0; j < b.positions.length; j += 3) {
      const d = (a.positions[i] - b.positions[j]) ** 2 + (a.positions[i + 1] - b.positions[j + 1]) ** 2 + (a.positions[i + 2] - b.positions[j + 2]) ** 2;
      if (d < best) { best = d; pa = [a.positions[i], a.positions[i + 1], a.positions[i + 2]]; pb = [b.positions[j], b.positions[j + 1], b.positions[j + 2]]; }
    }
  }
  return { gap: Math.sqrt(best), a: pa, b: pb };
}

/** Every separate piece of a tube-shaped part, each with its two ends. */
function piecesOf(record, def) {
  if (def.shell) {
    const line = shellLine(mergeGeometries(record.geos));
    return [{ line, at: [line.points[0], line.points[line.points.length - 1]] }];
  }
  if (def.outer) return piecesOf({ geos: [outerPiece(mergeGeometries(record.geos))] }, {});
  const out = [];
  for (const geo of record.geos) {
    const graph = surfaceGraph(geo);
    for (let piece = 0; piece < graph.pieces; piece++) {
      const [a, b] = tubeEnds(geo, graph, piece);
      out.push({ geo, graph, ends: [a, b], at: [vertex(geo, a), vertex(geo, b)] });
    }
  }
  return out;
}

/** How far it is from where one stop on the route is left to where the next is entered. */
function between(from, to) {
  if (from.surface && to.surface) return closestPair(from.surface, to.surface).gap;
  if (from.surface) return reachOf(from.surface, to.point);
  if (to.surface) return reachOf(to.surface, from.point);
  return dist(from.point, to.point);
}

/**
 * Chooses the order and direction of every piece on a route so that the jumps
 * between them add up to as little as possible. The legs keep the order they
 * are given in; only the pieces inside one tube are shuffled.
 */
export function orderRoute(legs) {
  // Each leg offers ways to finish it: where it is left, and what it cost to get there.
  let ways = [{ cost: 0, leave: null, trail: [] }];
  for (const leg of legs) {
    const enter = (target) => {
      let best = null;
      for (const w of ways) {
        const cost = w.cost + (w.leave ? between(w.leave, target) : 0);
        if (!best || cost < best.cost) best = { cost, way: w };
      }
      return best;
    };
    if (leg.kind === 'via' || leg.kind === 'near' || leg.kind === 'room') {
      const first = enter({ point: leg.points[0] });
      ways = [{ cost: first.cost, leave: { point: leg.points[leg.points.length - 1] }, trail: [...first.way.trail, { leg }] }];
    } else if (leg.kind === 'bag') {
      const first = enter({ surface: leg.geos });
      ways = [{ cost: first.cost, leave: { surface: leg.geos }, trail: [...first.way.trail, { leg }] }];
    } else {
      const pieces = leg.pieces, n = pieces.length;
      if (n > 14) throw new Error(`${leg.name} is in ${n} pieces, too many to put in order`);
      const full = (1 << n) - 1;
      // best[mask][piece * 2 + end left by]: the cheapest way to have been through `mask`, ending there.
      const best = Array.from({ length: full + 1 }, () => new Array(n * 2).fill(null));
      for (let j = 0; j < n; j++) for (const out of [0, 1]) {
        const first = enter({ point: pieces[j].at[1 - out] });
        best[1 << j][j * 2 + out] = { cost: first.cost, before: null, way: first.way };
      }
      for (let mask = 1; mask <= full; mask++) {
        for (let s = 0; s < n * 2; s++) {
          const here = best[mask][s];
          if (!here) continue;
          const j = s >> 1, out = s & 1;
          for (let k = 0; k < n; k++) {
            if (mask & (1 << k)) continue;
            for (const kOut of [0, 1]) {
              const cost = here.cost + dist(pieces[j].at[out], pieces[k].at[1 - kOut]);
              const slot = best[mask | (1 << k)][k * 2 + kOut];
              if (!slot || cost < slot.cost) best[mask | (1 << k)][k * 2 + kOut] = { cost, before: [mask, s] };
            }
          }
        }
      }
      ways = [];
      for (let s = 0; s < n * 2; s++) {
        const end = best[full][s];
        if (!end) continue;
        // Walk back to recover the order the pieces were taken in.
        const order = [];
        let mask = full, at = s, slot = end;
        for (;;) {
          order.push({ piece: pieces[at >> 1], out: at & 1 });
          if (!slot.before) break;
          [mask, at] = slot.before;
          slot = best[mask][at];
        }
        order.reverse();
        ways.push({ cost: end.cost, leave: { point: pieces[s >> 1].at[s & 1] }, trail: [...slot.way.trail, { leg, order }] });
      }
    }
  }
  return ways.reduce((a, b) => (b.cost < a.cost ? b : a)).trail;
}

// ---------- measuring the line ----------

const STEP = 0.002;
const SPACING = 0.003;
/** Two points of a route further apart than this are a jump from one piece to the next. */
const JUMP = SPACING * 1.6;

/** The share of directions in which a wall must be met for a place to count as inside a hollow part. */
const ROUND = 0.7;

/** The line through one leg, once the order of the route is known. */
function lineThrough(stop, before, after) {
  const { leg } = stop;
  if (leg.kind === 'via' || leg.kind === 'room') {
    const straight = { points: leg.points.map((p) => [...p]), radius: leg.points.map(() => leg.radius ?? 0.004) };
    return leg.points.length > 2 ? smooth(resample(straight, SPACING), 8) : resample(straight, SPACING);
  }
  if (leg.kind === 'tube') {
    let line = { points: [], radius: [] }, widest = 0;
    for (const { piece, out } of stop.order) {
      const part = piece.line
        ? (out ? piece.line : { points: [...piece.line.points].reverse(), radius: [...piece.line.radius].reverse() })
        : centreline(piece.geo, piece.ends[1 - out], piece.ends[out], { step: STEP, graph: piece.graph });
      const joined = splice(line, resample(smooth(part, 2), SPACING));
      if (line.points.length) widest = Math.max(widest, joined.gap);
      line = { points: joined.points, radius: joined.radius };
    }
    // A vessel joined part-way along is followed only from, or only to, the place where it is joined.
    const passes = (place) => line.points.reduce((best, p, i) => (dist(p, place) < dist(line.points[best], place) ? i : best), 0);
    const first = leg.enterPoint ? passes(leg.enterPoint) : 0, last = leg.leavePoint ? passes(leg.leavePoint) : line.points.length - 1;
    if (last <= first) throw new Error(`${leg.name} would be left before it is entered`);
    return { points: line.points.slice(first, last + 1), radius: line.radius.slice(first, last + 1), widest };
  }
  // A bag is entered and left at the points nearest its neighbours on the route.
  const geo = leg.geos[0];
  const graph = surfaceGraph(geo);
  const anchor = (given, other) => {
    if (given) return given;
    if (!other) return null;
    if (other.surface) return closestPair(leg.geos, other.surface).a;
    return other.point;
  };
  const inPoint = anchor(leg.fromPoint, before), outPoint = anchor(leg.toPoint, after);
  // The piece that is entered is the one the line runs through.
  const a = inPoint ? nearestVertex(geo, inPoint, graph) : tubeEnds(geo, graph, 0)[0];
  const piece = graph.piece[a];
  const b = outPoint ? nearestVertex(geo, outPoint, graph, piece) : tubeEnds(geo, graph, piece).find((v) => v !== a);
  const part = centreline(geo, a, b, { step: STEP, graph, whole: true });
  return resample(smooth(part, 3), SPACING);
}

/**
 * Builds one route: the whole line, which stretch of it belongs to each leg,
 * and which stretches are dotted. `find` looks parts up by name.
 */
export function buildRoute(find, legDefs, report = () => {}) {
  const legs = legDefs.map((def) => {
    const place = (p) => (Array.isArray(p) ? p : placeOf(find, p));
    if (def.kind === 'via' || def.kind === 'near') return { ...def, points: def.places.map(place), parts: [] };
    const record = find(def.name)[0];
    if (def.kind === 'room') {
      return { ...def, record, points: def.places.map(place), parts: [record.id], round: true };
    }
    if (def.kind === 'bag') {
      const geo = mergeGeometries(record.geos);
      return { ...def, record, geos: [def.outer ? outerPiece(geo) : geo], parts: [record.id], fromPoint: def.from ? place(def.from) : null, toPoint: def.to ? place(def.to) : null };
    }
    return {
      ...def, record, pieces: piecesOf(record, def), parts: [record.id],
      enterPoint: def.enterAt ? place(def.enterAt) : null, leavePoint: def.leaveAt ? place(def.leaveAt) : null,
      round: Boolean(def.shell),
    };
  });
  const trail = orderRoute(legs);

  // Where each stop is left and entered, for the bags on either side of it.
  const edge = (stop, last) => {
    if (!stop) return null;
    const { leg } = stop;
    if (leg.kind === 'via' || leg.kind === 'near' || leg.kind === 'room') return { point: leg.points[last ? leg.points.length - 1 : 0] };
    if (leg.kind === 'bag') return { surface: leg.geos };
    const end = stop.order[last ? stop.order.length - 1 : 0];
    return { point: end.piece.at[last ? end.out : 1 - end.out] };
  };

  // Hollow parts that touch close each other's open ends, so all of a route's walls are looked at together.
  const hollow = legs.filter((l) => l.round).flatMap((l) => find.all([l.name, l.walls ?? []]));
  const round = hollow.length ? wallsRound([...new Set(hollow)].flatMap((r) => r.geos)) : null;

  let route = { points: [], radius: [] };
  const out = [], dotted = [], inside = round ? [(x, y, z) => round(x, y, z) >= ROUND] : [];
  trail.forEach((stop, i) => {
    const { leg } = stop;
    if (leg.kind === 'near') return;
    const line = lineThrough(stop, edge(trail[i - 1], true), edge(trail[i + 1], false));

    // How much of the line lies inside the part it is meant to run through.
    let within = 1;
    if (leg.kind !== 'via') {
      // Inside a solid; or, for a part modelled as a wall, in the space it encloses.
      const tests = leg.round ? inside.slice(0, 1) : (leg.outer ? [outerPiece(mergeGeometries(leg.record.geos))] : leg.record.geos).map((g) => insideTester(g, 0.004));
      if (!leg.round) inside.push(...tests);
      // At an open mouth there cannot be wall all round, so the last stretch, as long as the tube is wide, is not counted.
      const mouth = (i) => dist(line.points[i], line.points[0]) < line.radius[i] || dist(line.points[i], line.points[line.points.length - 1]) < line.radius[i];
      const counted = line.points.filter((_, i) => !(leg.shell && mouth(i)));
      const tried = counted.length ? counted : line.points;
      within = tried.filter(([x, y, z]) => tests.some((t) => t(x, y, z))).length / tried.length;
    }
    let use = line, failed = false;
    if (within < (leg.within ?? 0.9)) {
      // Not forced: a straight dotted link from end to end takes its place.
      failed = true;
      const a = line.points[0], b = line.points[line.points.length - 1];
      use = resample({ points: [a, b], radius: [0.004, 0.004] }, SPACING);
    }

    const empty = route.points.length === 0;
    const joined = splice(route, use);
    const from = empty ? 0 : joined.joint;
    const jump = empty ? 0 : joined.gap;
    route = { points: joined.points, radius: joined.radius };
    // The join may have trimmed the end of what came before.
    for (const prev of out) { prev.to = Math.min(prev.to, from - 1); prev.from = Math.min(prev.from, prev.to); }
    for (const d of dotted) { d[0] = Math.min(d[0], from - 1); d[1] = Math.min(d[1], from - 1); }
    const to = route.points.length - 1;
    out.push({ id: leg.id, parts: leg.parts, from: Math.min(from, to), to, kind: leg.kind });
    if (leg.dotted || failed) dotted.push([Math.max(from - 1, 0), to]);

    const mm = Math.round(lengthOf(use.points) * 1000);
    const pieces = leg.kind === 'tube' && leg.pieces.length > 1 ? `, ${leg.pieces.length} pieces up to ${Math.round(line.widest * 1000)} mm apart` : '';
    const note = leg.kind === 'via' ? (leg.dotted ? 'given points, dotted' : 'given points')
      : failed ? `only ${(within * 100).toFixed(0)}% of the line lies inside the part, so a straight dotted link is used instead`
      : `${(within * 100).toFixed(0)}% inside${pieces}`;
    report(`    ${leg.id}: ${mm} mm, ${note}${jump > JUMP ? `, ${Math.round(jump * 1000)} mm from the leg before` : ''}`);
  });

  // A jump from one piece to the next is dotted where it leaves the parts: nothing is there to measure.
  let gaps = 0, widest = 0;
  for (let i = 1; i < route.points.length; i++) {
    const p = route.points[i - 1], q = route.points[i], d = dist(p, q);
    if (d <= JUMP) continue;
    const count = Math.ceil(d / 0.0015);
    let outside = false;
    for (let k = 1; k < count && !outside; k++) {
      const x = p[0] + ((q[0] - p[0]) * k) / count, y = p[1] + ((q[1] - p[1]) * k) / count, z = p[2] + ((q[2] - p[2]) * k) / count;
      outside = !inside.some((t) => t(x, y, z));
    }
    if (!outside) continue;
    dotted.push([i - 1, i]);
    gaps++;
    widest = Math.max(widest, d);
  }
  if (gaps) report(`    ${gaps} jump${gaps > 1 ? 's' : ''} between parts cross a gap where there is no part, the widest ${Math.round(widest * 1000)} mm: shown dotted`);

  // Dotted stretches that touch or overlap become one.
  const merged = [];
  for (const [a, b] of dotted.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return { ...route, legs: out, dotted: merged };
}

/** Where on a route a step starts or stops: a leg, and how far through it (0 to 1). */
function pointOn(route, [id, share = null], end) {
  const leg = route.legs.find((l) => l.id === id);
  if (!leg) throw new Error(`The route has no leg called “${id}”`);
  const t = share ?? (end ? 1 : 0);
  return Math.round(leg.from + (leg.to - leg.from) * t);
}

// ---------- writing a journey ----------

const round = (v, digits = 4) => Number(v.toFixed(digits));

/**
 * Points spread evenly at random through the inside of some parts. The same
 * parts and count always give the same points.
 */
export function pointsInside(records, count, seed = 1) {
  const { min, max } = boxOf(records);
  const tests = records.flatMap((r) => r.geos.map((g) => insideTester(g, 0.004)));
  let state = (seed * 2654435761) >>> 0;
  const random = () => {
    // A small generator with a fixed start, so a rebuild changes nothing.
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const points = [];
  for (let tries = 0; points.length < count && tries < count * 400; tries++) {
    const p = [0, 1, 2].map((k) => min[k] + (max[k] - min[k]) * random());
    if (tests.some((t) => t(p[0], p[1], p[2]))) points.push(p);
  }
  if (points.length < count) throw new Error(`Only ${points.length} of ${count} points could be placed inside the parts`);
  return points;
}

/** What is wrong with the description of one movement. */
function checkMotion(m, def) {
  const problems = [];
  if (!m.parts?.length) problems.push('a movement names no part');
  if (m.kind === 'squeeze') {
    if (!def.routes[m.route]) problems.push(`a squeeze runs along a route called “${m.route}”, which is not defined`);
    if (!(m.depth > 0 && m.depth <= 0.7)) problems.push('a squeeze must narrow the tube by more than nothing and at most 0.7');
    if (!(m.width > 0)) problems.push('a squeeze has no width');
    if (!m.follow === !m.waves) problems.push('a squeeze either follows the food or comes in waves, one of the two');
    return problems;
  }
  if (m.kind !== 'hinge' && m.kind !== 'swell') return [`“${m.kind}” is not a kind of movement`];
  if (m.kind === 'hinge' && !(m.pivot && m.axis?.length === 3 && Number.isFinite(m.angle))) problems.push('a hinge needs a place to turn about, an axis and an angle');
  if (m.kind === 'swell' && !(m.centre && m.scale?.length === 3)) problems.push('a swell needs a centre and a size along each axis');
  if (m.on !== 'time' && m.on !== 'travel') problems.push('a movement is timed against the clock or against the food’s travel');
  const keys = m.keys ?? [];
  if (keys.length < 2 || keys.some(([at, value], i) => !(value >= 0 && value <= 1) || (i && at < keys[i - 1][0]))) problems.push('the moments of a movement must run forward, each with an amount from 0 to 1');
  if (m.on === 'travel' && keys.some(([at]) => at < 0 || at > 1)) problems.push('moments timed against the food’s travel run from 0 to 1');
  if (m.every !== undefined && !(m.on === 'time' && m.every >= keys[keys.length - 1]?.[0])) problems.push('a repeat must be timed against the clock and leave room for the whole movement');
  return problems;
}

export function check(def) {
  const problems = [];
  const ids = new Set();
  for (const step of def.steps) {
    if (ids.has(step.id)) problems.push(`two steps are called “${step.id}”`);
    ids.add(step.id);
    for (const key of ['title', 'simple', 'detail']) if (!step[key]?.trim()) problems.push(`step “${step.id}” has no ${key} text`);
    if (!step.sources?.length) problems.push(`step “${step.id}” names no source`);
    for (const source of step.sources ?? []) if (!SOURCES[source]) problems.push(`step “${step.id}” names a source, “${source}”, that is not in sources.mjs`);
    if (!step.lit?.length) problems.push(`step “${step.id}” lights nothing up`);
    for (const m of step.motion ?? []) problems.push(...checkMotion(m, def).map((p) => `step “${step.id}”: ${p}`));
    for (const t of step.tracks ?? []) if (t.cloud && !def.clouds?.[t.cloud]) problems.push(`step “${step.id}” uses dots called “${t.cloud}”, which are not defined`);
  }
  for (const [i, q] of (def.quiz ?? []).entries()) {
    if (!q.ask?.trim() || !q.why?.trim()) problems.push(`question ${i + 1} lacks its wording or its explanation`);
    if (!Array.isArray(q.options) || q.options.length < 2) problems.push(`question ${i + 1} needs at least two answers`);
    else if (!Number.isInteger(q.right) || q.right < 0 || q.right >= q.options.length) problems.push(`question ${i + 1} does not say which answer is right`);
    else if (new Set(q.options).size !== q.options.length) problems.push(`question ${i + 1} repeats an answer`);
  }
  return problems;
}

/**
 * Builds every journey for a body. Returns the list that goes in the manifest.
 * `deep` is the catalogue of tissues, cells and molecules, so links can be checked.
 */
export async function buildJourneys(defs, records, outDir, { deep = null, outline = /^skin$/ } = {}) {
  const find = finder(records);
  mkdirSync(join(outDir, 'journeys'), { recursive: true });
  const list = [];
  for (const def of defs) {
    const problems = check(def);
    if (problems.length) throw new Error(`Journey “${def.id}”: ${problems.join('; ')}`);
    const absent = (def.needs ?? []).filter((name) => !records.some((r) => r.name.toLowerCase() === name.toLowerCase()));
    if (absent.length) { console.log(`  journey ${def.id}: left out, this body has no ${absent.join(', ').toLowerCase()}`); continue; }
    console.log(`  journey ${def.id}`);

    const routes = {};
    for (const [name, legs] of Object.entries(def.routes)) {
      console.log(`   route ${name}`);
      routes[name] = buildRoute(find, legs, (line) => console.log(line));
    }

    const shown = new Map();
    const ids = (list) => find.all(list).map((r) => { shown.set(r.id, r); return r.id; });
    ids(def.context ?? []);
    for (const route of Object.values(routes)) for (const leg of route.legs) for (const id of leg.parts) shown.set(id, records.find((r) => r.id === id));

    // Dots scattered through an organ, for what spreads through it and cannot be drawn as one thing on a line.
    const clouds = {};
    for (const [name, groups] of Object.entries(def.clouds ?? {})) {
      const points = [], origins = [];
      groups.forEach((group, g) => {
        const parts = find.all(group.in);
        ids(group.in);
        let origin;
        if (group.from.route) {
          const route = routes[group.from.route];
          if (!route) throw new Error(`The dots called “${name}” set out from a route called “${group.from.route}”, which is not defined`);
          origin = route.points[group.from.end === 'first' ? 0 : route.points.length - 1];
        } else origin = placeOf(find, group.from);
        for (const p of pointsInside(parts, group.count, g + 1)) {
          points.push(...p.map((v) => round(v)));
          origins.push(...origin.map((v) => round(v)));
        }
      });
      clouds[name] = { points, origins };
      console.log(`   dots ${name}: ${points.length / 3}, every one inside its part`);
    }

    const steps = def.steps.map((step) => {
      const lit = ids(step.lit);
      const look = (step.look ?? []).filter(([kind, id]) => {
        const ok = !deep || deep.some((d) => d.kind === kind && d.id === id);
        if (!ok) console.log(`    step ${step.id}: nothing to look closer at called ${kind}/${id}, link left out`);
        return ok;
      });
      const tracks = (step.tracks ?? []).map((t) => {
        if (t.cloud) {
          if (!clouds[t.cloud]) throw new Error(`Step “${step.id}” uses dots called “${t.cloud}”, which are not defined`);
          return { route: '', from: 0, to: 0, ...t };
        }
        const route = routes[t.route];
        if (!route) throw new Error(`Step “${step.id}” uses a route called “${t.route}”, which is not defined`);
        const { route: name, from, to, gather, during, ...rest } = t;
        const out = { route: name, from: pointOn(route, from, false), to: pointOn(route, to ?? from, true), ...rest };
        // The stretch of the way over which the marker changes into what it becomes.
        if (during) out.during = [pointOn(route, during, false), pointOn(route, during, true)];
        // Where what flows along this track is gathered from: a stretch of another route.
        if (gather) {
          const source = routes[gather.route];
          if (!source) throw new Error(`Step “${step.id}” gathers from a route called “${gather.route}”, which is not defined`);
          out.gather = { route: gather.route, from: pointOn(source, gather.from, false), to: pointOn(source, gather.to ?? gather.from, true) };
        }
        return out;
      });
      // How the organs move: parts by id, places as points, stretches of route as point numbers.
      const motion = (step.motion ?? []).map((m) => {
        const out = { ...m, parts: ids(m.parts) };
        for (const key of ['pivot', 'centre']) if (m[key]) out[key] = (Array.isArray(m[key]) ? m[key] : placeOf(find, m[key])).map((v) => round(v, 5));
        if (m.kind === 'squeeze') {
          const route = routes[m.route];
          if (!route) throw new Error(`Step “${step.id}” squeezes along a route called “${m.route}”, which is not defined`);
          out.from = pointOn(route, m.from, false);
          out.to = pointOn(route, m.to ?? m.from, true);
        }
        return out;
      });
      return {
        id: step.id, title: step.title, real: step.real ?? null, sped: step.sped ?? true,
        simple: step.simple.trim(), detail: step.detail.trim(), sources: step.sources,
        lit, frame: step.frame ? ids(step.frame) : lit, from: step.from ?? null,
        tracks, meter: step.meter ?? null, look, motion, pace: step.pace ?? null, aside: step.aside ?? null,
      };
    });

    // The scene: every part a step lights up or the route runs through, and the outline of the body.
    const shell = find.all(outline);
    // Of a tube measured on its outer face, that face is all that is drawn: the inner one could not be seen.
    const outer = new Set(Object.values(def.routes).flat().filter((l) => l.outer).map((l) => find(l.name)[0].id));
    const drawn = (r) => (outer.has(r.id) ? outerPiece(mergeGeometries(r.geos)) : mergeGeometries(r.geos));
    const items = [...shown.values()].map((r) => ({ id: r.id, geo: simplify(drawn(r), { keep: 6000, ratio: 0.35 }) }));
    for (const r of shell) items.push({ id: r.id, geo: simplify(mergeGeometries(r.geos), { keep: 0, ratio: 0.1, maxError: 0.03 }) });
    const file = `journeys/${def.id}.glb`;
    const glb = await writeGlb(join(outDir, file), items);

    // Parts that are in this scene and nowhere else in the atlas are described here, since the body's own list has no word of them.
    const extras = [...shown.values()].filter((r) => r.journeyOnly).map((r) => ({ id: r.id, name: sentence(r.name), system: r.system, tone: r.tone ?? toneOf(r.system, r.name), trail: r.trail ?? [], ref: r.ref }));

    const data = {
      ...(extras.length ? { extras } : {}),
      id: def.id, title: def.title, blurb: def.blurb, about: def.about,
      credit: def.credit,
      file, parts: [...shown.keys()], outline: shell.map((r) => r.id),
      routes: Object.fromEntries(Object.entries(routes).map(([name, r]) => [name, {
        points: r.points.flatMap((p) => p.map((v) => round(v))),
        radius: r.radius.map((v) => round(v)),
        dotted: r.dotted,
        legs: r.legs,
      }])),
      meter: def.meter ?? null,
      // The pages the steps name: who publishes each, its title and where it opens.
      sources: Object.fromEntries([...new Set(def.steps.flatMap((s) => s.sources))].map((id) => [id, SOURCES[id]])),
      // What the marker stands for and how true to life it is drawn: said under every step.
      drawn: def.drawn ?? null,
      clouds,
      steps,
      quiz: def.quiz ?? [],
    };
    const dataFile = `journeys/${def.id}.json`;
    writeFileSync(join(outDir, dataFile), JSON.stringify(data));
    console.log(`   ${steps.length} steps, ${shown.size} parts, ${(glb.bytes / 1048576).toFixed(1)} MB`);
    list.push({ id: def.id, title: def.title, blurb: def.blurb, steps: steps.length, data: dataFile, file, bytes: glb.bytes, lacks: def.lacks ?? null });
  }
  return list;
}

/** The catalogue of tissues, cells and molecules, if that level has been built. */
export function readDeep(atlasDir) {
  const path = join(atlasDir, 'deep', 'index.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).items : null;
}
