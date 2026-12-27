// What happens to one bite of a cheese sandwich, from the mouth to the end.
//
// Every fact and figure was checked against public-domain pages of United
// States government bodies (see sources.mjs); each step names the pages it
// rests on. The wording, and the comparisons made for children, are this
// atlas's own. The sources give no times for digestion, so the steps give none.
import { bag, near, tube, via } from '../journeys.mjs';

const TEETH = /tooth$/;
const LIVER = /^hepatovenous segment|^caudate lobe of liver$/;
const JEJUNUM = /part of jejunum$/;
const ILEUM = /part of ileum$/;
const INCISORS = /incisor tooth$/;

// What moves. The shapes are the model's; how they move, and how fast, is this atlas's drawing of what the sources describe.
const LOWER_JAW = ['Mandible', /lower .*tooth$/];
/** The jaw joints: the tops of the two knobs at the back of the lower jaw, in front of the ears. */
const JAW_JOINT = { of: 'Mandible', peak: [1, 1], within: 4, where: [[0, 1], [0, 1], [0, 0.2]] };
/** The lower jaw swings down and back about its joints. */
const jaw = (angle, timing) => ({ kind: 'hinge', parts: LOWER_JAW, pivot: JAW_JOINT, axis: [1, 0, 0], angle, ...timing });
const STIR_PACE = 'Shown far faster than in life: the stomach empties slowly. The sources used give no timings.';
/** A ring of muscle tightens behind the food and follows it along. */
const push = (parts, from, to, depth, width, behind, mix = null) => ({ kind: 'squeeze', parts, route: 'food', from, to, depth, width: width / 1000, follow: { behind: behind / 1000 }, ...(mix ? { mix } : {}) });
/** The stomach's stirring waves, from its body to its outlet. How often they come is this atlas's own drawing. */
const STIR = { kind: 'squeeze', parts: ['Stomach'], route: 'food', from: ['Stomach', 0.2], to: ['Stomach', 1], depth: 0.44, width: 0.026, waves: { every: 3.6, together: 2 } };

// Places in the mouth and throat, where there is no part for the hollow space
// itself. Each is given by the parts around it.
const BEFORE_LIPS = { of: INCISORS, at: [0.5, 0.5, 1], nudge: [0, 0, 24] };
const AT_TEETH = { of: INCISORS, at: [0.5, 0.5, 0.75] };
const ON_TONGUE = { of: 'Tongue', at: [0.5, 1, 0.55], nudge: [0, 3, 0] };
const BACK_OF_TONGUE = { of: 'Tongue', at: [0.5, 1, 0.06], nudge: [0, 2, 0] };
const BEHIND_FLAP = { of: 'Epiglottis', at: [0.5, 0.55, 0], nudge: [0, 0, -9] };

/** How far along each part of the bite is: 1 not started, 2 being broken down, 3 small enough to take in, 4 taken in. */
const meter = (starch, protein, fat, water, fibre) => ({ starch, protein, fat, water, fibre });
const FIBRE = [1, 'your body cannot break down most of it'];
const WAITING = [1, 'not started yet'];
const WATER = [1, 'not taken in yet'];
const WHOLE = meter(WAITING, WAITING, WAITING, WATER, FIBRE);
const CHEWED = meter([2, 'saliva has started on it'], WAITING, WAITING, WATER, FIBRE);
const IN_STOMACH = meter([2, 'started in the mouth'], [2, 'being broken down'], [1, 'its turn comes in the small intestine'], WATER, FIBRE);
/** Starch, protein and fat once they have been taken in. */
const TAKEN = [[4, 'taken into the blood'], [4, 'taken into the blood'], [4, 'taken into the lymph and the blood']];
const AT_END = meter(...TAKEN, [4, 'taken in; some leaves in the stool'], [2, 'what is left leaves the body']);

