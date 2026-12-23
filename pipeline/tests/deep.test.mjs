// Tests for the levels below the organ: molecules, cells and tissue plates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCif, buildMolecule, readable } from '../sources/pdb.mjs';
import { RADIUS, halfThickness, redCellSurface } from '../sources/red-cell.mjs';
import { parseSwc, tube, neuronParts } from '../sources/neuron-swc.mjs';
import { cleanSvg, splitPlate, plateParts } from '../sources/hra-ftu.mjs';
import { parseIndex } from '../sources/openorganelle.mjs';
import { MOLECULES, PLATES, linkUp } from '../deep.mjs';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);

// A two-chain protein with one bound ion, a water, a hydrogen and a second-choice position.
const CIF = `data_TEST
#
_struct.title 'A TEST PROTEIN'
_exptl.method 'X-RAY DIFFRACTION'
_refine.ls_d_res_high 1.50
#
loop_
_entity.id
_entity.type
_entity.pdbx_description
1 polymer 'TEST PROTEIN ALPHA'
2 non-polymer 'ZINC ION'
3 water water
#
loop_
_entity_poly.entity_id
_entity_poly.type
1 'polypeptide(L)'
#
loop_
_entity_src_gen.entity_id
_entity_src_gen.pdbx_gene_src_scientific_name
1 'Homo sapiens'
#
loop_
_chem_comp.id
_chem_comp.name
ALA ALANINE
ZN 'ZINC ION'
#
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.type_symbol
_atom_site.label_atom_id
_atom_site.label_alt_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.label_entity_id
_atom_site.label_seq_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.auth_asym_id
_atom_site.pdbx_PDB_model_num
ATOM 1 N N . ALA A 1 1 0.0 0.0 0.0 A 1
ATOM 2 C CA . ALA A 1 1 1.0 0.0 0.0 A 1
ATOM 3 H H . ALA A 1 1 1.5 0.5 0.0 A 1
ATOM 4 C CA A ALA A 1 2 4.0 0.0 0.0 A 1
ATOM 5 C CA B ALA A 1 2 4.2 0.3 0.0 A 1
ATOM 6 C CA . ALA A 1 3 7.0 0.0 0.0 A 1
ATOM 7 C CA . ALA A 1 5 20.0 0.0 0.0 A 1
ATOM 8 C CA . ALA A 1 6 23.0 0.0 0.0 A 1
ATOM 9 C CA . ALA B 1 1 1.0 10.0 0.0 B 1
ATOM 10 C CA . ALA B 1 2 4.0 10.0 0.0 B 1
HETATM 11 ZN ZN . ZN C 2 . 2.0 5.0 0.0 A 1
HETATM 12 O O . HOH D 3 . 9.0 9.0 9.0 A 1
ATOM 13 C CA . ALA A 1 1 50.0 0.0 0.0 A 2
#
`;

test('a structure file is read into tables, quoted values and all', () => {
  const cif = parseCif(CIF);
  assert.equal(cif.get('struct').rows[0][0], 'A TEST PROTEIN');
  assert.deepEqual(cif.get('entity').cols, ['id', 'type', 'pdbx_description']);
  assert.equal(cif.get('entity').rows[1][2], 'ZINC ION');
  assert.equal(cif.get('atom_site').rows.length, 13);
});

test('a molecule keeps its chains and bound ions, and drops water, hydrogens and spare positions', () => {
  const def = { id: 'test', title: 'Test', pdb: 'TEST', names: [[/alpha/i, 'Alpha chain']] };
  const { item, bytes } = buildMolecule(def, CIF);
  // 6 + 2 chain atoms and 1 ion; the hydrogen, the second-choice atom, the water and the second model are gone.
  assert.equal(item.atoms, 9);
  assert.deepEqual(item.parts.map((p) => p.name), ['Alpha chain, 1 of 2', 'Alpha chain, 2 of 2', 'Zinc ion']);
  assert.deepEqual(item.parts.map((p) => p.kind), ['protein', 'protein', 'bound']);
  assert.deepEqual(item.parts.map((p) => p.tone), ['mol1', 'mol1', 'ion']);
  assert.deepEqual(item.organisms, ['Homo sapiens']);
  assert.equal(item.resolution, 1.5);
  // The first chain has a gap after residue 3, so its backbone is two stretches.
  assert.deepEqual(item.parts[0].traces, [[0, 3], [3, 2]]);
  assert.deepEqual(item.parts[1].traces, [[5, 2]]);
  assert.deepEqual(item.groups, [{ title: 'Alpha chain', parts: ['c1', 'c2'] }, { title: 'Bound molecules', parts: ['c3'] }]);
  // The file is positions, then trace points, then one element code per atom.
  assert.equal(bytes.length, (item.atoms + item.tracePoints) * 12 + item.atoms);
  const xyz = new Float32Array(bytes.buffer, bytes.byteOffset, item.atoms * 3);
  const centre = [0, 1, 2].map((k) => xyz.filter((_, i) => i % 3 === k).reduce((a, b) => a + b, 0) / item.atoms);
  for (const c of centre) near(c, 0, 1e-4);
  const elements = bytes.subarray(bytes.length - item.atoms);
  // Nitrogen first, then carbons, and zinc last.
  assert.deepEqual([...elements], [1, 0, 0, 0, 0, 0, 0, 0, 6]);
});

