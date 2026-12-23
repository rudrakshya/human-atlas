// How organs move during a journey: a jaw that swings, a flap that folds, a
// squeeze that travels along a tube, a chamber that swells and shrinks.
//
// The shapes are the model's own. How far and how fast they move is drawn
// here as an illustration of what the sources describe; none of it is
// recorded from a living body, and each step of a journey says so.
import * as THREE from 'three';
import type { Atlas } from './atlas';

/** When a movement happens: against the clock, or against how far the food has got. */
export interface Timing {
  on: 'time' | 'travel';
  /** Pairs of [when, how much]: seconds or share of the way, against 0 (at rest) to 1 (fully moved). */
  keys: [number, number][];
  /** With `on: 'time'`: the keys repeat every so many seconds. */
  every?: number;
  /** How many times they repeat. Without it they repeat for as long as the step is on show. */
  count?: number;
  /** Seconds before the first one. */
  start?: number;
}

/** Parts that turn about a line through a point, like a door on its hinges. */
export interface HingeSpec extends Timing {
  kind: 'hinge';
  parts: string[];
  pivot: number[];
  axis: number[];
  /** Degrees turned when fully moved. */
  angle: number;
}

/** Parts that grow, shrink or shift about a point. */
export interface SwellSpec extends Timing {
  kind: 'swell';
  parts: string[];
  centre: number[];
  /** The size along each axis when fully moved, where 1 is the size at rest. */
  scale: number[];
  /** How far it is carried when fully moved, in metres. */
  shift?: number[];
}

/** A tube that narrows in a ring, the ring moving along it. */
export interface SqueezeSpec {
  kind: 'squeeze';
  parts: string[];
  route: string;
  /** The stretch of the route the tube lies on, as point numbers. */
  from: number;
  to: number;
  /** How far the wall moves toward the middle at the narrowest, from 0 to 1. */
  depth: number;
  /** How long the narrowed stretch is, in metres. */
  width: number;
  /** The ring keeps this far behind the food, in metres. */
  follow?: { behind: number };
  /** Once the food has arrived: rings that tighten and let go in turn around it, so many metres apart, each turn taking `every` seconds. */
  mix?: { spacing: number; reach: number; every: number };
  /** Or rings set off down the tube one after another, each taking `every` seconds. */
  waves?: { every: number; together?: number };
}

export type MotionSpec = HingeSpec | SwellSpec | SqueezeSpec;

/** Where the food is on its way through the step. */
export interface Lead {
  route: string;
  /** Metres along the route. */
  distance: number;
  /** Share of this step's way already covered. */
  progress: number;
}

/** A route as a movement needs it: its points and how far along each is. */
export interface Line {
  points: THREE.Vector3[];
  along: number[];
}

const smooth = (k: number) => k * k * (3 - 2 * k);

/** How much of a movement has happened, and whether more is still to come. */
function valueOf(t: Timing, seconds: number, progress: number): { value: number; busy: boolean } {
  const keys = t.keys;
  let x = t.on === 'travel' ? progress : seconds - (t.start ?? 0);
  let busy = x < keys[keys.length - 1][0];
  if (t.on === 'time' && t.every) {
    if (x < 0) return { value: keys[0][1], busy: true };
    const turn = Math.floor(x / t.every);
    if (t.count !== undefined && turn >= t.count) return { value: keys[keys.length - 1][1], busy: false };
    x -= turn * t.every;
    busy = true;
  }
  if (x <= keys[0][0]) return { value: keys[0][1], busy };
  for (let i = 1; i < keys.length; i++) {
    if (x > keys[i][0]) continue;
    const [x0, v0] = keys[i - 1], [x1, v1] = keys[i];
    return { value: v0 + (v1 - v0) * smooth((x - x0) / (x1 - x0 || 1)), busy };
  }
  return { value: keys[keys.length - 1][1], busy };
}

/** A mesh turned, grown or shifted as a whole, and what it was before. */
interface Posed {
  mesh: THREE.Mesh;
  base: THREE.Matrix4;
  auto: boolean;
}

