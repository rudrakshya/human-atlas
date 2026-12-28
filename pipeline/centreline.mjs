// Finds the line down the middle of a tube-shaped surface, so that something
// can be shown travelling through it.
//
// Every point on the surface is given its distance from where the tube is
// entered, measured along the surface, so the points at one distance form a
// ring round the tube. The middle of each ring is a point on the centre line.
// Because distance is measured along the surface, the rings follow a tube
// round every coil, and where the tube forks the ring that lies on the way to
// the exit is the one that is kept.

/** Who is joined to whom on a surface, as flat lists. Vertices must already be welded. */
export function surfaceGraph({ positions, indices }) {
  const n = positions.length / 3;
  const sets = Array.from({ length: n }, () => []);
  const link = (u, v) => {
    if (u === v || sets[u].includes(v)) return;
    sets[u].push(v);
    sets[v].push(u);
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    link(a, b); link(b, c); link(c, a);
  }
  const start = new Uint32Array(n + 1);
  for (let v = 0; v < n; v++) start[v + 1] = start[v] + sets[v].length;
  const to = new Uint32Array(start[n]);
  const length = new Float64Array(start[n]);
  for (let v = 0; v < n; v++) {
    sets[v].forEach((w, k) => {
      to[start[v] + k] = w;
      length[start[v] + k] = Math.hypot(positions[v * 3] - positions[w * 3], positions[v * 3 + 1] - positions[w * 3 + 1], positions[v * 3 + 2] - positions[w * 3 + 2]);
    });
  }

  // Which separate piece each vertex belongs to.
  const piece = new Int32Array(n).fill(-1);
  let pieces = 0;
  for (let v = 0; v < n; v++) {
    if (piece[v] !== -1 || start[v] === start[v + 1]) continue;
    const stack = [v];
    piece[v] = pieces;
    while (stack.length) {
      const u = stack.pop();
      for (let e = start[u]; e < start[u + 1]; e++) {
        if (piece[to[e]] === -1) { piece[to[e]] = pieces; stack.push(to[e]); }
      }
    }
    pieces++;
  }
  return { n, start, to, length, piece, pieces };
}

/** Distance along the surface from a set of vertices to every vertex they can reach. */
export function surfaceDistance(graph, sources) {
  const { n, start, to, length } = graph;
  const dist = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  // A binary heap of [distance, vertex] pairs, kept in two parallel arrays.
  const hd = [], hv = [];
  const push = (d, v) => {
    let i = hd.length;
    hd.push(d); hv.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hd[p] <= d) break;
      hd[i] = hd[p]; hv[i] = hv[p];
      i = p;
    }
    hd[i] = d; hv[i] = v;
  };
  const pop = () => {
    const d = hd[0], v = hv[0];
    const ld = hd.pop(), lv = hv.pop();
    const size = hd.length;
    if (size) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= size) break;
        if (c + 1 < size && hd[c + 1] < hd[c]) c++;
        if (hd[c] >= ld) break;
        hd[i] = hd[c]; hv[i] = hv[c];
        i = c;
      }
      hd[i] = ld; hv[i] = lv;
    }
    return [d, v];
  };
  for (const s of sources) { dist[s] = 0; push(0, s); }
  while (hd.length) {
    const [d, v] = pop();
    if (d > dist[v]) continue;
    for (let e = start[v]; e < start[v + 1]; e++) {
      const w = to[e], nd = d + length[e];
      if (nd < dist[w]) { dist[w] = nd; from[w] = v; push(nd, w); }
    }
  }
  return { dist, from };
}

/** The vertex nearest a point. With `piece`, only vertices of that piece count. */
export function nearestVertex({ positions }, [x, y, z], graph = null, piece = -1) {
  let best = -1, bestD = Infinity;
  for (let v = 0; v < positions.length / 3; v++) {
    if (graph && (graph.piece[v] === -1 || (piece >= 0 && graph.piece[v] !== piece))) continue;
    const d = (positions[v * 3] - x) ** 2 + (positions[v * 3 + 1] - y) ** 2 + (positions[v * 3 + 2] - z) ** 2;
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}

const point = ({ positions }, v) => [positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]];
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * The two ends of a tube: the pair of points furthest apart along its surface.
 * Found by walking to the furthest point from anywhere, then to the furthest from there.
 */
