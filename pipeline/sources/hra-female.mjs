// The female body: HuBMAP Human Reference Atlas, "Visible Human Female, United"
// (3d-vh-f-united.glb). One record per mesh node. The file is already in
// metres with y up, +x the body's left and +z forwards, centred on the origin.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readGlb, weld, simplify, toneOf } from '../lib/mesh.mjs';

const SOURCE = 'HuBMAP Human Reference Atlas, 3D Reference Object Library, Visible Human Female United v1.5 (brain regions from the Allen Human Reference Atlas), CC BY 4.0. Meshes simplified, renamed and regrouped.';
const BONE_SOURCE = 'Skull, rib, arm and foot bones from BoneHub, Visible-Human-3d-Models (Alavi and Asseln, 2026), CC BY 4.0, placed by fitting its spine on the HuBMAP spine.';
const LEG_SOURCE = 'Leg muscles from the University of Denver Center for Orthopaedic Biomechanics, 3D Models of the Visible Human Female (Andreassen and colleagues, Scientific Data 10:34, 2023), CC BY 4.0, fitted bone by bone on the HuBMAP leg and re-posed to follow it.';
const TRACE_SOURCE = 'Rib cartilages, deep back muscles, stomach and chewing muscles traced by TotalSegmentator (Wasserthal and colleagues, 2023) from the CT scan published by BoneHub, CC BY 4.0; not checked by a medical professional.';

export const meta = {
  body: 'female',
  title: 'Female',
  source: SOURCE,
  note: '',
  budget: { keep: 1200, ratio: 0.18 },
};

const REF = 'HuBMAP Human Reference Atlas, Visible Human Female';

// Parts HuBMAP published after the united file used here (v1.5). Its later
// united files drop the ischium and pubis, so v1.5 stays the base and these
// come from their own files, which sit in the same place in space. `system`
// says where they go; `under` is the trail shown above the part's own.
const EXTRAS = [
  { file: '3d-vh-f-mouth.glb', system: 'digestive', under: 'Mouth' },
  { file: '3d-vh-f-intervertebral-disk.glb', system: 'connective', under: 'Vertebral column' },
  // Lies in front of the intestines, so it goes with the tissues that are off at first.
  { file: '3d-vh-f-omentum.glb', system: 'connective', under: 'Abdomen', tone: 'fat' },
  // These two replace the tonsils of the united file, which sat 25 mm too far forward.
  { file: '3d-vh-f-palatine-tonsil-l.glb', system: 'lymphatic' },
  { file: '3d-vh-f-palatine-tonsil-r.glb', system: 'lymphatic' },
];
const EXTRA_REF = 'HuBMAP Human Reference Atlas, Visible Human Female, single-organ files';
// Some of these are far denser than a screen can show (the lower gum alone has 739,000 triangles).
const EXTRA_MAX = 24000;

// Second-level group in the file -> body system here.
const GROUP_SYSTEM = {
  vh_f_skin: 'integumentary',
  vh_f_eyes: 'sensory',
  vh_f_palatine_tonsil: 'lymphatic',
};
const TOP_SYSTEM = {
  vh_f_integumentary_system: 'integumentary',
  vh_f_nervous_system: 'nervous',
  vh_f_muscular_system: 'muscular',
  vh_f_reproductive_system: 'reproductive',
  vh_f_digestive_system: 'digestive',
  vh_f_urinary_system: 'urinary',
  vh_f_circulatory_system: 'cardiovascular',
  vh_f_respiratory_system: 'respiratory',
  vh_f_lymphatic_system: 'lymphatic',
  vh_f_skeletal_system: 'skeletal',
};

// Left out: a full-term placenta (this is not a pregnant body), a single
// enlarged teaching model of a lymph node, and patches that only mark a
// region on the surface of a bone or organ that is already there. The two bends
// of the colon are such patches too: each lies within half a millimetre of the
// parts it joins, which meet without it, and the two surfaces show through each other.
const SKIP_GROUP = /^(vh_f_placenta|yao_lymph_node)$/;
export const SKIP_NODE = /(flexure_of_colon|condyle_of|_condyle_|enthesis|perichondular_surface|trochlear_groove|distal_most_point|intercondylar_fossa|impression_of_liver|bare_area_of_liver|diaphragmatic_surface_of_liver|porta_hepatis|capsule_of_the_liver)/;

