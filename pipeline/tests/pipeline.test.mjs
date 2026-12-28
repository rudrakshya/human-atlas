import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { systemFor } from '../classify.mjs';
import { cleanName, noteFor, SKIP_NODE } from '../sources/hra-female.mjs';
import { parseName, loadLegSet } from '../sources/denver-female.mjs';
import { boneName, fitWithin, loadBones } from '../sources/bonehub-female.mjs';
import { fitSimilarity, applyToPoint, applyToGeometry, surfaceCentroid, insideTester, shareInside, gapBetween, ballThrough, depthField, jointBetween, poseInside, ribCage, surfaceTips } from '../align.mjs';
import { cutFinger } from '../pose-limbs.mjs';
import { cartilageName, closest, loadTraced, pieces } from '../sources/scan-female.mjs';
import { eyeMove, moveGeo, seatEye } from '../seat-eyes.mjs';
import { resolveOrgans } from '../organs.mjs';
import { mergeGeometries, parseStl, toneOf } from '../lib/mesh.mjs';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);

// A box as an indexed mesh, optionally split into more triangles on one face.
function box([cx, cy, cz], [w, h, d]) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const positions = new Float32Array([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]);
  const indices = new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 1, 2, 6, 1, 6, 5, 3, 0, 4, 3, 4, 7]);
  return { positions, indices };
}

function binaryStl({ positions, indices }) {
  const tris = indices.length / 3;
  const buf = Buffer.alloc(84 + tris * 50);
  buf.writeUInt32LE(tris, 80);
  for (let t = 0; t < tris; t++) {
    for (let v = 0; v < 3; v++) {
      const i = indices[t * 3 + v] * 3;
      for (let k = 0; k < 3; k++) buf.writeFloatLE(positions[i + k], 84 + t * 50 + 12 + v * 12 + k * 4);
    }
  }
  return buf;
}

test('parts are sorted into the right body system', () => {
  assert.equal(systemFor(['femur'], ['femur', 'bone of free lower limb']), 'skeletal');
  assert.equal(systemFor(['left coronary artery'], ['left coronary artery']), 'cardiovascular');
  assert.equal(systemFor(['caudate lobe of liver'], ['caudate lobe of liver', 'liver']), 'digestive');
  assert.equal(systemFor(['anterior leaflet of mitral valve'], ['anterior leaflet of mitral valve']), 'cardiovascular');
});

test('colour families separate what a cut should show', () => {
  assert.equal(toneOf('cardiovascular', 'mitral valve'), 'valve');
  assert.equal(toneOf('cardiovascular', 'left pulmonary artery'), 'vein');
  assert.equal(toneOf('nervous', 'left lateral ventricle'), 'fluid');
  assert.equal(toneOf('nervous', 'right corpus callosum'), 'white');
  assert.equal(toneOf('urinary', 'left renal pyramid a'), 'kidney');
  assert.equal(toneOf('urinary', 'left major calyx'), 'urinary');
});

test('HuBMAP node names become readable names', () => {
  assert.equal(cleanName('VH_F_femur_L'), 'Left femur');
  assert.equal(cleanName('VH_F_renal_papilla_L_a'), 'Left renal papilla A');
  assert.equal(cleanName('Allen_putamen_R'), 'Right putamen');
  assert.equal(cleanName('VH_F_papillary_muscle_of_heart_antlat'), 'Anterolateral papillary muscle of heart');
  assert.equal(cleanName('VH_F_C1_segment_of_cervical_spinal_cord'), 'C1 segment of cervical spinal cord');
  assert.equal(cleanName('VH_F_jejenum'), 'Jejunum');
  assert.equal(cleanName('VH_F_right_optic_nerve'), 'Right optic nerve');
  assert.equal(cleanName('VH_F_gallbladder_'), 'Gallbladder');
  assert.equal(cleanName('VH_F_ginviva_of_upper_jaw'), 'Gingiva of upper jaw');
  assert.equal(cleanName('VH_F_set_of_lower_jaw_teeth'), 'Teeth of lower jaw');
  assert.equal(cleanName('VH_F_omentum'), 'Greater omentum');
  assert.equal(cleanName('VH_F_intervertebral_disk_of_axis'), 'Intervertebral disk of axis');
  assert.equal(cleanName('VH_F_parotid_gland_L'), 'Left parotid gland');
});

