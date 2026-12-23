// Mesh helpers shared by every source: reading, welding, simplifying, and
// writing a body out as compressed GLB files plus a manifest.
import { readFileSync, writeFileSync, mkdirSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Document, NodeIO, Logger } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

export const ready = () => Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);

export const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Reads a Wavefront OBJ. `toViewer` maps a source point to viewer space. */
export function parseObj(path, toViewer) {
  const text = readFileSync(path, 'utf8');
  const header = {};
  const pos = [];
  const idx = [];
  let start = 0;
  while (start < text.length) {
    let end = text.indexOf('\n', start);
    if (end === -1) end = text.length;
    const c0 = text.charCodeAt(start);
    if (c0 === 118 /* v */ && text.charCodeAt(start + 1) === 32) {
      const p = text.slice(start + 2, end).trim().split(/\s+/);
      toViewer(+p[0], +p[1], +p[2], pos);
    } else if (c0 === 102 /* f */ && text.charCodeAt(start + 1) === 32) {
      const p = text.slice(start + 2, end).trim().split(/\s+/);
      const a = parseInt(p[0], 10) - 1;
      for (let i = 1; i + 1 < p.length; i++) idx.push(a, parseInt(p[i], 10) - 1, parseInt(p[i + 1], 10) - 1);
    } else if (c0 === 35 /* # */) {
      const line = text.slice(start + 1, end).trim();
      const cut = line.indexOf(' : ');
      if (cut > 0) header[line.slice(0, cut).trim()] = line.slice(cut + 3).trim();
    }
    start = end + 1;
  }
  return { header, positions: new Float32Array(pos), indices: new Uint32Array(idx) };
}

/** Reads an STL file, binary or text, as an unindexed triangle soup. */
export function parseStl(path) {
  const buf = readFileSync(path);
  const count = buf.length >= 84 ? buf.readUInt32LE(80) : 0;
  if (buf.length === 84 + count * 50) {
    const positions = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) {
      const o = 84 + t * 50 + 12;
      for (let k = 0; k < 9; k++) positions[t * 9 + k] = buf.readFloatLE(o + k * 4);
    }
    const indices = new Uint32Array(count * 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    return { positions, indices };
  }
  const nums = [];
  for (const m of buf.toString('utf8').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) nums.push(+m[1], +m[2], +m[3]);
  const indices = new Uint32Array(nums.length / 3);
  for (let i = 0; i < indices.length; i++) indices[i] = i;
  return { positions: new Float32Array(nums), indices };
}