const TYPOS = [
  [/jejenum/g, 'jejunum'], [/ucinate/g, 'uncinate'], [/fibria/g, 'fimbria'], [/epiglotic/g, 'epiglottic'],
  [/opthalmic/g, 'ophthalmic'], [/heptopancreatic/g, 'hepatopancreatic'], [/segmennt/g, 'segment'], [/segm$/g, 'segment'],
  [/caecum/g, 'cecum'], [/ginviva/g, 'gingiva'],
  [/^set of (upper|lower) jaw teeth$/, 'teeth of $1 jaw'], [/^omentum$/, 'greater omentum'], [/corneo scleral/g, 'corneoscleral'], [/^ileum terminal$/, 'terminal ileum'],
  [/^duodenum (superior|descending|horizontal|ascending)$/, '$1 part of duodenum'],
  [/^(.*) (compact|spongy) bone$/, '$1, $2 bone'], [/^lungs$/, 'lung'], [/^eyes$/, 'eye'],
  [/^r lung (\w+) lobe$/, '$1 lobe of right lung'], [/^l lung (\w+) lobe$/, '$1 lobe of left lung'],
  [/^brain hemisphere$/, 'hemisphere of brain'], [/^hilum$/, 'hilum of lung'], [/^hilum (upper|lower|middle)$/, '$1 hilum of lung'],
  [/^dura mater$/, 'dura mater of optic nerve'], [/\bhth\b/, 'hypothalamus'], [/^(bronchi|tertiary bronchi|secondary bronchi)$/, '$1'],
];
const POSITION = { ant: 'anterior', pos: 'posterior', med: 'medial', antlat: 'anterolateral', posmed: 'posteromedial', sup: 'upper', inf: 'lower', frontal: 'frontal' };

