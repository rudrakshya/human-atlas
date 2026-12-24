// Turns the scanned arm and foot bones of the female body at their joints, so
// that they follow the HuBMAP skin, which stands in another pose: the scan has
// the elbows bent and the hands over the hips, the skin has the arms out and
// the palms forward.
//
// Every bone is only turned and moved, never bent or stretched. The skin is
// all there is to go by: HuBMAP has no arm or foot bones to compare with. So
// fingertips are aimed at the fingertips of the skin, the bones between must
// lie under it, and afterwards every joint is measured to see that it held.
import {
  applyToGeometry, applyToPoint, ballThrough, jointBetween, longAxis, poseInside, shareInside, surfaceTips,
} from './align.mjs';
import { mergeGeometries } from './lib/mesh.mjs';

const mean = (list) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const points = ({ positions: p }) => Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
const some = (geo, count) => {
  const all = points(geo);
  const every = Math.max(1, Math.floor(all.length / count));
  return all.filter((_, i) => i % every === 0);
};
/** The middle of the part of a bone that lies farthest from a point. */
const farEnd = (geo, from, share = 0.02) => {
  const all = points(geo).sort((a, b) => apart(b, from) - apart(a, from));
  return mean(all.slice(0, Math.max(3, Math.round(all.length * share))));
};

const PALM = ['CAPITATE', 'HAMATE', 'LUNATE', 'PISIFORM', 'SCAPHOID', 'TRAPEZIUM', 'TRAPEZOID', 'TRIQUETRUM', 'METACARPAL_2', 'METACARPAL_3', 'METACARPAL_4', 'METACARPAL_5'];
const CUT_OFF = 0.015; // a gap this wide in the scan itself means bone is missing there

/**
 * Cuts a finger, which the set gives as one mesh, at its joints. Going along
 * it from `base`, a joint is the thickest place between two thin shafts.
 * Returns the separate bones and the middle of each joint.
 */
