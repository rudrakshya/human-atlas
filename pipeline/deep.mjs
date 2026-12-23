// The levels below the organ: tissue plates, cells and molecules.
// This file says which ones the atlas holds, where each comes from and how
// they link to each other and to the organ views, and builds
// public/atlas/deep/ from the raw files that pipeline/fetch-deep.mjs downloads.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { weld, simplify, writeGlb } from './lib/mesh.mjs';
import { buildMolecule } from './sources/pdb.mjs';
import { redCellSurface, RADIUS as RED_CELL_RADIUS } from './sources/red-cell.mjs';
import { parseSwc, neuronParts } from './sources/neuron-swc.mjs';
import { cleanSvg, splitPlate, plateParts } from './sources/hra-ftu.mjs';

export const FTU_INDEX_URL = 'https://apps.humanatlas.io/api/v1/ftu-illustrations';
export const NEURON = {
  url: 'https://zenodo.org/api/records/15066697/files/Dendrite%20reconstructions.zip/content',
  folder: 'Dendrite reconstructions',
  file: 'H13 Poly 1 Reconstruction.swc',
};

// ---------- molecules ----------
// `from` is what the viewer says about where the structure comes from; `expect`
// is checked against the species named in the file, so the label cannot drift.
// `links` are [kind, id] pairs; every link is made two-way when the catalogue is built.
export const MOLECULES = [
  {
    id: 'hemoglobin', title: 'Haemoglobin', pdb: '4HHB', from: 'Human', expect: ['Homo sapiens'],
    names: [[/alpha/i, 'Alpha globin chain'], [/beta/i, 'Beta globin chain']],
    links: [['cell', 'red-blood-cell']], organs: ['lungs'],
  },
  {
    id: 'insulin', title: 'Insulin', pdb: '3I40', from: 'Human', expect: ['Homo sapiens'], assembly: false,
    names: [[/a chain/i, 'A chain'], [/b chain/i, 'B chain']],
    links: [['tissue', 'pancreas-islet']],
  },
  {
    id: 'collagen', title: 'Collagen triple helix', pdb: '1BKV', from: 'Lab-made stretch of the type III collagen chain', tag: 'Lab-made', expect: [],
    names: [[/./, 'Collagen strand']],
    links: [['tissue', 'skin-dermal-papilla']], organs: ['skull', 'spine', 'ribcage', 'hand', 'foot', 'arm'],
  },
  {
    id: 'actin-myosin', title: 'Actin and myosin', pdb: '5JLH', from: 'Human', expect: ['Homo sapiens'],
    names: [[/actin, cytoplasmic/i, 'Actin'], [/myosin/i, 'Myosin motor']],
    links: [['cell', 'whole-cell']], organs: ['heart'],
  },
  {
    id: 'rhodopsin', title: 'Rhodopsin', pdb: '1U19', from: 'Cow', expect: ['Bos taurus'], dropLigands: ['HG', 'ZN', 'HTG'],
    names: [[/rhodopsin/i, 'Rhodopsin']],
    organs: ['eyes'],
  },
  {
    id: 'atp-synthase', title: 'ATP synthase', pdb: '8H9S', from: 'Human', expect: ['Homo sapiens'],
    groups: [
      ['Head, where ATP is made', /subunit (alpha|beta)\b/i],
      ['Central shaft', /subunit (gamma|delta|epsilon)\b/i],
      ['Rotor ring', /subunit C1\b/i],
      ['Side stalk', /subunit B1|coupling factor 6|subunit d\b|subunit O\b/],
      ['Brake protein', /inhibitor/i],
      ['Membrane part', /./],
    ],
    links: [['cell', 'whole-cell']], organs: ['heart'],
  },
  {
    id: 'dna', title: 'DNA double helix', pdb: '1BNA', from: 'Lab-made, 12 base pairs', tag: 'Lab-made', expect: [],
    names: [[/./, 'DNA strand']],
    links: [['cell', 'whole-cell'], ['molecule', 'nucleosome']],
  },
  {
    id: 'nucleosome', title: 'Nucleosome', pdb: '2CV5', from: 'Human proteins on lab-made DNA', tag: 'Human', expect: ['Homo sapiens'], dropLigands: ['MN'],
    names: [[/dna/i, 'DNA strand'], [/H2A/i, 'Histone H2A'], [/H2B/i, 'Histone H2B'], [/H3/i, 'Histone H3'], [/H4/i, 'Histone H4']],
    links: [['cell', 'whole-cell']],
  },
  {
    id: 'antibody', title: 'Antibody', pdb: '1HZH', from: 'Human', expect: ['Homo sapiens'],
    names: [[/heavy/i, 'Heavy chain'], [/light/i, 'Light chain']],
    links: [['tissue', 'spleen-white-pulp']],
  },
  {
    id: 'aquaporin', title: 'Aquaporin water channel', pdb: '4NEF', from: 'Human', expect: ['Homo sapiens'], dropLigands: ['CD', 'ZN'],
    names: [[/aquaporin/i, 'Aquaporin-2 channel']],
    links: [['tissue', 'kidney-collecting-duct'], ['tissue', 'kidney-nephron']], organs: ['kidneys'],
  },
  {
    id: 'albumin', title: 'Albumin', pdb: '1AO6', from: 'Human', expect: ['Homo sapiens'],
    names: [[/albumin/i, 'Serum albumin']],
    links: [['tissue', 'liver-lobule']], organs: ['liver'],
  },
  {
    id: 'sodium-potassium-pump', title: 'Sodium-potassium pump', pdb: '7E21', from: 'Human', expect: ['Homo sapiens'], dropLigands: ['Y01'],
    names: [[/alpha/i, 'Alpha subunit, the pump'], [/beta/i, 'Beta subunit'], [/gamma/i, 'Gamma subunit']],
    links: [['tissue', 'kidney-nephron'], ['cell', 'purkinje-neuron']],
  },
  {
    id: 'surfactant-protein', title: 'Lung surfactant protein D', pdb: '1B08', from: 'Human', expect: ['Homo sapiens'],
    names: [[/surfactant/i, 'Surfactant protein D head']],
    links: [['tissue', 'lung-alveolus']], organs: ['lungs'],
  },
  {
    id: 'keratin', title: 'Keratin', pdb: '3TNU', from: 'Human', expect: ['Homo sapiens'], assembly: false,
    names: [[/type I cytoskeletal 14/i, 'Keratin 14 rod'], [/type II cytoskeletal 5/i, 'Keratin 5 rod']],
    links: [['tissue', 'skin-fingertip-ridge'], ['tissue', 'hair-follicle']],
  },
];

