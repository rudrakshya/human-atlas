// Molecules: Protein Data Bank entries in mmCIF form, turned into a compact
// binary of atom positions that the viewer draws as spheres or backbone tubes.
// Pure functions, no file access: the caller reads the .cif and writes the result.

/** Splits one line of a CIF file into values. A quote only closes before a space. */
function tokens(line) {
  const out = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    const c = line[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (c === '#') break;
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && !(line[j] === c && (j + 1 === n || line[j + 1] === ' ' || line[j + 1] === '\t'))) j++;
      out.push(line.slice(i + 1, j));
      i = j + 1;
    } else {
      let j = i;
      while (j < n && line[j] !== ' ' && line[j] !== '\t') j++;
      out.push(line.slice(i, j));
      i = j;
    }
  }
  return out;
}

/**
 * Reads the tables of an mmCIF file: `tables.get('atom_site')` is
 * { cols: ['group_PDB', ...], rows: [[...], ...] }. A category written as
 * single key/value lines comes back as a table with one row.
 */
export function parseCif(text) {
  const tables = new Map();
  const lines = text.split(/\r?\n/);
  let loop = null; // { names: [], pending: [] }
  const table = (cat) => {
    let t = tables.get(cat);
    if (!t) { t = { cols: [], rows: [] }; tables.set(cat, t); }
    return t;
  };
  const put = (cat, item, value) => {
    const t = table(cat);
    if (!t.rows.length) t.rows.push([]);
    t.cols.push(item);
    t.rows[0].push(value);
  };
  let key = null; // a tag waiting for its value on a later line
  const give = (value) => {
    if (key) { put(key[0], key[1], value); key = null; return; }
    if (!loop) return;
    loop.pending.push(value);
    if (loop.pending.length === loop.names.length) {
      table(loop.cat).rows.push(loop.pending);
      loop.pending = [];
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line[0] === ';') {
      // A text block runs to the next line that starts with a semicolon.
      const parts = [line.slice(1)];
      while (++i < lines.length && lines[i][0] !== ';') parts.push(lines[i]);
      give(parts.join(' ').trim());
      continue;
    }
    if (line[0] === '#' || line === '') { if (line[0] === '#') { loop = null; key = null; } continue; }
    if (line.startsWith('loop_')) { loop = { cat: '', names: [], pending: [], open: true }; continue; }
    if (line[0] === '_') {
      const [tag, ...rest] = tokens(line);
      const dot = tag.indexOf('.');
      const cat = tag.slice(1, dot), item = tag.slice(dot + 1);
      if (loop?.open) {
        loop.cat = cat;
        loop.names.push(item);
        table(cat).cols.push(item);
      } else if (rest.length) put(cat, item, rest[0]);
      else key = [cat, item];
      continue;
    }
    if (line.startsWith('data_')) continue;
    if (loop) loop.open = false;
    for (const t of tokens(line)) give(t);
  }
  return tables;
}

const column = (t, name) => (t ? t.cols.indexOf(name) : -1);
const records = (t) => (t ? t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]]))) : []);

// Left out as leftovers of how the sample was prepared, not parts of the molecule.
const ADDITIVES = new Set(['HOH', 'DOD', 'SO4', 'PO4', 'GOL', 'EDO', 'ACT', 'PEG', 'PG4', 'PGE', '1PE', 'P6G', 'MPD', 'DMS', 'BME', 'TRS', 'EPE', 'MES', 'CIT', 'FMT', 'NO3', 'IPA', 'CL', 'IOD', 'BR', 'BOG', 'LDA', 'LMT', 'OLC', 'UNX', 'UNL', 'UNK', 'CAC', 'ACY', 'IMD', 'SCN', 'BCT', 'NH4', 'DTT', 'PE4', 'P33', 'MRD', 'TLA', 'MLI', 'AZI']);
const LIGAND_NAMES = {
  HEM: 'haem', HEC: 'haem', RET: 'retinal', ZN: 'zinc ion', MG: 'magnesium ion', CA: 'calcium ion', NA: 'sodium ion', K: 'potassium ion',
  FE: 'iron ion', MN: 'manganese ion', CD: 'cadmium ion', ATP: 'ATP', ADP: 'ADP', AGS: 'ATP look-alike (ATP-gamma-S)', ANP: 'ATP look-alike',
  NAG: 'sugar (N-acetylglucosamine)', MAN: 'sugar (mannose)', BMA: 'sugar (mannose)', FUC: 'sugar (fucose)', GAL: 'sugar (galactose)', MAL: 'sugar (maltose)',
  CLR: 'cholesterol', PLM: 'palmitic acid', MYR: 'myristic acid', GDP: 'GDP', GTP: 'GTP', CDL: 'cardiolipin', PEE: 'membrane lipid', PCW: 'membrane lipid', LHG: 'membrane lipid',
};
const ELEMENTS = ['C', 'N', 'O', 'S', 'P', 'FE', 'ZN', 'MG', 'CA', 'NA', 'K', 'SE'];