/** `VH_F_renal_papilla_L_a` -> `Left renal papilla A`. */
export function cleanName(node) {
  let s = node.replace(/^(VH_F|VH_M|Allen|Yao)_/, '').replace(/_+$/, '');
  let side = '', index = '', where = '';
  let m;
  if ((m = /_([a-k])$/.exec(s))) { index = ` ${m[1].toUpperCase()}`; s = s.slice(0, m.index); }
  if ((m = /_(ant|pos|med|antlat|posmed|sup|inf|frontal)$/.exec(s))) { where = POSITION[m[1]]; s = s.slice(0, m.index); }
  if ((m = /_(L|R|left|right)$/.exec(s))) { side = /^(L|left)$/.test(m[1]) ? 'left' : 'right'; s = s.slice(0, m.index); }
  if ((m = /_(ant|pos|med|antlat|posmed|sup|inf|frontal)$/.exec(s)) && !where) { where = POSITION[m[1]]; s = s.slice(0, m.index); }
  s = s.replace(/([a-z])1$/, '$1').replace(/_/g, ' ').trim().toLowerCase();
  for (const [re, to] of TYPOS) s = s.replace(re, to);
  s = s.replace(/\b([ctls])(\d{1,2})\b/g, (_, a, b) => a.toUpperCase() + b);
  if (side && / lobe of (left|right) lung$/.test(s)) side = '';
  if (side && !/\b(left|right)\b/i.test(s)) s = `${side} ${s}`;
  if (where) s = /\b(left|right) /i.test(s) ? s.replace(/\b(left|right) /i, (x) => `${x}${where} `) : `${where} ${s}`;
  s = (s + index).replace(/\s+/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function systemOf(path, name) {
  const lower = name.toLowerCase();
  const top = TOP_SYSTEM[path[1]] ?? 'connective';
  const group = GROUP_SYSTEM[path[2]];
  if (group) return group;
  if (top === 'skeletal' && /ligament|meniscus|articular cartilage/.test(lower)) return 'connective';
  if (top === 'muscular' && /tendon/.test(lower)) return 'connective';
  return top;
}

export async function load(rawDir) {
  const open = async (...path) => (await readGlb(join(rawDir, 'hra', ...path))).getRoot().listScenes()[0].listChildren();
  const records = [];
  const names = new Map();

  // `path` holds the tags (lower-case node names); `trail` the readable names.
  // `extra` is set for the parts that come from files of their own.
  const walk = (node, path, trail, extra) => {
    const raw = node.getName();
    const here = [...path, raw.toLowerCase()];
    if (SKIP_GROUP.test(raw.toLowerCase())) return;
    const mesh = node.getMesh();
    if (mesh && !SKIP_NODE.test(raw)) {
      const world = node.getWorldMatrix();
      const geos = mesh.listPrimitives().map((prim) => {
        const src = prim.getAttribute('POSITION').getArray();
        const positions = new Float32Array(src.length);
        for (let i = 0; i < src.length; i += 3) {
          const x = src[i], y = src[i + 1], z = src[i + 2];
          positions[i] = world[0] * x + world[4] * y + world[8] * z + world[12];
          positions[i + 1] = world[1] * x + world[5] * y + world[9] * z + world[13];
          positions[i + 2] = world[2] * x + world[6] * y + world[10] * z + world[14];
        }
        const idx = prim.getIndices();
        const indices = idx ? Uint32Array.from(idx.getArray()) : Uint32Array.from({ length: src.length / 3 }, (_, i) => i);
        const geo = weld(positions, indices);
        const count = indices.length / 3;
        return extra && count > EXTRA_MAX ? simplify(geo, { keep: EXTRA_MAX, ratio: EXTRA_MAX / count }) : geo;
      });
      if (extra) {
        // Replaces a part of the same id, rather than standing beside it.
        const old = records.findIndex((r) => r.id === raw);
        if (old >= 0) { names.delete(records[old].name); records.splice(old, 1); }
      }
      let name = cleanName(raw);
      const seen = names.get(name) ?? 0;
      names.set(name, seen + 1);
      if (seen) name = `${name} (${seen + 1})`;
      const system = extra?.system ?? systemOf(here, name);
      const inBreast = here.includes('vh_f_mammary_gland');
      if (inBreast && /\bfat$/.test(name)) name = name.replace(/fat$/, 'breast fat');
      // The first two levels are the body and the system; the rest place the part.
      const where = extra ? [...(extra.under ? [extra.under] : []), ...trail.filter((t) => t !== extra.under)] : trail.slice(2);
      records.push({
        id: raw,
        name,
        system,
        // Breast tissue sits under Skin, as in the source, and is drawn in the Breast view.
        tone: extra?.tone ?? (inBreast
          ? (/fat/.test(name) ? 'fat' : /ligament/.test(name) ? 'tendon' : 'reproductive')
          : system === 'urinary' || system === 'nervous' ? toneOf(system, name) : toneOf(system, [...where, name].join(' '))),
        trail: where,
        tags: new Set(here),
        geos,
        ref: extra ? EXTRA_REF : REF,
      });
    }
    const next = [...trail, cleanName(raw)];
    for (const child of node.listChildren()) walk(child, here, next, extra);
  };
  for (const root of await open('3d-vh-f-united.glb')) walk(root, [], []);
  let extras = 0;
  for (const extra of EXTRAS) {
    if (!existsSync(join(rawDir, 'hra', 'extra', extra.file))) { console.log(`  female: no data/raw/hra/extra/${extra.file}, so that part is left out`); continue; }
    for (const root of await open('extra', extra.file)) walk(root, [], [], extra);
    extras++;
  }

  // Stand the body on the floor, as the male body does.
  const skin = records.find((r) => r.id === 'VH_F_skin');
  let floor = Infinity;
  for (const g of (skin ?? records[0]).geos) for (let i = 1; i < g.positions.length; i += 3) floor = Math.min(floor, g.positions[i]);
  for (const r of records) for (const g of r.geos) for (let i = 1; i < g.positions.length; i += 3) g.positions[i] -= floor;

  // Optional extras from two other reconstructions of the same donor. Each is
  // fitted on bones the HuBMAP body already has, and left out if it does not fit.
  const sources = [SOURCE];
  let all = records;
  const bonehub = join(rawDir, 'bonehub');
  let regions = null, scanFit = null;
  if (existsSync(bonehub)) {
    try {
      const { loadBones } = await import('./bonehub-female.mjs');
      const got = await loadBones(bonehub, records);
      all = [...all, ...got.add];
      regions = got.regions;
      scanFit = got.fit;
      sources.push(BONE_SOURCE);
    } catch (err) {
      console.log(`  female: ${err.message}`);
    }
  } else console.log('  female: no data/raw/bonehub folder, so skull, rib, arm and foot bones are left out');

  const denver = join(rawDir, 'denver');
  let legs = false;
  if (existsSync(denver)) {
    try {
      const { loadLegSet } = await import('./denver-female.mjs');
      const { add, replace } = await loadLegSet(denver, records);
      all = [...all.filter((r) => !replace.includes(r.id)), ...add];
      legs = true;
      sources.push(LEG_SOURCE);
    } catch (err) {
      console.log(`  female: ${err.message}`);
    }
  } else console.log('  female: no data/raw/denver folder, so the leg muscle set is left out');

  // Last, because these are checked against everything else.
  const trace = join(rawDir, 'trace');
  let traced = { placed: [], apart: [] };
  if (scanFit && existsSync(trace)) {
    try {
      const { loadTraced, foodPipe } = await import('./scan-female.mjs');
      traced = loadTraced(trace, all, scanFit);
      const pipe = foodPipe(trace, scanFit);
      traced.pipe = Boolean(pipe);
      all = [...all, ...traced.add, ...(pipe ? [pipe] : [])];
      if (traced.add.length) sources.push(TRACE_SOURCE);
    } catch (err) {
      console.log(`  female: ${err.message}`);
    }
  } else console.log('  female: no data/raw/trace folder (or no bones to place it by), so the parts traced from the scan are left out');

  meta.source = sources.join(' ');
  meta.note = noteFor(regions, legs, traced);
  return all;
}

/** The plain-words list of what this body lacks, built from what actually got placed. */
export function noteFor(regions, legs, { placed = [], apart: aside = [], pipe = false } = {}) {
  const missing = [...(aside.includes('stomach') ? [] : ['no stomach']), 'no food pipe'];
  const apart = [];
  const has = (id) => regions?.some((r) => r.id === id && r.placed);
  const present = (id) => regions?.some((r) => r.id === id);
  // A skull that is there but does not fit around the brain is not "missing": it has its own view.
  const clash = regions?.find((r) => r.id === 'skull' && !r.placed && r.clash);
  const skull = has('skull') || Boolean(clash);
  if (!skull && !has('thorax')) missing.unshift('no skull or rib bones');
  else if (!skull) missing.unshift('no skull');
  else if (!has('thorax')) missing.unshift('no rib bones');
  for (const [words, ids] of [[['arm', 'hand'], ['arm_left', 'arm_right']], [['foot'], ['foot_left', 'foot_right']]]) {
    if (ids.every(has)) continue;
    if (ids.some(present)) apart.push(...words); else missing.push(`no ${words.join(' and ')} bones`);
  }
  const and = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);
  const deep = placed.includes('deep back muscles') ? ' other than deep ones in the back' : '';
  missing.push(legs ? `no muscles above the hips${deep}` : 'muscles only where the open data has them');
  const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')}, and ${missing.at(-1)}` : missing[0];
  let note = `This body has ${list}.`;
  const reasons = [];
  if (apart.length) reasons.push(`the ${and(apart)} bones come from a scan in a different pose`);
  if (clash?.clash.name === 'eyes') reasons.push("the skull's sockets are not where this body's eyes are");
  else if (clash) reasons.push(`the skull does not fit around the ${clash.clash.name}, which comes from another donor`);
  if (reasons.length) {
    const many = apart.length > 0;
    const first = reasons.join(', and ');
    note += ` ${first.charAt(0).toUpperCase()}${first.slice(1)}, so ${many ? 'they are' : 'it is'} not placed in the body. Open ${many ? 'them' : 'it'} under Look closer.`;
  }
  const posed = regions?.filter((r) => r.posed) ?? [];
  if (posed.length) {
    const arms = posed.some((r) => r.id.startsWith('arm')), feet = posed.some((r) => r.id.startsWith('foot'));
    const what = and([...(arms ? ['arm', 'hand'] : []), ...(feet ? ['foot'] : [])]);
    note += ` Its ${what} bones were scanned in another pose and turned at the joints to follow the skin.`;
    if (posed.some((r) => r.cut)) note += ' The scan cut off the right elbow, so there is a gap there.';
  }
  const resized = regions?.find((r) => r.resized)?.resized;
  if (resized) note += ` The ${resized.name} comes from another donor and was made ${Math.round((1 - resized.scale) * 100)}% smaller to fit the skull.`;
  const eyes = regions?.find((r) => r.eyes)?.eyes;
  if (eyes) note += ` The eyes were moved about ${(eyes * 100).toFixed(1)} cm to sit in the skull's sockets.`;
  const traced = [...placed, ...aside];
  if (traced.length) note += ` Its ${and(traced)} were traced by software from her CT scan, not checked by a medical professional.`;
  if (aside.length) note += ` The ${and(aside)} ${aside.length > 1 || /s$/.test(aside[0]) ? 'do' : 'does'} not fit among the other parts, so open ${aside.length > 1 || /s$/.test(aside[0]) ? 'them' : 'it'} under Look closer.`;
  if (pipe) note += ' Two pieces of a food pipe could be traced as well. They have gaps, so they are shown only in the eating journey.';
  return `${note} Nothing was invented to fill the gaps.`;
}
