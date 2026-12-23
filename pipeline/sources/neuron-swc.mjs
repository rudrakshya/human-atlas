// A neuron traced as a tree of points (an SWC file) turned into tubes.
// Each line of the file is: id, type, x, y, z, radius, parent id (-1 for the root).
// Pure functions, no file access.

export function parseSwc(text) {
  const nodes = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line[0] === '#') continue;
    const f = line.trim().split(/\s+/);
    if (f.length < 7) continue;
    nodes.set(f[0], { id: f[0], type: +f[1], p: [+f[2], +f[3], +f[4]], r: +f[5], parent: f[6], kids: [] });
  }
  let root = null;
  for (const n of nodes.values()) {
    const up = nodes.get(n.parent);
    if (up) up.kids.push(n); else if (!root) root = n;
  }
  if (!root) throw new Error('SWC: no root point');
  return { nodes, root };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** A tube through `points` ([{p, r}]), closed at its far end, as triangles. */
export function tube(points, sides = 6, out = { positions: [], indices: [] }) {
  if (points.length < 2) return out;
  const base = out.positions.length / 3;
  let normal = null;
  points.forEach((pt, i) => {
    const before = points[Math.max(0, i - 1)].p, after = points[Math.min(points.length - 1, i + 1)].p;
    const t = unit(sub(after, before));
    // Carry the cross-section frame along the path so the tube does not twist.
    if (!normal) normal = unit(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    else normal = unit(sub(normal, t.map((x) => x * (normal[0] * t[0] + normal[1] * t[1] + normal[2] * t[2]))));
    const side = cross(t, normal);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, c = Math.cos(a) * pt.r, s = Math.sin(a) * pt.r;
      out.positions.push(pt.p[0] + c * normal[0] + s * side[0], pt.p[1] + c * normal[1] + s * side[1], pt.p[2] + c * normal[2] + s * side[2]);
    }
  });
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = base + i * sides + k, b = base + i * sides + ((k + 1) % sides);
      out.indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  const tip = out.positions.length / 3;
  out.positions.push(...points.at(-1).p);
  const last = base + (points.length - 1) * sides;
  for (let k = 0; k < sides; k++) out.indices.push(last + k, tip, last + ((k + 1) % sides));
  return out;
}

/** A sphere as triangles, appended to `out`. */
export function ball(centre, radius, out = { positions: [], indices: [] }, rows = 16, cols = 24) {
  const base = out.positions.length / 3;
  for (let i = 0; i <= rows; i++) {
    const phi = (i / rows) * Math.PI;
    for (let j = 0; j < cols; j++) {
      const th = (j / cols) * Math.PI * 2;
      out.positions.push(centre[0] + radius * Math.sin(phi) * Math.cos(th), centre[1] + radius * Math.cos(phi), centre[2] + radius * Math.sin(phi) * Math.sin(th));
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a = base + i * cols + j, b = base + i * cols + ((j + 1) % cols);
    out.indices.push(a, b, a + cols, b, b + cols, a + cols);
  }
  return out;
}

/**
 * Splits a traced neuron into the cell body and, for each main dendrite
 * leaving it, a thick trunk and its fine branches. A stretch counts as trunk
 * up to `trunkOrder` forks away from the cell body.
 * Returns [{ key, tree, role: 'body' | 'trunk' | 'fine', geo }] in the file's units.
 */
export function neuronParts({ root }, { trunkOrder = 3 } = {}) {
  const parts = [{ key: 'body', tree: 0, role: 'body', geo: ball(root.p, root.r) }];
  root.kids.forEach((first, t) => {
    const trunk = { positions: [], indices: [] }, fine = { positions: [], indices: [] };
    // Each stretch between forks becomes one tube, starting at the fork it grows from.
    const stack = [{ from: root, node: first, order: 1 }];
    while (stack.length) {
      const { from, node, order } = stack.pop();
      const path = [{ p: from.p, r: Math.min(from.r, node.r) }];
      let cur = node;
      for (;;) {
        path.push({ p: cur.p, r: cur.r });
        if (cur.kids.length !== 1) break;
        cur = cur.kids[0];
      }
      const thick = path.reduce((m, q) => Math.max(m, q.r), 0);
      tube(path, thick > 1 ? 8 : 5, order <= trunkOrder ? trunk : fine);
      for (const kid of cur.kids) stack.push({ from: cur, node: kid, order: order + 1 });
    }
    const done = (g) => ({ positions: new Float32Array(g.positions), indices: new Uint32Array(g.indices) });
    if (trunk.indices.length) parts.push({ key: `tree${t + 1}_trunk`, tree: t + 1, role: 'trunk', geo: done(trunk) });
    if (fine.indices.length) parts.push({ key: `tree${t + 1}_fine`, tree: t + 1, role: 'fine', geo: done(fine) });
  });
  parts[0].geo = { positions: new Float32Array(parts[0].geo.positions), indices: new Uint32Array(parts[0].geo.indices) };
  return parts;
}
