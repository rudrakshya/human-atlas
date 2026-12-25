// Organ views: which parts belong to each organ, and how they are grouped.
// A record belongs to an organ when one of its tags (the anatomical concepts
// it falls under) is a root, or its name matches `include`.
import { toneOf } from './lib/mesh.mjs';

const n = (re) => (r) => re.test(r.name.toLowerCase());
const tone = (...tones) => (r) => tones.includes(toneOf(r.system, r.name));
const REST = () => true;

const EYE_PARTS = /(eyeball|sclera|cornea|\blens\b|\biris\b|retina|choroid of|\bchoroid$|ciliar|vitreous|lacrimal (gland|sac|lake|canalicul)|nasolacrimal|(lateral|medial|superior|inferior) rectus|(superior|inferior) oblique|levator palpebrae|optic nerve|tarsal plate|common tendinous ring|pupil|macula|fovea|optic disc|conjunctiva|aqueous|schlemm|trabecular|ora serrata|corneo)/;

export const ORGANS = {
  male: [
    {
      id: 'heart', title: 'Heart', roots: ['heart'], include: /papillary muscle|coronary artery|cardiac vein/,
      groups: [
        ['Valves', n(/valve|leaflet|cusp/)],
        ['Chambers and walls', n(/cavity|wall of|atrium|ventricle|septum|papillary|auricle/)],
        ['Coronary arteries', n(/artery|arterial|branch/)],
        ['Cardiac veins', n(/vein|sinus/)],
      ],
    },
    {
      id: 'brain', title: 'Brain', roots: ['brain'], include: /septum pellucidum|accessory short gyrus/,
      exclude: /artery|vein|nerve/,
      groups: [
        ['Cerebral cortex', n(/gyrus|lobe\b|lobule|insula|cortex/)],
        ['Deep nuclei', n(/nucleus|putamen|pallid|thalam|amygdal|hippocamp|caudate|geniculate|mammillary|habenula|pineal|tuber/)],
        ['White matter', n(/white matter|callosum|capsule|fornix|commissure|stria|brachium|septum|lamina/)],
        ['Ventricles', n(/ventricle|aqueduct|canal|foramen|fossa|choroid plexus/)],
        ['Brainstem and cerebellum', n(/cerebell|pons|medulla|midbrain|collicul|peduncle|metencephalon|segment of/)],
      ],
    },
    {
      id: 'lungs', title: 'Lungs', roots: ['left lung', 'right lung'], include: /lobe of .*lung|^trachea$|main bronchus/,
      groups: [
        ['Lobes', n(/lobe of/)],
        ['Airways', n(/bronch|trachea/)],
        ['Pulmonary arteries', n(/artery|arterial/)],
        ['Pulmonary veins', n(/vein/)],
      ],
    },
    {
      id: 'liver', title: 'Liver', roots: ['liver'], include: /^gallbladder$|^cystic duct$|common hepatic duct/,
      groups: [
        ['Liver segments', n(/segment (i|v|x)+\b|caudate lobe of liver$/)],
        ['Bile ducts and gallbladder', n(/bil|duct|gallbladder/)],
        ['Portal vein', n(/portal/)],
        ['Hepatic veins', n(/vein/)],
        ['Hepatic arteries', n(/artery|arterial/)],
      ],
    },
    {
      id: 'eyes', title: 'Eyes', roots: ['left eyeball', 'right eyeball'], include: EYE_PARTS,
      exclude: /abdominis|capitis|femoris|artery|vein|gyrus/,
      groups: [
        ['Eyeball', n(/sclera|cornea|lens|iris|retina|choroid|ciliaris|corona ciliaris|vitreous|chamber/)],
        ['Muscles', n(/rectus|oblique|levator|tendinous ring|trochlea/)],
        ['Tear system', n(/lacrimal/)],
        ['Nerves', n(/nerve|ganglion/)],
      ],
    },
    {
      id: 'skull', title: 'Skull', roots: ['skull'], include: /^mandible$|tooth$|^hyoid bone$/,
      only: tone('bone', 'tooth', 'cartilage'),
      groups: [
        ['Teeth', n(/tooth/)],
        ['Bones of the face', n(/maxilla|mandible|zygomatic|nasal|lacrimal|palatine|vomer|concha|hyoid/)],
        ['Bones of the braincase', REST],
      ],
    },
    {
      id: 'spine', title: 'Spine', roots: ['vertebral column'],
      groups: [
        ['Discs', n(/dis[ck]/)],
        ['Neck', n(/cervical|^atlas$|^axis$/)],
        ['Chest', n(/thoracic/)],
        ['Lower back', n(/lumbar/)],
        ['Sacrum and tailbone', n(/sacr|coccy/)],
      ],
    },
    {
      id: 'ribcage', title: 'Rib cage', roots: ['rib cage'],
      groups: [
        ['Breastbone', n(/sternum|manubrium|xiphoid/)],
        ['Rib cartilages', n(/cartilage/)],
        ['Ribs', n(/rib/)],
      ],
    },
    {
      id: 'hand', title: 'Left hand', roots: ['left hand'],
      groups: [
        ['Wrist bones', n(/scaphoid|lunate|triquetr|pisiform|trapezi|capitate|hamate/)],
        ['Palm bones', n(/metacarpal/)],
        ['Finger bones', n(/phalanx/)],
      ],
    },
    {
      id: 'foot', title: 'Left foot', roots: ['left foot'],
      groups: [
        ['Ankle and heel bones', n(/talus|calcane|navicular|cuboid|cuneiform/)],
        ['Midfoot bones', n(/metatarsal/)],
        ['Toe bones', n(/phalanx/)],
      ],
    },
  ],

  female: [
    {
      id: 'heart', title: 'Heart', roots: ['vh_f_heart'],
      groups: [
        ['Valves', n(/valve/)],
        ['Chambers', n(/atrium|ventricle|septum/)],
        ['Papillary muscles', n(/papillary/)],
      ],
    },
    {
      id: 'brain', title: 'Brain', roots: ['allen_brain'],
      groups: [
        ['Cerebral cortex', n(/gyrus|lobule|cortex|operculum|pole|cuneus|insula|sulcus|planum|piriform|olfactory/)],
        ['Deep nuclei', n(/nucle|putamen|pallid|thalam|amygdal|hippocamp|caudate|geniculate|mammillary|claustrum|subiculum|dentate|striat|substantia|accumbens|habenul|septal|zona incerta|pretectal|basal forebrain|pineal/)],
        ['White matter', n(/white matter|callosum|capsule|fornix|commissure|tract|peduncle|radiation|fasciculus|lemniscus|chiasm|pyramid/)],
        ['Ventricles', n(/ventricle|aqueduct|canal/)],
        ['Brainstem and cerebellum', n(/cerebell|pons|pontine|medulla|midbrain|collicul|vermis|olive|olivary|tegment/)],
      ],
    },
    {
      id: 'mouth', title: 'Mouth', roots: ['vh_f_mouth', 'vh_f_palatine_tonsil_l', 'vh_f_palatine_tonsil_r'],
      groups: [
        ['Teeth and gums', n(/teeth|gingiva/)],
        ['Tongue', n(/tongue|papillae/)],
        ['Palate, lips and cheeks', n(/palate|frenulum|buccal|mouth floor/)],
        ['Salivary glands', n(/gland/)],
        ['Tonsils', n(/tonsil/)],
      ],
    },
    {
      id: 'lungs', title: 'Lungs', roots: ['vh_f_lungs', 'vh_f_tracheobronchial_tree'],
      groups: [
        ['Lung segments', n(/segment|segm/)],
        ['Hilum', n(/hilum/)],
        ['Airways', REST],
      ],
    },
    {
      // The bowel it empties into is shown with it; the rest of the bowel is drawn where this stomach is.
      id: 'stomach', title: 'Stomach', roots: ['trace:stomach'], include: / part of duodenum$/,
      needs: 'trace:stomach',
      groups: [
        ['Stomach', n(/^stomach$/)],
        ['Start of the small intestine', n(/duodenum/)],
      ],
    },
    {
      id: 'liver', title: 'Liver', roots: ['vh_f_liver', 'vh_f_biliary_tree', 'vh_f_gallbladder_'],
      groups: [
        ['Bile ducts and gallbladder', n(/duct|bil|gallbladder|ampulla|papilla/)],
        ['Liver', REST],
      ],
    },
    {
      id: 'eyes', title: 'Eyes', roots: ['vh_f_eyes', 'vh_f_nerves_of_eye', 'vh_f_muscles_of_eye'],
      groups: [
        ['Muscles', n(/rectus|oblique|levator|muscle of eye/)],
        ['Nerves', n(/nerve/)],
        ['Front of the eye', n(/cornea|iris|pupil|lens|aqueous|ciliary|schlemm|trabecular|conjunctiva|junction/)],
        ['Back of the eye', REST],
      ],
    },
    {
      id: 'kidneys', title: 'Kidneys', roots: ['vh_f_upper_urinary_tract'],
      groups: [
        ['Pyramids', n(/pyramid|papilla/)],
        ['Cortex and columns', n(/cortex|column|capsule|kidney/)],
        ['Collecting system', n(/calyx|calyces|pelvis|ureter/)],
        ['Vessels and hilum', REST],
      ],
    },
    {
      id: 'spine', title: 'Spine', roots: ['vh_f_vertebrae', 'vh_f_spinal_cord'], include: /intervertebral|sacrum|coccyx/,
      groups: [
        ['Spinal cord', (r) => r.tags.has('vh_f_spinal_cord')],
        ['Discs', n(/dis[ck]/)],
        ['Neck', n(/cervical|\bc[1-7]\b|atlas|axis/)],
        ['Chest', n(/thoracic|\bt([1-9]|1[0-2])\b/)],
        ['Lower back', n(/lumbar|\bl[1-5]\b/)],
        ['Sacrum and tailbone', n(/sacr|coccy/)],
      ],
    },
    {
      id: 'skull', title: 'Skull', roots: ['bonehub:skull', 'trace:chewing'], needs: 'bonehub:skull',
      groups: [
        ['Cranium and upper jaw', n(/cranium/)],
        ['Lower jaw', n(/mandible/)],
        ['Chewing muscles', n(/masseter|temporalis|pterygoid/)],
      ],
    },
    {
      id: 'ribcage', title: 'Rib cage', roots: ['bonehub:thorax', 'trace:cartilage'], include: /^thoracic vertebra/,
      needs: 'bonehub:thorax',
      groups: [
        ['Rib cartilages', n(/cartilage/)],
        ['Ribs', n(/\brib\b/)],
        ['Breastbone', n(/sternum/)],
        ['Spine', n(/vertebra/)],
      ],
    },
    {
      id: 'arm', title: 'Arm and hand', roots: ['bonehub:arm_left'],
      groups: [
        ['Shoulder', n(/clavicle|scapula/)],
        ['Arm and forearm', n(/humerus|radius|ulna/)],
        ['Wrist', n(/capitate|hamate|lunate|pisiform|scaphoid|trapezium|trapezoid|triquetrum/)],
        ['Palm', n(/metacarpal/)],
        ['Fingers', n(/thumb|finger/)],
      ],
    },
    {
      id: 'foot', title: 'Foot', roots: ['bonehub:foot_left'],
      groups: [
        ['Ankle and heel', n(/talus|calcaneus/)],
        ['Midfoot', n(/navicular|cuboid|cuneiform/)],
        ['Long bones', n(/metatarsal/)],
        ['Toes', n(/toe/)],
      ],
    },
    {
      id: 'uterus', title: 'Uterus and ovaries',
      roots: ['vh_f_uterus', 'vh_f_ovary', 'vh_f_fallopian_tube', 'vh_f_vagina', 'vh_f_ligaments_of_uterus_and_ovaries'],
      groups: [
        ['Uterus', (r) => r.tags.has('vh_f_uterus') || r.tags.has('vh_f_vagina')],
        ['Ovaries and tubes', (r) => r.tags.has('vh_f_ovary') || r.tags.has('vh_f_fallopian_tube')],
        ['Ligaments', REST],
      ],
    },
    {
      id: 'breast', title: 'Breast', roots: ['vh_f_mammary_gland'],
      groups: [
        ['Glands and ducts', n(/lobe|duct|sinus/)],
        ['Nipple and areola', n(/nipple|areola/)],
        ['Supporting tissue', REST],
      ],
    },
  ],
};

/** Resolves the organ table for a body against its records. */
export function resolveOrgans(body, records) {
  const out = [];
  for (const def of ORGANS[body] ?? []) {
    const roots = new Set(def.roots);
    const members = records.filter((r) => {
      const lower = r.name.toLowerCase();
      const inRoot = [...r.tags].some((t) => roots.has(t));
      if (!inRoot && !(def.include && def.include.test(lower))) return false;
      if (def.exclude && def.exclude.test(lower)) return false;
      if (def.only && !def.only(r)) return false;
      return r.system !== 'integumentary' || def.id === 'breast';
    });
    if (!members.length) continue;
    // A view built around one dataset is skipped when that dataset is absent.
    if (def.needs && !members.some((r) => r.tags.has(def.needs))) continue;

    const taken = new Set();
    const groups = [];
    for (const [title, test] of [...def.groups, ['Other', REST]]) {
      const parts = members.filter((r) => !taken.has(r.id) && test(r)).sort((a, b) => a.name.localeCompare(b.name));
      for (const r of parts) taken.add(r.id);
      if (parts.length) groups.push({ title, parts: parts.map((r) => r.id) });
    }
    out.push({ id: def.id, title: def.title, parts: members.map((r) => r.id), groups });
  }
  return out;
}
