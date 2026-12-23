// A whole cell with its organelles: Janelia COSEM / OpenOrganelle dataset
// jrc_hela-2, an interphase HeLa cell imaged by focused-ion-beam electron
// microscopy at 4 nm, with each organelle class segmented and published as
// multi-resolution Draco meshes (CC BY 4.0).
//
// `fetchClass` downloads one detail level of one organelle class; `decodeClass`
// turns what was downloaded into a single surface in nanometres.

const BUCKET = 'https://janelia-cosem-datasets.s3.amazonaws.com/';
export const DATASET = 'jrc_hela-2';

// Vesicles (about 40,000 separate specks) are left out: too many small files for too little to see.
export const CLASSES = [
  { id: 'pm_seg', key: 'membrane', budget: 2.5e6 },
  { id: 'nucleus_seg', key: 'nucleus', budget: 1.5e6 },
  { id: 'mito_seg', key: 'mitochondria', budget: 3e6 },
  { id: 'er_seg', key: 'er', budget: 3.5e6 },
  { id: 'golgi_seg', key: 'golgi', budget: 1.5e6 },
  { id: 'endo_seg', key: 'endosomes', budget: 2e6 },
  { id: 'mt-out_seg', key: 'microtubules', budget: 2e6 },
];

/** Reads a segment's `.index` file: where each detail level's pieces sit and how big they are. */
export function parseIndex(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const f3 = (o) => [view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)];
  const chunk = f3(0), origin = f3(12);
  const lods = view.getUint32(24, true);
  let o = 28 + 4 * lods; // skip lod_scales
  const offsets = [];
  for (let l = 0; l < lods; l++) { offsets.push(f3(o)); o += 12; }
  const counts = [];
  for (let l = 0; l < lods; l++) { counts.push(view.getUint32(o, true)); o += 4; }
  const levels = [];
  let at = 0;
  for (let l = 0; l < lods; l++) {
    const n = counts[l];
    const frags = [];
    let bytes = 0;
    for (let i = 0; i < n; i++) {
      const size = view.getUint32(o + 12 * n + 4 * i, true);
      frags.push([view.getUint32(o + 4 * i, true), view.getUint32(o + 4 * n + 4 * i, true), view.getUint32(o + 8 * n + 4 * i, true), bytes, size]);
      bytes += size;
    }
    o += 16 * n;
    levels.push({ start: at, bytes, offset: offsets[l], frags });
    at += bytes;
  }
  return { chunk, origin, levels };
}

async function pool(items, size, work) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; await work(items[i], i); }
  }));
}

