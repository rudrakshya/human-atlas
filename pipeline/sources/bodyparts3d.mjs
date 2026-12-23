// The male body: BodyParts3D release 4.0, with the parts it lacks taken from
// release 3.0. Returns one record per anatomical concept.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classify } from '../classify.mjs';
import { supplement } from '../supplement.mjs';
import { parseObj, weld, sentence } from '../lib/mesh.mjs';

// BodyParts3D: x = the body's left, y = backwards, z = up, in millimetres.
// Viewer: x = the body's left, y = up, z = forwards, in metres.
const toViewer = (x, y, z, out) => out.push(x * 0.001, z * 0.001, -y * 0.001);

export const meta = {
  body: 'male',
  title: 'Male',
  source: 'BodyParts3D releases 4.0 and 3.0, © The Database Center for Life Science, licensed under CC Attribution 4.0 International. Meshes simplified, merged per concept and re-oriented.',
  budget: { keep: 500, ratio: 0.17 },
};

export function load(rawDir) {
  const { elements } = classify(rawDir);
  const parts = new Map();
  for (const e of elements) {
    const raw = parseObj(join(rawDir, 'obj', `${e.el}.obj`), toViewer);
    const id = raw.header['Concept ID'] || e.fma;
    const name = raw.header['English name'] || sentence(e.name);
    let part = parts.get(id);
    if (!part) {
      part = { id, name, votes: {}, trail: e.trail, tags: new Set(), geos: [] };
      parts.set(id, part);
    }
    part.votes[e.system] = (part.votes[e.system] ?? 0) + 1;
    part.geos.push(weld(raw.positions, raw.indices));
    for (const t of e.tags) part.tags.add(t);
    if (e.trail.length > part.trail.length) part.trail = e.trail;
  }

  const v4Names = new Set([...parts.values()].map((p) => p.name.toLowerCase()));
  const v4Concepts = new Set();
  for (const f of ['isa_parts_list_e.txt', 'partof_parts_list_e.txt']) {
    for (const line of readFileSync(join(rawDir, f), 'utf8').split(/\r?\n/).slice(1)) if (line) v4Concepts.add(line.split('\t')[0]);
  }
  for (const x of supplement(rawDir, v4Names, new Set(parts.keys()), v4Concepts)) {
    const raw = parseObj(x.file, toViewer);
    parts.set(x.id, {
      id: x.id, name: x.name, votes: { [x.system]: 1 }, trail: x.trail,
      tags: new Set([x.name, ...x.trail].map((t) => t.toLowerCase())),
      geos: [weld(raw.positions, raw.indices)],
    });
  }

  return [...parts.values()].map((p) => ({
    id: p.id,
    name: p.name,
    system: Object.entries(p.votes).sort((a, b) => b[1] - a[1])[0][0],
    trail: p.trail,
    tags: p.tags,
    geos: p.geos,
  }));
}