// ---------- tissue plates ----------
// Keyed by the label HuBMAP gives each illustration. Plates not listed are left
// out: the gum (a 10 MB drawing), the placenta (neither body is pregnant) and
// five short stretches of kidney tubule that the nephron plate already shows.
export const PLATES = {
  'nephron': { id: 'kidney-nephron', title: 'Nephron', organs: ['kidneys'] },
  'renal corpuscle': { id: 'kidney-filter', title: 'Kidney filter', organs: ['kidneys'] },
  'cortical collecting duct': { id: 'kidney-collecting-duct', title: 'Kidney collecting duct', organs: ['kidneys'] },
  'crypt of Lieberkuhn of large intestine': { id: 'colon-crypt', title: 'Colon crypt' },
  'liver lobule': { id: 'liver-lobule', title: 'Liver lobule', organs: ['liver'] },
  'bronchus submucosal gland': { id: 'airway-gland', title: 'Airway mucus gland', organs: ['lungs'] },
  'alveolus of lung': { id: 'lung-alveolus', title: 'Lung air sac', organs: ['lungs'], links: [['cell', 'red-blood-cell']] },
  'parotid gland ducto-acinar unit': { id: 'parotid-gland', title: 'Parotid salivary gland' },
  'sublingual gland ducto-acinar unit': { id: 'sublingual-gland', title: 'Sublingual salivary gland' },
  'submandibular gland ducto-acinar unit': { id: 'submandibular-gland', title: 'Submandibular salivary gland' },
  'endocrine pancreas': { id: 'pancreas-islet', title: 'Pancreatic islet' },
  'exocrine pancreas': { id: 'pancreas-acinus', title: 'Pancreas digestive gland' },
  'prostate glandular acinus': { id: 'prostate-gland', title: 'Prostate gland unit' },
  'papillary layer of dermis': { id: 'skin-dermal-papilla', title: 'Skin, where dermis meets epidermis' },
  'epidermal ridge of digit': { id: 'skin-fingertip-ridge', title: 'Fingertip skin ridge' },
  'hair follicle': { id: 'hair-follicle', title: 'Hair follicle' },
  'intestinal villus': { id: 'intestine-villus', title: 'Intestinal villus' },
  'red pulp of spleen': { id: 'spleen-red-pulp', title: 'Spleen red pulp', links: [['cell', 'red-blood-cell']] },
  'white pulp of spleen': { id: 'spleen-white-pulp', title: 'Spleen white pulp' },
  'thymus lobule': { id: 'thymus-lobule', title: 'Thymus lobule' },
};

