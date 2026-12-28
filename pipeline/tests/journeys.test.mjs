// Tests for journeys: the line found down the middle of a tube, the order a
// route's pieces are put in, and the text of each journey.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centreline, lengthOf, nearestVertex, openRims, outerPiece, shellLine, surfaceGraph, tubeEnds, wallsRound } from '../centreline.mjs';
import { buildRoute, check, finder, near, room, tube, via } from '../journeys.mjs';
import { MOLECULES, PLATES } from '../deep.mjs';
import eating from '../journeys/eating.mjs';
import breathing from '../journeys/breathing.mjs';
import blood from '../journeys/blood.mjs';
import herBlood from '../journeys/female/blood.mjs';
import herEating from '../journeys/female/eating.mjs';
import herBreathing from '../journeys/female/breathing.mjs';
import { retell, swap } from '../journeys/female/retell.mjs';
import { SOURCES } from '../journeys/sources.mjs';

const HERS = [[eating, herEating], [blood, herBlood], [breathing, herBreathing]];
const JOURNEYS = [eating, breathing, blood, ...HERS.map(([, hers]) => hers)];
const mm = (v) => v * 0.001;

/** A closed surface round wherever `field` is below zero, cut from a grid of tetrahedra. */
function surfaceOf(field, min, max, cell) {
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / cell) + 1);
  const total = n[0] * n[1] * n[2];
  const id = (i, j, k) => (k * n[1] + j) * n[0] + i;
  const place = (g) => [min[0] + (g % n[0]) * cell, min[1] + (Math.floor(g / n[0]) % n[1]) * cell, min[2] + Math.floor(g / (n[0] * n[1])) * cell];
  const value = new Float64Array(total);
  for (let g = 0; g < total; g++) value[g] = field(...place(g)) || 1e-9;
  const positions = [], indices = [], made = new Map();
  const cut = (a, b) => {
    const key = a < b ? a * total + b : b * total + a;
    let v = made.get(key);
    if (v === undefined) {
      const t = value[a] / (value[a] - value[b]), p = place(a), q = place(b);
      v = positions.length / 3;
      positions.push(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
      made.set(key, v);
    }
    return v;
  };
  const CORNERS = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const TETS = [[0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6], [0, 5, 1, 6]];
  for (let k = 0; k + 1 < n[2]; k++) for (let j = 0; j + 1 < n[1]; j++) for (let i = 0; i + 1 < n[0]; i++) {
    const corner = CORNERS.map(([a, b, c]) => id(i + a, j + b, k + c));
    for (const tet of TETS) {
      const g = tet.map((t) => corner[t]);
      const inside = g.filter((v) => value[v] < 0), outside = g.filter((v) => value[v] >= 0);
      if (inside.length === 1) indices.push(...outside.map((o) => cut(inside[0], o)));
      else if (inside.length === 3) indices.push(...inside.map((o) => cut(outside[0], o)));
      else if (inside.length === 2) {
        const a = cut(inside[0], outside[0]), b = cut(inside[0], outside[1]), c = cut(inside[1], outside[1]), d = cut(inside[1], outside[0]);
        indices.push(a, b, c, a, c, d);
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

/** How far a point is from a line drawn through some places. */
function awayFrom(path, [x, y, z]) {
  let best = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const [ax, ay, az] = path[i], [bx, by, bz] = path[i + 1];
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t));
  }
  return best;
}

/** A solid tube of a given radius round a line through some places, with rounded ends. */
function tubeRound(paths, radius, cell = mm(2.5)) {
  const all = [].concat(...paths);
  const min = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k])) - radius - cell * 2);
  const max = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])) + radius + cell * 2);
  return surfaceOf((x, y, z) => Math.min(...paths.map((path) => awayFrom(path, [x, y, z]))) - radius, min, max, cell);
}

/**
 * How far a centre line strays from the true middle of a tube, in millimetres:
 * `body` away from the rounded ends, and `ends` within them. At an end the
 * line starts on the surface, so there it need only stay inside the tube.
 */
