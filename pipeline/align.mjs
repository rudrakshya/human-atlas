// Fits one dataset onto another that shows the same body in a different
// coordinate frame: one rotation, one uniform scale and one shift.
// Pure functions, no file access.

/** Largest-eigenvalue eigenvector of a symmetric 4x4 matrix, by Jacobi rotations. */
function topEigenvector(a) {
  const n = 4;
  const v = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  a = a.map((row) => row.slice());
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    if (off < 1e-22) break;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p], akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k], aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p], vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
    }
  }
  let best = 0;
  for (let i = 1; i < n; i++) if (a[i][i] > a[best][best]) best = i;
  return v.map((row) => row[best]);
}

const mean = (pts) => {
  const c = [0, 0, 0];
  for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  return c.map((x) => x / pts.length);
};

/**
 * Best rotation R, scale s and shift t with dst ≈ s·R·src + t (Horn's method).
 * `rms` is the leftover distance between matched points, in dst units.
 * With `mirror`, src is first flipped left-to-right (x negated).
 * With `scale`, the size is fixed and only the turn and shift are found.
 */
export function fitSimilarity(src, dst, { mirror = false, scale = null } = {}) {
  if (src.length !== dst.length || src.length < 3) throw new Error('fitSimilarity needs at least 3 matched points');
  const a = mirror ? src.map(([x, y, z]) => [-x, y, z]) : src;
  const ca = mean(a), cb = mean(dst);
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let spread = 0;
  for (let i = 0; i < a.length; i++) {
    const p = [a[i][0] - ca[0], a[i][1] - ca[1], a[i][2] - ca[2]];
    const q = [dst[i][0] - cb[0], dst[i][1] - cb[1], dst[i][2] - cb[2]];
    spread += p[0] * p[0] + p[1] * p[1] + p[2] * p[2];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r][c] += p[r] * q[c];
  }
  const [[sxx, sxy, sxz], [syx, syy, syz], [szx, szy, szz]] = m;
  const [w, x, y, z] = topEigenvector([
    [sxx + syy + szz, syz - szy, szx - sxz, sxy - syx],
    [syz - szy, sxx - syy - szz, sxy + syx, szx + sxz],
    [szx - sxz, sxy + syx, -sxx + syy - szz, syz + szy],
    [sxy - syx, szx + sxz, syz + szy, -sxx - syy + szz],
  ]);
  const R = [
    [w * w + x * x - y * y - z * z, 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), w * w - x * x + y * y - z * z, 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), w * w - x * x - y * y + z * z],
  ];
  let num = 0;
  for (let i = 0; i < a.length; i++) {
    const p = [a[i][0] - ca[0], a[i][1] - ca[1], a[i][2] - ca[2]];
    for (let r = 0; r < 3; r++) num += (dst[i][r] - cb[r]) * (R[r][0] * p[0] + R[r][1] * p[1] + R[r][2] * p[2]);
  }
  // A given `scale` is kept as it is (for data whose units are known), so only the turn and shift are fitted.
  const s = scale ?? num / spread;
  const t = [0, 1, 2].map((r) => cb[r] - s * (R[r][0] * ca[0] + R[r][1] * ca[1] + R[r][2] * ca[2]));
  const fit = { R, s, t, mirror, rms: 0 };
  let err = 0;
  for (let i = 0; i < src.length; i++) {
    const p = applyToPoint(fit, src[i]);
    err += (p[0] - dst[i][0]) ** 2 + (p[1] - dst[i][1]) ** 2 + (p[2] - dst[i][2]) ** 2;
  }
  fit.rms = Math.sqrt(err / src.length);
  return fit;
}

export function applyToPoint({ R, s, t, mirror }, [x, y, z]) {
  if (mirror) x = -x;
  return [
    s * (R[0][0] * x + R[0][1] * y + R[0][2] * z) + t[0],
    s * (R[1][0] * x + R[1][1] * y + R[1][2] * z) + t[1],
    s * (R[2][0] * x + R[2][1] * y + R[2][2] * z) + t[2],
  ];
}