export function cutFinger(geo, base, joints) {
  const { positions: p, indices } = geo;
  const n = p.length / 3;
  const next = Array.from({ length: n }, () => []);
  for (let i = 0; i < indices.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = indices[i + k], b = indices[i + ((k + 1) % 3)];
    next[a].push(b); next[b].push(a);
  }
  const at = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  const along = new Float64Array(n).fill(Infinity);
  const queue = [];
  const nearest = Math.min(...points(geo).map((q) => apart(q, base)));
  for (let i = 0; i < n; i++) if (apart(at(i), base) < nearest + 0.005) { along[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) {
    const v = queue[q];
    for (const u of next[v]) {
      const d = along[v] + apart(at(v), at(u));
      if (d < along[u] - 1e-9) { along[u] = d; queue.push(u); }
    }
  }
  const step = 0.0015;
  const length = along.reduce((m, d) => (Number.isFinite(d) ? Math.max(m, d) : m), 0);
  const slices = [];
  for (let s = 0; s <= length; s += step) {
    const ring = [];
    for (let i = 0; i < n; i++) if (Math.abs(along[i] - s) < step) ring.push(at(i));
    const c = ring.length ? mean(ring) : null;
    slices.push({ s, c, wide: c ? ring.reduce((sum, q) => sum + apart(q, c), 0) / ring.length : 0 });
  }
  const within = (from, to, better) => {
    let best = null;
    for (const x of slices) if (x.c && x.s >= from && x.s <= to && (!best || better(x.wide, best.wide))) best = x;
    return best;
  };
  const thin = (a, b) => within(a * length, b * length, (x, y) => x < y);
  const thick = (a, b) => within(a.s, b.s, (x, y) => x > y);
  const waists = joints === 1 ? [thin(0.22, 0.45), thin(0.68, 0.85)] : [thin(0.22, 0.42), thin(0.6, 0.74), thin(0.85, 0.94)];
  const cuts = waists.slice(1).map((w, i) => thick(waists[i], w));
  const parts = [...cuts, null].map(() => []);
  for (let i = 0; i < indices.length; i += 3) {
    const d = (along[indices[i]] + along[indices[i + 1]] + along[indices[i + 2]]) / 3;
    parts[cuts.filter((c) => d > c.s).length].push(indices[i], indices[i + 1], indices[i + 2]);
  }
  return {
    bones: parts.map((idx) => {
      const seen = new Map(), out = [];
      const indexed = idx.map((v) => { if (!seen.has(v)) { seen.set(v, seen.size); out.push(...at(v)); } return seen.get(v); });
      return { positions: Float32Array.from(out), indices: Uint32Array.from(indexed) };
    }),
    joints: cuts.map((c) => c.c),
  };
}

/** Fingertips of a skin on one side (+1 left, -1 right), thumb first; null if there are not five. */
export function fingertips(skin, sign, height) {
  const tips = surfaceTips(skin, [0, height * 0.75, 0.1]).map((t) => t.at).filter((t) => t[0] * sign > 0.15 * height && t[1] > 0.3 * height);
  if (tips.length !== 5) return null;
  // With the palm forward the thumb is on the outside and highest; the rest follow inwards.
  const [thumb, ...rest] = tips.sort((a, b) => b[1] - a[1]);
  return [thumb, ...rest.sort((a, b) => b[0] * sign - a[0] * sign)];
}

/** Runs a chain and moves its bones; `chain` pieces carry `bones`: [file, geometry]. */
function settle(chain, depth, options) {
  const pose = poseInside(chain.map((c) => ({ ...c, points: some(mergeGeometries(c.bones.map((b) => b[1])), 70) })), depth, options);
  const parts = new Map();
  for (const c of chain) for (const [file, geo] of c.bones) {
    if (!parts.has(file)) parts.set(file, []);
    parts.get(file).push(applyToGeometry(pose.get(c.id), geo));
  }
  const geos = new Map([...parts].map(([file, list]) => [file, mergeGeometries(list)]));
  const ends = chain.flatMap((c) => (c.aims ?? []).map((a) => apart(applyToPoint(pose.get(c.id), a.point), a.target)));
  return { geos, ends, turned: new Map(chain.map((c) => [c.id, pose.get(c.id).turned])) };
}

/** How much wider each joint is after posing than it was in the scan. */
function opened(pairs, before, after) {
  return pairs.map(([a, b]) => {
    const was = jointBetween(before(a), before(b)).gap;
    return { a, b, was, now: jointBetween(after(a), after(b)).gap, cut: was > CUT_OFF };
  });
}

function measure(geos, inside) {
  let under = 0, all = 0;
  for (const g of geos.values()) { const n = g.positions.length; under += n * shareInside(g, inside, 400); all += n; }
  return under / all;
}

/** Poses one arm and hand. `bone(name)` gives a bone's geometry, side left off; `sternum` stays where it is; `clear` keeps the shoulder blade off the ribs. */
export function poseArm({ bone, sternum, sign, tips, depth, inside, clear }) {
  const joint = (a, b) => jointBetween(bone(a), bone(b));
  // The head of the humerus is a ball; it turns about its own centre.
  const socket = joint('HUMERUS', 'SCAPULA').middle;
  const upper = points(bone('HUMERUS'));
  let ball = ballThrough(upper.filter((q) => apart(q, socket) < 0.018));
  for (let r = 0; r < 6; r++) {
    ball = ballThrough(upper.filter((q) => Math.abs(apart(q, ball.centre) - ball.radius) < 0.0025 && apart(q, socket) < 0.028));
  }
  const wrist = mean([joint('SCAPHOID', 'RADIUS').middle, joint('LUNATE', 'RADIUS').middle]);
  const ulnaTop = farEnd(bone('ULNA'), wrist), radiusTop = farEnd(bone('RADIUS'), wrist);
  const ulnaLow = farEnd(bone('ULNA'), ulnaTop);
  const elbowU = joint('ULNA', 'HUMERUS'), elbowR = joint('RADIUS', 'HUMERUS');
  const cut = Math.max(elbowU.gap, elbowR.gap) > CUT_OFF;
  // A whole elbow is a hinge across the wide lower end of the humerus. The ulna is tied to both ends
  // of that line with a little give. Where the scan cut the elbow off there is no hinge to find.
  const low = farEnd(bone('HUMERUS'), ball.centre, 0.01);
  const end = upper.filter((q) => apart(q, ball.centre) > apart(low, ball.centre) - 0.018);
  // Standing with the palms forward, that line runs across the body.
  const hinge = longAxis(end), middle = mean(end);
  const beside = (d) => middle.map((v, k) => v + d * hinge[k]);
  const elbow = cut
    ? { pivot: mean([low, mean([ulnaTop, radiusTop])]) }
    : { pivot: middle, ties: [{ point: beside(0.02), to: 'humerus' }, { point: beside(-0.02), to: 'humerus' }] };

  const chain = [
    { id: 'clavicle', bones: [['CLAVICLE', bone('CLAVICLE')]], pivot: jointBetween(bone('CLAVICLE'), sternum).middle, limit: 0.35, stiff: 0.15 },
    { id: 'scapula', parent: 'clavicle', bones: [['SCAPULA', bone('SCAPULA')]], pivot: joint('CLAVICLE', 'SCAPULA').middle, limit: 0.35, stiff: 0.15, clear },
    { id: 'humerus', parent: 'scapula', bones: [['HUMERUS', bone('HUMERUS')]], pivot: ball.centre, limit: 1.8, ...(cut ? {} : { across: hinge }) },
    { id: 'ulna', parent: 'humerus', bones: [['ULNA', bone('ULNA')]], ...elbow, limit: 1.9 },
    // The radius rolls around the ulna, which is how a palm turns over.
    { id: 'radius', parent: 'ulna', bones: [['RADIUS', bone('RADIUS')]], pivot: radiusTop, axis: ulnaLow.map((v, k) => v - radiusTop[k]), limit: 2.9 },
    { id: 'palm', parent: 'radius', bones: PALM.map((f) => [f, bone(f)]), pivot: wrist, limit: 0.7, stiff: 0.02 },
  ];
  for (let n = 1; n <= 5; n++) {
    const file = `PHALANGE_HAND_${n}`;
    const base = joint(file, `METACARPAL_${n}`).middle;
    const { bones, joints } = cutFinger(bone(file), base, n === 1 ? 1 : 2);
    let parent = 'palm';
    if (n === 1) {
      chain.push({ id: 'thumb', parent, bones: [['METACARPAL_1', bone('METACARPAL_1')]], pivot: joint('METACARPAL_1', 'TRAPEZIUM').middle, limit: 0.7, stiff: 0.01 });
      parent = 'thumb';
    }
    bones.forEach((geo, i) => {
      const id = `finger${n}.${i}`;
      const pivot = i ? joints[i - 1] : base;
      const last = i === bones.length - 1;
      chain.push({ id, parent, bones: [[file, geo]], pivot, limit: 1.2, stiff: i ? 0.012 : 0.006, ...(last ? { aims: [{ point: farEnd(geo, pivot), target: tips[n - 1], slack: 0.006 }] } : {}) });
      parent = id;
    });
  }
  const starts = [];
  for (const roll of [0, 1.5, -1.5]) for (const spin of [0, 0.9, -0.9]) for (const straighten of cut ? [0] : [0, 0.8, -0.8]) {
    starts.push({ radius: [roll], humerus: [0, spin, 0.3 * sign], ulna: hinge.map((v) => v * straighten) });
  }
  const { geos, ends, turned } = settle(chain, depth, { starts });

  const after = (name) => geos.get(name) ?? sternum;
  const before = (name) => (name === 'STERNUM' ? sternum : bone(name));
  const joints = opened([
    ['CLAVICLE', 'STERNUM'], ['SCAPULA', 'CLAVICLE'], ['HUMERUS', 'SCAPULA'], ['ULNA', 'HUMERUS'], ['RADIUS', 'HUMERUS'], ['RADIUS', 'ULNA'],
    ['SCAPHOID', 'RADIUS'], ['LUNATE', 'RADIUS'], ['METACARPAL_1', 'TRAPEZIUM'], ...[1, 2, 3, 4, 5].map((n) => [`PHALANGE_HAND_${n}`, `METACARPAL_${n}`]),
  ], before, after);
  return { geos, joints, turned, inside: measure(geos, inside), ends };
}

const REST_OF_FOOT = ['TALUS', 'CALCANEUS', 'NAVICULAR', 'CUBOID', 'MEDIAL_CUNEIFORM', 'INTERMEDIATE_CUNEIFORM', 'LATERAL_CUNEIFORM', ...[1, 2, 3, 4, 5].map((n) => `METATARSAL_${n}`)];

/** Poses one foot, which hangs from a shin that already stands in its place in the body. */
export function poseFoot({ bone, shin, depth, inside }) {
  const ankle = jointBetween(bone('TALUS'), shin);
  const chain = [
    { id: 'foot', bones: REST_OF_FOOT.map((f) => [f, bone(f)]), pivot: ankle.middle, limit: 1.2 },
    ...[1, 2, 3, 4, 5].map((n) => ({
      id: `toe${n}`, parent: 'foot', bones: [[`PHALANGE_FOOT_${n}`, bone(`PHALANGE_FOOT_${n}`)]], limit: 0.9, stiff: 0.01,
      axis: [1, 0, 0], // toes bend up and down only, or they end up across each other
      pivot: jointBetween(bone(`PHALANGE_FOOT_${n}`), bone(`METATARSAL_${n}`)).middle,
    })),
  ];
  const starts = [-0.6, 0].flatMap((lift) => [-0.4, 0, 0.4].map((swing) => ({ foot: [lift, 0, swing] })));
  // The foot may also settle a few millimetres back in the ankle, if that puts more of it under the skin.
  let best = null;
  for (const back of [0, 0.002, 0.004]) {
    const shift = { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], s: 1, t: [0, 0, -back] };
    const { geos, turned } = settle(chain, (x, y, z) => depth(x, y, z - back), { starts });
    for (const [file, geo] of geos) geos.set(file, applyToGeometry(shift, geo));
    const share = measure(geos, inside);
    if (!best || share > best.inside) best = { geos, turned, inside: share, back };
  }
  const { geos, turned } = best;
  const joints = opened(
    [['TALUS', 'SHIN'], ...[1, 2, 3, 4, 5].map((n) => [`PHALANGE_FOOT_${n}`, `METATARSAL_${n}`])],
    (name) => (name === 'SHIN' ? shin : bone(name)), (name) => geos.get(name) ?? shin,
  );
  return { geos, joints, turned, inside: best.inside, ends: [] };
}