test('patches that lie on a part already there are left out, and the parts themselves are kept', () => {
  for (const id of ['VH_F_hepatic_flexure_of_colon', 'VH_F_splenic_flexure_of_colon', 'VH_F_bare_area_of_liver']) assert.match(id, SKIP_NODE);
  for (const id of ['VH_F_ascending_colon', 'VH_F_transverse_colon', 'VH_F_descending_colon', 'VH_F_sigmoid_colon']) assert.doesNotMatch(id, SKIP_NODE);
});

test('leg set file names give side, kind and name', () => {
  assert.deepEqual(parseName('VHF_Right_Muscle_RectusFemoris_smooth.stl'), { side: 'right', kind: 'muscle', name: 'rectus femoris' });
  assert.deepEqual(parseName('Left/Bones/VHF_Left_Bone_Femur.stl'), { side: 'left', kind: 'bone', name: 'femur' });
  assert.deepEqual(parseName('L_tibia.stl'), { side: 'left', kind: 'bone', name: 'tibia' });
  assert.equal(parseName('femur.stl').side, null);
});

test('a known rotation, scale and shift is recovered', () => {
  const pts = [[0.1, 0.9, 0.02], [-0.1, 0.9, 0.02], [0.11, 0.5, 0.06], [-0.11, 0.5, 0.06], [0.1, 0.3, 0.0], [-0.1, 0.3, 0.0], [0.13, 0.3, -0.02], [-0.13, 0.3, -0.02]];
  const c = Math.cos(0.7), s = Math.sin(0.7);
  // Scan space: millimetres, turned about two axes, shifted.
  const toScan = ([x, y, z]) => {
    const a = [c * x - s * z, y, s * x + c * z];
    return [1000 * a[0] + 250, 1000 * (c * a[1] - s * a[2]) - 40, 1000 * (s * a[1] + c * a[2]) + 900];
  };
  const fit = fitSimilarity(pts.map(toScan), pts);
  near(fit.s, 0.001, 1e-9);
  near(fit.rms, 0, 1e-9);
  const back = applyToPoint(fit, toScan([0.03, 0.7, -0.05]));
  near(back[0], 0.03, 1e-7); near(back[1], 0.7, 1e-7); near(back[2], -0.05, 1e-7);
});

test('a mirrored scan fits only with mirror on, and triangles are flipped back', () => {
  const pts = [[0.1, 0.9, 0.02], [-0.1, 0.8, 0.02], [0.11, 0.5, 0.06], [-0.12, 0.45, 0.04], [0.1, 0.3, 0.0], [-0.09, 0.2, 0.03]];
  const scan = pts.map(([x, y, z]) => [-x * 1000, y * 1000, z * 1000]);
  assert.ok(fitSimilarity(scan, pts).rms > 0.005);
  const fit = fitSimilarity(scan, pts, { mirror: true });
  near(fit.rms, 0, 1e-9);
  const moved = applyToGeometry(fit, box([0, 0, 0], [10, 10, 10]));
  assert.deepEqual([...moved.indices.slice(0, 3)], [0, 1, 2]);
});

test('surface centre does not depend on how a face is triangulated', () => {
  const plain = box([1, 2, 3], [2, 4, 6]);
  const c = surfaceCentroid([plain]);
  near(c[0], 1); near(c[1], 2); near(c[2], 3);
  // Same box with one extra vertex in the middle of the front face.
  const positions = new Float32Array([...plain.positions, 1, 2, 6]);
  const indices = new Uint32Array([...plain.indices.slice(0, 6), 4, 5, 8, 5, 6, 8, 6, 7, 8, 7, 4, 8, ...plain.indices.slice(12)]);
  const d = surfaceCentroid([{ positions, indices }]);
  near(d[0], 1); near(d[1], 2); near(d[2], 3);
});