export function tubeEnds(geo, graph = surfaceGraph(geo), piece = 0) {
  let seed = 0;
  while (seed < graph.n && graph.piece[seed] !== piece) seed++;
  const furthest = (from) => {
    const { dist } = surfaceDistance(graph, [from]);
    let best = from;
    for (let v = 0; v < graph.n; v++) if (dist[v] !== Infinity && dist[v] > dist[best]) best = v;
    return best;
  };
  const a = furthest(seed);
  const b = furthest(a);
  return [a, b];
}

/**
 * The ring of surface at one value that crosses the edge u-v, as its middle
 * point and its average radius. Null if the ring cannot be followed.
 */
function ringAt(geo, graph, value, level, u, v, rings) {
  const key = (a, b) => (a < b ? a * graph.n + b : b * graph.n + a);
  const loop = rings.get(key(u, v));
  if (!loop) return null;
  const { positions } = geo;
  const at = (k) => {
    const a = Math.floor(k / graph.n), b = k % graph.n;
    const t = (level - value[a]) / (value[b] - value[a]);
    return [
      positions[a * 3] + (positions[b * 3] - positions[a * 3]) * t,
      positions[a * 3 + 1] + (positions[b * 3 + 1] - positions[a * 3 + 1]) * t,
      positions[a * 3 + 2] + (positions[b * 3 + 2] - positions[a * 3 + 2]) * t,
    ];
  };
  const pts = loop.map(at);
  // Weighted by the length of ring each point stands for, so crowded stretches do not pull the middle over.
  let cx = 0, cy = 0, cz = 0, total = 0;
  const m = pts.length;
  for (let i = 0; i < m; i++) {
    const p = pts[i], q = pts[(i + 1) % m];
    const w = gap(p, q);
    cx += (p[0] + q[0]) * 0.5 * w; cy += (p[1] + q[1]) * 0.5 * w; cz += (p[2] + q[2]) * 0.5 * w;
    total += w;
  }
  if (!total) return null;
  const c = [cx / total, cy / total, cz / total];
  let r = 0;
  for (const p of pts) r += gap(p, c);
  return { centre: c, radius: r / m, around: total };
}

/** Every ring of surface at one value, keyed by each edge it crosses. */
function ringsAt({ indices }, graph, value, level) {
  const key = (a, b) => (a < b ? a * graph.n + b : b * graph.n + a);
  const next = new Map();
  const join = (p, q) => {
    const a = next.get(p), b = next.get(q);
    if (a) a.push(q); else next.set(p, [q]);
    if (b) b.push(p); else next.set(q, [p]);
  };
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    const da = value[a], db = value[b], dc = value[c];
    if (!Number.isFinite(da)) continue;
    const ia = da < level, ib = db < level, ic = dc < level;
    if (ia === ib && ib === ic) continue;
    // Exactly two edges of the triangle cross the level.
    const cross = [];
    if (ia !== ib) cross.push(key(a, b));
    if (ib !== ic) cross.push(key(b, c));
    if (ic !== ia) cross.push(key(c, a));
    join(cross[0], cross[1]);
  }
  const rings = new Map();
  for (const first of next.keys()) {
    if (rings.has(first)) continue;
    const loop = [first];
    rings.set(first, loop);
    // Walk one way round; on an open surface, then the other way from the start.
    for (const turn of [0, 1]) {
      let prev = first, cur = next.get(first)[turn];
      while (cur !== undefined && !rings.has(cur)) {
        rings.set(cur, loop);
        if (turn) loop.unshift(cur); else loop.push(cur);
        const [p, q] = next.get(cur);
        const onward = p === prev ? q : p;
        prev = cur;
        cur = onward;
      }
    }
  }
  return rings;
}

/**
 * The centre line of a surface from vertex `a` to vertex `b`, as points with
 * the radius of the tube at each. `step` is how far apart the rings are taken.
 *
 * A tube: for the first half of the way the rings are those at one distance
 * from the entry, and for the second half those at one distance from the
 * exit. So the line runs all the way from one to the other, and a side branch
 * that leads nowhere has rings of its own, which are left out.
 *
 * A bag (`whole`), entered and left through its side: each ring is where the
 * surface is as much nearer the entry than the exit. Every such ring goes
 * right round the bag between the two, so the line passes through the middle
 * of the bag and does not hug the wall that joins them.
 */
