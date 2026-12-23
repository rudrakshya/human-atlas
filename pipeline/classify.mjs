// Reads the BodyParts3D tables and assigns every mesh element a name, a body
// system and a "part of" trail. No mesh data is touched here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SYSTEMS = [
  { id: 'skeletal', title: 'Skeletal', blurb: 'Bones and cartilage that carry load and protect organs.' },
  { id: 'muscular', title: 'Muscular', blurb: 'Muscles that pull on bone to move and hold the body.' },
  { id: 'cardiovascular', title: 'Cardiovascular', blurb: 'The heart and the arteries and veins that carry blood.' },
  { id: 'nervous', title: 'Nervous', blurb: 'Brain, spinal cord and the nerves that branch from them.' },
  { id: 'respiratory', title: 'Respiratory', blurb: 'Airways and lungs, where blood takes up oxygen.' },
  { id: 'digestive', title: 'Digestive', blurb: 'The tract and glands that break food down and absorb it.' },
  { id: 'urinary', title: 'Urinary', blurb: 'Kidneys, ureters and bladder, which filter blood and store urine.' },
  { id: 'reproductive', title: 'Reproductive', blurb: 'Organs that make and carry reproductive cells.' },
  { id: 'endocrine', title: 'Endocrine', blurb: 'Glands that release hormones into the blood.' },
  { id: 'lymphatic', title: 'Lymphatic and immune', blurb: 'Spleen, thymus, tonsils and lymph nodes.' },
  { id: 'sensory', title: 'Senses', blurb: 'The eyes, ears and other organs that detect the outside world.' },
  { id: 'connective', title: 'Connective tissue', blurb: 'Ligaments, tendons, joints and membranes that bind parts together.' },
  { id: 'integumentary', title: 'Skin', blurb: 'The outer covering of the body.' },
];

const rows = (file) =>
  readFileSync(file, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split('\t'));

function loadTree(dir, tree) {
  const names = new Map();
  for (const [id, , en] of rows(join(dir, `${tree}_parts_list_e.txt`))) names.set(id, en);
  const parents = new Map();
  for (const [p, , c] of rows(join(dir, `${tree}_inclusion_relation_list.txt`))) {
    if (!parents.has(c)) parents.set(c, []);
    parents.get(c).push(p);
  }
  const conceptEls = new Map();
  const elConcepts = new Map();
  for (const [c, , e] of rows(join(dir, `${tree}_element_parts.txt`))) {
    if (!conceptEls.has(c)) conceptEls.set(c, new Set());
    conceptEls.get(c).add(e);
    if (!elConcepts.has(e)) elConcepts.set(e, new Set());
    elConcepts.get(e).add(c);
  }
  return { names, parents, conceptEls, elConcepts };
}

