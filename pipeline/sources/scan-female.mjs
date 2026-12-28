// Parts traced from the Visible Human Female's own CT scan, where no open
// model of them exists: rib cartilages, the deep muscles of the back, the
// stomach and the chewing muscles. pipeline/trace-female.py makes the meshes,
// in the scan's millimetres. The scan is the one the BoneHub bones came from,
// so they reach the body by the same fit as the bones (bonehub-female.mjs).
//
// Software drew these outlines and nobody medical has checked them, so each
// part says so, and each must pass here before it is used:
//   - organs the body already has, traced the same way, must land on them;
//   - a part shown in the body must lie under the skin;
//   - a part must reach what it joins: ribs, bowel or skull.
// Two sets never go in the body. HuBMAP draws the large bowel where this
// woman's stomach is, and her chewing muscles come through HuBMAP's skin on
// the right. They are shown only in their own views.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseStl, weld, mergeGeometries, simplify } from '../lib/mesh.mjs';
import { applyToGeometry, gapBetween, denseSurface, pointGrid, insideTester, shareInside } from '../align.mjs';

export const REF = 'Traced by software (TotalSegmentator) from her CT scan (published by BoneHub), not checked by a medical professional';
const MAX_ERROR = 0.005; // metres
const INSIDE = 0.97; // share of a part that must lie under the skin
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const mm = (x) => (x * 1000).toFixed(1);

// Parts the body already has, traced along with the rest: how far these are off says how far the others can be trusted.
const KNOWN = [
  { file: 'total/liver', name: 'liver', is: (r) => r.system === 'digestive' && /_segment1?$|quadrate_lobe|caudate_lobe/.test(r.id) },
  { file: 'total/spleen', name: 'spleen', is: (r) => /_of_spleen$/.test(r.id) },
];

const BACK = [
  { file: 'total/autochthon', id: 'deep_back_muscles', name: 'deep back muscles' },
  { file: 'abdominal_muscles/quadratus_lumborum', id: 'quadratus_lumborum', name: 'quadratus lumborum' },
];
const CHEWING = [
  { file: 'head_muscles/masseter', id: 'masseter', name: 'masseter' },
  { file: 'head_muscles/temporalis', id: 'temporalis', name: 'temporalis' },
  { file: 'head_muscles/lateral_pterygoid', id: 'lateral_pterygoid', name: 'lateral pterygoid' },
  { file: 'head_muscles/medial_pterygoid', id: 'medial_pterygoid', name: 'medial pterygoid' },
];

/** The separate pieces of a mesh, largest first. */
export function pieces({ positions, indices }) {
  const parent = Int32Array.from({ length: positions.length / 3 }, (_, i) => i);
  const root = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let i = 0; i < indices.length; i += 3) {
    parent[root(indices[i + 1])] = root(indices[i]);
    parent[root(indices[i + 2])] = root(indices[i]);
  }
  const found = new Map();
  for (let i = 0; i < indices.length; i += 3) {
    const key = root(indices[i]);
    const piece = found.get(key) ?? { at: new Map(), positions: [], indices: [] };
    found.set(key, piece);
    for (let k = 0; k < 3; k++) {
      const v = indices[i + k];
      if (!piece.at.has(v)) {
        piece.at.set(v, piece.positions.length / 3);
        piece.positions.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
      }
      piece.indices.push(piece.at.get(v));
    }
  }
  return [...found.values()].sort((a, b) => b.indices.length - a.indices.length)
    .map((p) => ({ positions: new Float32Array(p.positions), indices: new Uint32Array(p.indices) }));
}

/** The shortest distance between two surfaces, or Infinity if it is over 2 cm. */
export function closest(a, b) {
  const grid = pointGrid(denseSurface(b).positions, 0.005);
  const { positions: p } = denseSurface(a);
  let least = Infinity;
  for (let i = 0; i < p.length; i += 3) least = Math.min(least, grid.nearest(p[i], p[i + 1], p[i + 2], 4).d);
  return least <= 0.02 ? least : Infinity;
}

/** `[['left', 1]]` -> `left first costal cartilage`; a piece that several ribs share is named after all of them. */
export function cartilageName(ribs) {
  if (ribs.length === 1) return `${ribs[0][0]} ${ORDINAL[ribs[0][1]]} costal cartilage`;
  const numbers = ribs.map(([, n]) => n), sides = new Set(ribs.map(([side]) => side));
  const span = `${ORDINAL[Math.min(...numbers)]} to ${ORDINAL[Math.max(...numbers)]} ribs`;
  return `joined costal cartilages of the ${sides.size > 1 ? '' : `${[...sides][0]} `}${span}`;
}

/**
 * The food pipe, for her eating journey only: the tracing lost it for a few
 * millimetres in the middle and at both ends, so it is not good enough for the
 * body. A journey can show it as it is, with its gaps dotted. Null if it is not there.
 */
export function foodPipe(dir, fit) {
  const at = join(dir, 'total/esophagus.stl');
  if (!existsSync(at)) return null;
  const raw = parseStl(at);
  const geo = simplify(applyToGeometry(fit, weld(raw.positions, raw.indices)), { keep: 3000, ratio: 0.25 });
  return { id: 'CT_food_pipe', name: 'food pipe', system: 'digestive', tone: 'gut', trail: ['Chest'], tags: new Set(['trace']), geos: [geo], ref: REF, journeyOnly: true };
}