test('upper-case names from the data bank become readable', () => {
  assert.equal(readable('HEMOGLOBIN (DEOXY) (ALPHA CHAIN)'), 'Hemoglobin (deoxy) (alpha chain)');
  assert.equal(readable('ATP synthase subunit alpha, mitochondrial'), 'ATP synthase subunit alpha');
});

test('the red blood cell has its measured size', () => {
  // Evans and Fung: 7.82 micrometres across, 0.81 thick at the dimple, about 2.57 at the rim.
  near(2 * RADIUS, 7.82, 1e-9);
  near(2 * halfThickness(0), 0.81, 0.005);
  let thickest = 0;
  for (let r = 0; r <= RADIUS; r += 0.001) thickest = Math.max(thickest, 2 * halfThickness(r));
  near(thickest, 2.57, 0.02);
  near(halfThickness(RADIUS), 0, 1e-9);

  const { positions, indices } = redCellSurface(16, 24);
  let widest = 0;
  for (let i = 0; i < positions.length; i += 3) widest = Math.max(widest, Math.hypot(positions[i], positions[i + 2]));
  near(widest, RADIUS, 1e-5);
  // A closed surface: every edge is shared by exactly two triangles, once in each direction.
  const edges = new Map();
  // The top and bottom halves meet at the rim, where their points coincide.
  const key = (i) => [0, 1, 2].map((k) => positions[i * 3 + k].toFixed(4)).join(',');
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = key(indices[t + e]), b = key(indices[t + ((e + 1) % 3)]);
      if (a === b) continue;
      edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
    }
  }
  for (const [edge, n] of edges) {
    const [a, b] = edge.split('>');
    assert.equal(n, 1, `edge ${edge} is used ${n} times`);
    assert.equal(edges.get(`${b}>${a}`), 1, `edge ${edge} has no partner`);
  }
});

test('a traced neuron becomes a cell body and tubes, split at the forks', () => {
  // A trunk of three points that forks into two short branches.
  const swc = ['# a comment', '1 1 0 0 0 5 -1', '2 3 0 10 0 2 1', '3 3 0 20 0 2 2', '4 3 -5 30 0 0.5 3', '5 3 5 30 0 0.5 3'].join('\n');
  const tree = parseSwc(swc);
  assert.equal(tree.nodes.size, 5);
  assert.equal(tree.root.id, '1');
  assert.equal(tree.nodes.get('3').kids.length, 2);

  const parts = neuronParts(tree, { trunkOrder: 1 });
  assert.deepEqual(parts.map((p) => p.key), ['body', 'tree1_trunk', 'tree1_fine']);
  // Trunk: one tube through the root and two points (3 rings of 8, plus a tip).
  assert.equal(parts[1].geo.positions.length / 3, 3 * 8 + 1);
  // Fine: two tubes of two points each (2 rings of 5, plus a tip).
  assert.equal(parts[2].geo.positions.length / 3, 2 * (2 * 5 + 1));

  // A tube keeps its radius: every ring point sits that far from the path.
  const t = tube([{ p: [0, 0, 0], r: 2 }, { p: [0, 10, 0], r: 2 }], 6);
  for (let i = 0; i < 12; i++) near(Math.hypot(t.positions[i * 3], t.positions[i * 3 + 2]), 2, 1e-9);
  assert.equal(t.indices.length / 3, 6 * 2 + 6);
});

const SVG = `<?xml version="1.0"?>
<!-- made by hand -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 50" onload="alert(1)">
  <style>.a { fill: none; } @import url(https://example.com/x.css); .b { fill: url(https://example.com/p.png); }</style>
  <script>alert(2)</script>
  <g transform="translate(5 5)">
    <g id="Crosswalk">
      <g id="Goblet_cell" class="a"><path id="Goblet_cell_1" class="a" d="M1.23456,2.34567 L3.45678,4.56789"/><path id="Goblet_cell_2" d="M5,5 L6,6"/></g>
      <g id="Stem_Cell"><polygon id="Stem_Cell_1" points="1 1 2 2 3 1" onclick="alert(3)"/></g>
    </g>
    <g id="Art"><a xlink:href="https://example.com/"><rect width="10" height="10"/></a><use href="#Goblet_cell_1"/><foreignObject><div>x</div></foreignObject></g>
  </g>
</svg>`;