/** A mesh whose surface is bent point by point. Its own geometry is put back when the movement ends. */
interface Soft {
  mesh: THREE.Mesh;
  original: THREE.BufferGeometry;
  bent: THREE.BufferGeometry;
  rest: Float32Array;
  base: THREE.Matrix4;
  auto: boolean;
  /** For each stretch of route it has been squeezed along: where each point of the surface sits on it. */
  fields: Map<string, { axis: Float32Array; along: Float32Array; min: number; max: number }>;
  moved: boolean;
}

interface Ring {
  at: number;
  depth: number;
  width: number;
}

export class Motions {
  private specs: MotionSpec[] = [];
  private posed = new Map<THREE.Mesh, Posed>();
  private soft = new Map<THREE.Mesh, Soft>();
  /** Bent copies are kept, so a step shown again does not work them out again. */
  private made = new WeakMap<THREE.Mesh, Soft>();
  private arrived = new Map<SqueezeSpec, number>();

  constructor(
    private atlas: Atlas,
    private lines: Map<string, Line>,
  ) {}

  /** Makes ready the movements of a step. Nothing moves until `update`. */
  start(specs: MotionSpec[]) {
    this.stop();
    this.specs = specs;
    this.arrived.clear();
    for (const spec of specs) {
      for (const id of spec.parts) {
        const mesh = this.atlas.meshFor(id);
        if (!mesh) continue;
        if (spec.kind === 'squeeze') this.soften(mesh, spec);
        else if (!this.posed.has(mesh)) this.posed.set(mesh, { mesh, base: mesh.matrix.clone(), auto: mesh.matrixAutoUpdate });
      }
    }
  }

  /** Puts every part back as it was. */
  stop() {
    for (const { mesh, base, auto } of this.posed.values()) {
      mesh.matrix.copy(base);
      mesh.matrixAutoUpdate = auto;
      mesh.matrixWorldNeedsUpdate = true;
    }
    for (const s of this.soft.values()) {
      s.mesh.geometry = s.original;
      s.mesh.matrix.copy(s.base);
      s.mesh.matrixAutoUpdate = s.auto;
      s.mesh.matrixWorldNeedsUpdate = true;
    }
    this.posed.clear();
    this.soft.clear();
    this.specs = [];
  }

  /** Moves everything to where it should be at a moment of the step. Returns true while more movement is to come. */
  update(seconds: number, lead: Lead | null): boolean {
    let busy = false;
    const turned = new Map<THREE.Mesh, THREE.Matrix4>();
    const rings = new Map<Soft, { field: string; rings: Ring[] }>();

    for (const spec of this.specs) {
      if (spec.kind === 'squeeze') {
        const made = this.ringsOf(spec, seconds, lead);
        busy ||= made.busy;
        const field = `${spec.route}:${spec.from}:${spec.to}`;
        for (const id of spec.parts) {
          const mesh = this.atlas.meshFor(id);
          const soft = mesh && this.soft.get(mesh);
          if (!soft) continue;
          const entry = rings.get(soft) ?? { field, rings: [] };
          entry.rings.push(...made.rings);
          rings.set(soft, entry);
        }
        continue;
      }
      const { value, busy: more } = valueOf(spec, seconds, lead?.progress ?? 0);
      busy ||= more;
      const change = spec.kind === 'hinge' ? hinge(spec, value) : swell(spec, value);
      for (const id of spec.parts) {
        const mesh = this.atlas.meshFor(id);
        if (!mesh || !this.posed.has(mesh)) continue;
        // Two movements of one part add up: a jaw may swing while it is carried.
        turned.set(mesh, turned.has(mesh) ? change.clone().multiply(turned.get(mesh)!) : change);
      }
    }

    for (const [mesh, change] of turned) {
      const { base } = this.posed.get(mesh)!;
      mesh.matrixAutoUpdate = false;
      // The change is given in the scene's own space; the mesh sits in its parent's.
      const parent = mesh.parent!.matrixWorld;
      mesh.matrix.copy(parent).invert().multiply(change).multiply(parent).multiply(base);
      mesh.matrixWorldNeedsUpdate = true;
    }
    for (const soft of this.soft.values()) this.bend(soft, rings.get(soft) ?? null);
    return busy;
  }