// Three passes, each tried against every name from most to least specific.
// 1. Regions whose parts should stay together whatever tissue they are.
const REGION_FIRST = [
  ['integumentary', /\b(skin|integument|nail|hair|hairs|eyebrow|eyelash)\b/],
  ['respiratory', /\b(larynx|laryngeal|trachea\w*|bronchus|bronchi|bronchial tree|bronchiole|cricoid|arytenoid|epiglott\w*|thyroid cartilage|corniculate|cuneiform cartilage)\b/],
  ['sensory', /\b(eyeball|eyelid|lens|cornea|sclera|retina|iris|choroid|ciliar\w+|lacrimal (sac|lake|canalicul\w+|gland|duct)|vitreous|chamber of \w+ eyeball|cochlea\w*|semicircular|tympanic|auditory ossicle|malleus|incus|stapes|auricle of \w+ ear|external ear|internal ear|middle ear)\b/],
];
// 2. What the part is made of.
const TISSUE = [
  ['cardiovascular', /\b(artery|arteries|arterial|arteriole|vein|veins|venous|venule|aorta|aortic|vena cava|vascular tree|vasculature|tributary of|vascular)\b/],
  ['nervous', /\b(nerve|nerves|neural|neuraxis|ganglion|plexus|gyrus|sulcus|cerebr\w*|cerebell\w*|brain|brainstem|spinal cord|thalam\w*|hypothalam\w*|medulla oblongata|pons|midbrain|white matter|gray matter|grey matter|hippocamp\w*|amygdal\w*|caudate|putamen|pallid\w*|fornix|corpus callosum|commissure|(fourth|third|lateral) ventricle|ventricular system of brain|subarachnoid|interventricular foramen|interpeduncular|decussation|peduncle|lobule|vermis|colliculus|nucleus|optic (tract|chiasm)|olfactory (bulb|tract)|dura mater|arachnoid|pia mater|meninx|falx|tentorium)\b/],
  ['connective', /\b(ligament|ligamentum|tendon|tendinous|aponeurosis|fascia|fascial|retinaculum|interosseous membrane|\w*hyoid membrane|joint|articular (disc|disk|capsule)|meniscus|intervertebral dis[ck]|labrum|bursa|symphysis|linea alba|tendon sheath|check ligament)\b/],
  ['muscular', /\b(muscle|muscles|musculature|diaphragm|trapezius|levator ani)\b/],
  ['skeletal', /\b(bone|bones|vertebra\w*|rib|ribs|costal cartilage|cartilage|sternum|skull|cranium|mandible|maxilla|phalanx|sacrum|coccyx|femur|tibia|fibula|humerus|radius|ulna|scapula|clavicle|patella|hyoid bone|skeleton|skeletal system)\b/],
];
// 3. Which organ system the organ belongs to.
const ORGAN = [
  ['lymphatic', /\b(spleen|thymus|tonsil\w*|lymph|lymphatic|lymphoid)\b/],
  ['endocrine', /\b(endocrine|thyroid gland|parathyroid|adrenal|suprarenal|pituitary|hypophysis|pineal)\b/],
  ['reproductive', /\b(genital|testis|epididymis|prostate|seminal|penis|scrotum|deferent|spermatic|uterus|ovary|vagina|bulbo-?urethral)\b/],
  ['urinary', /\b(urinary|kidney|ureter|urethra|renal)\b/],
  ['cardiovascular', /\b(cardiovascular|heart|atrium|ventricle|coronary|cardiac|valve|pericardi\w+|papillary)\b/],
  ['respiratory', /\b(respiratory|lung|nasal cavity|pleura\w*|lobe of \w+ lung)\b/],
  ['digestive', /\b(alimentary|gastrointestinal|digestive|stomach|intestine|colon|rectum|anus|anal|esophagus|oesophagus|liver|hepat\w+|gallbladder|bile|biliary|pancrea\w*|tongue|tooth|teeth|gingiva|salivary|parotid|submandibular gland|sublingual|pharynx|duoden\w*|jejun\w*|ile\w*|caecum|cecum|appendix|mouth|palate|uvula|peritone\w*|mesenter\w*|omentum)\b/],
  ['sensory', /\b(eye|ear|orbit|lacrimal|nose)\b/],
  ['nervous', /\bnervous system\b/],
];
// 0. Unambiguous words in the part's own name (not its ancestors).
const OWN_NAME = [
  ['digestive', /^(?!.*\b(artery|vein|branch)\b).*\b(liver|hepatovenous|biliary|hepatic duct|bile duct)\b/],
  ['cardiovascular', /\b(artery|arteries|arterial|vein|veins|venous|aorta|aortic|vena cava|valve|leaflet|cusp|arteria|palmar arch|plantar arch)\b/],
  ['nervous', /\b(nerve|nerves|ganglion|plexus)\b/],
  ['endocrine', /\b(pineal|pituitary)\b/],
  ['connective', /\b(raphe|linea alba)\b/],
  ['respiratory', /\b(conus elasticus)\b/],
];
const RULES = [REGION_FIRST, TISSUE, ORGAN];

// ownNames: the part's own name and close synonyms. allNames: those plus every
// ancestor, most specific first.
export function systemFor(ownNames, allNames) {
  for (const n of ownNames) {
    const lower = n.toLowerCase();
    for (const [sys, re] of OWN_NAME) if (re.test(lower)) return sys;
  }
  for (const pass of RULES) {
    for (const n of allNames) {
      const lower = n.toLowerCase();
      for (const [sys, re] of pass) if (re.test(lower)) return sys;
    }
  }
  return null;
}

// Walks up a tree one parent at a time, always taking the tightest parent, so
// the result reads as a single chain from the whole body down to the part.
export function chain(start, parentsOf, sizeOf, nameOf) {
  const out = [];
  const seen = new Set([start]);
  let cur = start;
  for (;;) {
    const ps = (parentsOf(cur) ?? []).filter((p) => !seen.has(p));
    if (!ps.length) break;
    ps.sort((x, y) => sizeOf(x) - sizeOf(y));
    cur = ps[0];
    seen.add(cur);
    out.push(nameOf(cur));
  }
  return out.reverse();
}