const tidy = (s) => s.replace(/\s+/g, ' ').trim();
/** PDB descriptions are often upper case; make them read as a name. */
export function readable(desc) {
  let s = tidy(desc).replace(/^PROTEIN \(|\)$/g, (m) => (m === ')' && !desc.startsWith('PROTEIN (') ? ')' : ''));
  if (s === s.toUpperCase()) s = s.toLowerCase();
  s = s.replace(/,\s*mitochondrial\b/i, '').replace(/\s*\((fragment|e\.c\.[^)]*)\)/gi, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function operators(expr) {
  // "1", "1,2,3", "1-4"; a product such as "(1-60)(61-88)" is not handled.
  if (/\)\s*\(/.test(expr)) return null;
  const out = [];
  for (const piece of expr.replace(/[()]/g, '').split(',')) {
    const m = /^(\w+)-(\w+)$/.exec(piece.trim());
    if (m && /^\d+$/.test(m[1]) && /^\d+$/.test(m[2])) for (let k = +m[1]; k <= +m[2]; k++) out.push(String(k));
    else if (piece.trim()) out.push(piece.trim());
  }
  return out;
}

/**
 * Builds one molecule from the text of its .cif file.
 *   def: { id, title, pdb, assembly?, drop?, dropLigands?, names?, groups? }
 * Returns { item, bytes }: the catalogue entry and the binary the viewer loads.
 * Binary layout, little-endian: atoms x 3 float32 (ångströms, centred), then
 * tracePoints x 3 float32, then atoms x uint8 element code.
 */
export function buildMolecule(def, text) {
  const cif = parseCif(text);
  const site = cif.get('atom_site');
  if (!site) throw new Error(`${def.pdb}: no atoms in the file`);
  const col = (name) => column(site, name);
  const C = {
    el: col('type_symbol'), atom: col('label_atom_id'), alt: col('label_alt_id'), comp: col('label_comp_id'), asym: col('label_asym_id'),
    entity: col('label_entity_id'), seq: col('label_seq_id'), x: col('Cartn_x'), y: col('Cartn_y'), z: col('Cartn_z'), model: col('pdbx_PDB_model_num'), auth: col('auth_asym_id'),
  };

  const entities = new Map(records(cif.get('entity')).map((e) => [e.id, e]));
  const polyType = new Map(records(cif.get('entity_poly')).map((e) => [e.entity_id, e.type ?? '']));
  const compName = new Map(records(cif.get('chem_comp')).map((c) => [c.id, c.name ?? c.id]));
  const species = new Map();
  for (const [cat, field] of [['entity_src_gen', 'pdbx_gene_src_scientific_name'], ['entity_src_nat', 'pdbx_organism_scientific'], ['pdbx_entity_src_syn', 'organism_scientific']]) {
    for (const r of records(cif.get(cat))) {
      const name = r[field];
      if (name && name !== '?' && name !== '.' && !species.has(r.entity_id)) species.set(r.entity_id, cat === 'pdbx_entity_src_syn' && /synthetic/i.test(name) ? 'synthetic construct' : name);
    }
  }

  // 1. Atoms of the first model, without water, hydrogens or second-choice positions.
  const firstModel = C.model >= 0 ? site.rows[0][C.model] : null;
  const chains = new Map(); // label_asym_id -> { entity, comp, auth, atoms: [] }
  for (const r of site.rows) {
    if (firstModel !== null && r[C.model] !== firstModel) continue;
    const el = r[C.el].toUpperCase();
    if (el === 'H' || el === 'D') continue;
    const comp = r[C.comp];
    if (ADDITIVES.has(comp) || def.dropLigands?.includes(comp)) continue;
    const alt = C.alt >= 0 ? r[C.alt] : '.';
    if (alt !== '.' && alt !== '?' && alt !== 'A' && alt !== '1') continue;
    let chain = chains.get(r[C.asym]);
    if (!chain) { chain = { asym: r[C.asym], entity: r[C.entity], comp, auth: r[C.auth] ?? r[C.asym], atoms: [] }; chains.set(r[C.asym], chain); }
    chain.atoms.push({ x: +r[C.x], y: +r[C.y], z: +r[C.z], el, name: r[C.atom], seq: r[C.seq] });
  }

  // 2. The working molecule: assembly 1 unless the definition says to take the file as it is.
  const opers = new Map(records(cif.get('pdbx_struct_oper_list')).map((o) => [o.id, o]));
  let instances = null;
  if (def.assembly !== false) {
    const want = String(def.assembly ?? '1');
    const gens = records(cif.get('pdbx_struct_assembly_gen')).filter((g) => g.assembly_id === want);
    if (gens.length) {
      instances = [];
      for (const g of gens) {
        const ops = operators(g.oper_expression);
        if (!ops || ops.some((o) => !opers.has(o))) { instances = null; break; }
        for (const op of ops) for (const asym of g.asym_id_list.split(',')) if (chains.has(asym.trim())) instances.push({ chain: chains.get(asym.trim()), op: opers.get(op) });
      }
    }
  }
  if (!instances) instances = [...chains.values()].map((chain) => ({ chain, op: null }));
  const moved = (a, op) => {
    if (!op) return [a.x, a.y, a.z];
    const m = (r, c) => +op[`matrix[${r}][${c}]`], v = (r) => +op[`vector[${r}]`];
    return [1, 2, 3].map((r) => m(r, 1) * a.x + m(r, 2) * a.y + m(r, 3) * a.z + v(r));
  };

  // 3. Sort instances into chains (polymers) and bound molecules, dropping what the definition excludes.
  const describe = (entityId) => tidy(entities.get(entityId)?.pdbx_description ?? '');
  const polymers = [], ligands = [];
  for (const inst of instances) {
    const type = entities.get(inst.chain.entity)?.type ?? (polyType.has(inst.chain.entity) ? 'polymer' : 'non-polymer');
    const desc = describe(inst.chain.entity);
    if (def.drop && def.drop.test(desc)) continue;
    if (type === 'water') continue;
    (type === 'polymer' ? polymers : ligands).push(inst);
  }
  if (!polymers.length) throw new Error(`${def.pdb}: no chains left after filtering`);

  const nice = (entityId) => {
    const desc = describe(entityId);
    for (const [re, name] of def.names ?? []) if (re.test(desc)) return name;
    return readable(desc || `chain ${entityId}`);
  };
  const isNucleic = (entityId) => /nucleotide/i.test(polyType.get(entityId) ?? '');

  // Entities in file order; each gets a colour family.
  const order = [];
  for (const p of polymers) if (!order.includes(p.chain.entity)) order.push(p.chain.entity);
  let proteinTone = 0, dnaTone = 0;
  const toneOfEntity = new Map(order.map((e) => [e, isNucleic(e) ? `dna${(dnaTone++ % 2) + 1}` : `mol${(proteinTone++ % 8) + 1}`]));

  const parts = [];
  const positions = [], elements = [], trace = [];
  const addAtoms = (atoms, op) => {
    const start = elements.length;
    for (const a of atoms) {
      positions.push(...moved(a, op));
      const code = ELEMENTS.indexOf(a.el);
      elements.push(code < 0 ? ELEMENTS.length : code);
    }
    return [start, elements.length - start];
  };

  const copies = new Map();
  for (const p of polymers) copies.set(p.chain.entity, (copies.get(p.chain.entity) ?? 0) + 1);
  const seen = new Map();
  const byEntity = new Map();
  for (const p of polymers) {
    const e = p.chain.entity;
    const k = (seen.get(e) ?? 0) + 1;
    seen.set(e, k);
    const total = copies.get(e);
    const range = addAtoms(p.chain.atoms, p.op);
    // The backbone: one point per building block, split wherever blocks are missing.
    const nucleic = isNucleic(e);
    const anchors = p.chain.atoms.filter((a) => a.name === (nucleic ? 'P' : 'CA'));
    const traces = [];
    let run = [];
    const flush = () => {
      if (run.length >= 2) { traces.push([trace.length / 3, run.length]); for (const q of run) trace.push(...q); }
      run = [];
    };
    const limit = nucleic ? 8.5 : 4.4;
    for (const a of anchors) {
      const q = moved(a, p.op);
      const last = run.at(-1);
      if (last && Math.hypot(q[0] - last[0], q[1] - last[1], q[2] - last[2]) > limit) flush();
      run.push(q);
    }
    flush();
    const id = `c${parts.length + 1}`;
    parts.push({ id, name: total > 1 ? `${nice(e)}, ${k} of ${total}` : nice(e), tone: toneOfEntity.get(e), atoms: range, traces, kind: nucleic ? 'nucleic' : 'protein' });
    if (!byEntity.has(e)) byEntity.set(e, []);
    byEntity.get(e).push(id);
  }

  // Bound molecules: each copy is its own part when there are few, otherwise one part for all.
  const ligandGroups = new Map();
  for (const l of ligands) {
    const key = l.chain.comp + (entities.get(l.chain.entity)?.type === 'branched' ? ':chain' : '');
    if (!ligandGroups.has(key)) ligandGroups.set(key, []);
    ligandGroups.get(key).push(l);
  }
  const boundIds = [];
  for (const [key, list] of ligandGroups) {
    const comp = list[0].chain.comp;
    const branched = key.endsWith(':chain');
    const chemical = tidy(compName.get(comp) ?? comp).toLowerCase();
    const base = branched ? 'sugar chain' : LIGAND_NAMES[comp] ?? (/phospho(choline|ethanolamine|glycerol|serine)|diacyl/.test(chemical) ? 'membrane lipid' : chemical);
    const tone = /\bion$/.test(base) ? 'ion' : 'ligand';
    const label = base.charAt(0).toUpperCase() + base.slice(1);
    if (list.length <= 8) {
      list.forEach((l, i) => {
        const id = `c${parts.length + 1}`;
        parts.push({ id, name: list.length > 1 ? `${label}, ${i + 1} of ${list.length}` : label, tone, atoms: addAtoms(l.chain.atoms, l.op), traces: [], kind: 'bound' });
        boundIds.push(id);
      });
    } else {
      const start = elements.length;
      for (const l of list) addAtoms(l.chain.atoms, l.op);
      const id = `c${parts.length + 1}`;
      parts.push({ id, name: `${label}, ${list.length} copies`, tone, atoms: [start, elements.length - start], traces: [], kind: 'bound' });
      boundIds.push(id);
    }
  }

  // 4. Groups for the panel: the definition's own, else one per kind of chain.
  const groups = [];
  if (def.groups) {
    const taken = new Set();
    for (const [title, re] of def.groups) {
      const ids = order.filter((e) => !taken.has(e) && re.test(describe(e))).flatMap((e) => { taken.add(e); return byEntity.get(e); });
      if (ids.length) groups.push({ title, parts: ids });
    }
    const rest = order.filter((e) => !taken.has(e)).flatMap((e) => byEntity.get(e));
    if (rest.length) groups.push({ title: 'Other chains', parts: rest });
  } else {
    for (const e of order) groups.push({ title: nice(e), parts: byEntity.get(e) });
  }
  if (boundIds.length) groups.push({ title: 'Bound molecules', parts: boundIds });

  // 5. Centre everything and pack.
  const n = elements.length;
  const centre = [0, 0, 0];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) centre[k] += positions[i + k] / n;
  let radius = 0;
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) positions[i + k] -= centre[k];
    radius = Math.max(radius, Math.hypot(positions[i], positions[i + 1], positions[i + 2]));
  }
  for (let i = 0; i < trace.length; i += 3) for (let k = 0; k < 3; k++) trace[i + k] -= centre[k];
  const floats = new Float32Array(positions.length + trace.length);
  floats.set(positions, 0);
  floats.set(trace, positions.length);
  const bytes = Buffer.concat([Buffer.from(floats.buffer), Buffer.from(Uint8Array.from(elements))]);

  const organisms = [...new Set(order.map((e) => species.get(e) ?? 'not stated'))];
  const one = (name) => records(cif.get(name))[0] ?? {};
  const resolution = one('refine').ls_d_res_high ?? one('em_3d_reconstruction').resolution;
  const item = {
    kind: 'molecule',
    id: def.id,
    title: def.title,
    file: `molecules/${def.id}.bin`,
    pdb: def.pdb,
    atoms: n,
    tracePoints: trace.length / 3,
    radius: Math.round(radius * 100) / 100, // ångströms
    organisms,
    method: tidy(one('exptl').method ?? '').toLowerCase(),
    ...(resolution && !/^[.?]$/.test(resolution) ? { resolution: +resolution } : {}),
    entryTitle: tidy(one('struct').title ?? ''),
    parts: parts.map(({ id, name, tone, atoms, traces, kind }) => ({ id, name, tone, atoms, traces, kind })),
    groups,
  };
  return { item, bytes };
}

export { ELEMENTS };