export function centreline(geo, a, b, { step = 0.002, graph = surfaceGraph(geo), whole = false } = {}) {
  const fromA = surfaceDistance(graph, [a]);
  const span = fromA.dist[b];
  if (span === Infinity) return null;
  const fromB = surfaceDistance(graph, [b]);
  // The shortest way along the surface from the entry to the exit. The ring kept at each step is the one that crosses it.
  const way = [];
  for (let v = b; v !== -1; v = fromA.from[v]) way.push(v);
  way.reverse();
  // On that way the distance to the exit is exactly what is left of the whole.
  const toB = Float64Array.from(fromB.dist);
  for (const v of way) toB[v] = span - fromA.dist[v];
  const lean = whole ? Float64Array.from(fromA.dist, (d, v) => d - toB[v]) : null;

  const points = [], radius = [];
  let at = 0;
  for (let walked = step / 2; walked < span; walked += step) {
    while (at < way.length - 2 && fromA.dist[way[at + 1]] < walked) at++;
    const first = walked <= span / 2;
    const value = lean ?? (first ? fromA.dist : toB);
    const level = lean ? 2 * walked - span : first ? walked : span - walked;
    const ring = ringAt(geo, graph, value, level, way[at], way[at + 1], ringsAt(geo, graph, value, level));
    if (!ring) continue;
    points.push(ring.centre);
    radius.push(ring.radius);
  }
  if (!points.length) {
    const p = point(geo, a), q = point(geo, b);
    return { points: [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]], radius: [gap(p, q) / 2], length: span };
  }
  return { points, radius, length: span };
}

/** The open rims of a surface, each as the vertices along it. */
export function openRims({ indices }) {
  const uses = new Map();
  for (let i = 0; i < indices.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = indices[i + k], b = indices[i + ((k + 1) % 3)];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    uses.set(key, (uses.get(key) ?? 0) + 1);
  }
  const next = new Map();
  for (const [key, count] of uses) if (count === 1) {
    const [a, b] = key.split(',').map(Number);
    for (const [u, v] of [[a, b], [b, a]]) if (next.has(u)) next.get(u).push(v); else next.set(u, [v]);
  }
  const rims = [], seen = new Set();
  for (const first of next.keys()) {
    if (seen.has(first)) continue;
    const rim = [], stack = [first];
    seen.add(first);
    while (stack.length) {
      const v = stack.pop();
      rim.push(v);
      for (const w of next.get(v)) if (!seen.has(w)) { seen.add(w); stack.push(w); }
    }
    rims.push(rim);
  }
  return rims;
}

/**
 * The centre line of a hollow tube: one modelled as a wall with a space down
 * the middle, open at its ends or with its inner and outer faces as separate
 * pieces. There the rings of `centreline` may follow one face, or turn back
 * over a rim. So the faces are first joined wherever they lie within `wall`
 * of each other. Then, at each distance from one end, the points of wall are
 * averaged; where the tube forks, only those on the way to the other end.
 * An end that is open starts from the whole of its rim, and the line from the
 * rim's middle, so that parts which share a rim join without a step.
 * Coils that touch would be joined as well, so this is not for the bowel.
 */