  // ---------- squeezing ----------

  /** Where the narrowed rings are along a tube at a moment. */
  private ringsOf(spec: SqueezeSpec, seconds: number, lead: Lead | null): { rings: Ring[]; busy: boolean } {
    const line = this.lines.get(spec.route);
    if (!line) return { rings: [], busy: false };
    const start = line.along[spec.from], end = line.along[spec.to];
    if (spec.waves) {
      const together = spec.waves.together ?? 1;
      const rings: Ring[] = [];
      for (let j = 0; j < together; j++) {
        const phase = (seconds / spec.waves.every + j / together) % 1;
        // Each wave grows as it goes and dies away at the outlet.
        rings.push({ at: start + (end - start) * phase, depth: spec.depth * Math.sin(Math.PI * phase) ** 0.6 * (0.45 + 0.55 * phase), width: spec.width });
      }
      return { rings, busy: true };
    }
    if (!lead || lead.route !== spec.route) return { rings: [], busy: false };
    // Once the food has arrived, the tube relaxes.
    let ease = Math.min(1, lead.progress / 0.08);
    if (lead.progress >= 1) {
      if (!this.arrived.has(spec)) this.arrived.set(spec, seconds);
      ease = Math.max(0, 1 - (seconds - this.arrived.get(spec)!) / 0.9);
    } else this.arrived.delete(spec);
    if (ease <= 0 && spec.mix) return { rings: this.mixing(spec, spec.mix, seconds - this.arrived.get(spec)! - 0.9, lead.distance), busy: true };
    if (ease <= 0) return { rings: [], busy: false };
    const behind = spec.follow?.behind ?? 0.015;
    return {
      rings: [
        { at: lead.distance - behind, depth: spec.depth * smooth(ease), width: spec.width },
        // The tube is stretched a little where the food is.
        { at: lead.distance + behind * 0.3, depth: -0.1 * smooth(ease), width: spec.width * 0.8 },
      ],
      busy: true,
    };
  }

  /** Rings a few centimetres apart that tighten and let go in turn: every other one, then the ones between. */
  private mixing(spec: SqueezeSpec, mix: NonNullable<SqueezeSpec['mix']>, seconds: number, centre: number): Ring[] {
    const rings: Ring[] = [];
    const grow = Math.min(1, seconds / 0.8);
    const first = Math.ceil((centre - mix.reach) / mix.spacing), last = Math.floor((centre + mix.reach) / mix.spacing);
    for (let j = first; j <= last; j++) {
      const at = j * mix.spacing;
      const beat = Math.sin((2 * Math.PI * seconds) / mix.every + (j % 2 ? Math.PI : 0));
      const fade = Math.cos(((at - centre) / mix.reach) * (Math.PI / 2)) ** 2;
      if (beat > 0) rings.push({ at, depth: spec.depth * 0.8 * beat * fade * grow, width: spec.width * 0.7 });
    }
    return rings;
  }