export default {
  id: 'eating',
  title: 'What happens when you eat',
  blurb: 'Follow one bite of a cheese sandwich from your mouth to the end.',
  drawn: 'The food is drawn much bigger than it is.',
  lacks: 'The female body in this atlas has no food pipe, and its stomach is only in a view of its own.',

  routes: {
    food: [
      via('lips', [BEFORE_LIPS, AT_TEETH]),
      via('mouth', [AT_TEETH, ON_TONGUE]),
      // No part exists for the hollow of the throat, so this stretch is drawn dotted.
      via('throat', [ON_TONGUE, BACK_OF_TONGUE, BEHIND_FLAP], { dotted: true }),
      tube('Esophagus'),
      bag('Stomach'),
      tube('Duodenum'),
      tube('Proximal part of jejunum'),
      tube('Middle part of jejunum'),
      tube('Distal part of jejunum'),
      tube('Proximal part of ileum'),
      tube('Middle part of ileum'),
      tube('Distal part of ileum'),
      tube('Ileocecal junction'),
      // Entered from the side, above the blind pouch at its lower end.
      bag('Ascending colon'),
      tube('Transverse colon'),
      tube('Descending colon'),
      tube('Rectum'),
    ],
    bile: [
      bag('Gallbladder', { from: { of: 'Gallbladder', at: [0, 0, 1] } }),
      tube('Cystic duct'),
      bag('Common hepatic duct', { to: { of: 'Common hepatic duct', at: [0.5, 0, 0.5] } }),
    ],
    juice: [
      near({ of: 'Pancreas', at: [1, 0.8, 0.2] }),
      tube('Pancreatic duct'),
      near({ of: 'Duodenum', at: [0.15, 0.5, 0.4] }),
    ],
    portal: [
      near({ of: ILEUM, at: [0.4, 0.5, 0.5] }),
      tube('Superior mesenteric vein'),
      tube('Hepatic portal vein'),
      bag('Right portal vein', { to: { of: 'Hepatovenous segment VIII', at: [0.5, 0.5, 0.5] } }),
    ],
  },

  meter: {
    title: 'What is left of the bite',
    rows: [
      { id: 'starch', label: 'Starch', from: 'bread', colour: '#e9c46a' },
      { id: 'protein', label: 'Protein', from: 'cheese', colour: '#e58f86' },
      { id: 'fat', label: 'Fat', from: 'butter', colour: '#f3dd6f' },
      { id: 'water', label: 'Water', from: '', colour: '#86c8ea' },
      { id: 'fibre', label: 'Fibre', from: 'wholemeal bread', colour: '#a9c58c' },
    ],
    stages: ['not started', 'being broken down', 'small enough to take in', 'taken into the body'],
    of: 4,
  },

  steps: [
    {
      id: 'bite',
      title: 'The bite',
      sources: ['niddk-digestive', 'seer-digestive'],
      simple: 'You take a bite of a cheese sandwich, made with wholemeal bread and butter. Digestion starts here, in your mouth, when you chew. A full set of grown-up teeth has 32 teeth. A full set of first teeth has 20. Teeth come in different shapes, and each shape suits the way it handles food.',
      detail: 'The digestive process starts in the mouth, with chewing. A complete set of permanent teeth has 32 teeth, and a complete set of first (primary) teeth has 20. The shape of each kind of tooth matches the way it handles food. This model has 28 teeth: the four at the very back, the third molars, are not in its data.',
      lit: [TEETH, 'Mandible', /^(left|right) maxilla$/],
      from: [0.9, 0.12, 0.55],
      tracks: [{ route: 'food', from: ['lips'], to: ['lips'], marker: 'bite' }],
      // The mouth opens for the bite and closes on it.
      motion: [jaw(13, { on: 'travel', keys: [[0, 0], [0.3, 1], [0.82, 1], [1, 0.12]] })],
      meter: WHOLE,
    },
    {
      id: 'chew',
      title: 'Chewing and saliva',
      sources: ['seer-digestive', 'niddk-digestive', 'nidcr-saliva', 'medlineplus-carbohydrates'],
      simple: 'Chewing breaks the food into small pieces, and your tongue moves it around. Spit, called saliva, wets the food so that it slides down more easily. Saliva also starts to break down the starch in the bread.',
      detail: 'Chewing breaks food into small particles, and the tongue moves the food about in the mouth. Saliva contains water, mucus and an enzyme called amylase. It moistens and lubricates the food, and the amylase begins the chemical digestion of starch. Bread is a starchy food. Saliva comes from three pairs of large glands and hundreds of smaller ones. This model has two of the pairs, under the tongue (sublingual) and below the jaw (submandibular); it lacks the parotid glands, which lie in front of and just below each ear.',
      lit: [TEETH, 'Tongue', /(sublingual|submandibular) gland$/, 'Mandible'],
      from: [0.9, 0.12, 0.55],
      tracks: [{ route: 'food', from: ['mouth'], to: ['mouth'], marker: 'bite', becomes: 'bolus' }],
      motion: [jaw(8, { on: 'time', start: 0.5, every: 0.85, count: 10, keys: [[0, 0], [0.4, 1], [0.85, 0]] })],
      meter: CHEWED,
      look: [['tissue', 'submandibular-gland']],
    },
    {
      id: 'swallow',
      title: 'Swallowing',
      sources: ['seer-digestive', 'niddk-digestive'],
      simple: 'Your tongue pushes the food to the back of your mouth, into your throat. Sensors there feel the food and start a swallow. Once a swallow begins, the rest happens by itself. A small flap called the epiglottis folds over your windpipe, so food stays out of it.',
      detail: 'The tongue forces the food into the throat (pharynx), where sensory receptors respond and start a swallowing reflex. The reflex is involuntary: once swallowing begins, the process is automatic. The soft palate and the uvula move upward to direct food away from the space inside the nose. The epiglottis drops down, folding over the windpipe, to keep food out of the voice box (larynx) and the windpipe (trachea).',
      lit: ['Tongue', 'Epiglottis', /pharyngeal constrictor$/, 'Uvular muscle', 'Hyoid bone'],
      frame: ['Tongue', 'Epiglottis', 'Hyoid bone', /pharyngeal constrictor$/],
      from: [1, 0.08, 0.3],
      tracks: [{ route: 'food', from: ['throat'], to: ['throat'], marker: 'bolus' }],
      // The flap tips backward over the airway as the food comes past.
      motion: [{ kind: 'hinge', parts: ['Epiglottis'], pivot: { of: 'Epiglottis', at: [0.5, 0.08, 0.7] }, axis: [1, 0, 0], angle: -62, on: 'travel', keys: [[0.4, 0], [0.68, 1], [1, 1]] }],
      meter: CHEWED,
    },
    {
      id: 'pipe',
      title: 'Down the food pipe',
      sources: ['seer-ugi', 'niddk-digestive', 'seer-digestive'],
      simple: 'The food pipe is a tube of muscle about 25 centimetres long. It runs down behind your windpipe and your heart. The muscle behind the food squeezes and pushes it forward, like squeezing toothpaste along a tube.',
      detail: 'The oesophagus is a muscular tube about 25 centimetres (ten inches) long. It lies behind the windpipe and the heart, and passes through an opening in the diaphragm. Food is moved along by peristalsis: the muscle behind the food contracts and squeezes it forward, while the muscle in front relaxes. Rings of muscle called sphincters, one at the top and one at the bottom, control the movement of food into and out of the oesophagus. The lower one usually stays closed, which keeps the contents of the stomach from flowing back.',
      lit: ['Esophagus'],
      from: [0.55, 0.08, 1],
      tracks: [{ route: 'food', from: ['Esophagus'], to: ['Esophagus'], marker: 'bolus' }],
      motion: [push(['Esophagus'], ['Esophagus'], ['Esophagus'], 0.5, 30, 20)],
      pace: 'Its speed is this atlas’s own; the sources used give no timing.',
      meter: CHEWED,
    },
    {
      id: 'stomach',
      title: 'In the stomach',
      sources: ['seer-ugi', 'niddk-digestive', 'medlineplus-proteins'],
      simple: 'The stomach is in the upper part of your belly, mostly on your left side. Its lining makes acid and enzymes that break down food. They start on the protein in the cheese. The muscles in the stomach wall mix the food and break it up. It becomes a soupy mixture called chyme.',
      detail: 'The stomach lies just below the diaphragm, in the upper part of the abdomen, mostly to the left of the midline. Glands in its lining make stomach acid and enzymes, which break down proteins. Cheese is a protein food. The wall of the stomach has three layers of smooth muscle: an outer one running lengthways, a middle one running round, and an inner slanting one. They mix the contents and break them into a suspension of nutrients called chyme.',
      lit: ['Stomach'],
      from: [0.2, 0.1, 1],
      tracks: [{ route: 'food', from: ['Stomach', 0], to: ['Stomach', 0.55], marker: 'bolus', becomes: 'chyme' }],
      motion: [STIR],
      pace: STIR_PACE,
      meter: IN_STOMACH,
    },
    {
      id: 'gate',
      title: 'Through the gate',
      sources: ['seer-ugi', 'niddk-digestive'],
      simple: 'At the end of the stomach is a very strong ring of muscle, like a gate. It controls how the chyme passes into the small intestine. The stomach empties slowly.',
      detail: 'The pyloric sphincter is a very powerful ring of muscle at the opening between the stomach and the small intestine. It regulates the passage of chyme into the duodenum, the first part of the small intestine, which is about 25 centimetres long. The stomach empties its contents slowly.',
      lit: ['Stomach', 'Duodenum'],
      from: [0.1, 0.1, 1],
      tracks: [{ route: 'food', from: ['Stomach', 0.55], to: ['Duodenum', 0.3], marker: 'chyme', mode: 'squirts' }],
      motion: [STIR],
      pace: STIR_PACE,
      meter: IN_STOMACH,
    },
    {
      id: 'helpers',
      title: 'Two helpers',
      sources: ['niddk-digestive', 'seer-digestive', 'medlineplus-fats'],
      simple: 'Two helpers add their juices here. The liver makes bile, which is stored in the gallbladder. When you eat, the gallbladder squeezes bile into the small intestine. Bile helps to digest fat, such as the fat in the butter. The pancreas adds a juice that breaks down starch, protein and fat.',
      detail: 'The liver makes a digestive juice called bile, which helps to digest fats and some vitamins. Butter contains saturated fat. The gallbladder stores bile between meals; when you eat, it squeezes bile through the bile ducts into the small intestine. Bile salts emulsify fats, which helps in digesting and absorbing them. The pancreas makes a digestive juice with enzymes that break down carbohydrates, fats and proteins; they include amylase, trypsin, peptidase and lipase. The juice reaches the small intestine through small tubes called ducts.',
      lit: [LIVER, 'Gallbladder', 'Cystic duct', 'Common hepatic duct', /^(left|right) hepatic duct$/, 'Pancreas', 'Pancreatic duct', 'Duodenum'],
      frame: ['Gallbladder', 'Pancreas', 'Duodenum', 'Common hepatic duct'],
      from: [-0.1, 0.05, 1],
      tracks: [
        { route: 'bile', from: ['Gallbladder'], to: ['Common hepatic duct'], marker: 'bile', mode: 'stream' },
        { route: 'juice', from: ['Pancreatic duct'], to: ['Pancreatic duct'], marker: 'juice', mode: 'stream' },
        { route: 'food', from: ['Duodenum', 0.3], to: ['Duodenum', 0.55], marker: 'chyme' },
      ],
      meter: meter([2, 'being broken down'], [2, 'being broken down'], [2, 'being broken down, with the help of bile'], WATER, FIBRE),
      look: [['tissue', 'pancreas-acinus']],
    },
    {
      id: 'small',
      title: 'The long winding tube',
      sources: ['seer-ugi', 'seer-digestive', 'niddk-digestive'],
      simple: 'The small intestine is a narrow tube about 6 metres long, coiled in loops inside your belly. Its muscles mix the food with digestive juices and push it forward. Inside it are folds, and smaller parts called villi and microvilli. They give it a bigger surface for taking in food.',
      detail: 'The small intestine is about 6 metres (20 feet) long and about 2.5 centimetres wide, coiled in loops. Its three parts are the duodenum, the jejunum and the ileum. Its muscles mix the food with digestive juices and push the mixture forward. Cells in its lining secrete more enzymes, among them peptidase, sucrase, maltase, lactase and lipase. Carbohydrates break into simple sugars, proteins into amino acids, and fats into fatty acids and glycerol. Circular folds, villi and microvilli increase the surface that absorbs them.',
      lit: ['Duodenum', JEJUNUM, ILEUM],
      from: [0.05, 0.05, 1],
      tracks: [{ route: 'food', from: ['Duodenum', 0.55], to: ['Distal part of ileum'], marker: 'chyme' }],
      motion: [push(['Duodenum', JEJUNUM, ILEUM], ['Duodenum'], ['Distal part of ileum'], 0.42, 26, 20, { spacing: 0.03, reach: 0.11, every: 2.4 })],
      pace: 'Shown first pushing the food along, then mixing it. Its speed is this atlas’s own; the sources used give no timing.',
      meter: meter([3, 'now simple sugars'], [3, 'now amino acids'], [3, 'now fatty acids and glycerol'], WATER, FIBRE),
      look: [['tissue', 'intestine-villus']],
    },
    {
      id: 'blood',
      title: 'Into the blood',
      sources: ['niddk-digestive', 'seer-digestive'],
      simple: 'By now the starch has broken into simple sugars, and the protein into smaller pieces called amino acids. The small intestine takes in most of the useful parts of your food, called nutrients. They pass through its walls into your blood, along with water. The blood carries them to the liver. The liver stores them, works on them, and sends them out to your body when they are needed. Fatty acids from the fat go another way, into the lymph system. It is a network of tubes that carry a fluid called lymph.',
      detail: 'The small intestine absorbs most of the nutrients in food. Its walls absorb water and the digested nutrients into the bloodstream. The blood carries simple sugars, amino acids, glycerol and some vitamins and salts to the liver, by way of the hepatic portal vein. The liver stores and processes nutrients, and delivers them to the rest of the body when they are needed. The lymph system, a network of vessels that carry a fluid called lymph, absorbs fatty acids and vitamins. Lymph vessels are not in this model, so that path is not shown.',
      lit: [JEJUNUM, ILEUM, 'Superior mesenteric vein', 'Hepatic portal vein', /^(left|right) portal vein$/, LIVER],
      from: [0, 0.05, 1],
      tracks: [
        { route: 'portal', from: ['Superior mesenteric vein'], to: ['Right portal vein'], marker: 'nutrients', mode: 'stream', gather: { route: 'food', from: ['Proximal part of jejunum'], to: ['Distal part of ileum'] } },
        { route: 'food', from: ['Distal part of ileum', 1], to: ['Distal part of ileum', 1], marker: 'chyme', mode: 'rest' },
      ],
      meter: meter(...TAKEN, [3, 'being taken into the blood'], FIBRE),
      look: [['tissue', 'liver-lobule']],
    },
    {
      id: 'large',
      title: 'Taking back the water',
      sources: ['seer-digestive', 'seer-colorectal', 'niddk-digestive', 'niddk-gas', 'medlineplus-carbohydrates'],
      simple: 'What is left moves into the large intestine, which is wider than the small one. It takes water back into your body, and the liquid waste turns into stool, which is poo. Bacteria live here. They help to break down what is left, such as fibre from the bread. That makes some gas. They also make vitamin K.',
      detail: 'The large intestine is larger in diameter than the small intestine. The colon, about 150 centimetres (5 feet) long, is made up of the caecum, with the appendix attached to it, and the ascending, transverse, descending and sigmoid colon. After the colon come the rectum and the anal canal. The large intestine absorbs water and electrolytes, and changes the waste from liquid into stool. Bacteria in it help to break down remaining nutrients and make vitamin K. They also break down carbohydrates that the stomach and small intestine do not fully digest, fibre among them, and this creates gas. Whole grains such as wholemeal bread contain fibre, and the body cannot break down most fibre itself. This model has no separate part for the caecum or the sigmoid colon.',
      lit: ['Ileocecal junction', 'Appendix', 'Ascending colon', 'Transverse colon', 'Descending colon'],
      from: [0, 0.05, 1],
      tracks: [{ route: 'food', from: ['Ileocecal junction'], to: ['Descending colon'], marker: 'chyme', becomes: 'waste' }],
      motion: [push(['Ileocecal junction', 'Ascending colon', 'Transverse colon', 'Descending colon'], ['Ileocecal junction'], ['Descending colon'], 0.3, 50, 38)],
      pace: 'Its speed is this atlas’s own; the sources used give no timing.',
      meter: meter(...TAKEN, [4, 'more is taken in here'], [2, 'bacteria help to break it down']),
      look: [['tissue', 'colon-crypt']],
    },
    {
      id: 'leaving',
      title: 'Leaving the body',
      sources: ['niddk-digestive', 'seer-colorectal', 'seer-digestive'],
      simple: 'The stool is made of parts of food that were not digested, and some fluid. It also holds old cells from the lining of the gut. It waits in the rectum until it is pushed out. Two rings of muscle guard the way out. One works by itself. The other you control.',
      detail: 'Stool includes undigested parts of food, fluid and older cells from the lining of the digestive tract. The rectum, about 12 centimetres long, stores stool until it is pushed out through the anus. The anal canal has two sphincters: the internal one is under involuntary control, and the external one is skeletal muscle under voluntary control.',
      lit: ['Rectum', 'External anal sphincter'],
      from: [0.75, 0.1, 0.7],
      tracks: [{ route: 'food', from: ['Rectum'], to: ['Rectum'], marker: 'waste' }],
      meter: AT_END,
    },
    {
      id: 'whole',
      title: 'The whole trip',
      sources: ['seer-digestive'],
      simple: 'The bite has gone all the way along one long tube: mouth, throat, food pipe, stomach, small intestine and large intestine. From end to end the tube is about 9 metres long.',
      detail: 'The digestive tract is one long continuous tube, about 9 metres in length. It includes the mouth, pharynx, oesophagus, stomach, small intestine and large intestine. The tongue and teeth are accessory structures in the mouth, and the salivary glands, liver, gallbladder and pancreas are accessory organs with a role in digestion. This journey is played in minutes. The sources used here give no times for digestion, so the steps give none.',
      lit: [TEETH, 'Tongue', 'Esophagus', 'Stomach', 'Duodenum', JEJUNUM, ILEUM, 'Ileocecal junction', 'Appendix', 'Ascending colon', 'Transverse colon', 'Descending colon', 'Rectum'],
      frame: ['Tongue', 'Rectum', 'Stomach', 'Ascending colon', 'Descending colon'],
      from: [0.25, 0.05, 1],
      tracks: [{ route: 'food', from: ['lips'], to: ['Rectum'], marker: 'none', mode: 'glow' }],
      meter: AT_END,
    },
  ],

  quiz: [
    {
      ask: 'Where does starch start to break down?',
      options: ['In the mouth', 'In the stomach', 'In the large intestine'],
      right: 0,
      why: 'An enzyme in saliva starts it, in your mouth.',
    },
    {
      ask: 'What stops food going down your windpipe?',
      options: ['The tongue', 'The epiglottis', 'The stomach gate'],
      right: 1,
      why: 'The epiglottis folds over the windpipe when you swallow.',
    },
    {
      ask: 'Where are most nutrients taken into the blood?',
      options: ['The stomach', 'The large intestine', 'The small intestine'],
      right: 2,
      why: 'The small intestine absorbs most of the nutrients in your food.',
    },
    {
      ask: 'What does the large intestine take back from the waste?',
      options: ['Water', 'Protein', 'Acid'],
      right: 0,
      why: 'It absorbs water, and the liquid waste turns into stool.',
    },
  ],
};