/** Moves a geometry by a fit. A mirrored fit also flips each triangle so it still faces out. */
export function applyToGeometry(fit, { positions, indices }) {
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const p = applyToPoint(fit, [positions[i], positions[i + 1], positions[i + 2]]);
    out[i] = p[0]; out[i + 1] = p[1]; out[i + 2] = p[2];
  }
  let idx = indices;
  if (fit.mirror) {
    idx = new Uint32Array(indices.length);
    for (let i = 0; i < indices.length; i += 3) { idx[i] = indices[i]; idx[i + 1] = indices[i + 2]; idx[i + 2] = indices[i + 1]; }
  }
  return { positions: out, indices: idx };
}

/** Centre of a surface weighted by triangle area, so it does not depend on how finely it is meshed. */
export function surfaceCentroid(geos) {
  const c = [0, 0, 0];
  let total = 0;
  for (const { positions: p, indices } of [].concat(geos)) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, d = indices[i + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      total += area;
      c[0] += area * (p[a] + p[b] + p[d]) / 3;
      c[1] += area * (p[a + 1] + p[b + 1] + p[d + 1]) / 3;
      c[2] += area * (p[a + 2] + p[b + 2] + p[d + 2]) / 3;
    }
  }
  return c.map((x) => x / total);
}

/** Mean distance from a sample of one surface's vertices to the nearest vertex of another. */
export function surfaceGap(a, b, samples = 400) {
  const pa = a.positions, pb = b.positions;
  const stride = Math.max(1, Math.floor(pa.length / 3 / samples)) * 3;
  let sum = 0, n = 0;
  for (let i = 0; i < pa.length; i += stride) {
    let best = Infinity;
    for (let j = 0; j < pb.length; j += 3) {
      const d = (pa[i] - pb[j]) ** 2 + (pa[i + 1] - pb[j + 1]) ** 2 + (pa[i + 2] - pb[j + 2]) ** 2;
      if (d < best) best = d;
    }
    sum += Math.sqrt(best);
    n++;
  }
  return sum / n;
}

/** Vertices of a surface in a grid of boxes, for fast "nearest vertex" lookups. */
export function pointGrid(positions, cell = 0.01) {
  const min = [Infinity, Infinity, Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) min[k] = Math.min(min[k], positions[i + k]);
  const boxes = new Map();
  const key = (i, j, k) => (i + 4096) * 67108864 + (j + 4096) * 8192 + (k + 4096);
  for (let i = 0; i < positions.length; i += 3) {
    const id = key(Math.floor((positions[i] - min[0]) / cell), Math.floor((positions[i + 1] - min[1]) / cell), Math.floor((positions[i + 2] - min[2]) / cell));
    const list = boxes.get(id);
    if (list) list.push(i); else boxes.set(id, [i]);
  }
  /** Distance to the nearest vertex, or `far` if none lies within `rings` boxes. */
  const nearest = (x, y, z, rings = 6, far = Infinity) => {
    const ci = Math.floor((x - min[0]) / cell), cj = Math.floor((y - min[1]) / cell), ck = Math.floor((z - min[2]) / cell);
    let best = Infinity, at = -1;
    for (let r = 0; r <= rings; r++) {
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) for (let k = ck - r; k <= ck + r; k++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj), Math.abs(k - ck)) !== r) continue;
        const list = boxes.get(key(i, j, k));
        if (!list) continue;
        for (const p of list) {
          const d = (positions[p] - x) ** 2 + (positions[p + 1] - y) ** 2 + (positions[p + 2] - z) ** 2;
          if (d < best) { best = d; at = p; }
        }
      }
      // Anything in a further ring is at least r boxes away.
      if (at >= 0 && best <= (r * cell) ** 2) break;
    }
    return at < 0 ? { d: far, at: -1 } : { d: Math.sqrt(best), at };
  };
  return { nearest, positions };
}

const sample = (positions, count) => {
  const stride = Math.max(1, Math.floor(positions.length / 3 / count)) * 3;
  const out = [];
  for (let i = 0; i < positions.length; i += stride) out.push([positions[i], positions[i + 1], positions[i + 2]]);
  return out;
};

/**
 * Slides one surface onto another showing the same rigid thing (a bone), from
 * a rough starting fit. The size in `start.s` is kept. Each round matches
 * sample points to their nearest neighbours and drops the worst `trim` share,
 * so a part present in only one of the two does not drag the result.
 */