test('binary STL files are read', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-stl-'));
  try {
    writeFileSync(join(dir, 'a.stl'), binaryStl(box([0, 0, 0], [2, 2, 2])));
    const g = parseStl(join(dir, 'a.stl'));
    assert.equal(g.indices.length, 36);
    assert.equal(g.positions.length, 108);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('organ views pick their parts and group them', () => {
  const rec = (id, name, system, tags) => ({ id, name, system, tags: new Set(tags) });
  const records = [
    rec('a', 'Mitral valve', 'cardiovascular', ['heart']),
    rec('b', 'Cavity of left ventricle', 'cardiovascular', ['heart']),
    rec('c', 'Left coronary artery', 'cardiovascular', ['left coronary artery']),
    rec('d', 'Femur', 'skeletal', ['femur']),
  ];
  const heart = resolveOrgans('male', records).find((o) => o.id === 'heart');
  assert.deepEqual(heart.parts.sort(), ['a', 'b', 'c']);
  assert.deepEqual(heart.groups.map((g) => [g.title, g.parts]), [['Valves', ['a']], ['Chambers and walls', ['b']], ['Coronary arteries', ['c']]]);
});

// The same shape as it would sit in a scan: millimetres, z up, facing the other way.
const toScan = (g, shear = 0) => {
  const positions = new Float32Array(g.positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [g.positions[i], g.positions[i + 1], g.positions[i + 2]];
    positions[i] = 1000 * x + 300 + shear * y * 200;
    positions[i + 1] = -1000 * z + 120;
    positions[i + 2] = 1000 * y - 50;
  }
  return { positions, indices: g.indices };
};

test('the leg set is fitted bone by bone, follows a re-posed leg, and is refused when a bone does not fit', async () => {
  const bones = { femur: [0.09, 0.7, 0.0], tibia: [0.1, 0.3, -0.01], fibula: [0.13, 0.3, -0.03], patella: [0.1, 0.5, 0.05] };
  const size = { femur: [0.04, 0.4, 0.04], tibia: [0.03, 0.35, 0.03], fibula: [0.012, 0.33, 0.012], patella: [0.04, 0.04, 0.02] };
  // In the body the shin is pushed 3 cm out to the side of where the scan has it.
  const reposed = (bone, g, sign) => {
    if (bone !== 'tibia' && bone !== 'fibula') return g;
    const positions = Float32Array.from(g.positions, (v, i) => (i % 3 === 0 ? v + 0.03 * sign : v));
    return { positions, indices: g.indices };
  };
  const hra = [];
  const make = (wrong) => {
    const shear = 0;
    const dir = mkdtempSync(join(tmpdir(), 'atlas-leg-'));
    for (const [side, sign, tag] of [['Left', 1, 'L'], ['Right', -1, 'R']]) {
      mkdirSync(join(dir, side));
      for (const [bone, c] of Object.entries(bones)) {
        // In the wrong set the femur is a different shape from the body's.
        const g = box([c[0] * sign, c[1], c[2]], wrong && bone === 'femur' ? [0.1, 0.25, 0.1] : size[bone]);
        if (!wrong) hra.push({ id: `VH_F_${bone}_${tag}`, name: `${side} ${bone}`, system: 'skeletal', geos: [reposed(bone, g, sign)] });
        writeFileSync(join(dir, side, `VHF_${side}_Bone_${bone}.stl`), binaryStl(toScan(g, shear)));
      }
      writeFileSync(join(dir, side, `VHF_${side}_Muscle_RectusFemoris.stl`), binaryStl(toScan(box([0.09 * sign, 0.7, 0.04], [0.04, 0.3, 0.02]), shear)));
      writeFileSync(join(dir, side, `VHF_${side}_Muscle_Soleus.stl`), binaryStl(toScan(box([0.1 * sign, 0.3, -0.04], [0.04, 0.2, 0.02]), shear)));
    }
    return dir;
  };

  const good = make(false);
  const bad = make(true);
  try {
    hra.push({ id: 'VH_F_rectus_femoris_L', name: 'Left rectus femoris', system: 'muscular', geos: [box([0, 0, 0], [1, 1, 1])] });
    const { add, replace } = await loadLegSet(good, hra);
    assert.deepEqual(add.map((r) => r.id).sort(), ['DU_L_rectus_femoris', 'DU_L_soleus', 'DU_R_rectus_femoris', 'DU_R_soleus']);
    assert.deepEqual(replace, ['VH_F_rectus_femoris_L']);
    // The thigh muscle stays with the femur; the calf muscle moves out with the shin.
    const thigh = surfaceCentroid(add.find((r) => r.id === 'DU_L_rectus_femoris').geos);
    near(thigh[0], 0.09, 2e-3); near(thigh[1], 0.7, 2e-3); near(thigh[2], 0.04, 2e-3);
    const calf = surfaceCentroid(add.find((r) => r.id === 'DU_R_soleus').geos);
    near(calf[0], -0.13, 2e-3); near(calf[1], 0.3, 2e-3); near(calf[2], -0.04, 2e-3);
    await assert.rejects(() => loadLegSet(bad, hra), /does not line up/);
  } finally {
    rmSync(good, { recursive: true, force: true });
    rmSync(bad, { recursive: true, force: true });
  }
});

test('leg set file names are read, with the source\'s spelling slips fixed', () => {
  assert.deepEqual(parseName('Right/VHF_Right_Muscle_Semitendonosus_smooth.stl'), { side: 'right', kind: 'muscle', name: 'semitendinosus' });
  assert.deepEqual(parseName('Left/VHF_Left_Muscle_BicepsFemorisLong_smooth.stl'), { side: 'left', kind: 'muscle', name: 'biceps femoris, long head' });
  assert.deepEqual(parseName('Right/VHF_Right_Muscle_BicepsFemorisLongHead_smooth.stl'), { side: 'right', kind: 'muscle', name: 'biceps femoris, long head' });
  assert.deepEqual(parseName('Left/VHF_Left_Bone_Calcaneous_smooth.stl'), { side: 'left', kind: 'bone', name: 'calcaneus' });
});

test('bone set file names become readable names', () => {
  assert.equal(boneName('RIB_5_LEFT.stl'), 'left fifth rib');
  assert.equal(boneName('PHALANGE_HAND_1_RIGHT'), 'bones of right thumb');
  assert.equal(boneName('PHALANGE_FOOT_5_LEFT'), 'bones of left little toe');
  assert.equal(boneName('METATARSAL_1_LEFT'), 'left first metatarsal');
  assert.equal(boneName('SKULL_MANDIBLE'), 'mandible');
  assert.equal(boneName('VERTEBRA_T12'), 'thoracic vertebra 12');
  assert.equal(boneName('MEDIAL_CUNEIFORM_RIGHT'), 'right medial cuneiform');
});

test('a point is told apart inside and outside a closed surface', () => {
  const inside = insideTester([box([0, 0, 0], [2, 2, 2])], 0.5);
  assert.equal(inside(0.3, -0.2, 0.1), true);
  assert.equal(inside(1.4, 0, 0), false);
  assert.equal(inside(0.3, 0.2, 1.5), false);
  near(shareInside(box([0.9, 0, 0], [0.6, 0.2, 0.2]), inside, 100), 0.5);
});

test('the bone set is placed by its spine, and bones outside the skin are kept out of the body', async () => {
  // Six "vertebrae" stacked off-centre, so only one facing direction fits.
  const spine = [1, 2, 3, 4, 5, 6].map((n) => ({ n, g: box([0.004 * n, 1 + 0.03 * n, -0.05 + 0.002 * n * n], [0.04 + 0.002 * n, 0.02, 0.05]) }));
  const hra = spine.map(({ n, g }) => ({ id: `VH_F_lumbar_vertebra_${n}`, name: `Lumbar vertebra ${n}`, system: 'skeletal', geos: [g] }));
  hra.push({ id: 'VH_F_skin', name: 'Skin', system: 'integumentary', geos: [box([0, 1.1, 0], [0.4, 0.6, 0.3])] });
  const dir = mkdtempSync(join(tmpdir(), 'atlas-bones-'));
  try {
    for (const folder of ['SPINAL_COLUMN', 'THORAX', 'UPPER_EXTREMITY_LEFT']) mkdirSync(join(dir, folder));
    for (const { n, g } of spine) writeFileSync(join(dir, 'SPINAL_COLUMN', `VERTEBRA_L${n}.stl`), binaryStl(toScan(g)));
    writeFileSync(join(dir, 'THORAX', 'RIB_1_LEFT.stl'), binaryStl(toScan(box([0.1, 1.2, 0.02], [0.1, 0.02, 0.1]))));
    writeFileSync(join(dir, 'UPPER_EXTREMITY_LEFT', 'HUMERUS_LEFT.stl'), binaryStl(toScan(box([0.3, 1.1, 0], [0.04, 0.3, 0.04]))));
    const { add, regions } = await loadBones(dir, hra);
    const rib = add.find((r) => r.id === 'BH_RIB_1_LEFT');
    assert.equal(rib.detached, undefined);
    const c = surfaceCentroid(rib.geos);
    near(c[0], 0.1, 1e-3); near(c[1], 1.2, 1e-3); near(c[2], 0.02, 1e-3);
    assert.equal(add.find((r) => r.id === 'BH_HUMERUS_LEFT').detached, true);
    assert.deepEqual(regions.map((r) => [r.id, r.placed]), [['thorax', true], ['arm_left', false]]);
    assert.match(noteFor(regions, true), /^This body has no skull, no stomach, no food pipe, no foot bones, and no muscles above the hips\./);
    assert.match(noteFor(regions, true), /The arm and hand bones come from a scan in a different pose/);
    assert.match(noteFor([...regions, { id: 'foot_left', placed: false }], true), /The arm, hand and foot bones come from/);
    assert.match(noteFor(null, false), /no skull or rib bones/);

    // A skull is placed only if the brain fits inside it.
    mkdirSync(join(dir, 'SKULL'));
    writeFileSync(join(dir, 'SKULL', 'SKULL_CRANIAL_MAXILLA.stl'), binaryStl(toScan(box([0, 1.3, 0], [0.1, 0.1, 0.1]))));
    const brain = (centre, size) => ({ id: 'Allen_cortex', name: 'Cortex', system: 'nervous', geos: [box(centre, [size, size, size])] });
    const snug = await loadBones(dir, [...hra, brain([0, 1.3, 0], 0.06)]);
    assert.equal(snug.regions.find((r) => r.id === 'skull').placed, true);
    assert.equal(snug.add.find((r) => r.id === 'BH_SKULL_CRANIAL_MAXILLA').detached, undefined);
    const tight = await loadBones(dir, [...hra, brain([0.03, 1.3, 0], 0.08)]);
    const skull = tight.regions.find((r) => r.id === 'skull');
    assert.equal(skull.placed, false);
    near(skull.clash.share, 0.5, 1e-9);
    // Measured along the line from the brain's centre: its corner is 20 mm past the wall on x, so 20 mm times root 3 along the diagonal.
    near(skull.clash.reach, 0.02 * Math.sqrt(3), 1e-6);
    assert.equal(tight.add.find((r) => r.id === 'BH_SKULL_CRANIAL_MAXILLA').detached, true);
    assert.match(noteFor(tight.regions, true), /^This body has no stomach, no food pipe, no foot bones, and no muscles above the hips\. The arm and hand bones come from a scan in a different pose, and the skull does not fit around the brain, which comes from another donor, so they are not placed in the body\. Open them under Look closer\./);
    assert.match(noteFor([skull], true), /The skull does not fit around the brain, which comes from another donor, so it is not placed in the body\. Open it under Look closer\./);
    // With no brain to check against, the skull is placed as before.
    assert.equal((await loadBones(dir, hra)).regions.find((r) => r.id === 'skull').placed, true);

    // A spine whose bones are not where their names say is refused outright.
    for (const { n } of spine) writeFileSync(join(dir, 'SPINAL_COLUMN', `VERTEBRA_L${n}.stl`), binaryStl(toScan(spine[6 - n].g)));
    await assert.rejects(() => loadBones(dir, hra), /does not line up/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the gap between two surfaces is measured to the surface, not only to its corners', () => {
  const a = box([0, 0, 0], [1, 1, 1]);
  const b = box([0, 0, 0.002], [1, 1, 1]);
  const gap = gapBetween(a, b);
  assert.ok(gap.mean < 0.003, `mean gap ${gap.mean}`);
});

// A tube of rings along a line, closed at both ends; `wide(t)` is its thickness from 0 to 1.
function tube(from, to, wide, rings = 40, sides = 12) {
  const along = to.map((v, k) => v - from[k]);
  const length = Math.hypot(...along), u = along.map((v) => v / length);
  const a = Math.abs(u[2]) < 0.9 ? [-u[1], u[0], 0] : [1, 0, 0];
  const n = Math.hypot(...a), e = a.map((v) => v / n);
  const f = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]];
  const positions = [], indices = [];
  for (let r = 0; r <= rings; r++) for (let s = 0; s < sides; s++) {
    const t = r / rings, q = (2 * Math.PI * s) / sides, w = wide(t);
    for (let k = 0; k < 3; k++) positions.push(from[k] + along[k] * t + w * (Math.cos(q) * e[k] + Math.sin(q) * f[k]));
  }
  for (let r = 0; r < rings; r++) for (let s = 0; s < sides; s++) {
    const p = r * sides + s, q = r * sides + ((s + 1) % sides);
    indices.push(p, q, p + sides, q, q + sides, p + sides);
  }
  const tip = positions.length / 3;
  positions.push(...from, ...to);
  for (let s = 0; s < sides; s++) {
    indices.push(tip, (s + 1) % sides, s);
    indices.push(tip + 1, rings * sides + s, rings * sides + ((s + 1) % sides));
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}
const corners = ({ positions: p }) => Array.from({ length: p.length / 3 }, (_, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
const between = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('a limb scanned bent is turned at its joints to follow a straight skin, and its bones keep their size', () => {
  // The skin is an arm held out sideways and down; the bones hang straight down with the elbow bent forwards.
  const shoulder = [0.1, 1.3, 0], out = [0.6, -0.8, 0];
  const place = (d) => shoulder.map((v, k) => v + out[k] * d);
  const skin = tube(place(-0.04), place(0.6), () => 0.035);
  const elbow = [0.1, 1.02, 0], hand = [0.1, 1.02, 0.26];
  const upper = tube(shoulder, elbow, () => 0.01), lower = tube(elbow, hand, () => 0.008);
  const chain = [
    { id: 'upper', points: corners(upper), pivot: shoulder, limit: 1.8 },
    { id: 'lower', parent: 'upper', points: corners(lower), pivot: elbow, limit: 2.2, aims: [{ point: hand, target: place(0.54) }] },
  ];
  const pose = poseInside(chain, depthField(skin), { starts: [{}, { lower: [1, 0, 0] }, { lower: [-1, 0, 0] }] });
  const [a, b] = [applyToGeometry(pose.get('upper'), upper), applyToGeometry(pose.get('lower'), lower)];
  const inside = insideTester(skin);
  assert.ok(shareInside(a, inside) > 0.98 && shareInside(b, inside) > 0.98);
  assert.ok(between(applyToPoint(pose.get('lower'), hand), place(0.54)) < 0.01);
  // The joint holds and nothing is stretched.
  near(between(applyToPoint(pose.get('upper'), elbow), applyToPoint(pose.get('lower'), elbow)), 0, 1e-9);
  for (const [before, after] of [[upper, a], [lower, b]]) {
    const p = corners(before), q = corners(after);
    for (const [i, k] of [[0, p.length - 1], [5, 200], [40, 333]]) near(between(q[i], q[k]), between(p[i], p[k]), 1e-6);
  }
});

test('a rolling bone turns only about its own line', () => {
  const pose = poseInside([{ id: 'r', points: [[0, 0, 0.1]], pivot: [0, 0, 0], axis: [0, 0, 3], limit: 3, aims: [{ point: [0.1, 0, 0.1], target: [0, 0.1, 0.1] }] }], () => 1);
  near(pose.get('r').turned, Math.PI / 2, 0.02);
  const still = applyToPoint(pose.get('r'), [0, 0, 0.1]);
  near(still[0], 0); near(still[1], 0); near(still[2], 0.1);
});

test('the ball of a joint, the tips of a skin and the wall of a rib cage are found', () => {
  const ball = ballThrough([[1.02, 2, 3], [0.98, 2, 3], [1, 2.02, 3], [1, 2, 2.98], [1, 1.98, 3]]);
  near(ball.radius, 0.02, 1e-6); near(ball.centre[1], 2, 1e-6);
  const limb = tube([0, 0, 0], [0, 0.5, 0], (t) => 0.02 * Math.sqrt(1.02 - t));
  const tips = surfaceTips(limb, [0, 0, 0]);
  assert.ok(between(tips[0].at, [0, 0.5, 0]) < 0.004);
  const chest = ribCage(tube([0, 1, 0], [0, 1.3, 0], () => 0.1, 40, 72));
  near(chest(0.15, 1.1, 0), 0.05, 0.002);
  assert.ok(chest(0.05, 1.1, 0) < 0);
});

test('a finger given as one mesh is cut at its two joints', () => {
  // Thick ends and thin shafts: joints at 50% and 78% of the way along.
  const wide = (t) => 0.004 + 0.003 * Math.max(Math.exp(-(((t - 0.02) / 0.07) ** 2)), Math.exp(-(((t - 0.5) / 0.07) ** 2)), 0.8 * Math.exp(-(((t - 0.78) / 0.05) ** 2)));
  const finger = tube([0, 0, 0], [0, -0.09, 0], wide, 120, 16);
  const { bones, joints } = cutFinger(finger, [0, 0.001, 0], 2);
  assert.equal(bones.length, 3);
  assert.equal(bones.reduce((n, g) => n + g.indices.length, 0), finger.indices.length);
  near(joints[0][1], -0.045, 0.006); near(joints[1][1], -0.07, 0.006);
});

test('a brain slightly too big or off centre is made to fit its skull, and one far too big is refused', () => {
  const egg = (r, at = 0) => tube([at, -r, 0], [at, r, 0], (t) => r * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), 80, 96);
  const skull = egg(0.08);
  const big = fitWithin(egg(0.0815), skull);
  assert.ok(big.scale < 1 && big.scale >= 0.95 && big.showing <= 0.001);
  // Merely off centre: moved back, at its full size.
  const aside = fitWithin(egg(0.077, 0.005), skull);
  assert.equal(aside.scale, 1);
  assert.ok(aside.move[0] <= -0.002 && aside.showing <= 0.001);
  assert.equal(fitWithin(egg(0.1), skull), null);
});

test('the note says which bones were turned and what was resized', () => {
  const regions = [
    { id: 'skull', placed: true, resized: { name: 'brain', scale: 0.97 }, eyes: 0.0151 }, { id: 'thorax', placed: true },
    { id: 'arm_left', placed: true, posed: true }, { id: 'arm_right', placed: true, posed: true, cut: true },
    { id: 'foot_left', placed: true, posed: true }, { id: 'foot_right', placed: true, posed: true },
  ];
  assert.equal(noteFor(regions, true), 'This body has no stomach, no food pipe, and no muscles above the hips. Its arm, hand and foot bones were scanned in another pose and turned at the joints to follow the skin. The scan cut off the right elbow, so there is a gap there. The brain comes from another donor and was made 3% smaller to fit the skull. The eyes were moved about 1.5 cm to sit in the skull\'s sockets. Nothing was invented to fill the gaps.');
  assert.doesNotMatch(noteFor(regions.map(({ cut, ...r }) => r), true), /elbow/);
});

test('an eye set off its socket is moved in whole, and its nerve still ends where the brain is', () => {
  // The socket is a box of bone, 36 mm wide inside, open to the front.
  const wall = [
    [[-0.02, 0, -0.012], [0.004, 0.044, 0.036]], [[0.02, 0, -0.012], [0.004, 0.044, 0.036]],
    [[0, -0.02, -0.012], [0.036, 0.004, 0.036]], [[0, 0.02, -0.012], [0.036, 0.004, 0.036]], [[0, 0, -0.032], [0.044, 0.044, 0.004]],
  ].map(([c, s]) => box(c, s));
  const skull = { positions: Float32Array.from(wall.flatMap((g) => Array.from(g.positions))), indices: Uint32Array.from(wall.flatMap((g, k) => Array.from(g.indices, (i) => i + k * (wall[0].positions.length / 3)))) };
  const off = [0.006, 0.008, 0];
  const ball = tube([off[0], off[1], -0.012], [off[0], off[1], 0.012], (t) => 0.012 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), 40, 24);
  const cord = tube([off[0], off[1], -0.022], [off[0], off[1], 0], () => 0.002);
  const seat = seatEye({ ball: [ball], cords: [cord], skull, depth: (x, y, z) => 0.03 - z });
  assert.ok(seat.was < 0 && seat.room > 0.003);
  const moved = moveGeo(ball, () => seat.front);
  near(between(corners(moved)[30], corners(moved)[600]), between(corners(ball)[30], corners(ball)[600]), 1e-6);
  const brain = { R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], s: 1, t: [0, -0.004, 0], mirror: false };
  near(eyeMove(seat, [0, 0, -0.05], brain, -0.04)[1], -0.004);
  near(eyeMove(seat, [0, 0, 0.01], brain, -0.04)[0], seat.front[0]);
  // With solid bone all round there is no socket to move into.
  assert.equal(seatEye({ ball: [ball], cords: [cord], skull: box([0, 0, 0], [0.2, 0.2, 0.2]), depth: () => 0.02 }), null);
});

test('the note says which parts were traced, and which of them are only in their own view', () => {
  const regions = ['skull', 'thorax', 'arm_left', 'arm_right', 'foot_left', 'foot_right'].map((id) => ({ id, placed: true }));
  const note = noteFor(regions, true, { placed: ['rib cartilages', 'deep back muscles'], apart: ['stomach', 'chewing muscles'] });
  assert.equal(note, 'This body has no food pipe, and no muscles above the hips other than deep ones in the back. Its rib cartilages, deep back muscles, stomach and chewing muscles were traced by software from her CT scan, not checked by a medical professional. The stomach and chewing muscles do not fit among the other parts, so open them under Look closer. Nothing was invented to fill the gaps.');
  assert.match(noteFor(regions, true, { placed: [], apart: [], pipe: true }), /no food pipe.* Two pieces of a food pipe could be traced as well\. .*only in the eating journey\. Nothing was invented/);
  assert.match(noteFor(regions, true, { placed: [], apart: ['stomach'] }), /The stomach does not fit among the other parts, so open it under/);
});

test('a mesh is parted into its separate pieces, and the gap between two is found', () => {
  const big = box([0, 0, 0], [0.02, 0.02, 0.02]), small = box([0.024, 0, 0], [0.02, 0.01, 0.01]);
  small.indices = small.indices.slice(0, 33); // one triangle fewer, so the order is known
  const got = pieces(mergeGeometries([small, big]));
  assert.deepEqual(got.map((g) => g.indices.length), [36, 33]);
  near(surfaceCentroid([got[0]])[0], 0, 1e-6);
  near(closest(got[0], got[1]), 0.004, 1e-3);
  assert.equal(closest(big, box([0.1, 0, 0], [0.02, 0.02, 0.02])), Infinity);
});

test('a rib cartilage is named after the ribs that end on it', () => {
  assert.equal(cartilageName([['left', 1]]), 'left first costal cartilage');
  assert.equal(cartilageName([['left', 6], ['right', 6], ['left', 10]]), 'joined costal cartilages of the sixth to tenth ribs');
  assert.equal(cartilageName([['right', 7], ['right', 8]]), 'joined costal cartilages of the right seventh to eighth ribs');
});

test('traced parts are used only if known organs land right, and each is checked against what it joins', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-trace-'));
  const fit = { R: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], s: 0.001, t: [-0.3, 0.05, 0.12], mirror: false };
  const shapes = {
    'total/liver': box([-0.05, 1.1, 0], [0.1, 0.08, 0.08]), 'total/spleen': box([0.1, 1.1, -0.05], [0.04, 0.06, 0.04]),
    'total/costal_cartilages': box([0.05, 1.2, 0.08], [0.04, 0.01, 0.01]),
    'total/autochthon_left': box([0.03, 1.1, -0.08], [0.03, 0.3, 0.03]),
    'total/autochthon_right': box([-0.2, 1.1, -0.08], [0.03, 0.3, 0.03]), // half out of the skin
    'total/stomach': box([0.05, 1.05, 0.03], [0.06, 0.06, 0.06]),
    'head_muscles/masseter_left': box([0.052, 1.35, 0], [0.01, 0.04, 0.02]),
    'head_muscles/masseter_right': box([-0.075, 1.35, 0], [0.01, 0.04, 0.02]), // 2 cm from the skull
  };
  const rec = (id, system, geo, tags = []) => ({ id, name: id, system, tags: new Set(tags), geos: [geo] });
  const body = [
    rec('VH_F_skin', 'integumentary', box([0, 1.1, 0], [0.4, 0.7, 0.3])),
    rec('VH_F_quadrate_lobe', 'digestive', shapes['total/liver']), rec('VH_F_tip_of_spleen', 'lymphatic', shapes['total/spleen']),
    rec('BH_RIB_3_LEFT', 'skeletal', box([0.082, 1.2, 0.08], [0.02, 0.01, 0.01])),
    rec('VH_F_duodenum_superior', 'digestive', box([0.01, 1.05, 0.03], [0.018, 0.02, 0.02])),
    rec('BH_SKULL', 'skeletal', box([0, 1.35, 0], [0.09, 0.09, 0.09]), ['bonehub:skull']),
  ];
  try {
    for (const folder of ['total', 'head_muscles']) mkdirSync(join(dir, folder));
    for (const [file, g] of Object.entries(shapes)) writeFileSync(join(dir, `${file}.stl`), binaryStl(toScan(g)));
    const { add, placed, apart } = loadTraced(dir, body, fit);
    assert.deepEqual(add.map((r) => [r.name, Boolean(r.detached)]), [
      ['left third costal cartilage', false], ['left deep back muscles', false], ['stomach', true], ['left masseter', true],
    ]);
    assert.deepEqual([placed, apart], [['rib cartilages', 'deep back muscles'], ['stomach', 'chewing muscles']]);
    const c = surfaceCentroid(add[0].geos);
    near(c[0], 0.05, 1e-6); near(c[1], 1.2, 1e-6); near(c[2], 0.08, 1e-6);
    // The stomach has its view, with the bowel it opens into.
    const names = body.map((r) => (r.id === 'VH_F_duodenum_superior' ? { ...r, name: 'Superior part of duodenum' } : r));
    const view = resolveOrgans('female', [...names, ...add]).find((o) => o.id === 'stomach');
    assert.deepEqual(view.groups.map((g) => g.parts), [['CT_stomach'], ['VH_F_duodenum_superior']]);

    // If the liver traced from the same scan lands elsewhere, nothing is used.
    writeFileSync(join(dir, 'total', 'liver.stl'), binaryStl(toScan(box([-0.05, 1.13, 0], [0.1, 0.08, 0.08]))));
    assert.throws(() => loadTraced(dir, body, fit), /liver is .* mm off/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