function strayOf(axis, line, radius) {
  const along = [0];
  for (let i = 1; i < line.points.length; i++) along.push(along[i - 1] + lengthOf([line.points[i - 1], line.points[i]]));
  const total = along[along.length - 1];
  let body = 0, ends = 0;
  line.points.forEach((p, i) => {
    const away = awayFrom(axis, p) * 1000;
    if (along[i] > radius * 2 && total - along[i] > radius * 2) body = Math.max(body, away);
    else ends = Math.max(ends, away);
  });
  return { body, ends };
}

test('the line down a straight tube stays in its middle and runs its whole length', () => {
  const axis = [[0, 0, 0], [mm(120), 0, 0]];
  const geo = tubeRound([axis], mm(9));
  const [a, b] = tubeEnds(geo);
  const line = centreline(geo, a, b);
  const stray = strayOf(axis, line, mm(9));
  assert.ok(stray.body < 0.5, `strays ${stray.body.toFixed(1)} mm from the middle`);
  assert.ok(stray.ends < 9, `leaves the tube at an end by ${stray.ends.toFixed(1)} mm`);
  assert.ok(lengthOf(line.points) > mm(120), `only ${(lengthOf(line.points) * 1000).toFixed(0)} mm long`);
  const mid = line.radius[line.radius.length >> 1];
  assert.ok(Math.abs(mid - mm(9)) < mm(1), `radius ${(mid * 1000).toFixed(1)} mm, not 9`);
});

test('the line follows a bent tube round the bend', () => {
  const axis = Array.from({ length: 31 }, (_, i) => [mm(60) * Math.cos((i / 30) * Math.PI), mm(60) * Math.sin((i / 30) * Math.PI), 0]);
  const geo = tubeRound([axis], mm(9));
  const [a, b] = tubeEnds(geo);
  const line = centreline(geo, a, b);
  const stray = strayOf(axis, line, mm(9));
  assert.ok(stray.body < 1.5, `strays ${stray.body.toFixed(1)} mm from the middle`);
  assert.ok(stray.ends < 9, `leaves the tube at an end by ${stray.ends.toFixed(1)} mm`);
  // Round the half circle, not straight across it.
  assert.ok(lengthOf(line.points) > mm(60) * Math.PI * 0.95);
});

test('the line follows a coiled tube round every turn', () => {
  const turns = 2.5, steps = 100;
  const axis = Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) * turns * 2 * Math.PI;
    return [mm(32) * Math.cos(t), mm(32) * Math.sin(t), (mm(34) * t) / (2 * Math.PI)];
  });
  const geo = tubeRound([axis], mm(8));
  const [a, b] = tubeEnds(geo);
  const line = centreline(geo, a, b);
  const stray = strayOf(axis, line, mm(8));
  assert.ok(stray.body < 1.5, `strays ${stray.body.toFixed(1)} mm from the middle`);
  assert.ok(stray.ends < 8, `leaves the tube at an end by ${stray.ends.toFixed(1)} mm`);
  assert.ok(lengthOf(line.points) > lengthOf(axis) * 0.95, 'cuts across the coils');
});

test('at a fork the line takes the branch that leads to the exit', () => {
  const foot = [0, mm(-70), 0], fork = [0, 0, 0], left = [mm(-45), mm(55), 0], right = [mm(45), mm(55), 0];
  const geo = tubeRound([[foot, fork], [fork, left], [fork, right]], mm(8));
  const graph = surfaceGraph(geo);
  const a = nearestVertex(geo, [0, mm(-80), 0], graph);
  for (const [tip, other] of [[left, right], [right, left]]) {
    const b = nearestVertex(geo, tip.map((v) => v * 1.2), graph);
    const line = centreline(geo, a, b, { graph });
    // At the fork itself the tube is wider, so the line may sit a little to one side there.
    const stray = strayOf([foot, fork, tip], line, mm(8));
    assert.ok(stray.body < 4.5, `strays ${stray.body.toFixed(1)} mm from the way to the exit`);
    assert.ok(stray.ends < 8, `leaves the tube at an end by ${stray.ends.toFixed(1)} mm`);
    const nearOther = Math.min(...line.points.map((p) => Math.hypot(p[0] - other[0], p[1] - other[1], p[2] - other[2])));
    assert.ok(nearOther > mm(40), 'went up the wrong branch');
  }
});