export function shellLine(geo, { step = 0.003, wall = 0.003, rim = 0.004 } = {}) {
  const { positions, indices } = geo;
  const n = positions.length / 3;
  const at = (v) => point(geo, v);
  const near = nearby(positions, Math.max(wall, rim));
  const graph = surfaceGraph(geo);
  // The surface's own links, and links across the wall.
  const start = new Uint32Array(n + 1), to = [], length = [];
  for (let v = 0; v < n; v++) {
    for (let e = graph.start[v]; e < graph.start[v + 1]; e++) { to.push(graph.to[e]); length.push(graph.length[e]); }
    if (graph.piece[v] !== -1) for (const [w, d] of near(at(v), wall)) if (w !== v && graph.piece[w] !== -1) { to.push(w); length.push(d); }
    start[v + 1] = to.length;
  }
  const joined = { n, start, to, length };
  const furthest = (dist) => {
    let best = 0, far = -1;
    for (let v = 0; v < n; v++) if (dist[v] !== Infinity && dist[v] > far) { far = dist[v]; best = v; }
    return best;
  };
  const a = furthest(surfaceDistance(joined, [indices[0]]).dist);
  const b = furthest(surfaceDistance(joined, [a]).dist);
  const rimOf = (v) => near(at(v), rim).map(([w]) => w).filter((w) => graph.piece[w] !== -1);
  // The two furthest points of an open tube lie on, or just round the wall from, its rims.
  const middle = (list) => [0, 1, 2].map((k) => list.reduce((sum, v) => sum + positions[v * 3 + k], 0) / list.length);
  const rims = openRims(geo).filter((r) => r.length > 5).map((list) => ({ list, middle: middle(list) }));
  const endAt = (v) => {
    let best = null;
    for (const r of rims) {
      const d = Math.min(...r.list.map((w) => gap(at(v), at(w))));
      const wide = r.list.reduce((sum, w) => sum + gap(at(w), r.middle), 0) / r.list.length;
      if (d < wide * 1.6 && (!best || d < best.d)) best = { d, r, wide };
    }
    return best;
  };
  const first = endAt(a), last = endAt(b);
  // One rim cannot be both ends: it belongs to the nearer.
  const same = first && last && gap(first.r.middle, last.r.middle) < 1.5 * Math.max(first.wide, last.wide);
  const settle = (v, best, other) => {
    if (!best || (same && best.d > other.d)) return { from: rimOf(v), middle: null };
    // The inner and the outer face each have a rim there.
    return { from: rims.filter((r) => gap(r.middle, best.r.middle) < 0.005).flatMap((r) => r.list), middle: best.r.middle };
  };
  const [endA, endB] = [settle(a, first, last), settle(b, last, first)];
  const { dist } = surfaceDistance(joined, endA.from);
  const back = surfaceDistance(joined, endB.from).dist;
  const span = Math.min(...endB.from.map((v) => dist[v])), count = Math.max(3, Math.round(span / step));
  // The wall is taken evenly, in small patches, so that a coarse mesh or a crowded stretch does not pull the middle over.
  const patches = [];
  for (let i = 0; i < indices.length; i += 3) {
    const tri = [indices[i], indices[i + 1], indices[i + 2]];
    if (tri.some((v) => dist[v] === Infinity)) continue;
    const [p, q, r] = tri.map(at);
    const u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]);
    const area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
    const cuts = Math.min(12, Math.ceil(Math.max(gap(p, q), gap(q, r), gap(r, p)) / (step * 0.6)));
    const way = tri.map((v) => dist[v]), whole = tri.map((v) => dist[v] + back[v]);
    for (let x = 0; x < cuts; x++) for (let y = 0; y + x < cuts; y++) for (const up of x + y + 1 < cuts ? [1 / 3, 2 / 3] : [1 / 3]) {
      const b = (x + up) / cuts, c = (y + up) / cuts, a = 1 - b - c;
      const mix = (l) => l[0] * a + l[1] * b + l[2] * c;
      patches.push({ at: [0, 1, 2].map((k) => p[k] * a + q[k] * b + r[k] * c), area: area / cuts ** 2, rung: Math.max(0, Math.min(count, Math.floor((mix(way) / span) * count))), whole: mix(whole), end: Math.min(mix(way), mix(tri.map((v) => back[v]))) });
    }
  }
  const measure = (detour) => {
    const rings = Array.from({ length: count + 1 }, () => []);
    for (const patch of patches) if (patch.whole <= span + detour(patch)) rings[patch.rung].push(patch);
    const points = [], radius = [];
    for (const ring of rings) {
      const total = ring.reduce((sum, patch) => sum + patch.area, 0);
      if (!total) continue;
      const c = [0, 1, 2].map((k) => ring.reduce((sum, patch) => sum + patch.at[k] * patch.area, 0) / total);
      points.push(c);
      radius.push(ring.reduce((sum, patch) => sum + gap(patch.at, c) * patch.area, 0) / total);
    }
    return { points, radius };
  };
  // A point on a branch that leads nowhere is out of the way: the trip from end to end by way of it is longer.
  // Going round the tube costs little over its length, but near an end it costs up to half the girth.
  const wide = measure(() => Infinity).radius.sort((x, y) => x - y);
  const wider = wide[wide.length >> 1];
  const line = measure(({ end }) => (end < 6 * wider ? Math.PI * wider : 2 * wider));
  for (const [end, add] of [[endA, 'unshift'], [endB, 'push']]) if (end.middle) { line.points[add](end.middle); line.radius[add](wider); }
  return { ...smooth(line, 4), length: span };
}