export function classify(rawDir) {
  const isa = loadTree(rawDir, 'isa');
  const partof = loadTree(rawDir, 'partof');
  const elements = [...isa.elConcepts.keys()].sort();

  const ancestors = (tree, start) => {
    const seen = new Set();
    const stack = [...start];
    while (stack.length) {
      const c = stack.pop();
      if (seen.has(c)) continue;
      seen.add(c);
      for (const p of tree.parents.get(c) ?? []) stack.push(p);
    }
    return seen;
  };

  const out = [];
  for (const el of elements) {
    // The most specific concept is the one that contains the fewest elements.
    const pick = (tree) => {
      const cs = [...(tree.elConcepts.get(el) ?? [])];
      cs.sort((a, b) => tree.conceptEls.get(a).size - tree.conceptEls.get(b).size);
      return cs;
    };
    const isaCs = pick(isa);
    const poCs = pick(partof);
    const leaf = isaCs[0];
    const leafSize = isa.conceptEls.get(leaf).size;
    const name = isa.names.get(leaf) ?? el;

    // System: try the specific names first, then walk outwards.
    const ordered = [
      ...isaCs.map((c) => isa.names.get(c)),
      ...poCs.map((c) => partof.names.get(c)),
    ].filter(Boolean);
    const system = systemFor(ordered.slice(0, Math.min(3, isaCs.length)), ordered);

    // Trail: a single chain through the part-of tree, falling back to is-a.
    const SKIP = /^(human body|body proper|anatomical entity|physical anatomical entity|material anatomical entity|anatomical structure|cardinal organ part|organ region|organ segment|organ zone|organ|solid organ|cavitated organ|nonparenchymatous organ|parenchymatous organ|organ component|organ with .*|anatomical set|set of organs|set of organ parts|set of organ regions|body compartment|.* \(in vivo\)|.*\(in-vivo\))$/;
    const tree = poCs.length ? partof : isa;
    const leafOf = poCs.length ? poCs[0] : leaf;
    const trail = chain(leafOf, (c) => tree.parents.get(c), (c) => tree.conceptEls.get(c)?.size ?? 1e9, (c) => tree.names.get(c) ?? '')
      .filter((n) => n && !SKIP.test(n) && n !== name);
    if (poCs.length && tree.names.get(leafOf) !== name && tree.conceptEls.get(leafOf).size > 1) trail.push(tree.names.get(leafOf));

    // Groups this element belongs to, for "select the whole structure".
    const groups = isaCs.filter((c) => {
      const s = isa.conceptEls.get(c).size;
      return s > 1 && s <= 400;
    });

    // Every concept this element falls under, in either tree, for organ lookups.
    const tags = ordered.map((n) => n.toLowerCase());

    out.push({ el, fma: leaf, name, shared: leafSize, system, trail, groups, tags, isaNames: isaCs.map((c) => isa.names.get(c)) });
  }
  return { elements: out, isa, partof, ancestors };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { elements } = classify(process.argv[2] ?? 'data/raw');
  const by = {};
  for (const e of elements) (by[e.system ?? 'UNCLASSIFIED'] ??= []).push(e);
  for (const [k, v] of Object.entries(by)) console.log(k.padEnd(16), v.length);
  console.log('\nunclassified sample:');
  for (const e of (by.UNCLASSIFIED ?? []).slice(0, 60)) console.log(' ', e.el, '|', e.name, '|', e.isaNames.slice(0, 4).join(' < '));
  const parts = new Map(); for (const e of elements) parts.set(e.fma, (parts.get(e.fma) ?? 0) + 1);
  console.log('\nparts (leaf concepts):', parts.size, 'largest:', [...parts].sort((a,b)=>b[1]-a[1]).slice(0,25).map(([f,n])=>elements.find(e=>e.fma===f).name+' x'+n).join('; '));
  console.log('\nshared-name (leaf concept covers >1 element):', elements.filter((e) => e.shared > 1).length);
  for (const e of elements.filter((e) => e.shared > 1).slice(0, 0)) console.log(' ', e.el, e.shared, '|', e.name);
  for (const s of SYSTEMS) {
    const v = by[s.id] ?? [];
    console.log('\n' + s.id, '→', v.filter((_, i) => i % Math.ceil(v.length / 14) === 0).map((e) => e.name).join('; '));
  }
}