/**
 * Returns the traced parts to add to `body` (every record placed so far), and
 * what they are in plain words: `placed` in the body, and `apart` in views of
 * their own (those carry `detached: true`). `fit` is the spine fit the bones
 * used. Throws if the known organs do not land where they should.
 */
export function loadTraced(dir, body, fit) {
  const read = (file) => {
    const at = join(dir, `${file}.stl`);
    if (!existsSync(at)) return null;
    const raw = parseStl(at);
    return applyToGeometry(fit, weld(raw.positions, raw.indices));
  };
  const geosOf = (test) => body.filter(test).flatMap((r) => r.geos);

  for (const known of KNOWN) {
    const ours = geosOf(known.is), traced = read(known.file);
    if (!ours.length || !traced) throw new Error(`Traced parts: no ${known.name} to check them with. None was added.`);
    const gap = gapBetween(traced, mergeGeometries(ours)).mean;
    console.log(`  traced parts: the ${known.name}, traced the same way, is ${mm(gap)} mm from HuBMAP's on average`);
    if (gap > MAX_ERROR) throw new Error(`Traced parts: the ${known.name} is ${mm(gap)} mm off (limit ${mm(MAX_ERROR)} mm). None was added.`);
  }

  const skin = body.find((r) => r.id === 'VH_F_skin');
  const inside = skin ? insideTester(skin.geos) : null;
  const add = [], placed = [], apart = [];
  const record = (id, name, system, trail, tag, geo, more = {}) => ({
    id: `CT_${id}`, name, system, trail, tags: new Set(['trace', `trace:${tag}`]),
    // The traced meshes are far denser than a screen can show.
    geos: [simplify(geo, { keep: 3000, ratio: 0.25 })],
    ref: REF, ...more,
  });
  const under = (geo, name) => {
    const share = inside ? shareInside(geo, inside, 2000) : 1;
    if (share < INSIDE) console.log(`  traced parts: ${name} left out, only ${(share * 100).toFixed(0)}% is under the skin`);
    return share >= INSIDE;
  };

  // Rib cartilages: each separate bar is named after the ribs that end on it.
  const cartilage = read('total/costal_cartilages');
  const ribs = body.map((r) => ({ r, m: /^BH_RIB_(\d+)_(LEFT|RIGHT)$/.exec(r.id) })).filter(({ r, m }) => m && +m[1] <= 10 && !r.detached);
  if (cartilage && ribs.length && under(cartilage, 'the rib cartilages')) {
    const bars = pieces(cartilage).map((geo) => ({ geo, ribs: [] }));
    let widest = 0;
    for (const { r, m } of ribs) {
      const [best] = bars.map((bar) => ({ bar, d: closest(mergeGeometries(r.geos), bar.geo) })).sort((a, b) => a.d - b.d);
      if (best.d > MAX_ERROR) { console.log(`  traced parts: no cartilage meets ${r.name}`); continue; }
      best.bar.ribs.push([m[2].toLowerCase(), +m[1]]);
      widest = Math.max(widest, best.d);
    }
    const named = bars.filter((bar) => bar.ribs.length);
    for (const bar of named) {
      const name = cartilageName(bar.ribs);
      add.push(record(name.replace(/ /g, '_'), name, 'skeletal', ['Rib cage'], 'cartilage', bar.geo, { tone: 'cartilage' }));
    }
    if (named.length) placed.push('rib cartilages');
    console.log(`  traced parts: ${named.length} of ${bars.length} pieces of rib cartilage meet a rib, the widest gap ${mm(widest)} mm`);
  }

  const pairs = (list) => list.flatMap((m) => ['left', 'right'].map((side) => ({ ...m, side, name: `${side} ${m.name}`, geo: read(`${m.file}_${side}`) }))).filter((m) => m.geo);

  const back = pairs(BACK).filter((m) => under(m.geo, m.name));
  for (const m of back) add.push(record(`${m.id}_${m.side}`, m.name, 'muscular', ['Back'], 'back', m.geo));
  if (back.length) placed.push('deep back muscles');

  // The stomach, if it ends where the bowel begins.
  const stomach = read('total/stomach'), bowel = geosOf((r) => r.id === 'VH_F_duodenum_superior');
  if (stomach && bowel.length) {
    const gap = closest(mergeGeometries(bowel), stomach);
    const ok = gap <= MAX_ERROR && under(stomach, 'the stomach');
    console.log(`  traced parts: the stomach comes within ${mm(gap)} mm of the duodenum${ok ? ', shown in its own view' : ', left out'}`);
    if (ok) { add.push(record('stomach', 'stomach', 'digestive', ['Abdomen'], 'stomach', stomach, { tone: 'stomach', detached: true })); apart.push('stomach'); }
  }

  // The chewing muscles, on the skull from the same scan.
  const skull = geosOf((r) => r.tags?.has('bonehub:skull'));
  if (skull.length) {
    const bone = mergeGeometries(skull);
    const chewing = pairs(CHEWING).filter((m) => {
      const gap = closest(m.geo, bone);
      if (gap > MAX_ERROR) console.log(`  traced parts: ${m.name} left out, it does not reach the skull`);
      return gap <= MAX_ERROR;
    });
    for (const m of chewing) add.push(record(`${m.id}_${m.side}`, m.name, 'muscular', ['Chewing muscles'], 'chewing', m.geo, { detached: true }));
    if (chewing.length) apart.push('chewing muscles');
    console.log(`  traced parts: ${chewing.length} chewing muscles reach the skull, shown in its view`);
  }
  return { add, placed, apart };
}