export function fitSurface(src, dst, start, { rounds = 60, samples = 3000, trim = 0.15, cell = 0.01 } = {}) {
  const grid = dst.nearest ? dst : pointGrid(dst.positions, cell);
  const pts = sample(src.positions, samples);
  let fit = { ...start, rms: 0 };
  for (let round = 0; round < rounds; round++) {
    const pairs = [];
    for (const p of pts) {
      const q = applyToPoint(fit, p);
      const hit = grid.nearest(q[0], q[1], q[2], 8);
      if (hit.at >= 0) pairs.push({ p, d: hit.d, q: [grid.positions[hit.at], grid.positions[hit.at + 1], grid.positions[hit.at + 2]] });
    }
    if (pairs.length < 4) throw new Error('fitSurface: the two surfaces are too far apart to match');
    pairs.sort((a, b) => a.d - b.d);
    const kept = pairs.slice(0, Math.ceil(pairs.length * (1 - trim)));
    const next = fitSimilarity(kept.map((x) => x.p), kept.map((x) => x.q), { mirror: start.mirror, scale: start.s });
    const moved = Math.hypot(next.t[0] - fit.t[0], next.t[1] - fit.t[1], next.t[2] - fit.t[2]);
    fit = next;
    if (moved < 1e-6) break;
  }
  return fit;
}

/** Mean and 90th-percentile distance from a sample of `a`'s vertices to `b`'s nearest vertex. */
export function surfaceDistance(a, b, samples = 2000) {
  const grid = b.nearest ? b : pointGrid(b.positions, 0.01);
  const ds = sample(a.positions, samples).map(([x, y, z]) => grid.nearest(x, y, z, 10, 0.1).d).sort((p, q) => p - q);
  return { mean: ds.reduce((s, d) => s + d, 0) / ds.length, p90: ds[Math.floor(ds.length * 0.9)] };
}

/** The fit that only swaps axes and scale, then puts `src`'s centre on `dst`'s. */
export function startFit(R, s, srcCentre, dstCentre) {
  const fit = { R, s, t: [0, 0, 0], mirror: false };
  const moved = applyToPoint(fit, srcCentre);
  fit.t = [dstCentre[0] - moved[0], dstCentre[1] - moved[1], dstCentre[2] - moved[2]];
  return fit;
}

/**
 * Tests points against a closed surface (the skin). Counts how many times a
 * line going straight forward (+z) from the point crosses the surface: an odd
 * count means the point is inside.
 */
export function insideTester(geos, cell = 0.01) {
  const list = [].concat(geos);
  let minX = Infinity, minY = Infinity;
  for (const g of list) for (let i = 0; i < g.positions.length; i += 3) { minX = Math.min(minX, g.positions[i]); minY = Math.min(minY, g.positions[i + 1]); }
  const boxes = new Map();
  const tris = [];
  for (const { positions: p, indices } of list) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      const t = [p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]];
      const id = tris.push(t) - 1;
      const i0 = Math.floor((Math.min(t[0], t[3], t[6]) - minX) / cell), i1 = Math.floor((Math.max(t[0], t[3], t[6]) - minX) / cell);
      const j0 = Math.floor((Math.min(t[1], t[4], t[7]) - minY) / cell), j1 = Math.floor((Math.max(t[1], t[4], t[7]) - minY) / cell);
      for (let u = i0; u <= i1; u++) for (let v = j0; v <= j1; v++) {
        const key = u * 100003 + v;
        const box = boxes.get(key);
        if (box) box.push(id); else boxes.set(key, [id]);
      }
    }
  }
  return (x, y, z) => {
    const box = boxes.get(Math.floor((x - minX) / cell) * 100003 + Math.floor((y - minY) / cell));
    if (!box) return false;
    let crossings = 0;
    for (const id of box) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris[id];
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-18) continue;
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d;
      const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d;
      const w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      if (u * az + v * bz + w * cz > z) crossings++;
    }
    return crossings % 2 === 1;
  };
}

/** Share of a surface's vertices (sampled) that lie inside a closed surface. */
export function shareInside(geo, inside, samples = 400) {
  const pts = sample(geo.positions, samples);
  return pts.filter(([x, y, z]) => inside(x, y, z)).length / pts.length;
}