test('a drawing is stripped of anything that could run or fetch, and keeps its ids', () => {
  const clean = cleanSvg(SVG);
  for (const bad of ['<script', 'alert', 'onload', 'onclick', 'example.com', '@import', 'foreignObject', '<?xml', '<!--']) {
    assert.ok(!clean.includes(bad), `"${bad}" survived`);
  }
  for (const id of ['Crosswalk', 'Goblet_cell', 'Goblet_cell_1', 'Stem_Cell_1', 'Art']) assert.ok(clean.includes(`id="${id}"`), `id ${id} was lost`);
  // A link inside the drawing is harmless and stays.
  assert.ok(clean.includes('href="#Goblet_cell_1"'));
  // Coordinates are trimmed to two decimals.
  assert.ok(clean.includes('d="M1.23,2.34 L3.45,4.56"'));
});

test('a drawing is split into the picture and the layer of cell outlines', () => {
  const { art, cells, size } = splitPlate(cleanSvg(SVG));
  assert.deepEqual(size, [100, 50]);
  assert.ok(!art.includes('Crosswalk') && art.includes('id="Art"'));
  assert.ok(cells.includes('id="Goblet_cell_2"') && !cells.includes('id="Art"'));
  // The layer sat inside a shifted group, and has to stay shifted.
  assert.ok(cells.includes('<g transform="translate(5 5)"><g id="Crosswalk">'));
  assert.ok(cells.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">'));
  assert.ok(!cells.includes('class='));
  assert.throws(() => splitPlate('<svg viewBox="0 0 1 1"><g id="Art"/></svg>'), /no outline layer/);

  // The table spells ids its own way; types missing from the drawing are left out.
  const mapping = [
    { svg_id: 'Goblet_Cell_1', svg_group_id: 'Goblet_Cell', label: 'goblet cell', representation_of: 'http://purl.obolibrary.org/obo/CL_0000160' },
    { svg_id: 'Goblet_Cell_2', svg_group_id: 'Goblet_Cell', label: 'goblet cell', representation_of: 'http://purl.obolibrary.org/obo/CL_0000160' },
    { svg_id: 'Stem_Cells_1', svg_group_id: 'Stem_Cells', label: 'stem cell; progenitor' },
    { svg_id: 'T_Cell_1', svg_group_id: 'T_Cell', label: 'T cell' },
  ];
  assert.deepEqual(plateParts(mapping, cells), [
    { id: 'Goblet_cell', name: 'Goblet cell', shapes: 2, ref: 'Cell Ontology CL:0000160' },
    { id: 'Stem_Cell', name: 'Stem cell', shapes: 1 },
  ]);
});

test('a mesh index file says where each level of detail sits', () => {
  // One level of detail holding two pieces.
  const buf = Buffer.alloc(28 + 4 + 12 + 4 + 2 * 16);
  [64, 64, 64, 10, 20, 30].forEach((v, i) => buf.writeFloatLE(v, i * 4));
  buf.writeUInt32LE(1, 24); // levels
  buf.writeFloatLE(1, 28); // scale of level 0
  [0.5, 0.5, 0.5].forEach((v, i) => buf.writeFloatLE(v, 32 + i * 4));
  buf.writeUInt32LE(2, 44); // pieces in level 0
  [1, 2, 3, 4, 5, 6, 100, 250].forEach((v, i) => buf.writeUInt32LE(v, 48 + i * 4)); // x x, y y, z z, sizes
  const { chunk, origin, levels } = parseIndex(buf);
  assert.deepEqual(chunk, [64, 64, 64]);
  assert.deepEqual(origin, [10, 20, 30]);
  assert.deepEqual(levels, [{ start: 0, bytes: 350, offset: [0.5, 0.5, 0.5], frags: [[1, 3, 5, 0, 100], [2, 4, 6, 100, 250]] }]);
});

test('links between levels run both ways, and a link to nothing is reported', () => {
  const items = [
    { kind: 'cell', id: 'red', title: 'Red cell', links: [['molecule', 'haem'], ['molecule', 'missing']] },
    { kind: 'molecule', id: 'haem', title: 'Haemoglobin', links: [] },
    { kind: 'tissue', id: 'lung', title: 'Air sac', links: [['cell', 'red']] },
  ];
  assert.deepEqual(linkUp(items), ['cell/red -> molecule/missing']);
  assert.deepEqual(items[0].links, [{ kind: 'molecule', id: 'haem', title: 'Haemoglobin' }, { kind: 'tissue', id: 'lung', title: 'Air sac' }]);
  assert.deepEqual(items[1].links, [{ kind: 'cell', id: 'red', title: 'Red cell' }]);
});

test('every link written into the catalogue points at something the catalogue defines', () => {
  const known = new Set([
    ...MOLECULES.map((m) => `molecule/${m.id}`),
    ...Object.values(PLATES).map((p) => `tissue/${p.id}`),
    'cell/red-blood-cell', 'cell/purkinje-neuron', 'cell/whole-cell',
  ]);
  for (const def of [...MOLECULES, ...Object.values(PLATES)]) {
    for (const [kind, id] of def.links ?? []) assert.ok(known.has(`${kind}/${id}`), `${def.id} links to ${kind}/${id}, which is not defined`);
  }
  // Ids are used in links and addresses, so they must be unique and plain.
  const ids = [...MOLECULES, ...Object.values(PLATES)].map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
});
