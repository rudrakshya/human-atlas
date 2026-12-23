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