test('through a bag entered and left by its side, the line crosses the middle and does not hug the wall', () => {
  const geo = surfaceOf((x, y, z) => Math.hypot(x, y, z) - mm(30), [mm(-35), mm(-35), mm(-35)], [mm(35), mm(35), mm(35)], mm(3));
  const graph = surfaceGraph(geo);
  // In at one side of the top, out at the other: the two are close together on the wall.
  const a = nearestVertex(geo, [mm(-12), mm(28), 0], graph), b = nearestVertex(geo, [mm(12), mm(28), 0], graph);
  const reach = (line) => Math.min(...line.points.map((p) => Math.hypot(...p))) * 1000;
  const whole = centreline(geo, a, b, { graph, whole: true });
  assert.ok(reach(whole) < 4, `comes no nearer the middle than ${reach(whole).toFixed(1)} mm`);
  assert.ok(Math.max(...whole.points.map((p) => Math.hypot(...p))) < mm(30.5), 'leaves the bag');
  // Taken as a tube, the same two points give a line that stays by the wall between them.
  assert.ok(reach(centreline(geo, a, b, { graph })) > 20);
});

test('no line is drawn between two parts that do not touch', () => {
  const geo = tubeRound([[[0, 0, 0], [mm(40), 0, 0]], [[0, mm(60), 0], [mm(40), mm(60), 0]]], mm(8));
  const graph = surfaceGraph(geo);
  assert.equal(graph.pieces, 2);
  const a = nearestVertex(geo, [0, 0, 0], graph), b = nearestVertex(geo, [mm(40), mm(60), 0], graph);
  assert.equal(centreline(geo, a, b, { graph }), null);
});

test('a line that would lie outside its part is not used: a straight dotted link takes its place', () => {
  // A gutter: the middle of its rings is in the hollow, not in the part itself.
  const gutter = (x, y, z) => {
    const round = Math.hypot(y, z), angle = Math.atan2(z, y);
    const wall = Math.abs(round - mm(14)) - mm(2.2);
    const open = Math.abs(angle) - Math.PI * 0.7;
    return Math.max(wall, open * mm(14), Math.abs(x) - mm(45));
  };
  const geo = surfaceOf(gutter, [mm(-50), mm(-20), mm(-20)], [mm(50), mm(20), mm(20)], mm(1.1));
  const notes = [];
  const route = buildRoute(finder([{ id: 'g', name: 'Gutter', geos: [geo] }]), [tube('Gutter')], (line) => notes.push(line));
  assert.match(notes.join('\n'), /straight dotted link/);
  assert.deepEqual(route.dotted, [[0, route.points.length - 1]]);
});

test('the pieces of a tube are put in order, each the right way round', () => {
  // Three lengths of one tube along x, given out of order.
  const lengths = [[mm(120), mm(160)], [0, mm(40)], [mm(60), mm(100)]];
  const geo = tubeRound(lengths.map(([from, to]) => [[from, 0, 0], [to, 0, 0]]), mm(6), mm(2));
  const find = finder([{ id: 't', name: 'Tube', geos: [geo] }]);
  const route = buildRoute(find, [via('start', [[mm(-30), 0, 0], [mm(-12), 0, 0]]), tube('Tube')]);
  const xs = route.points.map((p) => p[0]);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1] - 1e-6, `the line turns back at point ${i}`);
  assert.ok(xs[xs.length - 1] > mm(160), 'the line stops short');
  const tubeLeg = route.legs.find((l) => l.id === 'Tube');
  assert.equal(tubeLeg.to, route.points.length - 1);
  // Dotted: the stretch given as points, and the two gaps between the lengths, where there is no part.
  assert.equal(route.dotted.length, 3);
  for (const [from, to] of route.dotted.slice(1)) {
    assert.equal(to, from + 1);
    const gapAt = (route.points[from][0] + route.points[to][0]) / 2;
    assert.ok([mm(50), mm(110)].some((x) => Math.abs(gapAt - x) < mm(3)), `dotted at ${(gapAt * 1000).toFixed(0)} mm`);
  }
});

