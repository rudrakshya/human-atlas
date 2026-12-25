// Bones the HuBMAP female body lacks: BoneHub, "Visible-Human-3d-Models"
// (Alavi and Asseln, 2026), the female set, one STL per bone, segmented from
// the Visible Human Female CT. Same donor as the HuBMAP body, in scan
// coordinates and in the scan's pose.
//
// The set is placed by fitting its spine on the HuBMAP spine. Skull and ribs
// then sit where they belong. Arms and feet are in a different pose from the
// HuBMAP skin, so they are turned at their joints until they follow it (see
// pose-limbs.mjs). If they still do not fit, or a joint comes apart, they are
// kept out of the body and offered only in their own views.
//
// The skull has one more check. HuBMAP's brain comes from another donor (the
// Allen atlas) and was centred in the head, not in this donor's skull. It is
// made slightly smaller and moved a few millimetres to fit. If more than that
// were needed, the skull would be kept to its own view as well.
//
// HuBMAP's eyes match the face modelled on its skin, not this skull's sockets,
// so they are moved into the sockets (see seat-eyes.mjs), or, if that cannot
// be done, the skull again stays in its own view.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseStl, weld, mergeGeometries, simplify } from '../lib/mesh.mjs';
import {
  fitUpright, fitFrom, applyToGeometry, gapBetween, insideTester, shareInside, shareBeyond, denseSurface, depthField, ribCage, surfaceCentroid,
} from '../align.mjs';
import { fingertips, poseArm, poseFoot } from '../pose-limbs.mjs';
import { eyeMove, moveGeo, seatEye } from '../seat-eyes.mjs';

export const REF = 'BoneHub, Visible-Human-3d-Models, Visible Human Female';
export const MAX_ERROR = 0.005; // metres
const INSIDE = 0.97; // share of a bone that must lie under the skin
const POSED = 0.95; // share of a whole limb that must, once it has been turned to follow the skin
const TIP = 0.03; // metres a finger's bone may end from the fingertip it was aimed at
const SHOWING = 0.001; // share of the brain's surface that may show through the skull once it has been made to fit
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
  { folders: ['UPPER_EXTREMITY_LEFT', 'HAND_LEFT'], id: 'arm_left', title: 'left arm and hand', trail: 'Left arm', arm: 1 },
  { folders: ['UPPER_EXTREMITY_RIGHT', 'HAND_RIGHT'], id: 'arm_right', title: 'right arm and hand', trail: 'Right arm', arm: -1 },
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
 * How far out a hollow bone reaches in every direction from `centre`, as a
 * quick test for many small moves of what it holds. Directions in which there
 * is no bone (the opening at the skull's base) count as held.
 */
export function reachOf(bone, centre) {
  const LON = 360, LAT = 180;
  const far = new Float32Array(LON * LAT);
  const cell = (x, y, z, r) => Math.min(LAT - 1, Math.floor((Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI) * LAT)) * LON
    + Math.min(LON - 1, Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * LON));
  const { positions: p } = denseSurface(bone, 0.001);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - centre[0], y = p[i + 1] - centre[1], z = p[i + 2] - centre[2], r = Math.hypot(x, y, z);
    const c = cell(x, y, z, r);
    if (r > far[c]) far[c] = r;
  }
  return (px, py, pz) => {
    const x = px - centre[0], y = py - centre[1], z = pz - centre[2], r = Math.hypot(x, y, z);
    const limit = far[cell(x, y, z, r)];
    return limit ? r - limit : -Infinity;
  };
}

/**
 * The least change that puts a set of parts (the brain) inside a hollow bone:
 * a little smaller, and moved up to 5 mm. Takes the largest size at which
 * next to nothing shows through the bone, or failing that the one at which the
 * least does. Null if even that leaves more than `limit` outside.
 */
export function fitWithin(held, holder, limit = BEYOND) {
  const centre = surfaceCentroid([held]);
  const past = reachOf(holder, centre);
  // Only what lies near the outside can come through: the rest of the folds are left out of the search.
  const outer = [];
  const { positions: p } = held;
  for (let i = 0; i < p.length; i += 3) if (past(p[i], p[i + 1], p[i + 2]) > -0.015) outer.push(p[i] - centre[0], p[i + 1] - centre[1], p[i + 2] - centre[2]);
  const test = (s, m) => {
    let n = 0, press = 0;
    for (let i = 0; i < outer.length; i += 3) {
      const by = past(centre[0] + outer[i] * s + m[0], centre[1] + outer[i + 1] * s + m[1], centre[2] + outer[i + 2] * s + m[2]);
      if (by > 0) n++;
      if (by > -0.002) press += (by + 0.002) ** 2; // the bone has some thickness, so 2 mm short of its outer face already counts
    }
    return { out: n / (p.length / 3), press };
  };
  const range = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];
  let chosen = null;
  for (const s of [1, 0.99, 0.98, 0.97, 0.96, 0.95]) {
    let best = null;
    for (const x of range) for (const y of range) for (const z of range) {
      const far = Math.hypot(x, y, z);
      if (far > 5) continue;
      const move = [x / 1000, y / 1000, z / 1000];
      const { out, press } = test(s, move);
      if (!best || press < best.press) best = { press, out, move, scale: s };
    }
    if (!chosen || best.out < chosen.out) chosen = best;
    if (best.out <= SHOWING) break;
  }
  const { move, scale } = chosen;
  const fit = { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], s: scale, t: centre.map((v, k) => v * (1 - scale) + move[k]), mirror: false };
  const beyond = shareBeyond(applyToGeometry(fit, held), holder);
  return beyond.share <= limit && chosen.out <= limit ? { fit, beyond, scale, move, showing: chosen.out } : null;
}

