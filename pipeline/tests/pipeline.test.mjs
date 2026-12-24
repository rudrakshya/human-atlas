import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { systemFor } from '../classify.mjs';
import { cleanName, noteFor } from '../sources/hra-female.mjs';
import { parseName, loadLegSet } from '../sources/denver-female.mjs';
import { boneName, loadBones } from '../sources/bonehub-female.mjs';
import { fitSimilarity, applyToPoint, applyToGeometry, surfaceCentroid, insideTester, shareInside, gapBetween } from '../align.mjs';
import { resolveOrgans } from '../organs.mjs';
import { parseStl, toneOf } from '../lib/mesh.mjs';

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
    assert.match(noteFor(regions, true, ['no stomach']), /^This body has no skull, no stomach, no foot bones, and no muscles above the hips\./);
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
    assert.match(noteFor(tight.regions, true, ['no stomach']), /^This body has no stomach, no foot bones, and no muscles above the hips\. The arm and hand bones come from a scan in a different pose, and the skull does not fit around the brain, which comes from another donor, so they are not placed in the body\. Open them under Look closer\./);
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