/** Finds the points of a list within a distance of a place, as [number, distance]. `reach` is the furthest that will be asked for. */
function nearby(positions, reach) {
  const boxes = new Map();
  const key = (i, j, k) => `${i},${j},${k}`;
  const cell = (v) => Math.floor(v / reach);
  for (let i = 0; i < positions.length; i += 3) {
    const id = key(cell(positions[i]), cell(positions[i + 1]), cell(positions[i + 2]));
    const box = boxes.get(id);
    if (box) box.push(i / 3); else boxes.set(id, [i / 3]);
  }
  return (p, within) => {
    const out = [];
    const [ci, cj, ck] = p.map(cell);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let k = ck - 1; k <= ck + 1; k++) {
      for (const v of boxes.get(key(i, j, k)) ?? []) {
        const d = Math.hypot(positions[v * 3] - p[0], positions[v * 3 + 1] - p[1], positions[v * 3 + 2] - p[2]);
        if (d <= within) out.push([v, d]);
      }
    }
    return out;
  };
}

const WAYS = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((k) => [i, j, k])))
  .filter((d) => d.some(Boolean)).map((d) => d.map((v) => v / Math.hypot(...d)));

/**
 * Tests whether a place is in the space that some surfaces enclose, for parts
 * that are walls and not solids. It looks out in 26 directions and gives the
 * share of them in which a wall is met within `reach`.
 */
export function wallsRound(geos, reach = 0.04) {
  // Each triangle as a corner, two edges and how far it extends, in one flat list.
  const list = [].concat(geos);
  const flat = new Float64Array(list.reduce((sum, g) => sum + g.indices.length / 3, 0) * 10);
  let n = 0;
  for (const { positions: p, indices } of list) {
    for (let i = 0; i < indices.length; i += 3, n += 10) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      for (let k = 0; k < 3; k++) { flat[n + k] = p[a + k]; flat[n + 3 + k] = p[b + k] - p[a + k]; flat[n + 6 + k] = p[c + k] - p[a + k]; }
      flat[n + 9] = (reach + Math.max(Math.hypot(flat[n + 3], flat[n + 4], flat[n + 5]), Math.hypot(flat[n + 6], flat[n + 7], flat[n + 8]))) ** 2;
    }
  }
  return (x, y, z) => {
    const met = new Array(WAYS.length).fill(false);
    let count = 0;
    for (let i = 0; i < n && count < WAYS.length; i += 10) {
      const sx = x - flat[i], sy = y - flat[i + 1], sz = z - flat[i + 2];
      // Only the triangles within reach can be met.
      if (sx * sx + sy * sy + sz * sz > flat[i + 9]) continue;
      const ux = flat[i + 3], uy = flat[i + 4], uz = flat[i + 5], vx = flat[i + 6], vy = flat[i + 7], vz = flat[i + 8];
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux;
      for (let w = 0; w < WAYS.length; w++) {
        if (met[w]) continue;
        const [dx, dy, dz] = WAYS[w];
        const hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx;
        const det = ux * hx + uy * hy + uz * hz;
        if (Math.abs(det) < 1e-16) continue;
        const u = (sx * hx + sy * hy + sz * hz) / det;
        if (u < 0 || u > 1) continue;
        const v = (dx * qx + dy * qy + dz * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const t = (vx * qx + vy * qy + vz * qz) / det;
        if (t > 0 && t < reach) { met[w] = true; count++; }
      }
    }
    return count / WAYS.length;
  };
}