/** A hollow tube with open ends round a line: a wall 3 mm thick with nothing down the middle. */
function pipeRound(paths, radius, cell = mm(1.9)) {
  const all = [].concat(...paths);
  const min = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k])) - radius - cell * 3);
  const max = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])) + radius + cell * 3);
  // Cut flat at x = 0 and past the far end, so that both ends are open.
  const [low, high] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  return surfaceOf((x, y, z) => {
    const away = Math.min(...paths.map((path) => awayFrom(path, [x, y, z])));
    return Math.max(Math.abs(away - radius) - mm(1.5), low - x, x - high);
  }, min, max, cell);
}

test('the line runs down the space in a hollow, open tube, round a bend and past a dead-end branch', () => {
  const axis = Array.from({ length: 25 }, (_, i) => [mm(4) * i, mm(22) * Math.sin((i / 24) * Math.PI), 0]);
  const geo = pipeRound([axis], mm(7));
  const plain = shellLine(geo);
  assert.ok(strayOf(axis, plain, mm(7)).body < 1.5, 'strays from the middle');
  assert.ok(lengthOf(plain.points) > lengthOf(axis) * 0.93, 'stops short');
  // The middle is empty, so it is not inside the part as a solid, but there is wall all round it.
  const round = wallsRound(geo);
  assert.ok(plain.points.slice(3, -3).every((p) => round(...p) >= 0.8));
  assert.ok(round(mm(48), mm(60), 0) < 0.3);

  const straight = [[0, 0, 0], [mm(100), 0, 0]];
  const forked = shellLine(pipeRound([straight, [[mm(50), 0, 0], [mm(50), mm(30), 0]]], mm(6)));
  const pulled = strayOf(straight, forked, mm(6)).body;
  assert.ok(pulled < 5, `is pulled ${pulled.toFixed(1)} mm into the branch`);
});

test('two open tubes that share a rim join there without a step', () => {
  // Rings of 16 points round a line along x, with nothing across the ends.
  const sleeve = (from, to) => {
    const positions = [], indices = [], rows = 12;
    for (let i = 0; i <= rows; i++) for (let j = 0; j < 16; j++) positions.push(from + ((to - from) * i) / rows, mm(8) * Math.cos((j / 8) * Math.PI), mm(8) * Math.sin((j / 8) * Math.PI));
    for (let i = 0; i < rows; i++) for (let j = 0; j < 16; j++) {
      const a = i * 16 + j, b = i * 16 + ((j + 1) % 16);
      indices.push(a, b, a + 16, b, b + 16, a + 16);
    }
    return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
  };
  assert.deepEqual(openRims(sleeve(0, mm(50))).map((r) => r.length), [16, 16]);
  const find = finder([{ id: 'a', name: 'First', geos: [sleeve(0, mm(50))] }, { id: 'b', name: 'Second', geos: [sleeve(mm(50), mm(110))] }]);
  const route = buildRoute(find, [near([0, 0, 0]), tube('First', { shell: true }), tube('Second', { shell: true })]);
  assert.deepEqual(route.dotted, []);
  assert.ok(Math.abs(lengthOf(route.points) - mm(110)) < mm(1));
  assert.ok(route.points.every((p) => Math.hypot(p[1], p[2]) < mm(0.6)), 'strays from the middle');
});

test('of a tube with an inner and an outer face, the outer one is kept', () => {
  const axis = [[0, 0, 0], [mm(60), 0, 0]];
  const outer = tubeRound([axis], mm(9)), inner = tubeRound([axis], mm(7));
  const both = { positions: new Float32Array([...inner.positions, ...outer.positions]), indices: new Uint32Array([...inner.indices, ...outer.indices.map((v) => v + inner.positions.length / 3)]) };
  assert.equal(outerPiece(both).indices.length, outer.indices.length);
  const line = shellLine(both);
  assert.ok(strayOf(axis, line, mm(9)).body < 0.7);
});