// A cell type on a plate that the atlas can show one level down.
const PART_LINKS = [
  [/erythrocyte|red blood cell/i, ['cell', 'red-blood-cell']],
  [/type b pancreatic|pancreatic b cell|beta cell/i, ['molecule', 'insulin']],
  [/^hepatocyte/i, ['molecule', 'albumin']],
  [/principal cell/i, ['molecule', 'aquaporin']],
  [/type ii pneumocyte|type 2 pneumocyte|alveolar type 2/i, ['molecule', 'surfactant-protein']],
  [/keratinocyte|^basal cell$|spinous cell/i, ['molecule', 'keratin']],
  [/plasma cell|plasmablast/i, ['molecule', 'antibody']],
  [/fibroblast/i, ['molecule', 'collagen']],
];
function partLink(name) {
  const hit = PART_LINKS.find(([re]) => re.test(name));
  return hit ? { link: hit[1] } : {};
}

// ---------- cells ----------
const CELL_PARTS = {
  membrane: { name: 'Cell membrane', tone: 'membrane', shell: true },
  nucleus: { name: 'Nucleus', tone: 'cellnucleus', link: ['molecule', 'dna'] },
  mitochondria: { name: 'Mitochondria', tone: 'mito', link: ['molecule', 'atp-synthase'] },
  er: { name: 'Endoplasmic reticulum', tone: 'er' },
  golgi: { name: 'Golgi apparatus', tone: 'golgi' },
  endosomes: { name: 'Endosomes', tone: 'endosome' },
  microtubules: { name: 'Microtubules', tone: 'tubule' },
};
const CELL_BUDGET = { membrane: 120000, nucleus: 60000, mitochondria: 160000, er: 260000, golgi: 90000, endosomes: 120000, microtubules: 110000 };
const ORDINAL = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth'];

/** How far the furthest point lies from the centre of a set of surfaces, and that centre. */
function frame(geos) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const g of geos) for (let i = 0; i < g.positions.length; i += 3) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], g.positions[i + k]);
    max[k] = Math.max(max[k], g.positions[i + k]);
  }
  const centre = min.map((v, k) => (v + max[k]) / 2);
  let radius = 0;
  for (const g of geos) for (let i = 0; i < g.positions.length; i += 3) {
    radius = Math.max(radius, Math.hypot(g.positions[i] - centre[0], g.positions[i + 1] - centre[1], g.positions[i + 2] - centre[2]));
  }
  return { centre, radius, size: max.map((v, k) => v - min[k]) };
}

/**
 * Moves surfaces so they sit round the origin and fit a sphere a quarter of a
 * scene unit across, which is the size the viewer's camera is set up for.
 * `metres` is how many metres one of the input units is. Returns the scale to
 * record: metres per scene unit.
 */
function toScene(geos, metres) {
  const { centre, radius } = frame(geos);
  const k = 0.25 / radius;
  for (const g of geos) for (let i = 0; i < g.positions.length; i += 3) for (let a = 0; a < 3; a++) g.positions[i + a] = (g.positions[i + a] - centre[a]) * k;
  return { unit: metres / k, span: 2 * radius * metres };
}