/**
 * How much of a surface lies outside a hollow bone that should hold it (a
 * brain in a skull). Each sampled point is checked along the line from the
 * surface's own centre: it is outside if it lies beyond the last place that
 * line crosses the bone. A line that never meets the bone runs through an
 * opening and counts as held. `reach` is the farthest any point gets past.
 */
export function shareBeyond(held, bone, samples = 1500) {
  const pts = sample(held.positions, samples);
  const c = mean(pts);
  const p = bone.positions, idx = bone.indices;
  let outside = 0, reach = 0;
  for (const q of pts) {
    const v = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
    const far = Math.hypot(v[0], v[1], v[2]);
    if (far < 1e-9) continue;
    const d = [v[0] / far, v[1] / far, v[2] / far];
    let last = -1;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, e = idx[i + 2] * 3;
      const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
      const e2x = p[e] - p[a], e2y = p[e + 1] - p[a + 1], e2z = p[e + 2] - p[a + 2];
      const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
      const det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-18) continue;
      const sx = c[0] - p[a], sy = c[1] - p[a + 1], sz = c[2] - p[a + 2];
      const u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
      const w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (w < 0 || u + w > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (t > last) last = t;
    }
    if (last > 0 && far > last + 1e-9) { outside++; reach = Math.max(reach, far - last); }
  }
  return { share: outside / pts.length, reach };
}

/**
 * Extra points spread over a surface's triangles, so that "distance to the
 * nearest vertex" stays close to "distance to the surface" on coarse meshes.
 */
export function denseSurface({ positions: p, indices }, spacing = 0.0015) {
  const out = Array.from(p);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const longest = Math.max(
      Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]),
      Math.hypot(p[c] - p[b], p[c + 1] - p[b + 1], p[c + 2] - p[b + 2]),
      Math.hypot(p[a] - p[c], p[a + 1] - p[c + 1], p[a + 2] - p[c + 2]),
    );
    const n = Math.min(40, Math.ceil(longest / spacing));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      if ((u === 0 && v === 0) || (u === n && v === 0) || (u === 0 && v === n)) continue;
      const s = u / n, t = v / n, r = 1 - s - t;
      out.push(r * p[a] + s * p[b] + t * p[c], r * p[a + 1] + s * p[b + 1] + t * p[c + 1], r * p[a + 2] + s * p[b + 2] + t * p[c + 2]);
    }
  }
  return { positions: Float32Array.from(out), indices };
}

/** Largest of the two one-way gaps between surfaces, each measured to the other's surface, not just its vertices. */
export function gapBetween(a, b) {
  const ab = surfaceDistance(a, denseSurface(b)), ba = surfaceDistance(b, denseSurface(a));
  return { mean: Math.max(ab.mean, ba.mean), p90: Math.max(ab.p90, ba.p90) };
}

// A scan with z up can face four ways around the vertical once it is stood
// on the body's axes (x to the body's left, y up, z forwards).
const UPRIGHT = [0, 1, 2, 3].map((k) => {
  const c = [1, 0, -1, 0][k], s = [0, 1, 0, -1][k];
  return [[-c, s, 0], [0, 0, 1], [s, c, 0]];
});

/**
 * Fits a scan-frame surface (z up, `scale` to metres) on a body-frame one,
 * trying each way the scan could face and keeping the tightest result.
 */
export function fitUpright(src, dst, scale = 0.001, options) {
  const target = denseSurface(dst);
  const grid = pointGrid(target.positions);
  const from = surfaceCentroid(src), to = surfaceCentroid(dst);
  let best = null;
  for (const R of UPRIGHT) {
    let fit;
    try { fit = fitSurface(src, grid, startFit(R, scale, from, to), options); } catch { continue; }
    const gap = surfaceDistance(applyToGeometry(fit, src), grid);
    if (!best || gap.mean < best.gap.mean) best = { fit, gap };
  }
  if (!best) throw new Error('fitUpright: the surfaces could not be matched in any direction');
  return best.fit;
}

/** Fits `src` on `dst` starting from another fit's turn and size, then reports the gap left. */
export function fitFrom(like, src, dst, options) {
  const fit = fitSurface(src, denseSurface(dst), startFit(like.R, like.s, surfaceCentroid(src), surfaceCentroid(dst)), options);
  return { fit, gap: gapBetween(applyToGeometry(fit, src), dst) };
}