const eyeSide = (r) => r.trail?.map((t) => /^(left|right) (eye|ocular|nerves of eye)/i.exec(t)?.[1].toLowerCase()).find(Boolean);

/** Works out how each eye must move to sit in this skull's sockets. Null if one of them cannot; empty if there are no eyes. */
function seatEyes(hra, skull, depth) {
  const seats = new Map();
  for (const side of ['left', 'right']) {
    const parts = hra.filter((r) => eyeSide(r) === side);
    const ball = parts.find((r) => /sclera_[LR]$/.test(r.id));
    const cords = parts.filter((r) => /extraocular/.test(r.id)).flatMap((r) => r.geos);
    if (!ball || !cords.length) continue;
    const seat = seatEye({ ball: ball.geos, cords, skull, depth: depth() });
    if (!seat) return null;
    seat.by = Math.hypot(...seat.front);
    seats.set(side, seat);
    console.log(`  bone set: ${side} eye moved ${mm(seat.by)} mm into its socket; the eyeball was ${mm(seat.was)} mm from bone (negative means cutting into it) and is now ${mm(seat.room)} mm clear; ${(seat.caught * 100).toFixed(0)}% of its muscles still touch bone, ${(seat.caughtBefore * 100).toFixed(0)}% before`);
  }
  return seats;
}

/** Moves the eyes, and leads each nerve on to the point where it meets the brain, which may itself have been moved by `brain`. */
function moveEyes(hra, seats, brain) {
  const chiasm = hra.find((r) => /optic_chiasm/.test(r.id));
  const still = { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], s: 1, t: [0, 0, 0], mirror: false };
  const end = brain ?? still;
  if (chiasm) chiasm.geos = chiasm.geos.map((g) => applyToGeometry(end, g));
  let join = -Infinity;
  if (chiasm) for (const g of chiasm.geos) for (let i = 2; i < g.positions.length; i += 3) join = Math.max(join, g.positions[i]);
  for (const r of hra) {
    const seat = seats.get(eyeSide(r));
    if (!seat) continue;
    r.geos = r.geos.map((g) => moveGeo(g, (p) => eyeMove(seat, p, chiasm && join < seat.to ? end : null, join)));
    r.ref = `${r.ref ?? 'HuBMAP'}; moved ${mm(seat.by)} mm here into the skull's eye socket`;
  }
}

/** Turns one arm or foot at its joints. Says why if the result is not good enough to show in the body. */
function poseRegion(region, geoOf, { sternum, shin, skin, height, depth, inside, clear }) {
  let got;
  if (region.arm) {
    const tips = fingertips(skin, region.arm, height);
    if (!tips || !sternum) return null;
    got = poseArm({ bone: geoOf, sternum, sign: region.arm, tips, depth, inside, clear });
  } else {
    if (!shin) return null;
    got = poseFoot({ bone: geoOf, shin, depth, inside });
  }
  const loose = got.joints.filter((j) => !j.cut).reduce((m, j) => (j.now - j.was > m.now - m.was ? j : m));
  const cut = got.joints.some((j) => j.cut);
  const off = Math.max(0, ...got.ends);
  console.log(`  bone set: ${region.title} turned at its joints: ${(got.inside * 100).toFixed(1)}% under the skin; loosest joint ${boneName(loose.a)} to ${boneName(loose.b)}, ${mm(loose.was)} mm in the scan and ${mm(loose.now)} mm here${off ? `; fingertips within ${mm(off)} mm` : ''}${cut ? '; the scan has no whole elbow here, so that gap is left open' : ''}`);
  let why = '';
  if (got.inside < POSED) why = `only ${(got.inside * 100).toFixed(0)}% is under the skin even after turning it`;
  else if (loose.now - loose.was > MAX_ERROR) why = `${boneName(loose.a)} came ${mm(loose.now - loose.was)} mm away from ${boneName(loose.b)}`;
  else if (off > TIP) why = `a finger ends ${mm(off)} mm from its fingertip`;
  return { ...got, cut, why };
}

