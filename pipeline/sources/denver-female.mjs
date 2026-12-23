// Leg muscles for the female body: University of Denver, Center for
// Orthopaedic Biomechanics, "3D Models of the Visible Human Female" (STL).
//
// Same donor as the HuBMAP body, but the set is in scan coordinates and in the
// scan's pose. HuBMAP straightened the legs, so one move cannot place the set.
// Instead each bone of the set is fitted on its HuBMAP twin, and every muscle
// point follows the bones it lies nearest to, as a rigged limb does.
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseStl, weld, mergeGeometries, simplify } from '../lib/mesh.mjs';
import { fitUpright, fitFrom, applyToPoint, pointGrid, denseSurface, insideTester, shareInside } from '../align.mjs';

export const REF = 'University of Denver, 3D Models of the Visible Human Female';
export const MAX_ERROR = 0.005; // metres

const BONES = /\b(femur|tibia|fibula|patella|pelvis|hip|innominate|coxal|ilium|ischium|pubis|sacrum|coccyx|talus|calcaneus|calcaneous|navicular|cuboid|cuneiform|metatarsal|phalanx|phalanges|foot|bone)\b/;
const NOISE = new Set(['vhf', 'vh', 'vhp', 'female', 'f', 'smooth', 'smoothed', 'final', 'model', 'models', 'stl', '3d', 'geometry', 'mesh', 'remesh', 'remeshed']);
const SPELLING = [
  [/\billiacus\b/, 'iliacus'], [/\bquadratis\b/, 'quadratus'], [/\bsemitendonosus\b/, 'semitendinosus'], [/\bcalcaneous\b/, 'calcaneus'],
  [/^biceps femoris (long|short)( head)?$/, 'biceps femoris, $1 head'], [/^gastrocnemius (lateral|medial)$/, 'gastrocnemius, $1 head'],
];

/** `VHF_Right_Muscle_RectusFemoris_smooth.stl` -> { side: 'right', kind: 'muscle', name: 'rectus femoris' } */
export function parseName(path) {
  const words = path
    .replace(/\.stl$/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[\s_\-./\\]+/)
    .map((w) => w.toLowerCase())
    .filter(Boolean);
  let side = null, kind = null;
  const rest = [];
  for (const w of words) {
    if (/^(left|lt|l)$/.test(w)) side = 'left';
    else if (/^(right|rt|r)$/.test(w)) side = 'right';
    else if (/^(muscles?|bones?|cartilages?|ligaments?|fat|skin)$/.test(w)) kind = w.replace(/s$/, '');
    else if (!NOISE.has(w) && !/^v?\d+$/.test(w)) rest.push(w);
  }
  // Folder names can repeat in the file name; keep each word once, in order.
  let name = [...new Set(rest)].join(' ');
  for (const [from, to] of SPELLING) name = name.replace(from, to);
  if (!kind) kind = /cartilage/.test(name) ? 'cartilage' : /ligament|\b[apml]cl\b/.test(name) ? 'ligament' : BONES.test(name) ? 'bone' : 'muscle';
  return { side, kind, name };
}

function stlFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...stlFiles(full));
    else if (/\.stl$/i.test(entry)) out.push(full);
  }
  return out;
}

// The rigid pieces a leg muscle can ride on, with the HuBMAP parts each is fitted to.
const tag = (side) => (side === 'left' ? 'L' : 'R');
const PIECES = [
  { id: 'hip', bone: /^pelvis$/, twins: (s) => ['ilium', 'ischium', 'pubis'].map((b) => `VH_F_${b}_compact_bone_${tag(s)}`) },
  { id: 'thigh', bone: /^femur$/, twins: (s) => [`VH_F_femur_${tag(s)}`] },
  { id: 'shin', bone: /^tibia$/, twins: (s) => [`VH_F_tibia_${tag(s)}`] },
  { id: 'calf bone', bone: /^fibula$/, twins: (s) => [`VH_F_fibula_${tag(s)}`], checkOnly: true },
  { id: 'kneecap', bone: /^patella$/, twins: (s) => [`VH_F_patella_${tag(s)}`], checkOnly: true },
];
const mm = (x) => (x * 1000).toFixed(1);

/**
 * Reads the leg set, fits it bone by bone onto the HuBMAP leg, and returns the
 * muscles to add plus the ids of HuBMAP parts they replace. Throws if any bone
 * is more than MAX_ERROR off, so misplaced muscles are never shipped.
 */