async function get(url, range) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, range ? { headers: { Range: `bytes=${range[0]}-${range[1]}` } } : undefined);
      if (!res.ok) throw new Error(`${res.status} for ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt >= 3) throw err;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
}

/**
 * Downloads one organelle class at the finest detail level that fits its
 * byte budget. Returns { meta, data }: a JSON-able description and the packed
 * Draco pieces it points into.
 */
export async function fetchClass(cls, log = () => {}) {
  const base = `${BUCKET}${DATASET}/neuroglancer/mesh/${cls.id}/`;
  const info = JSON.parse((await get(`${base}info`)).toString());
  const ids = [];
  let token = '';
  do {
    const xml = (await get(`${BUCKET}?list-type=2&prefix=${DATASET}/neuroglancer/mesh/${cls.id}/&max-keys=1000${token ? `&continuation-token=${encodeURIComponent(token)}` : ''}`)).toString();
    for (const m of xml.matchAll(/<Key>[^<]*\/(\d+)\.index<\/Key>/g)) ids.push(m[1]);
    token = /<NextContinuationToken>([^<]+)</.exec(xml)?.[1] ?? '';
  } while (token);
  log(`${cls.key}: ${ids.length} pieces listed`);

  const segs = new Array(ids.length);
  await pool(ids, 32, async (id, i) => { segs[i] = { id, ...parseIndex(await get(`${base}${id}.index`)) }; });

  // The finest level (0) that the whole class can afford.
  const deepest = Math.max(...segs.map((s) => s.levels.length));
  let level = deepest - 1;
  for (let l = 0; l < deepest; l++) {
    const total = segs.reduce((sum, s) => sum + s.levels[Math.min(l, s.levels.length - 1)].bytes, 0);
    if (total <= cls.budget) { level = l; break; }
  }
  const chunks = new Array(segs.length);
  await pool(segs, 24, async (s, i) => {
    const lod = Math.min(level, s.levels.length - 1);
    const lv = s.levels[lod];
    chunks[i] = lv.bytes ? await get(`${base}${s.id}`, [lv.start, lv.start + lv.bytes - 1]) : Buffer.alloc(0);
  });
  let at = 0;
  const meta = { class: cls.id, key: cls.key, transform: info.transform, bits: info.vertex_quantization_bits, level, segments: [] };
  segs.forEach((s, i) => {
    const lod = Math.min(level, s.levels.length - 1);
    const lv = s.levels[lod];
    meta.segments.push({ id: s.id, lod, chunk: s.chunk, origin: s.origin, offset: lv.offset, at, frags: lv.frags.filter((f) => f[4] > 0) });
    at += chunks[i].length;
  });
  log(`${cls.key}: detail level ${level} of ${deepest - 1}, ${(at / 1048576).toFixed(1)} MB`);
  return { meta, data: Buffer.concat(chunks) };
}

/** Turns a downloaded class into one surface, in nanometres. `draco` is a draco3d decoder module. */
export function decodeClass(meta, data, draco) {
  const positions = [], indices = [];
  const t = meta.transform;
  const steps = 2 ** meta.bits - 1;
  const decoder = new draco.Decoder();
  for (const seg of meta.segments) {
    const scale = 2 ** seg.lod;
    for (const [fx, fy, fz, off, size] of seg.frags) {
      const mesh = new draco.Mesh();
      const status = decoder.DecodeArrayToMesh(data.subarray(seg.at + off, seg.at + off + size), size, mesh);
      if (!status.ok() || !mesh.ptr) { draco.destroy(mesh); continue; }
      const attr = decoder.GetAttribute(mesh, decoder.GetAttributeId(mesh, draco.POSITION));
      const points = mesh.num_points(), faces = mesh.num_faces();
      const pBytes = points * 3 * 4, iBytes = faces * 3 * 4;
      const pPtr = draco._malloc(pBytes), iPtr = draco._malloc(iBytes);
      decoder.GetAttributeDataArrayForAllPoints(mesh, attr, draco.DT_FLOAT32, pBytes, pPtr);
      decoder.GetTrianglesUInt32Array(mesh, iBytes, iPtr);
      const p = new Float32Array(draco.HEAPF32.buffer, pPtr, points * 3);
      const ix = new Uint32Array(draco.HEAPU32.buffer, iPtr, faces * 3);
      const base = positions.length / 3;
      const frag = [fx, fy, fz];
      for (let i = 0; i < p.length; i += 3) {
        // Voxel position, then the dataset's voxel-to-nanometre transform.
        const v = [0, 1, 2].map((k) => seg.origin[k] + seg.offset[k] + seg.chunk[k] * scale * (frag[k] + p[i + k] / steps));
        positions.push(
          t[0] * v[0] + t[1] * v[1] + t[2] * v[2] + t[3],
          t[4] * v[0] + t[5] * v[1] + t[6] * v[2] + t[7],
          t[8] * v[0] + t[9] * v[1] + t[10] * v[2] + t[11],
        );
      }
      for (let i = 0; i < ix.length; i++) indices.push(base + ix[i]);
      draco._free(pPtr); draco._free(iPtr);
      draco.destroy(mesh);
    }
  }
  draco.destroy(decoder);
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