async function buildCells(rawDir, outDir, log) {
  const items = [];
  mkdirSync(join(outDir, 'cells'), { recursive: true });

  // Red blood cell: a formula, so it is always available.
  {
    const geo = redCellSurface();
    const { unit } = toScene([geo], 1e-6);
    const out = await writeGlb(join(outDir, 'cells', 'red-blood-cell.glb'), [{ id: 'surface', geo }]);
    items.push({
      kind: 'cell', id: 'red-blood-cell', title: 'Red blood cell', file: 'cells/red-blood-cell.glb', unit, span: 2 * RED_CELL_RADIUS * 1e-6, view: [0.35, 0.7, 1],
      from: 'Average human cell, computed from its measured shape', tag: 'Computed',
      source: 'Computed from the average resting shape of human red cells measured by Evans and Fung (Microvascular Research 4, 1972).',
      parts: [{ id: 'surface', name: 'Cell membrane', tone: 'redcell', link: ['molecule', 'hemoglobin'] }],
      groups: [{ title: 'Cell membrane', parts: ['surface'] }],
      links: [['molecule', 'hemoglobin']],
      triangles: out.tris, bytes: out.bytes,
    });
    log(`cell red-blood-cell: ${out.tris} triangles`);
  }

  // Purkinje neuron: one traced human cell.
  const swc = join(rawDir, 'neuron', NEURON.file);
  if (existsSync(swc)) {
    const tree = parseSwc(readFileSync(swc, 'utf8'));
    const pieces = neuronParts(tree);
    // The tracing has y running down the microscope image; turn it over so the dendrites rise from the cell body.
    for (const p of pieces) for (let i = 0; i < p.geo.positions.length; i += 3) { p.geo.positions[i + 1] *= -1; p.geo.positions[i + 2] *= -1; }
    const trees = Math.max(...pieces.map((p) => p.tree));
    const { unit, span } = toScene(pieces.map((p) => p.geo), 1e-6);
    const parts = pieces.map((p) => {
      const which = trees > 1 ? `${ORDINAL[p.tree].toLowerCase()} main dendrite` : 'main dendrite';
      const name = p.role === 'body' ? 'Cell body' : p.role === 'trunk' ? which.charAt(0).toUpperCase() + which.slice(1) : `Fine branches of the ${which}`;
      return { id: p.key, name, tone: p.role === 'body' ? 'cellbody' : p.role === 'trunk' ? 'dendrite' : `dendritefine${((p.tree - 1) % 2) + 1}` };
    });
    const groups = [{ title: 'Cell body', parts: ['body'] }];
    for (let t = 1; t <= trees; t++) groups.push({ title: trees > 1 ? `${ORDINAL[t]} main dendrite` : 'Main dendrite', parts: pieces.filter((p) => p.tree === t).map((p) => p.key) });
    const out = await writeGlb(join(outDir, 'cells', 'purkinje-neuron.glb'), pieces.map((p) => ({ id: p.key, geo: weld(p.geo.positions, p.geo.indices) })));
    items.push({
      kind: 'cell', id: 'purkinje-neuron', title: 'Purkinje neuron', file: 'cells/purkinje-neuron.glb', unit, span, view: [0.3, 0.12, 1],
      from: 'Human, one cell from the cerebellum', tag: 'Human',
      source: 'Silas Busch, Human Purkinje cell reconstructions and spine annotations, Zenodo (2025), doi 10.5281/zenodo.15066697, CC BY 4.0. This is cell “H13 Poly 1”. The tubes were built from the traced points and their measured widths.',
      parts, groups, organs: ['brain'], links: [],
      triangles: out.tris, bytes: out.bytes,
    });
    log(`cell purkinje-neuron: ${tree.nodes.size} traced points, ${trees} main dendrites, ${out.tris} triangles, ${(span * 1e6).toFixed(0)} µm across`);
  } else log('cell purkinje-neuron: tracing not found, skipped');

  // Whole cell with organelles.
  const cellDir = join(rawDir, 'cell', 'jrc_hela-2');
  const { CLASSES, decodeClass } = await import('./sources/openorganelle.mjs');
  const present = CLASSES.filter((c) => existsSync(join(cellDir, `${c.key}.json`)));
  if (present.length) {
    const draco = await (await import('draco3d')).default.createDecoderModule({});
    const pieces = [];
    for (const c of present) {
      const meta = JSON.parse(readFileSync(join(cellDir, `${c.key}.json`), 'utf8'));
      const raw = decodeClass(meta, readFileSync(join(cellDir, `${c.key}.bin`)), draco);
      const welded = weld(raw.positions, raw.indices);
      const tris = welded.indices.length / 3;
      const geo = tris > CELL_BUDGET[c.key] ? simplify(welded, { keep: 0, ratio: CELL_BUDGET[c.key] / tris, maxError: 0.01 }) : welded;
      pieces.push({ key: c.key, geo });
      log(`cell whole-cell: ${c.key}, ${meta.segments.length} pieces, ${tris} -> ${geo.indices.length / 3} triangles`);
    }
    // Lay the cell flat: its thinnest direction becomes "up".
    const { size } = frame(pieces.map((p) => p.geo));
    const thin = size.indexOf(Math.min(...size));
    if (thin !== 1) {
      // A turn about the remaining axis: (a, b) -> (b, -a) keeps the surface facing out.
      for (const p of pieces) for (let i = 0; i < p.geo.positions.length; i += 3) {
        const a = p.geo.positions[i + thin], b = p.geo.positions[i + 1];
        p.geo.positions[i + 1] = a;
        p.geo.positions[i + thin] = -b;
      }
    }
    const { unit, span } = toScene(pieces.map((p) => p.geo), 1e-9);
    const out = await writeGlb(join(outDir, 'cells', 'whole-cell.glb'), pieces.map((p) => ({ id: p.key, geo: p.geo })));
    items.push({
      kind: 'cell', id: 'whole-cell', title: 'A cell and its organelles', file: 'cells/whole-cell.glb', unit, span, view: [0.3, 0.75, 1],
      // Seen whole it is a closed box; opened from the top, the nucleus and what surrounds it show at once.
      cut: ['top', 45],
      from: 'HeLa, a human cancer cell line grown in the lab', tag: 'HeLa line',
      source: 'Janelia COSEM / OpenOrganelle, dataset jrc_hela-2 (Heinrich and colleagues, Nature 599, 2021), CC BY 4.0. A block of cultured cells, 48 by 33 by 6 micrometres, imaged by electron microscope at 4 nm and sorted into organelles by a trained network. Meshes simplified; about 40,000 small vesicles left out.',
      parts: pieces.map((p) => ({ id: p.key, ...CELL_PARTS[p.key] })),
      groups: pieces.map((p) => ({ title: CELL_PARTS[p.key].name, parts: [p.key] })),
      links: [],
      triangles: out.tris, bytes: out.bytes,
    });
    log(`cell whole-cell: ${out.tris} triangles, ${(out.bytes / 1048576).toFixed(1)} MB, ${(span * 1e6).toFixed(1)} µm across`);
  } else log('cell whole-cell: data not found, skipped');
  return items;
}

