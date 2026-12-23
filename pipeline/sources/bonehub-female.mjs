// Bones the HuBMAP female body lacks: BoneHub, "Visible-Human-3d-Models"
// (Alavi and Asseln, 2026), the female set, one STL per bone, segmented from
// the Visible Human Female CT. Same donor as the HuBMAP body, in scan
// coordinates and in the scan's pose.
//
// The set is placed by fitting its spine on the HuBMAP spine. Skull and ribs
// then sit where they belong. Arms and feet are in a different pose from the
// HuBMAP skin, so they are checked against the skin and, if they do not fit
// inside it, kept out of the body and offered only in their own views.
//
// The skull has one more check. HuBMAP's brain comes from another donor (the
// Allen atlas) and was centred in the head, not in this donor's skull. If it
// does not fit inside the skull, a body showing both would show brain outside
// bone, so the skull is kept to its own view as well.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseStl, weld, mergeGeometries, simplify } from '../lib/mesh.mjs';
import { fitUpright, fitFrom, applyToGeometry, gapBetween, insideTester, shareInside, shareBeyond } from '../align.mjs';

export const REF = 'BoneHub, Visible-Human-3d-Models, Visible Human Female';
export const MAX_ERROR = 0.005; // metres
const INSIDE = 0.97; // share of a bone that must lie under the skin
const BEYOND = 0.01; // share of an organ's surface that may lie outside the bone that holds it

const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const FINGER = ['', 'thumb', 'index finger', 'middle finger', 'ring finger', 'little finger'];
const TOE = ['', 'big toe', 'second toe', 'third toe', 'fourth toe', 'little toe'];

/** `RIB_5_LEFT` -> `left fifth rib`; `PHALANGE_HAND_1_RIGHT` -> `bones of right thumb`. */
export function boneName(file) {
  let s = file.replace(/\.stl$/i, '');
  let side = '';
  const m = /_(LEFT|RIGHT)$/.exec(s);
  if (m) { side = m[1].toLowerCase(); s = s.slice(0, m.index); }
  const at = (prefix) => (side ? `${side} ` : '') + prefix;
  let n;
  if ((n = /^RIB_(\d+)$/.exec(s))) return at(`${ORDINAL[+n[1]]} rib`);
  if ((n = /^(METACARPAL|METATARSAL)_(\d)$/.exec(s))) return at(`${ORDINAL[+n[2]]} ${n[1].toLowerCase()}`);
  if ((n = /^PHALANGE_HAND_(\d)$/.exec(s))) return `bones of ${at(FINGER[+n[1]])}`;
  if ((n = /^PHALANGE_FOOT_(\d)$/.exec(s))) return `bones of ${at(TOE[+n[1]])}`;
  if ((n = /^VERTEBRA_([CTL])(\d+)$/.exec(s))) return `${{ C: 'cervical', T: 'thoracic', L: 'lumbar' }[n[1]]} vertebra ${n[2]}`;
  if (s === 'SKULL_CRANIAL_MAXILLA') return 'cranium and upper jaw';
  if (s === 'SKULL_MANDIBLE') return 'mandible';
  if (s === 'HIP') return at('hip bone');
  return at(s.toLowerCase().replace(/_/g, ' '));
}

// Folder -> where its bones go. `twin` names the HuBMAP part a spine bone is fitted to.
const SPINE_TWIN = (bone) => {
  const m = /^VERTEBRA_([CTL])(\d+)$/.exec(bone);
  if (m) return [`VH_F_${{ C: 'cervical', T: 'thoracic', L: 'lumbar' }[m[1]]}_vertebra_${m[2]}`];
  return bone === 'SACRUM' ? ['VH_F_sacrum', 'VH_F_coccyx'] : [];
};
const REGIONS = [
  { folders: ['SKULL'], id: 'skull', title: 'skull', trail: 'Skull', holds: { bone: 'SKULL_CRANIAL_MAXILLA', ids: /^allen_/i, name: 'brain' } },
  { folders: ['THORAX'], id: 'thorax', title: 'rib cage', trail: 'Rib cage' },
  { folders: ['UPPER_EXTREMITY_LEFT', 'HAND_LEFT'], id: 'arm_left', title: 'left arm and hand', trail: 'Left arm' },
  { folders: ['UPPER_EXTREMITY_RIGHT', 'HAND_RIGHT'], id: 'arm_right', title: 'right arm and hand', trail: 'Right arm' },
  { folders: ['FOOT_LEFT'], id: 'foot_left', title: 'left foot', trail: 'Left foot', shin: 'LEFT' },
  { folders: ['FOOT_RIGHT'], id: 'foot_right', title: 'right foot', trail: 'Right foot', shin: 'RIGHT' },
];
const mm = (x) => (x * 1000).toFixed(1);

const read = (dir, folder) => {
  const at = join(dir, folder);
  if (!existsSync(at)) return [];
  return readdirSync(at).filter((f) => /\.stl$/i.test(f)).sort().map((f) => {
    const raw = parseStl(join(at, f));
    // The source meshes are far denser than a screen can show; a quarter keeps every ridge.
    return { file: f.replace(/\.stl$/i, ''), geo: simplify(weld(raw.positions, raw.indices), { keep: 3000, ratio: 0.25 }) };
  });
};