test('a hollow vessel is joined part-way along, and a hollow room is measured only if walls lie round the line', () => {
  const main = { id: 'm', name: 'Main', geos: [pipeRound([[[0, 0, 0], [mm(100), 0, 0]]], mm(6))] };
  // A ball with a hollow middle, 2 mm of wall.
  const ball = { id: 'b', name: 'Ball', geos: [surfaceOf((x, y, z) => Math.abs(Math.hypot(x - mm(120), y, z) - mm(20)) - mm(1), [mm(96), mm(-24), mm(-24)], [mm(144), mm(24), mm(24)], mm(1.6))] };
  const find = finder([main, ball]);
  const join = [mm(40), mm(10), 0];
  const route = buildRoute(find, [near(join), tube('Main', { shell: true, enterAt: join }), room('Ball', [[mm(108), 0, 0], [mm(130), 0, 0]])]);
  const [first, last] = [route.points[route.legs[0].from], route.points[route.legs[0].to]];
  assert.ok(Math.abs(first[0] - mm(40)) < mm(3), `joins at ${(first[0] * 1000).toFixed(0)} mm`);
  assert.ok(last[0] > mm(94));
  const inBall = route.legs.find((l) => l.id === 'Ball');
  assert.ok(route.dotted.every(([a, b]) => b <= inBall.from || a >= inBall.to), 'the room is shown dotted');
  // The same line beside the ball has no walls round it.
  const beside = buildRoute(find, [room('Ball', [[mm(108), mm(60), 0], [mm(130), mm(60), 0]])]);
  assert.deepEqual(beside.dotted, [[0, beside.points.length - 1]]);
});

for (const [at, def] of JOURNEYS.entries()) {
  const name = `${at > 2 ? 'female ' : ''}${def.id}`;
  test(`${name}: every step has both texts, a source and something to light up`, () => {
    assert.deepEqual(check(def), []);
    for (const step of def.steps) {
      for (const source of step.sources) assert.ok(SOURCES[source], `step ${step.id}: “${source}” is not a page in sources.mjs`);
      assert.notEqual(step.simple, step.detail);
    }
  });

  test(`${name}: the simple text is in short sentences`, () => {
    for (const step of def.steps) {
      for (const sentence of step.simple.split(/(?<=[.?!])\s+/)) {
        const words = sentence.split(/\s+/).length;
        assert.ok(words <= 22, `step ${step.id}: ${words} words in “${sentence}”`);
      }
    }
  });

  test(`${name}: every question has one right answer and says why`, () => {
    assert.ok(def.quiz.length >= 3);
    for (const q of def.quiz) {
      assert.ok(Number.isInteger(q.right) && q.right >= 0 && q.right < q.options.length);
      assert.equal(new Set(q.options).size, q.options.length);
      assert.ok(q.why.trim());
    }
  });

  test(`${name}: every track runs along a route and a leg that exist`, () => {
    const legs = Object.fromEntries(Object.entries(def.routes).map(([name, list]) => [name, new Set(list.map((l) => l.id))]));
    const on = (step, route, at) => {
      assert.ok(legs[route], `step ${step.id}: no route called ${route}`);
      assert.ok(legs[route].has(at[0]), `step ${step.id}: route ${route} has no leg called ${at[0]}`);
      if (at[1] !== undefined) assert.ok(at[1] >= 0 && at[1] <= 1);
    };
    for (const step of def.steps) for (const t of step.tracks) {
      // Dots spread through an organ follow no route.
      if (t.cloud) { assert.ok(def.clouds?.[t.cloud], `step ${step.id}: no dots called ${t.cloud}`); continue; }
      on(step, t.route, t.from);
      on(step, t.route, t.to ?? t.from);
      if (t.gather) { on(step, t.gather.route, t.gather.from); on(step, t.gather.route, t.gather.to ?? t.gather.from); }
    }
  });

  test(`${name}: every movement is fully described`, () => {
    const moving = def.steps.filter((s) => s.motion?.length);
    // A part that moves is lit up in some step, so it is in the scene: lit or faint, it is seen to move.
    const shown = new Set(def.steps.flatMap((s) => s.lit.flat(Infinity).map(String)));
    for (const step of moving) {
      for (const m of step.motion) {
        for (const part of [m.parts].flat(Infinity)) assert.ok(shown.has(String(part)) || m.kind === 'hinge', `${step.id}: ${part} moves but is never lit`);
      }
    }
    const broken = structuredClone({ id: 'x', routes: {}, steps: [{ id: 'a', title: 't', simple: 's', detail: 'd', sources: ['seer-digestive', 'a page nobody listed'], lit: ['p'], motion: [{ kind: 'squeeze', parts: ['p'], route: 'nowhere', depth: 2, width: 0 }, { kind: 'hinge', parts: [], on: 'travel', keys: [[0.5, 0], [0.2, 3]] }] }] });
    const found = check(broken).join('\n');
    for (const fault of ['not in sources.mjs', 'not defined', 'at most 0.7', 'no width', 'one of the two', 'names no part', 'an axis and an angle', 'must run forward']) assert.match(found, new RegExp(fault));
  });

  test(`${name}: every “look closer” leads to something the atlas has`, () => {
    const has = { tissue: new Set(Object.values(PLATES).map((p) => p.id)), molecule: new Set(MOLECULES.map((m) => m.id)), cell: new Set(['red-blood-cell', 'purkinje-neuron', 'whole-cell']) };
    for (const step of def.steps) for (const [kind, id] of step.look ?? []) assert.ok(has[kind]?.has(id), `step ${step.id}: no ${kind} called ${id}`);
  });

  test(`${name}: the meter has a value for every row at every step that shows it`, () => {
    if (!def.meter) return;
    for (const step of def.steps) {
      if (!step.meter) continue;
      for (const row of def.meter.rows) {
        const [stage, note] = step.meter[row.id] ?? [];
        // Either a stage reached, or a share of a whole.
        // A share the sources give no figure for is left without a bar.
        if (def.meter.max) assert.ok(stage === null || (stage >= 0 && stage <= def.meter.max), `step ${step.id}: ${row.id} is off the scale`);
        else assert.ok(stage >= 1 && stage <= def.meter.of, `step ${step.id}: ${row.id} has no stage`);
        assert.ok(note?.trim(), `step ${step.id}: ${row.id} has no note`);
      }
    }
  });
}