function buildMolecules(rawDir, outDir, log) {
  const items = [];
  mkdirSync(join(outDir, 'molecules'), { recursive: true });
  for (const def of MOLECULES) {
    const file = join(rawDir, 'pdb', `${def.pdb}.cif`);
    if (!existsSync(file)) { log(`molecule ${def.id}: ${def.pdb}.cif not found, skipped`); continue; }
    const { item, bytes } = buildMolecule(def, readFileSync(file, 'utf8'));
    // The species printed in the viewer must be the ones the file itself names.
    const named = item.organisms.filter((o) => o !== 'not stated' && !/synthetic/i.test(o)).sort();
    if (JSON.stringify(named) !== JSON.stringify([...def.expect].sort())) {
      throw new Error(`Molecule ${def.id} (${def.pdb}): the file names ${named.join(', ') || 'no species'}, but the definition expects ${def.expect.join(', ') || 'none'}.`);
    }
    writeFileSync(join(outDir, item.file), bytes);
    const how = `${item.method}${item.resolution ? `, ${item.resolution} Å` : ''}`;
    items.push({
      ...item,
      from: def.from,
      tag: def.tag ?? def.from,
      // The viewer draws the molecule a quarter of a scene unit in radius.
      unit: (item.radius * 1e-10) / 0.25,
      span: 2 * item.radius * 1e-10,
      source: `RCSB Protein Data Bank, entry ${def.pdb} (${how}). PDB coordinates are in the public domain (CC0).`,
      organs: def.organs ?? [],
      links: def.links ?? [],
      bytes: bytes.length,
    });
    log(`molecule ${def.id}: ${def.pdb}, ${item.atoms} atoms in ${item.parts.length} parts, ${(2 * item.radius / 10).toFixed(1)} nm across, ${named.join(', ') || 'lab-made'}`);
  }
  return items;
}

