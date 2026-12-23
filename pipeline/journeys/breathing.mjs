// One breath of air, from the nose to the air sacs and out again.
//
// Every fact and figure was checked against public-domain pages of United
// States government bodies (see sources.mjs); each step names the pages it
// rests on. The wording, and the comparisons made for children, are this
// atlas's own.
import { near, tube, via } from '../journeys.mjs';

const LOBES = [/lobe of (left|right) lung$/, 'middle lobe of lung'];
const LEFT_LUNG = [/lobe of left lung$/];
const RIGHT_LUNG = [/lobe of right lung$/, 'middle lobe of lung'];
const BRONCHI = ['Left main bronchus', 'Right main bronchus proper'];
const TREES = [/bronchial tree$/];
const NOSE = [/nasal cartilage$/, /nasal bone$/, /inferior nasal concha$/, 'Vomer'];
const VOICE_BOX = ['Epiglottis', 'Thyroid cartilage', 'Cricoid cartilage', /arytenoid cartilage$/, /vocal ligament$/, /vocalis$/, 'Hyoid bone'];
const RIBS = [/ rib$/, /costal cartilage$/, 'Manubrium', 'Body of sternum', 'Xiphoid process'];
const LUNG_VEINS = [/(superior|inferior) pulmonary vein$/];

// Places in the nose and throat, where there is no part for the hollow space
// itself. Each is given by the parts around it.
const OUTSIDE = { of: /nasal cartilage$/, at: [0.62, 0, 0.8], nudge: [0, -16, 14] };
const NOSTRIL = { of: /nasal cartilage$/, at: [0.62, 0, 0.7], nudge: [0, -3, 0] };
const IN_NOSE = { of: 'Left inferior nasal concha', at: [0, 0.6, 0.5], nudge: [-2, 0, 0] };
const BACK_OF_NOSE = { of: /superior pharyngeal constrictor$/, at: [0.5, 0.75, 0.55] };
const BEHIND_TONGUE = { of: /middle pharyngeal constrictor$/, at: [0.5, 0.6, 0.45] };
const ABOVE_VOICE_BOX = { of: 'Epiglottis', at: [0.5, 0.7, 0], nudge: [0, 0, -7] };
const BETWEEN_CORDS = { of: /vocal ligament$/, at: [0.5, 0.5, 0.45] };

// How the chest moves. The shapes are the model's; how they move is this
// atlas's drawing of what the sources describe. One breath takes 4 seconds:
// 15 breaths a minute, within the 12 to 15 a source gives for an average adult.
const IN_THEN_OUT = { on: 'time', every: 4, keys: [[0, 0], [1.6, 1], [4, 0]] };
const OUT_THEN_IN = { on: 'time', every: 4, keys: [[0, 1], [2.4, 0], [4, 1]] };
const breathing = (timing) => [
  // The dome flattens downward: its top comes down about a centimetre and a half.
  { kind: 'swell', parts: ['Diaphragm'], centre: { of: 'Diaphragm', at: [0.5, 0, 0.5] }, scale: [1, 0.93, 1], ...timing },
  // The lungs follow it down and widen a little.
  { kind: 'swell', parts: LOBES, centre: { of: LOBES, at: [0.5, 1, 0.45] }, scale: [1.025, 1.055, 1.035], ...timing },
];
const PACE = 'The diaphragm and lungs move at a real resting pace, 15 breaths a minute. In life the ribs are pulled up and out too; here they are kept still.';

// What is in the air, in parts per hundred. The sources give figures for dry
// outside air and none for the air in the sacs, so there the meter shows no
// bar, only which way each gas has gone.
const OUTSIDE_AIR = { oxygen: [20.9, 'About 20.9 parts in every 100 of dry outside air'], co2: [0.04, 'About 0.04 parts in every 100 of dry outside air'] };
const SAC_AIR = { oxygen: [null, 'Some has gone into the blood'], co2: [null, 'Some has come out of the blood'] };