/** The largest separate piece of a surface: of a tube with an inner and an outer face, the outer one. */
export function outerPiece(geo, graph = surfaceGraph(geo)) {
  if (graph.pieces < 2) return geo;
  const reach = new Float64Array(graph.pieces);
  const { positions: p, indices } = geo;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [point(geo, indices[i]), point(geo, indices[i + 1]), point(geo, indices[i + 2])];
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    reach[graph.piece[indices[i]]] += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
  }
  const best = reach.indexOf(Math.max(...reach));
  const kept = [];
  for (let i = 0; i < indices.length; i += 3) if (graph.piece[indices[i]] === best) kept.push(indices[i], indices[i + 1], indices[i + 2]);
  return { positions: p, indices: new Uint32Array(kept) };
}

/** Evens out a line: each point moves toward the average of its neighbours, ends held. */
export function smooth(line, rounds = 2) {
  let { points, radius } = line;
  for (let k = 0; k < rounds; k++) {
    const p = points.map((q, i) => {
      if (i === 0 || i === points.length - 1) return q;
      const l = points[i - 1], r = points[i + 1];
      return [(l[0] + q[0] * 2 + r[0]) / 4, (l[1] + q[1] * 2 + r[1]) / 4, (l[2] + q[2] * 2 + r[2]) / 4];
    });
    const rad = radius.map((q, i) => (i === 0 || i === radius.length - 1 ? q : (radius[i - 1] + q * 2 + radius[i + 1]) / 4));
    points = p;
    radius = rad;
  }
  return { ...line, points, radius };
}

/** The length of a line. */
export function lengthOf(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += gap(points[i - 1], points[i]);
  return total;
}

/** The same line as points a fixed distance apart. */
export function resample({ points, radius, ...rest }, spacing = 0.003) {
  if (points.length < 2) return { points, radius, ...rest };
  const total = lengthOf(points);
  const count = Math.max(2, Math.round(total / spacing) + 1);
  const outP = [], outR = [];
  let seg = 0, walked = 0, segLen = gap(points[0], points[1]);
  for (let i = 0; i < count; i++) {
    const want = (total * i) / (count - 1);
    while (seg < points.length - 2 && walked + segLen < want) {
      walked += segLen;
      seg++;
      segLen = gap(points[seg], points[seg + 1]);
    }
    const t = segLen ? Math.min(1, Math.max(0, (want - walked) / segLen)) : 0;
    const p = points[seg], q = points[seg + 1];
    outP.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
    outR.push(radius[seg] + (radius[seg + 1] - radius[seg]) * t);
  }
  return { points: outP, radius: outR, ...rest };
}

/**
 * Joins two lines where they come closest, dropping the tail of the first and
 * the head of the second beyond that. Tubes that overlap at a joint would
 * otherwise make the line double back on itself. Only the last and first
 * `reach` metres of each are searched.
 */
export function splice(first, second, reach = 0.03) {
  if (!first.points.length) return second;
  if (!second.points.length) return first;
  let i0 = first.points.length - 1, j1 = 0;
  for (let walked = 0; i0 > 0 && walked < reach; i0--) walked += gap(first.points[i0], first.points[i0 - 1]);
  for (let walked = 0; j1 < second.points.length - 1 && walked < reach; j1++) walked += gap(second.points[j1], second.points[j1 + 1]);
  let best = Infinity, bi = first.points.length - 1, bj = 0;
  for (let i = i0; i < first.points.length; i++) {
    for (let j = 0; j <= j1; j++) {
      const d = gap(first.points[i], second.points[j]);
      if (d < best) { best = d; bi = i; bj = j; }
    }
  }
  // Where the two lines meet at one point, that point is kept once.
  if (best < 1e-7 && bj < second.points.length - 1) bj++;
  return {
    points: [...first.points.slice(0, bi + 1), ...second.points.slice(bj)],
    radius: [...first.radius.slice(0, bi + 1), ...second.radius.slice(bj)],
    joint: bi + 1,
    gap: best,
  };
}

/** The share of a line's points that lie inside a surface, given its inside test. */
export function shareWithin(points, inside) {
  if (!points.length) return 1;
  return points.filter(([x, y, z]) => inside(x, y, z)).length / points.length;
}
