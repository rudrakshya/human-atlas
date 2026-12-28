// Builds public/atlas/<body>/ for each body from the raw datasets.
//
//   node pipeline/build-assets.mjs [male] [female] [deep] [journeys]     (default: everything whose data is present)
//
// `deep` is the tissue, cell and molecule level, shared by both bodies; its raw
// files are downloaded by pipeline/fetch-deep.mjs. `journeys` rebuilds only the
// journeys, which are otherwise built along with their body; add `male` or
// `female` after it as `journeys:male` for those of one body.
//
// See README.md for where the raw files go.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SYSTEMS } from './classify.mjs';
import { buildJourneys, readDeep } from './journeys.mjs';
import eating from './journeys/eating.mjs';
import breathing from './journeys/breathing.mjs';
import blood from './journeys/blood.mjs';
import herBlood from './journeys/female/blood.mjs';
import herEating from './journeys/female/eating.mjs';
import herBreathing from './journeys/female/breathing.mjs';
import { ready, writeBody } from './lib/mesh.mjs';
import { resolveOrgans } from './organs.mjs';
import * as male from './sources/bodyparts3d.mjs';

const RAW = 'data/raw';
const OUT = 'public/atlas';

const BODIES = {
  male: { present: () => existsSync(join(RAW, 'obj')), source: male },
};

// Each body has its own version of a journey, because its parts and their names differ.
const JOURNEYS = { male: [eating, breathing, blood], female: [herEating, herBreathing, herBlood] };

// The female sources are optional: they are only loaded if their data is there.
if (existsSync(join(RAW, 'hra', '3d-vh-f-united.glb'))) {
  BODIES.female = { present: () => true, source: await import('./sources/hra-female.mjs') };
}

async function main() {
  await ready();
  const wanted = process.argv.slice(2);
  // The deeper level comes first, so a journey's links to it can be checked.
  if (!wanted.length || wanted.includes('deep')) {
    const { buildDeep } = await import('./deep.mjs');
    await buildDeep(RAW, join(OUT, 'deep'));
  }
  for (const [id, body] of Object.entries(BODIES)) {
    const whole = !wanted.length || wanted.includes(id);
    const journeysOnly = !whole && (wanted.includes('journeys') || wanted.includes(`journeys:${id}`)) && JOURNEYS[id];
    if (!whole && !journeysOnly) continue;
    if (!body.present()) { console.log(`${id}: raw data not found, skipped`); continue; }
    const records = await body.source.load(RAW);
    const dir = join(OUT, id);
    const journeys = (manifest) => (JOURNEYS[id] ? buildJourneys(JOURNEYS[id], records, dir, { deep: readDeep(OUT) }).then((list) => ({ ...manifest, journeys: list })) : manifest);
    if (journeysOnly) {
      // Only the journeys: the body's own files are left as they are.
      const path = join(dir, 'manifest.json');
      if (!existsSync(path)) { console.log(`${id}: build the body before its journeys`); continue; }
      writeFileSync(path, JSON.stringify(await journeys(JSON.parse(readFileSync(path, 'utf8')))));
      continue;
    }
    // Some parts are drawn in a journey and nowhere else.
    const own = records.filter((r) => !r.journeyOnly);
    const organs = resolveOrgans(id, own);
    for (const o of organs) console.log(`  ${id}/${o.id}: ${o.parts.length} parts in ${o.groups.map((g) => `${g.title} ${g.parts.length}`).join(', ')}`);
    await writeBody(dir, { ...body.source.meta, systems: SYSTEMS, records: own, organs, extend: journeys });
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