export default {
  id: 'breathing',
  title: 'One breath of air',
  blurb: 'Follow a breath from your nose to the tiny air sacs deep in your lungs, and out again.',
  drawn: 'Air cannot be seen. It is drawn as a pale ball and as dots, far bigger than anything in it.',

  routes: {
    air: [
      via('nose', [OUTSIDE, NOSTRIL, IN_NOSE, BACK_OF_NOSE]),
      via('throat', [BACK_OF_NOSE, BEHIND_TONGUE, ABOVE_VOICE_BOX]),
      via('voice box', [ABOVE_VOICE_BOX, BETWEEN_CORDS]),
      tube('Trachea'),
    ],
    left: [near({ of: 'Trachea', at: [0.5, 0, 0.3] }), tube('Left main bronchus')],
    right: [near({ of: 'Trachea', at: [0.5, 0, 0.3] }), tube('Right main bronchus proper')],
    // The way out is the way in, backwards.
    out: [
      near({ of: 'Trachea', at: [0.5, 0, 0.3] }),
      tube('Trachea'),
      via('voice box', [BETWEEN_CORDS, ABOVE_VOICE_BOX]),
      via('throat', [ABOVE_VOICE_BOX, BEHIND_TONGUE, BACK_OF_NOSE]),
      via('nose', [BACK_OF_NOSE, IN_NOSE, NOSTRIL, OUTSIDE]),
    ],
    // Blood rich in oxygen leaves each lung for the heart.
    'vein left': [near({ of: LEFT_LUNG, at: [0.4, 0.45, 0.4] }), tube('Left superior pulmonary vein'), near({ of: 'Cavity of left atrium', at: [0.5, 0.5, 0.5] })],
    'vein right': [near({ of: RIGHT_LUNG, at: [0.6, 0.45, 0.4] }), tube('Right superior pulmonary vein'), near({ of: 'Cavity of left atrium', at: [0.5, 0.5, 0.5] })],
  },

  // Air in the lungs spreads through millions of sacs, so it is drawn as dots all through them.
  clouds: {
    lungs: [
      { in: LEFT_LUNG, count: 44, from: { route: 'left' } },
      { in: RIGHT_LUNG, count: 52, from: { route: 'right' } },
    ],
  },

  meter: {
    title: 'Two gases in the air',
    max: 21,
    rows: [
      { id: 'oxygen', label: 'Oxygen', from: 'goes into the blood', colour: '#8fd3f0' },
      { id: 'co2', label: 'Carbon dioxide', from: 'the waste gas', colour: '#b9aed6' },
    ],
  },

  steps: [
    {
      id: 'pull',
      title: 'The pull',
      real: '12 to 15 breaths a minute for an average adult',
      sped: false,
      sources: ['nhlbi-lungs', 'seer-respiratory'],
      simple: 'Under your lungs is a dome of muscle called the diaphragm. It is the main muscle for breathing. When it tightens, it moves down. Muscles between your ribs pull your ribs up and out. Your chest gets bigger inside and your lungs expand, so air flows in. You do not usually have to think about it.',
      detail: 'To breathe in, the diaphragm contracts and moves downward, and the intercostal muscles between the ribs pull the rib cage upward and outward. The chest cavity enlarges and the lungs expand. This lowers the pressure in the air sacs, and because air flows from higher pressure to lower, air flows into the lungs. Breathing usually needs no thought, because the autonomic nervous system controls it.',
      lit: ['Diaphragm', LOBES, RIBS],
      from: [0.55, 0.12, 0.83],
      tracks: [],
      motion: breathing(IN_THEN_OUT),
      pace: PACE,
      meter: OUTSIDE_AIR,
    },
    {
      id: 'nose',
      title: 'Through the nose',
      sources: ['seer-respiratory', 'nhlbi-lungs'],
      simple: 'Air comes in through your nose. Hairs at the entrance trap large bits that you breathe in. Coming in through your nose or mouth, the air is warmed and made moist. Cold, dry air can irritate your lungs.',
      detail: 'Nose hairs at the entrance to the nose trap large inhaled particles. Air that enters through the nose or the mouth is moistened and warmed, since cold, dry air can irritate the lungs. Around the nose are the paranasal sinuses, air-filled cavities in the frontal, maxillary, ethmoid and sphenoid bones, which produce mucus. The model has the nose’s bones and cartilage; the hollow space inside is not a part in the data.',
      lit: [NOSE],
      from: [0.9, 0.1, 0.42],
      tracks: [{ route: 'air', from: ['nose'], to: ['nose'], marker: 'air' }],
      meter: OUTSIDE_AIR,
    },
    {
      id: 'voice',
      title: 'Past the voice box',
      sources: ['seer-respiratory', 'nidcd-voice'],
      simple: 'Air passes through your throat, which food uses too. Then it reaches the voice box. A flap called the epiglottis works like a trap door, keeping food out of the voice box. Inside are two bands called vocal cords. When you speak, air from your lungs passes between them and makes them shake. That makes sound.',
      detail: 'Air passes through the pharynx, which serves both breathing and digestion, into the larynx, or voice box. The larynx is formed by nine cartilages, joined to each other by muscles and ligaments. The epiglottis acts like a trap door that keeps food and other particles from entering it. The vocal folds are two bands of smooth muscle tissue, set opposite each other in the larynx. Sound is made when they close together and vibrate as air pushed out of the lungs passes between them.',
      lit: [VOICE_BOX],
      from: [0.62, 0.45, -0.64],
      tracks: [{ route: 'air', from: ['throat'], to: ['voice box'], marker: 'air' }],
      meter: OUTSIDE_AIR,
    },
    {
      id: 'windpipe',
      title: 'Down the windpipe',
      sources: ['seer-respiratory', 'nhlbi-lungs'],
      simple: 'The windpipe carries the air on toward your lungs. Tough tissue called cartilage in its wall holds it up and keeps it from collapsing. Its lining makes mucus that traps particles and germs in the air. The lining also has cilia, which move the mucus upward.',
      detail: 'Hyaline cartilage in the wall of the trachea gives it support and keeps it from collapsing. In its lining, goblet cells produce mucus that traps airborne particles and microorganisms, and cilia propel the mucus upward, where it is swallowed or expelled.',
      lit: ['Trachea', 'Cricoid cartilage'],
      from: [0.5, 0.1, 0.86],
      tracks: [{ route: 'air', from: ['Trachea'], to: ['Trachea'], marker: 'air' }],
      meter: OUTSIDE_AIR,
    },
    {
      id: 'tree',
      title: 'Branching like a tree',
      sources: ['seer-respiratory', 'nhlbi-lungs'],
      simple: 'At the bottom the windpipe divides in two, one tube for each lung. Each tube branches again and again, like the branches of a tree, into thousands of thinner tubes. The right lung has three parts, called lobes. The left has two, and a dent in it makes room for your heart.',
      detail: 'The trachea divides into the right and left primary bronchi. The bronchi branch into smaller and smaller passages, thousands of thinner tubes called bronchioles, until they end in tiny air sacs called alveoli. The amount of cartilage in the walls decreases along the way, until it is absent in the smallest bronchioles. The right lung has three lobes and the left has two, with an indentation called the cardiac notch for the tip (apex) of the heart. The model has the branches down to those that serve each segment of a lung; the finer ones are not in the data.',
      lit: ['Trachea', BRONCHI, TREES],
      frame: [LOBES],
      from: [0.2, 0.08, 0.97],
      tracks: [
        { route: 'left', from: ['Left main bronchus'], to: ['Left main bronchus'], marker: 'air' },
        { route: 'right', from: ['Right main bronchus proper'], to: ['Right main bronchus proper'], marker: 'air' },
      ],
      meter: OUTSIDE_AIR,
    },
    {
      id: 'sacs',
      title: 'The air sacs',
      sources: ['nhlbi-lungs', 'seer-respiratory', 'seer-lung'],
      simple: 'At the ends of the smallest tubes are tiny air sacs called alveoli. Your lungs have many millions of them. A mesh of tiny blood vessels surrounds the sacs. Inside, the sacs are coated with a substance called surfactant, which makes breathing less work.',
      detail: 'The alveoli, or air sacs, are made mainly of a tissue called simple squamous epithelium, and a mesh of tiny blood vessels called capillaries surrounds them. The US National Heart, Lung, and Blood Institute puts their number at about 150 million. Their insides are coated with a substance called surfactant, which reduces the work it takes to breathe and prevents the lungs from collapsing when you breathe out. The sacs are too small to appear in the model.',
      lit: [LOBES, 'Diaphragm'],
      from: [0.2, 0.08, 0.97],
      tracks: [{ cloud: 'lungs', marker: 'oxygen', mode: 'spread' }],
      motion: breathing(IN_THEN_OUT),
      pace: PACE,
      meter: OUTSIDE_AIR,
      look: [['tissue', 'lung-alveolus'], ['molecule', 'surfactant-protein']],
    },
    {
      id: 'swap',
      title: 'The swap',
      sources: ['nhlbi-lungs', 'seer-respiratory', 'medlineplus-hbb', 'medlineplus-hba2', 'noaa-atmosphere'],
      simple: 'Oxygen passes across the walls of the air sacs into the tiny blood vessels around the sacs. Red blood cells pick the oxygen up. The blood goes to your heart, which pumps it to the rest of your body. A waste gas, carbon dioxide, moves the other way, out of the blood into the air sacs.',
      detail: 'Oxygen diffuses rapidly across the walls of the alveoli into the blood in the capillaries around them, and carbon dioxide moves from the blood in the capillaries into the alveoli. Red blood cells pick the oxygen up using a protein called haemoglobin. In adults, haemoglobin usually has four protein subunits, each carrying an iron-containing molecule called haem; the iron in each haem can bind one oxygen molecule, so a complete haemoglobin can carry four at a time. The oxygen-rich blood goes to the heart, which pumps it to the rest of the body. Dry air outside is about 20.9 percent oxygen and 0.04 percent carbon dioxide; the sources used here give no figures for the air in the sacs.',
      lit: [LOBES, LUNG_VEINS, 'Diaphragm'],
      from: [0.2, 0.08, 0.97],
      tracks: [
        { cloud: 'lungs', marker: 'oxygen', becomes: 'co2', mode: 'swap' },
        { route: 'vein left', from: ['Left superior pulmonary vein'], to: ['Left superior pulmonary vein'], marker: 'rich blood', mode: 'stream' },
        { route: 'vein right', from: ['Right superior pulmonary vein'], to: ['Right superior pulmonary vein'], marker: 'rich blood', mode: 'stream' },
      ],
      motion: breathing(IN_THEN_OUT),
      pace: PACE,
      aside: 'The red drops are blood carrying oxygen away to the heart. Two of the model’s four lung veins are followed.',
      meter: SAC_AIR,
      look: [['molecule', 'hemoglobin'], ['cell', 'red-blood-cell']],
    },
    {
      id: 'out',
      title: 'Breathing out',
      real: '12 to 15 breaths a minute for an average adult',
      sped: false,
      sources: ['nhlbi-lungs', 'seer-respiratory'],
      simple: 'Now the diaphragm and the rib muscles relax. Your lungs deflate on their own, like a stretchy balloon, and the air flows out. It takes carbon dioxide with it. Breathing out takes no effort when you are resting and well. Then it all starts again: 12 to 15 times a minute for an average grown-up.',
      detail: 'To breathe out, the diaphragm and the rib muscles relax, and the lungs deflate on their own, much like an elastic balloon. Breathing out needs no effort unless you have a lung disease or are being physically active. During activity, the abdominal muscles contract and push the diaphragm against the lungs more than usual, which pushes air out quickly. Breathing centres in the brain control breathing, using signals from sensors in the brain and near blood vessels that detect the levels of carbon dioxide and oxygen in the blood. The average adult takes 12 to 15 breaths a minute.',
      lit: ['Diaphragm', LOBES, 'Trachea'],
      from: [0.2, 0.08, 0.97],
      tracks: [
        { cloud: 'lungs', marker: 'co2', mode: 'gather' },
        { route: 'out', from: ['Trachea'], to: ['Trachea'], marker: 'stale' },
      ],
      motion: breathing(OUT_THEN_IN),
      pace: PACE,
      meter: SAC_AIR,
    },
  ],

  quiz: [
    {
      ask: 'What makes air flow in?',
      options: ['The diaphragm moves down and the chest gets bigger', 'The nose sucks it in', 'The lungs pull by themselves'],
      right: 0,
      why: 'When the chest gets bigger, the pressure in the lungs falls, so air flows in.',
    },
    {
      ask: 'Which lung has a dent that makes room for the heart?',
      options: ['The left lung', 'The right lung', 'Both lungs'],
      right: 0,
      why: 'The left lung has an indentation called the cardiac notch. It also has two lobes, where the right lung has three.',
    },
    {
      ask: 'Which gas goes from the air sacs into the blood?',
      options: ['Oxygen', 'Carbon dioxide', 'Nitrogen'],
      right: 0,
      why: 'Oxygen moves into the blood. Carbon dioxide moves the other way, out of the blood.',
    },
    {
      ask: 'Why does air leave when you breathe out at rest?',
      options: ['The lungs deflate on their own', 'Muscles push hard', 'The heart squeezes the lungs'],
      right: 0,
      why: 'The breathing muscles relax and the lungs deflate on their own, like a stretchy balloon. It takes no effort.',
    },
  ],
};