/**
 * Returns the bones to add. Each carries `detached: true` if it could not be
 * placed in the body and is meant for an organ view only. `regions` says what
 * happened to each group, for the body's note. Throws if the spine itself
 * does not line up, since nothing else can be trusted then.
 */
export async function loadBones(dir, hra) {
  const byId = new Map(hra.map((r) => [r.id, r]));
  const twin = (ids) => {
    const geos = ids.flatMap((id) => byId.get(id)?.geos ?? []);
    return geos.length ? mergeGeometries(geos) : null;
  };

  // 1. The spine, as one rigid piece.
  const spine = read(dir, 'SPINAL_COLUMN').map((b) => ({ ...b, dst: twin(SPINE_TWIN(b.file)) })).filter((b) => b.dst);
  if (spine.length < 6) throw new Error(`Bone set: only ${spine.length} spine bones could be matched to the HuBMAP body (need 6).`);
  const fit = fitUpright(mergeGeometries(spine.map((b) => b.geo)), mergeGeometries(spine.map((b) => b.dst)), 0.001, { samples: 8000 });
  let worst = { mean: 0, label: '' };
  for (const b of spine) {
    const gap = gapBetween(applyToGeometry(fit, b.geo), b.dst);
    if (gap.mean > worst.mean) worst = { mean: gap.mean, label: boneName(b.file) };
  }
  console.log(`  bone set: spine fitted as one piece on ${spine.length} HuBMAP bones; worst is ${worst.label} at ${mm(worst.mean)} mm mean gap`);
  if (worst.mean > MAX_ERROR) {
    throw new Error(`Bone set does not line up with the HuBMAP spine: ${worst.label} is ${mm(worst.mean)} mm off on average (limit ${mm(MAX_ERROR)} mm). Nothing from it was added.`);
  }

  // 2. Everything else rides on the spine fit, or for a foot on its own shin.
  const skin = byId.get('VH_F_skin');
  const inside = skin ? insideTester(skin.geos) : null;
  const add = [];
  const regions = [];
  for (const region of REGIONS) {
    const bones = region.folders.flatMap((folder) => read(dir, folder).map((b) => ({ ...b, folder })));
    if (!bones.length) continue;
    let place = fit;
    if (region.shin) {
      const shin = read(dir, `LOWER_EXTREMITY_${region.shin}`).find((b) => b.file === `TIBIA_${region.shin}`);
      const ours = twin([`VH_F_tibia_${region.shin[0]}`]);
      if (shin && ours) {
        const own = fitFrom(fit, shin.geo, ours);
        if (own.gap.mean <= MAX_ERROR) place = own.fit;
      }
    }
    let least = { share: 1, label: '' };
    const placed = bones.map((b) => {
      const geo = applyToGeometry(place, b.geo);
      if (inside) {
        const share = shareInside(geo, inside, 500);
        if (share < least.share) least = { share, label: boneName(b.file) };
      }
      return { ...b, geo };
    });
    let fits = least.share >= INSIDE;
    let why = fits ? '' : `${least.label} is only ${(least.share * 100).toFixed(0)}% under the skin`;
    // A bone that holds an organ must actually hold it.
    let clash = null;
    const holder = fits && region.holds ? placed.find((b) => b.file === region.holds.bone) : null;
    const held = holder ? hra.filter((r) => region.holds.ids.test(r.id)).flatMap((r) => r.geos) : [];
    if (held.length) {
      const beyond = shareBeyond(mergeGeometries(held), holder.geo);
      console.log(`  bone set: ${(beyond.share * 100).toFixed(1)}% of the ${region.holds.name}'s surface lies outside the ${region.title}, by up to ${mm(beyond.reach)} mm`);
      if (beyond.share > BEYOND) {
        fits = false;
        clash = { name: region.holds.name, ...beyond };
        why = `the ${region.holds.name} reaches ${mm(beyond.reach)} mm past it`;
      }
    }
    regions.push({ id: region.id, title: region.title, placed: fits, bones: bones.length, least, ...(clash ? { clash } : {}) });
    console.log(`  bone set: ${region.title}, ${bones.length} bones, ${fits ? 'placed in the body' : `kept out of the body (${why})`}`);
    for (const b of placed) {
      add.push({
        id: `BH_${b.file}`,
        name: boneName(b.file),
        system: 'skeletal',
        trail: [region.trail],
        tags: new Set(['bonehub', `bonehub:${region.id}`, `bonehub:${b.folder.toLowerCase()}`]),
        // A bone kept out of the body is stood upright by the spine fit, for its own view.
        geos: [fits ? b.geo : applyToGeometry(fit, bones.find((x) => x.file === b.file).geo)],
        ref: REF,
        ...(fits ? {} : { detached: true }),
      });
    }
  }
  return { add, regions, worst: worst.mean };
}