export async function loadLegSet(dir, hra) {
  const parts = new Map();
  for (const file of stlFiles(dir)) {
    const info = parseName(relative(dir, file));
    if (!info.name || !info.side) continue;
    const raw = parseStl(file);
    const key = `${info.side}:${info.kind}:${info.name}`;
    const part = parts.get(key) ?? { ...info, geos: [] };
    const geo = weld(raw.positions, raw.indices);
    part.geos.push(info.kind === 'muscle' ? simplify(geo, { keep: 2000, ratio: 0.5 }) : geo);
    parts.set(key, part);
  }
  if (!parts.size) throw new Error(`No usable .stl files under ${dir}.`);

  const byId = new Map(hra.map((r) => [r.id, r]));
  const twin = (ids) => {
    const geos = ids.flatMap((id) => byId.get(id)?.geos ?? []);
    return geos.length ? mergeGeometries(geos) : null;
  };

  // Pair up the bones the two datasets share.
  const pairs = [];
  for (const side of ['left', 'right']) {
    for (const piece of PIECES) {
      const theirs = [...parts.values()].find((p) => p.side === side && p.kind === 'bone' && piece.bone.test(p.name));
      const ours = twin(piece.twins(side));
      if (theirs && ours) pairs.push({ side, piece, src: mergeGeometries(theirs.geos), dst: ours, label: `${side} ${piece.id}` });
    }
  }
  const riders = pairs.filter((p) => !p.piece.checkOnly);
  if (pairs.length < 4 || riders.length < 2) {
    const seen = [...parts.values()].filter((p) => p.kind === 'bone').map((p) => `${p.side} ${p.name}`).join(', ');
    throw new Error(`Leg set: only ${pairs.length} bones could be matched to the HuBMAP body (need 4). Bones found: ${seen || 'none'}.`);
  }

  // Which way the scan faces is found once, from all the shared bones together.
  const facing = fitUpright(mergeGeometries(pairs.map((p) => p.src)), mergeGeometries(pairs.map((p) => p.dst)));
  let worst = { mean: 0, label: '' };
  for (const p of pairs) {
    Object.assign(p, fitFrom(facing, p.src, p.dst));
    if (p.gap.mean > worst.mean) worst = { mean: p.gap.mean, label: p.label };
  }
  console.log(`  leg set: ${parts.size} parts read; each bone fitted on its HuBMAP twin: ${pairs.map((p) => `${p.label} ${mm(p.gap.mean)}`).join(', ')} (mean gap, mm)`);
  if (worst.mean > MAX_ERROR) {
    throw new Error(`Leg set does not line up with the HuBMAP bones: ${worst.label} is ${mm(worst.mean)} mm off on average (limit ${mm(MAX_ERROR)} mm). Nothing from it was added.`);
  }

  // Each muscle point follows the nearest bones of its own leg. The pull of a
  // bone falls off steeply with distance, so a thigh muscle moves with the
  // femur and only the stretch around a joint is shared between two bones.
  const REACH = 160; // scan millimetres
  for (const p of riders) {
    p.grid = pointGrid(denseSurface(p.src, 4).positions, 16);
    const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let i = 0; i < p.src.positions.length; i += 3) for (let k = 0; k < 3; k++) {
      b.min[k] = Math.min(b.min[k], p.src.positions[i + k]);
      b.max[k] = Math.max(b.max[k], p.src.positions[i + k]);
    }
    p.box = b;
  }
  const distanceTo = (p, x, y, z) => {
    const out = Math.hypot(Math.max(p.box.min[0] - x, 0, x - p.box.max[0]), Math.max(p.box.min[1] - y, 0, y - p.box.max[1]), Math.max(p.box.min[2] - z, 0, z - p.box.max[2]));
    return out >= REACH ? REACH : p.grid.nearest(x, y, z, 10, REACH).d;
  };
  const pose = (side, { positions, indices }) => {
    const mine = riders.filter((p) => p.side === side);
    const out = new Float32Array(positions.length);
    for (let i = 0; i < positions.length; i += 3) {
      const v = [positions[i], positions[i + 1], positions[i + 2]];
      let total = 0, x = 0, y = 0, z = 0;
      for (const p of mine) {
        const w = 1 / (distanceTo(p, v[0], v[1], v[2]) + 3) ** 4;
        const q = applyToPoint(p.fit, v);
        total += w; x += w * q[0]; y += w * q[1]; z += w * q[2];
      }
      out[i] = x / total; out[i + 1] = y / total; out[i + 2] = z / total;
    }
    return { positions: out, indices };
  };

  const add = [];
  for (const p of parts.values()) {
    if (p.kind !== 'muscle' || !riders.some((r) => r.side === p.side)) continue;
    add.push({
      id: `DU_${tag(p.side)}_${p.name.replace(/[\s,]+/g, '_')}`,
      name: `${p.side} ${p.name}`,
      system: 'muscular',
      trail: [`${p.side} leg`],
      tags: new Set(['denver leg set']),
      geos: p.geos.map((g) => pose(p.side, g)),
      ref: REF,
    });
  }

  // Muscles must end up under the skin. A few tendons run on into the foot,
  // whose pose differs, so a small share outside is expected and reported.
  const skin = byId.get('VH_F_skin');
  if (skin) {
    const inside = insideTester(skin.geos);
    const shares = add.map((r) => ({ name: r.name, share: shareInside(mergeGeometries(r.geos), inside, 500) }));
    const poor = shares.filter((s) => s.share < 0.9).sort((a, b) => a.share - b.share);
    const mean = shares.reduce((s, x) => s + x.share, 0) / shares.length;
    console.log(`  leg set: muscles are ${(mean * 100).toFixed(1)}% under the skin on average${poor.length ? `; least: ${poor.slice(0, 6).map((s) => `${s.name} ${(s.share * 100).toFixed(0)}%`).join(', ')}` : ''}`);
  }

  // A muscle in both sets is taken from the leg set, so the leg is one consistent set.
  const names = new Set(add.map((r) => r.name.toLowerCase()));
  const replace = hra.filter((r) => r.system === 'muscular' && names.has(r.name.toLowerCase())).map((r) => r.id);
  console.log(`  leg set: added ${add.length} muscles, replacing ${replace.length} HuBMAP muscles`);
  return { add, replace, worst: worst.mean };
}
