// Downloads the raw data for the tissue, cell and molecule views into data/raw/.
//
//   node pipeline/fetch-deep.mjs [molecules] [tissues] [neuron] [cell]   (default: all four)
//
// Files already present are kept, so it is safe to run again.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { MOLECULES, NEURON, FTU_INDEX_URL } from './deep.mjs';
import { CLASSES, DATASET, fetchClass } from './sources/openorganelle.mjs';

const RAW = 'data/raw';
const wanted = process.argv.slice(2);
const want = (name) => !wanted.length || wanted.includes(name);

async function download(url, path) {
  if (existsSync(path)) return false;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  return true;
}

if (want('molecules')) {
  mkdirSync(join(RAW, 'pdb'), { recursive: true });
  for (const m of MOLECULES) {
    const got = await download(`https://files.rcsb.org/download/${m.pdb}.cif`, join(RAW, 'pdb', `${m.pdb}.cif`));
    console.log(`molecule ${m.pdb} ${got ? 'downloaded' : 'already there'}`);
  }
}

if (want('tissues')) {
  const dir = join(RAW, 'ftu');
  mkdirSync(dir, { recursive: true });
  await download(FTU_INDEX_URL, join(dir, 'index.json'));
  const { readFileSync } = await import('node:fs');
  const plates = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))['@graph'];
  for (const plate of plates) {
    const svg = plate.illustration_files.find((f) => f.file_format === 'image/svg+xml');
    if (!svg) continue;
    const got = await download(svg.file, join(dir, svg.file.split('/').pop()));
    console.log(`tissue ${plate.label} ${got ? 'downloaded' : 'already there'}`);
  }
}

if (want('neuron')) {
  const dir = join(RAW, 'neuron');
  mkdirSync(dir, { recursive: true });
  const zip = join(dir, 'dendrites.zip');
  await download(NEURON.url, zip);
  execFileSync('unzip', ['-o', '-q', '-j', zip, `${NEURON.folder}/${NEURON.file}`, '-d', dir]);
  console.log(`neuron ${NEURON.file} ready`);
}

if (want('cell')) {
  const dir = join(RAW, 'cell', DATASET);
  mkdirSync(dir, { recursive: true });
  for (const cls of CLASSES) {
    if (existsSync(join(dir, `${cls.key}.json`))) { console.log(`cell ${cls.key} already there`); continue; }
    const { meta, data } = await fetchClass(cls, (line) => console.log(`cell ${line}`));
    writeFileSync(join(dir, `${cls.key}.bin`), data);
    writeFileSync(join(dir, `${cls.key}.json`), JSON.stringify(meta));
  }
}