test('every source page is named by a step, and says who publishes it and where it opens', () => {
  const used = new Set(JOURNEYS.flatMap((def) => def.steps.flatMap((s) => s.sources)));
  for (const [id, source] of Object.entries(SOURCES)) {
    assert.ok(used.has(id), `no step names ${id}`);
    assert.ok(source.by?.trim() && source.title?.trim(), `${id} lacks its publisher or its title`);
    // Every page is a United States government one, whose text may be reused freely.
    assert.match(source.url, /^https:\/\/[a-z.]+\.gov\//, `${id} does not open on a .gov address`);
  }
});

test('a journey told on another body keeps its steps, its facts and its questions, and says afresh what is shown', () => {
  for (const [his, hers] of HERS) {
    assert.deepEqual(hers.steps.map((s) => s.id), his.steps.map((s) => s.id));
    assert.deepEqual(hers.quiz.slice(0, his.quiz.length), his.quiz);
    // Nothing that moves or is said about the drawing comes over from the other body by itself.
    for (const s of hers.steps) assert.doesNotMatch([s.pace, s.aside].join(' '), /diaphragm and lungs move/);
  }
  const base = { id: 'x', title: 'X', blurb: 'b', quiz: [], steps: [{ id: 'a', title: 'A', simple: 'Air comes in.', detail: 'Air comes in. This model has no nose.', motion: [1], aside: 'His.', sources: ['s'] }] };
  const shown = { lit: ['Nose'], tracks: [] };
  assert.throws(() => retell(base, { steps: { a: shown } }), /written for another body/);
  assert.throws(() => retell(base, { steps: { a: { ...shown, detail: 'New.' }, b: shown } }), /no step called b/);
  assert.throws(() => retell(base, { steps: { a: { detail: 'New.' } } }), /must be given for this body/);
  const [step] = retell(base, { steps: { a: { ...shown, modelHolds: true } } }).steps;
  assert.deepEqual([step.simple, step.sources, step.motion, step.aside, step.modelHolds], ['Air comes in.', ['s'], undefined, undefined, undefined]);
  assert.equal(swap('One two three.', 'two', '2'), 'One 2 three.');
  assert.throws(() => swap('One.', 'two', '2'), /no longer has/);
});