  /** Swaps a part's geometry for a copy whose points can be moved, and works out where each point sits on the route. */
  private soften(mesh: THREE.Mesh, spec: SqueezeSpec) {
    const line = this.lines.get(spec.route);
    if (!line) return;
    let soft = this.made.get(mesh);
    if (!soft) {
      // The model's points are stored as small whole numbers with a scale on the mesh. The copy holds them as they stand in the scene.
      mesh.updateWorldMatrix(true, false);
      const from = mesh.geometry.getAttribute('position');
      const rest = new Float32Array(from.count * 3);
      const p = new THREE.Vector3();
      for (let i = 0; i < from.count; i++) p.fromBufferAttribute(from, i).applyMatrix4(mesh.matrixWorld).toArray(rest, i * 3);
      const bent = new THREE.BufferGeometry();
      bent.setIndex(mesh.geometry.index);
      bent.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(rest), 3));
      bent.computeVertexNormals();
      bent.computeBoundingBox();
      bent.computeBoundingSphere();
      soft = { mesh, original: mesh.geometry, bent, rest, base: mesh.matrix.clone(), auto: mesh.matrixAutoUpdate, fields: new Map(), moved: false };
      this.made.set(mesh, soft);
    }
    const key = `${spec.route}:${spec.from}:${spec.to}`;
    if (!soft.fields.has(key)) soft.fields.set(key, fieldOf(soft.rest, soft.bent.index, line, spec.from, spec.to));
    if (!this.soft.has(mesh)) {
      soft.base.copy(mesh.matrix);
      soft.auto = mesh.matrixAutoUpdate;
      mesh.geometry = soft.bent;
      // The copy is already in the scene's space, so the mesh only undoes its parent's placing.
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(mesh.parent!.matrixWorld).invert();
      mesh.matrixWorldNeedsUpdate = true;
      this.soft.set(mesh, soft);
    }
  }

  private bend(soft: Soft, wanted: { field: string; rings: Ring[] } | null) {
    const field = wanted && soft.fields.get(wanted.field);
    const rings = field ? wanted!.rings.filter((r) => r.depth !== 0 && r.at + r.width > field.min && r.at - r.width < field.max) : [];
    if (!rings.length && !soft.moved) return;
    const out = soft.bent.getAttribute('position') as THREE.BufferAttribute;
    const to = out.array as Float32Array;
    const { rest } = soft;
    if (!rings.length || !field) {
      to.set(rest);
      soft.moved = false;
    } else {
      const { axis, along } = field;
      for (let i = 0, n = along.length; i < n; i++) {
        let k = 0;
        for (const r of rings) {
          const u = Math.abs(along[i] - r.at) / r.width;
          if (u < 1) k += r.depth * (0.5 + 0.5 * Math.cos(Math.PI * u));
        }
        const j = i * 3;
        if (k === 0) { to[j] = rest[j]; to[j + 1] = rest[j + 1]; to[j + 2] = rest[j + 2]; continue; }
        if (k > 0.7) k = 0.7;
        to[j] = rest[j] + (axis[j] - rest[j]) * k;
        to[j + 1] = rest[j + 1] + (axis[j + 1] - rest[j + 1]) * k;
        to[j + 2] = rest[j + 2] + (axis[j + 2] - rest[j + 2]) * k;
      }
      soft.moved = true;
    }
    out.needsUpdate = true;
    // The light on a dent is what shows it, so the surface directions follow the bend.
    soft.bent.computeVertexNormals();
  }
}

function hinge(spec: HingeSpec, value: number) {
  const p = new THREE.Vector3().fromArray(spec.pivot);
  const turn = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3().fromArray(spec.axis).normalize(), THREE.MathUtils.degToRad(spec.angle * value));
  return new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(turn).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
}

function swell(spec: SwellSpec, value: number) {
  const c = new THREE.Vector3().fromArray(spec.centre);
  const s = spec.scale.map((v) => 1 + (v - 1) * value);
  const shift = (spec.shift ?? [0, 0, 0]).map((v) => v * value);
  return new THREE.Matrix4().makeTranslation(c.x + shift[0], c.y + shift[1], c.z + shift[2])
    .multiply(new THREE.Matrix4().makeScale(s[0], s[1], s[2]))
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
}

/**
 * Makes the match between surface and line run smoothly over the surface.
 *
 * Where two loops of gut touch, a patch of one loop's wall can lie nearer the
 * middle of the other. Such a patch shows as a sudden jump in the match
 * between neighbouring points. Each patch is matched again, working inward
 * from the wall around it, so that a squeeze never pulls one loop toward the
 * middle of its neighbour.
 */