/**
 * Returns the bones to add. Each carries `detached: true` if it could not be
 * placed in the body and is meant for an organ view only. `regions` says what
 * happened to each group, for the body's note, and `fit` is the move from the
 * scan to the body. Throws if the spine itself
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
  // Worked out only if a limb has to be posed.
  let field = null;
  const surroundings = () => {
    if (!field) {
      const whole = mergeGeometries(skin.geos);
      const thorax = read(dir, 'THORAX').map((b) => ({ ...b, geo: applyToGeometry(fit, b.geo) }));
      const ribs = thorax.filter((b) => /^RIB_/.test(b.file)).map((b) => b.geo);
      let low = Infinity, high = -Infinity;
      for (let i = 1; i < whole.positions.length; i += 3) { low = Math.min(low, whole.positions[i]); high = Math.max(high, whole.positions[i]); }
      field = {
        skin: whole, height: high - low, depth: depthField(whole), inside,
        sternum: thorax.find((b) => b.file === 'STERNUM')?.geo,
        clear: ribs.length ? ribCage(ribs) : undefined,
      };
    }
    return field;
  };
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
    // An arm or foot scanned in another pose is turned to follow the skin.
    let posed = null;
    if (!fits && (region.arm || region.shin)) {
      const side = bones[0].file.endsWith('_LEFT') ? 'LEFT' : 'RIGHT';
      const byName = new Map(placed.map((b) => [b.file.slice(0, -side.length - 1), b.geo]));
      const whole = bones.length >= (region.arm ? 23 : 17);
      posed = whole ? poseRegion(region, (name) => byName.get(name), { ...surroundings(), shin: region.shin && twin([`VH_F_tibia_${region.shin[0]}`]) }) : null;
      if (posed) {
        why = posed.why;
        if (!why) {
          fits = true;
          for (const b of placed) b.geo = posed.geos.get(b.file.slice(0, -side.length - 1));
        }
      }
    }
    // A bone that holds an organ must actually hold it.
    let clash = null, resized = null;
    const holder = fits && region.holds ? placed.find((b) => b.file === region.holds.bone) : null;
    const held = holder ? hra.filter((r) => region.holds.ids.test(r.id)).flatMap((r) => r.geos) : [];
    let seats = null;
    if (holder) {
      seats = seatEyes(hra, holder.geo, () => surroundings().depth);
      if (!seats) {
        fits = false;
        clash = { name: 'eyes' };
        why = 'its sockets are not where the eyes are';
      }
    }
    if (held.length && fits) {
      const whole = mergeGeometries(held);
      let beyond = shareBeyond(whole, holder.geo);
      console.log(`  bone set: ${(beyond.share * 100).toFixed(1)}% of the ${region.holds.name}'s surface lies outside the ${region.title}, by up to ${mm(beyond.reach)} mm`);
      const better = beyond.share > BEYOND ? fitWithin(whole, holder.geo) : null;
      if (better) {
        for (const r of hra) if (region.holds.ids.test(r.id)) {
          r.geos = r.geos.map((g) => applyToGeometry(better.fit, g));
          r.ref = `${r.ref ?? 'Another donor'}; made ${((1 - better.scale) * 100).toFixed(0)}% smaller and moved ${mm(Math.hypot(...better.move))} mm here to fit the skull`;
        }
        beyond = better.beyond;
        resized = { name: region.holds.name, scale: better.scale, move: better.move, fit: better.fit };
        console.log(`  bone set: the ${region.holds.name} was made ${((1 - better.scale) * 100).toFixed(0)}% smaller and moved ${mm(Math.hypot(...better.move))} mm (${better.move.map(mm).join(', ')} left, up, forward); now ${(better.showing * 100).toFixed(2)}% of its surface shows through the bone`);
      }
      if (beyond.share > BEYOND) {
        fits = false;
        clash = { name: region.holds.name, ...beyond };
        why = `the ${region.holds.name} reaches ${mm(beyond.reach)} mm past it`;
      }
    }
    if (seats?.size && fits) moveEyes(hra, seats, resized?.fit);
    regions.push({ id: region.id, title: region.title, placed: fits, bones: bones.length, least, ...(posed && fits ? { posed: true, cut: posed.cut } : {}), ...(resized ? { resized } : {}), ...(seats?.size && fits ? { eyes: Math.max(...[...seats.values()].map((s) => s.by)) } : {}), ...(clash ? { clash } : {}) });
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
        ref: posed && fits ? `${REF}; turned at the joints here to follow the skin` : REF,
        ...(fits ? {} : { detached: true }),
      });
    }
  }
  return { add, regions, worst: worst.mean, fit };
}
