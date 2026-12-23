// BodyParts3D release 4.0 leaves out some structures that release 3.0 has:
// the lung lobes, the muscles of the face and jaw, several trunk muscles and
// a few others. This picks those parts out of release 3.0, taking care not to
// add anything release 4.0 already covers under another name.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { systemFor, chain } from './classify.mjs';

const rows = (file) =>
  readFileSync(file, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));

// Release 4.0 lists these as concepts but builds them only from airways and
// vessels, so the lung tissue itself has to come from release 3.0.
const ALWAYS = /\blobe of (left |right )?lung\b/;

// Covered by release 4.0 in a way a name comparison cannot see.
const NEVER = /^(eyeball|ear|wall of heart|(left|right) costal cartilage|choroid plexus of (left|right) cerebral hemisphere|white matter structure of cerebral hemisphere|set of (head hairs|pubic hairs|eyebrows|interspinales thoracis|posterior veins of left ventricle|(lateral|medial) lumbar intertransversarius muscles)|right stria terminalis|anterior limb of (left|right) internal capsule|(left|right) superior parietal lobule precuneus|orbital gyri straight gyrus)$/;

// Leading qualifiers that release 4.0 often drops or phrases differently.
const QUALIFIER = /^((left|right)\s+|set of\s+|(humeral|ulnar|radial|humeroulnar|deep|superficial|upper|lower) (head|part) of\s+|(anterior|posterior) belly of\s+|(orbital|palpebral|superior oblique|inferior oblique|vertical intermediate) part of\s+)+/;

export function supplement(rawDir, v4Names, v4Ids, v4Concepts) {
  const dir = join(rawDir, 'v3');
  if (!existsSync(join(dir, 'parts_list_e.txt')) || !existsSync(join(dir, 'obj'))) return [];

  const names = new Map(rows(join(dir, 'parts_list_e.txt')).map(([id, en]) => [id, en]));
  const composites = new Set(rows(join(dir, 'composite_parts.txt')).map((r) => r[0]));
  const parents = new Map();
  const kids = new Map();
  for (const [p, , c] of rows(join(dir, 'conventional_part_of.txt'))) {
    if (!parents.has(c)) parents.set(c, []);
    parents.get(c).push(p);
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(c);
  }
  const sizeMemo = new Map();
  const size = (id) => {
    if (sizeMemo.has(id)) return sizeMemo.get(id);
    sizeMemo.set(id, 1);
    let n = 1;
    for (const k of kids.get(id) ?? []) n += size(k);
    sizeMemo.set(id, n);
    return n;
  };

  const lowerV4 = [...v4Names].map((n) => n.toLowerCase());
  const out = [];
  for (const [id, name] of names) {
    if (composites.has(id) || !existsSync(join(dir, 'obj', `${id}.obj`))) continue;
    const lower = name.toLowerCase();
    if (!ALWAYS.test(lower)) {
      if (/, nsn$/.test(lower) || NEVER.test(lower)) continue;
      if (v4Ids.has(id) || v4Concepts.has(id) || v4Names.has(lower)) continue;
      const stem = lower.replace(QUALIFIER, '').replace(/\b(left|right)\s+/g, '');
      if (lowerV4.some((n) => new RegExp(`\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(n))) continue;
    }
    const trail = chain(id, (c) => parents.get(c), size, (c) => names.get(c) ?? '')
      .filter((n) => n && n !== 'human body' && n !== name);
    // Release 3.0 names muscles without the word "muscle", and nearly everything
    // left after the filters above is one, so that is the fallback.
    const system =
      /\blung\b/.test(lower) ? 'respiratory'
      : /cartilage/.test(lower) ? 'skeletal'
      : /papillary/.test(lower) ? 'cardiovascular'
      : systemFor([name], [name]) ?? 'muscular';
    out.push({ id, name, system, trail, file: join(dir, 'obj', `${id}.obj`) });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const raw = process.argv[2] ?? 'data/raw';
  const headers = JSON.parse(readFileSync(join(raw, 'headers.json'), 'utf8'));
  const v4Names = new Set(Object.values(headers).map((h) => (h['English name'] ?? '').toLowerCase()));
  const v4Ids = new Set(Object.values(headers).map((h) => h['Concept ID']));
  const v4Concepts = new Set();
  for (const f of ['isa_parts_list_e.txt', 'partof_parts_list_e.txt']) for (const r of rows(join(raw, f))) v4Concepts.add(r[0]);
  const list = supplement(raw, v4Names, v4Ids, v4Concepts);
  console.log(list.length, 'parts');
  for (const p of list) console.log(`${p.system.padEnd(14)} ${p.name}  ⟵ ${p.trail.slice(-3).join(' > ')}`);
}