function buildTissues(rawDir, outDir, log) {
  const items = [];
  const dir = join(rawDir, 'ftu');
  if (!existsSync(join(dir, 'index.json'))) { log('tissues: data/raw/ftu/index.json not found, skipped'); return items; }
  mkdirSync(join(outDir, 'tissues'), { recursive: true });
  const plates = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))['@graph'];
  for (const plate of plates) {
    const def = PLATES[plate.label];
    if (!def) continue;
    const src = plate.illustration_files.find((f) => f.file_format === 'image/svg+xml');
    const local = src && join(dir, src.file.split('/').pop());
    if (!local || !existsSync(local)) { log(`tissue ${def.id}: drawing not found, skipped`); continue; }
    const raw = readFileSync(local, 'utf8');
    const { art, cells, size } = splitPlate(cleanSvg(raw));
    const parts = plateParts(plate.mapping, cells);
    const file = `tissues/${def.id}.cells.svg`, picture = `tissues/${def.id}.svg`;
    writeFileSync(join(outDir, picture), art);
    writeFileSync(join(outDir, file), cells);
    const version = /\/(v[\d.]+)\//.exec(src.file)?.[1] ?? '';
    items.push({
      kind: 'tissue', id: def.id, title: def.title, file, picture, size,
      from: `${plate.organ_label.charAt(0).toUpperCase()}${plate.organ_label.slice(1)}`,
      source: `HuBMAP Human Reference Atlas, 2D functional tissue unit illustration “${plate.label}” ${version}, CC BY 4.0. A drawing, not a scan. File cleaned and split into picture and cell outlines.`,
      parts: parts.map((p) => ({ id: p.id, name: p.name, tone: 'default', shapes: p.shapes, ...(p.ref ? { ref: p.ref } : {}), ...partLink(p.name) })),
      groups: [],
      organs: def.organs ?? [],
      links: def.links ?? [],
      bytes: Buffer.byteLength(art) + Buffer.byteLength(cells),
    });
    log(`tissue ${def.id}: ${parts.length} of ${new Set(plate.mapping.map((m) => m.svg_group_id)).size} cell types, picture ${(art.length / 1048576).toFixed(1)} MB, outlines ${(cells.length / 1024).toFixed(0)} KB`);
  }
  return items;
}

/** Makes every link two-way and checks that each points at something that exists. */
export function linkUp(items) {
  const key = (kind, id) => `${kind}/${id}`;
  const byKey = new Map(items.map((it) => [key(it.kind, it.id), it]));
  const sets = new Map(items.map((it) => [key(it.kind, it.id), new Set()]));
  const missing = [];
  for (const it of items) {
    for (const [kind, id] of it.links ?? []) {
      if (!byKey.has(key(kind, id))) { missing.push(`${key(it.kind, it.id)} -> ${key(kind, id)}`); continue; }
      sets.get(key(it.kind, it.id)).add(key(kind, id));
      sets.get(key(kind, id)).add(key(it.kind, it.id));
    }
  }
  for (const it of items) {
    it.links = [...sets.get(key(it.kind, it.id))].map((k) => {
      const other = byKey.get(k);
      return { kind: other.kind, id: other.id, title: other.title };
    });
  }
  return missing;
}

export async function buildDeep(rawDir, outDir) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const log = (line) => console.log(`  ${line}`);
  const items = [...buildTissues(rawDir, outDir, log), ...(await buildCells(rawDir, outDir, log)), ...buildMolecules(rawDir, outDir, log)];
  // A link to something that was not built (its raw data is missing) is dropped, and said.
  const missing = linkUp(items);
  for (const m of missing) log(`link dropped, target not built: ${m}`);
  writeFileSync(join(outDir, 'index.json'), JSON.stringify({ items }));
  const count = (kind) => items.filter((i) => i.kind === kind).length;
  const bytes = items.reduce((s, i) => s + (i.bytes ?? 0), 0);
  console.log(`deep: ${count('tissue')} tissue plates, ${count('cell')} cells, ${count('molecule')} molecules, ${(bytes / 1048576).toFixed(1)} MB`);
  return items;
}