/** Merges vertices that share a position so the simplifier sees one surface. */
export function weld(positions, indices) {
  const map = new Map();
  const remap = new Uint32Array(positions.length / 3);
  const out = [];
  for (let i = 0; i < remap.length; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`;
    let j = map.get(key);
    if (j === undefined) {
      j = out.length / 3;
      map.set(key, j);
      out.push(x, y, z);
    }
    remap[i] = j;
  }
  const idx = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = remap[indices[i]], b = remap[indices[i + 1]], c = remap[indices[i + 2]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  return { positions: new Float32Array(out), indices: new Uint32Array(idx) };
}

function compact(positions, indices) {
  const remap = new Int32Array(positions.length / 3).fill(-1);
  const out = [];
  const idx = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (remap[v] === -1) {
      remap[v] = out.length / 3;
      out.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    }
    idx[i] = remap[v];
  }
  return { positions: new Float32Array(out), indices: idx };
}

/** Keeps every triangle up to `keep`, then `ratio` of the rest. */
export function simplify({ positions, indices }, { keep, ratio, maxError = 0.02 }) {
  const tris = indices.length / 3;
  if (tris <= keep) return { positions, indices };
  const target = Math.round(keep + (tris - keep) * ratio) * 3;
  const [simplified] = MeshoptSimplifier.simplify(indices, positions, 3, target, maxError);
  return compact(positions, simplified);
}

export function mergeGeometries(list) {
  if (list.length === 1) return list[0];
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.positions.length; ni += g.indices.length; }
  const positions = new Float32Array(nv);
  const indices = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    positions.set(g.positions, vo);
    const base = vo / 3;
    for (let i = 0; i < g.indices.length; i++) indices[io + i] = g.indices[i] + base;
    vo += g.positions.length;
    io += g.indices.length;
  }
  return { positions, indices };
}

export function computeNormals(positions, indices) {
  const n = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const e1x = positions[b] - positions[a], e1y = positions[b + 1] - positions[a + 1], e1z = positions[b + 2] - positions[a + 2];
    const e2x = positions[c] - positions[a], e2y = positions[c + 1] - positions[a + 1], e2z = positions[c + 2] - positions[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    for (const v of [a, b, c]) { n[v] += nx; n[v + 1] += ny; n[v + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
  }
  return n;
}

export function centroid({ positions }) {
  let x = 0, y = 0, z = 0;
  const n = positions.length / 3;
  for (let i = 0; i < positions.length; i += 3) { x += positions[i]; y += positions[i + 1]; z += positions[i + 2]; }
  return [x / n, y / n, z / n];
}

/** A colour family for the viewer, finer than the body system. */
export function toneOf(system, name) {
  const n = name.toLowerCase();
  const has = (re) => re.test(n);
  switch (system) {
    case 'cardiovascular': {
      const pulmonary = has(/\b(pulmonary|segmental|lingular|subsegmental)\b/) && !has(/\bbronchial (artery|vein)\b/);
      if (has(/\b(vein|veins|venous|vena cava|sinus)\b/)) return pulmonary ? 'artery' : 'vein';
      if (has(/\b(valve|leaflet|cusp)\b/)) return 'valve';
      if (has(/\b(artery|arteries|arterial|arteria|aorta|aortic|trunk|arch)\b/)) return pulmonary ? 'vein' : 'artery';
      return 'heart';
    }
    case 'skeletal': return has(/cartilage|meniscus/) ? 'cartilage' : has(/ligament|enthesis/) ? 'tendon' : 'bone';
    case 'nervous':
      if (has(/\b(nerve|nerves|ganglion|plexus|branch)\b/) && !has(/choroid/)) return 'nerve';
      if (has(/ventricle|aqueduct|central canal/)) return 'fluid';
      if (has(/white matter|callosum|capsule|fornix|commissure|peduncle|\btract\b|radiation|fasciculus|lemniscus|chiasm|pyramid/)) return 'white';
      if (has(/nucle|putamen|pallid|thalam|amygdal|hippocamp|caudate|claustrum|substantia|subiculum|dentate|habenul|septal|zona incerta/)) return 'nucleus';
      return 'brain';
    case 'respiratory': return has(/\b(lung|lobe|bronchopulmonary|hilum)\b/) ? 'lung' : has(/cartilage|cricoid|arytenoid|epiglott/) ? 'cartilage' : 'airway';
    case 'digestive':
      if (has(/\b(tooth|teeth|molar|incisor|canine)\b/)) return 'tooth';
      if (has(/\b(liver|hepat\w+)\b/) && !has(/duct|biliary/)) return 'liver';
      if (has(/\b(gallbladder|bile|biliary|cystic duct)\b/)) return 'bile';
      if (has(/\b(pancrea\w*|parotid|sublingual|submandibular)\b/)) return 'gland';
      if (has(/\b(tongue|\w*glossus|constrictor|\w*pharyngeus)\b/)) return 'muscle';
      return 'gut';
    case 'urinary':
      if (has(/caly[xc]|renal pelvis|ureter|bladder|urethra/)) return 'urinary';
      if (has(/cortex|column|capsule/)) return 'cortex';
      return has(/kidney|renal|medulla|pyramid|papilla/) ? 'kidney' : 'urinary';
    case 'muscular': return has(/tendon/) ? 'tendon' : 'muscle';
    case 'connective': return has(/dis[ck]|meniscus|cartilage/) ? 'cartilage' : 'tendon';
    case 'endocrine': return 'gland';
    case 'lymphatic': return 'lymph';
    case 'reproductive': return 'reproductive';
    case 'sensory': return has(/\b(sclera|cornea|lens|eyeball|vitreous|humor)\b/) ? 'eye' : has(/muscle|rectus|oblique|levator/) ? 'muscle' : 'sense';
    case 'integumentary': return has(/hair|eyebrow/) ? 'hair' : has(/\bfat\b|adipose/) ? 'gland' : 'skin';
    default: return system;
  }
}

const io = () =>
  new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

/** Writes named geometries to one Meshopt-compressed GLB. Returns { tris, bytes }. */
export async function writeGlb(path, items) {
  const doc = new Document();
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const buffer = doc.createBuffer();
  const scene = doc.createScene('atlas');
  let tris = 0;
  for (const { id, geo } of items) {
    const normals = computeNormals(geo.positions, geo.indices);
    tris += geo.indices.length / 3;
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(geo.positions).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normals).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(geo.indices).setBuffer(buffer));
    scene.addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(prim)));
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io().write(path, doc);
  return { tris, bytes: statSync(path).size };
}

export const readGlb = (path) => io().read(path);

/**
 * Writes one body: a GLB per system, a full-detail GLB per organ, and the manifest.
 * `records` are { id, name, system, trail, geos, ref? } with geos in viewer space.
 * `extend`, if given, is handed the manifest once the body's own files are written.
 */
export async function writeBody(outDir, { body, title, source, note, systems, records, organs, budget, extend }) {
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, 'organs'), { recursive: true });

  const light = new Map();
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let trisIn = 0;
  // A `detached` record is listed and drawn in its organ view, but has no place in the body.
  const inBody = records.filter((r) => !r.detached);
  for (const r of inBody) {
    for (const g of r.geos) trisIn += g.indices.length / 3;
    const geo = mergeGeometries(r.geos.map((g) => simplify(g, budget)));
    light.set(r.id, geo);
    for (let i = 0; i < geo.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = geo.positions[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
  }

  const manifest = { body, title, source, note, bounds: { min, max }, systems: [], parts: [], organs: [] };
  let trisOut = 0, bytes = 0;
  for (const sys of systems) {
    const collate = (a, b) => a.name.localeCompare(b.name, 'en', { numeric: true });
    const mine = inBody.filter((r) => r.system === sys.id).sort(collate);
    if (!mine.length) continue;
    const file = `${sys.id}.glb`;
    const out = await writeGlb(join(outDir, file), mine.map((r) => ({ id: r.id, geo: light.get(r.id) })));
    trisOut += out.tris;
    bytes += out.bytes;
    manifest.systems.push({ id: sys.id, title: sys.title, blurb: sys.blurb, file, parts: mine.length, triangles: out.tris, bytes: out.bytes });
    for (const r of [...mine, ...records.filter((x) => x.detached && x.system === sys.id).sort(collate)]) {
      const name = sentence(r.name);
      manifest.parts.push({
        id: r.id,
        name,
        system: sys.id,
        tone: r.tone ?? toneOf(sys.id, r.name),
        trail: r.trail.filter((t) => t.toLowerCase() !== r.name.toLowerCase()).slice(-5).map(sentence),
        ...(r.ref ? { ref: r.ref } : {}),
        ...(r.detached ? { detached: true } : {}),
      });
    }
  }

  const byId = new Map(records.map((r) => [r.id, r]));
  let organBytes = 0;
  for (const organ of organs) {
    const file = `organs/${organ.id}.glb`;
    const items = organ.parts.map((id) => ({ id, geo: mergeGeometries(byId.get(id).geos) }));
    const out = await writeGlb(join(outDir, file), items);
    organBytes += out.bytes;
    manifest.organs.push({ ...organ, file, triangles: out.tris, bytes: out.bytes });
  }

  // `extend` may write more files beside these and add what it made to the manifest.
  const full = extend ? await extend(manifest) : manifest;
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(full));
  const mb = (n) => (n / 1048576).toFixed(1);
  console.log(`${body}: ${manifest.parts.length} parts, ${trisIn} -> ${trisOut} triangles, ${mb(bytes)} MB; ${organs.length} organ views, ${mb(organBytes)} MB`);
  return full;
}