function settle(nearest: Int32Array, index: THREE.BufferAttribute | null, n: number, search: (i: number, a: number, b: number) => number) {
  if (!index) return;
  /** Neighbouring points further apart along the line than this many of its points do not belong together. */
  const JUMP = 14, REACH = 7;
  const whole = new Int32Array(n).map((_, i) => i), smooth = new Int32Array(n).map((_, i) => i);
  const root = (of: Int32Array, i: number) => {
    while (of[i] !== i) { of[i] = of[of[i]]; i = of[i]; }
    return i;
  };
  const degree = new Int32Array(n + 1);
  const tri = index.array;
  for (let t = 0; t < index.count; t += 3) {
    for (let e = 0; e < 3; e++) {
      const u = tri[t + e], v = tri[t + ((e + 1) % 3)];
      degree[u + 1]++;
      degree[v + 1]++;
      whole[root(whole, u)] = root(whole, v);
      if (Math.abs(nearest[u] - nearest[v]) <= JUMP) smooth[root(smooth, u)] = root(smooth, v);
    }
  }
  for (let i = 0; i < n; i++) degree[i + 1] += degree[i];
  const next = new Int32Array(degree[n]), fill = degree.slice(0, n);
  for (let t = 0; t < index.count; t += 3) {
    for (let e = 0; e < 3; e++) {
      const u = tri[t + e], v = tri[t + ((e + 1) % 3)];
      next[fill[u]++] = v;
      next[fill[v]++] = u;
    }
  }
  // In each separate piece of the part, the largest smoothly matched area is taken as right.
  const size = new Map<number, number>();
  for (let i = 0; i < n; i++) size.set(root(smooth, i), (size.get(root(smooth, i)) ?? 0) + 1);
  const best = new Map<number, number>();
  for (const [area, count] of size) {
    const piece = root(whole, area);
    if (!best.has(piece) || count > size.get(best.get(piece)!)!) best.set(piece, area);
  }
  const sure = new Uint8Array(n);
  const queue: number[] = [];
  for (let i = 0; i < n; i++) {
    if (best.get(root(whole, i)) !== root(smooth, i)) continue;
    sure[i] = 1;
    queue.push(i);
  }
  for (let q = 0; q < queue.length; q++) {
    const u = queue[q];
    for (let k = degree[u]; k < degree[u + 1]; k++) {
      const v = next[k];
      if (sure[v]) continue;
      sure[v] = 1;
      if (Math.abs(nearest[v] - nearest[u]) > JUMP) nearest[v] = search(v, nearest[u] - REACH, nearest[u] + REACH);
      queue.push(v);
    }
  }
}

/**
 * For every point of a surface: the point of the route's line it lies round,
 * and how far along the route that is.
 *
 */
function fieldOf(rest: Float32Array, index: THREE.BufferAttribute | null, line: Line, from: number, to: number) {
  const n = rest.length / 3;
  const { points, along: dist } = line;
  const nearest = new Int32Array(n);
  const search = (i: number, a: number, b: number) => {
    const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2];
    if (a < from) a = from;
    if (b > to) b = to;
    let best = a, bestD = Infinity;
    for (let k = a; k <= b; k++) {
      const p = points[k];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    }
    return best;
  };
  for (let i = 0; i < n; i++) nearest[i] = search(i, from, to);

  settle(nearest, index, n, search);

  // The exact spot on the line, between two of its points.
  const axis = new Float32Array(n * 3), along = new Float32Array(n);
  const p = new THREE.Vector3(), on = new THREE.Vector3(), best = new THREE.Vector3(), seg = new THREE.Line3();
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < n; i++) {
    p.fromArray(rest, i * 3);
    const k = nearest[i];
    let bestD = Infinity, bestAlong = dist[k];
    for (const a of [k - 1, k]) {
      if (a < from || a + 1 > to) continue;
      seg.set(points[a], points[a + 1]);
      const t = seg.closestPointToPointParameter(p, true);
      seg.at(t, on);
      const d = on.distanceToSquared(p);
      if (d < bestD) { bestD = d; best.copy(on); bestAlong = dist[a] + (dist[a + 1] - dist[a]) * t; }
    }
    if (bestD === Infinity) best.copy(points[k]);
    best.toArray(axis, i * 3);
    along[i] = bestAlong;
    if (bestAlong < min) min = bestAlong;
    if (bestAlong > max) max = bestAlong;
  }
  return { axis, along, min, max };
}
