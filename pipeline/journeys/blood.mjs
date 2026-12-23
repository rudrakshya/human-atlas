// One trip of blood: one red blood cell from a leg, through the heart and
// lungs, and back out to the leg again.
//
// Every fact and figure was checked against public-domain pages of United
// States government bodies (see sources.mjs); each step names the pages it
// rests on. The wording, and the comparisons made for children, are this
// atlas's own.
import { bag, tube, via } from '../journeys.mjs';

const ATRIA = ['Wall of right atrium', 'Wall of left atrium'];
const ATRIA_INSIDE = ['Cavity of right atrium', 'Cavity of left atrium'];
const VENTRICLES_INSIDE = ['Cavity of right ventricle', 'Cavity of left ventricle'];
const PAPILLARY_RIGHT = /papillary muscle of right ventricle$/;
const PAPILLARY_LEFT = /papillary muscle of left ventricle$/;
const TRICUSPID = [/leaflet of tricuspid valve$/];
const MITRAL = [/leaflet of mitral valve$/];
const PULMONARY_VALVE = [/cusp of pulmonary valve$/];
const AORTIC_VALVE = [/cusp of aortic valve$/];
const VALVES = [TRICUSPID, MITRAL, PULMONARY_VALVE, AORTIC_VALVE];
const HEART = [ATRIA, 'Wall of ventricle'];
const GREAT_VEINS = ['Inferior vena cava', 'Superior vena cava'];
const LEG_VEINS = ['Left femoral vein', 'Left external iliac vein', 'Left common iliac vein'];
const LEG_ARTERIES = ['Left common iliac artery', 'Left external iliac artery', 'Left femoral artery'];
const AORTA = ['Ascending aorta', 'Arch of aorta', 'Descending thoracic aorta', 'Abdominal aorta'];
const LUNG_ARTERIES = ['Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery'];
const LUNG_VEINS = [/(superior|inferior) pulmonary vein$/];
const LEFT_LUNG = [/lobe of left lung$/];
const MUSCLE = 'Left vastus medialis';

// The lowest point of each pumping room, so the route goes down into the room and comes back up, as blood does.
const RIGHT_TIP = { of: 'Cavity of right ventricle', peak: [1, -1], within: 8 };
const LEFT_TIP = { of: 'Cavity of left ventricle', peak: [1, -1], within: 8 };

// Where there is no part: the finest vessels, in the lung and in the muscle.
const IN_LUNG = [{ of: 'upper lobe of left lung', at: [0.8, 0.46, 0.45] }, { of: 'upper lobe of left lung', at: [0.8, 0.38, 0.42] }];
const IN_MUSCLE = [
  { of: 'Left femoral artery', peak: [1, -1], within: 6 },
  { of: MUSCLE, middle: true },
  { of: 'Left femoral vein', peak: [1, -1], within: 6 },
];

// The heartbeat. The shapes are the model's; how they move is this atlas's
// drawing of what the sources describe. One beat takes 0.8 seconds, the
// length a source gives for one cycle at a normal heart rate: 75 a minute.
// The top rooms squeeze first, then the bottom rooms; how long each squeeze
// lasts is this atlas's own drawing.
// Everything squeezes toward the ring of valves between the rooms, which stays put.
const HUB = { of: VALVES, at: [0.5, 0.5, 0.5] };
const TOP = { on: 'time', every: 0.8, keys: [[0, 0], [0.1, 1], [0.3, 0]] };
const BOTTOM = { on: 'time', every: 0.8, keys: [[0.1, 0], [0.24, 1], [0.37, 1], [0.62, 0]] };
const squeeze = (parts, by, timing) => ({ kind: 'swell', parts, centre: HUB, scale: [by, by, by], ...timing });
const BEAT = [
  squeeze(ATRIA, 0.94, TOP),
  squeeze(ATRIA_INSIDE, 0.86, TOP),
  squeeze(['Wall of ventricle'], 0.93, BOTTOM),
  squeeze([VENTRICLES_INSIDE, PAPILLARY_RIGHT, PAPILLARY_LEFT], 0.84, BOTTOM),
];
const PACE = 'The heart beats at a real resting pace: one beat every 0.8 seconds, which is 75 a minute. The top rooms squeeze first, then the bottom rooms; how long each squeeze lasts is this atlas’s own. The valves are not shown moving.';

const POOR = { oxygen: [1, 'low: the body has used some'] };
const RICH = { oxygen: [2, 'high: picked up in the lungs'] };

export default {
  id: 'blood',
  title: 'One trip of blood',
  blurb: 'Follow one red blood cell through the heart, to the lungs, and out to a leg.',
  drawn: 'The red blood cell is drawn far bigger than it is. It is bright red where it carries its oxygen, because oxygen attached to haemoglobin gives blood its bright red colour, and a darker red where it has given some up. The darker shade is this atlas’s own choice. This atlas colours the vessels that carry blood low in oxygen blue, only to tell them apart; human blood is red.',
  // The lung is shown faintly around its vessels, which lie inside it.
  context: [LEFT_LUNG],

  routes: {
    blood: [
      tube('Left femoral vein'),
      tube('Left external iliac vein'),
      tube('Left common iliac vein'),
      tube('Inferior vena cava'),
      bag('Cavity of right atrium'),
      bag('Cavity of right ventricle', { id: 'right ventricle, in', to: RIGHT_TIP }),
      bag('Cavity of right ventricle', { id: 'right ventricle, out', from: RIGHT_TIP }),
      tube('Pulmonary trunk'),
      tube('Left pulmonary artery'),
      // The finest vessels are not in the model, so this stretch is drawn dotted.
      via('lung', IN_LUNG),
      tube('Left superior pulmonary vein'),
      bag('Cavity of left atrium'),
      bag('Cavity of left ventricle', { id: 'left ventricle, in', to: LEFT_TIP }),
      bag('Cavity of left ventricle', { id: 'left ventricle, out', from: LEFT_TIP }),
      tube('Ascending aorta'),
      tube('Arch of aorta'),
      tube('Descending thoracic aorta'),
      tube('Abdominal aorta'),
      tube('Left common iliac artery'),
      tube('Left external iliac artery'),
      tube('Left femoral artery'),
      via('muscle', IN_MUSCLE),
    ],
  },

  meter: {
    title: 'What the red blood cell carries',
    of: 2,
    rows: [{ id: 'oxygen', label: 'Oxygen', from: 'on the cell', colour: '#e2574c' }],
  },

  steps: [
    {
      id: 'back',
      title: 'Heading back',
      sources: ['seer-cardiovascular', 'medlineplus-blood', 'nigms-blood'],
      simple: 'Follow one red blood cell. Red blood cells carry oxygen from your lungs to the rest of your body. This one has just delivered oxygen to a muscle in the leg. Now it travels back to the heart in tubes called veins. Small veins join into bigger and bigger ones. Two large veins empty into the heart, and our cell goes up the lower one. Blood is red, even in veins that look blue through your skin.',
      detail: 'Veins carry blood toward the heart. They join into larger and larger veins until the blood reaches the superior vena cava or the inferior vena cava, two large veins that drain into the right atrium. In this model the cell travels up the inferior one. Blood returning from the body is low in oxygen. Its return depends on the action of skeletal muscles, on breathing movements and on the tightening of smooth muscle in the vein walls, and valves in medium and large veins keep it flowing toward the heart. The valves are especially important in the arms and legs. Human blood is red: veins can seem to hold blue blood, but that is an optical illusion caused by the way the skin filters light.',
      lit: [LEG_VEINS, GREAT_VEINS],
      from: [0.25, 0.05, 0.97],
      tracks: [{ route: 'blood', from: ['Left femoral vein', 0.45], to: ['Inferior vena cava', 0.92], marker: 'poor cell' }],
      motion: BEAT,
      pace: PACE,
      meter: POOR,
    },
    {
      id: 'first-room',
      title: 'First room',
      sources: ['seer-cardiovascular', 'nhlbi-heart'],
      simple: 'Your heart is a pump about the size of your fist, with four rooms. Our cell flows into the first room, the right atrium. It is on the left of the picture when the body is facing you.',
      detail: 'The heart is a muscular organ with four chambers, roughly the size and shape of a closed fist. The right atrium receives blood low in oxygen from the veins of the body. Most of the heart’s own veins drain into the coronary sinus, which also opens into the right atrium. In the right atrium is the sinoatrial (SA) node, the heart’s pacemaker, which starts an impulse 70 to 80 times a minute.',
      lit: ['Wall of right atrium', 'Cavity of right atrium', GREAT_VEINS, 'Coronary sinus'],
      frame: [HEART],
      from: [0.1, 0.08, 0.99],
      tracks: [{ route: 'blood', from: ['Inferior vena cava', 0.92], to: ['Cavity of right atrium', 0.55], marker: 'poor cell' }],
      motion: BEAT,
      pace: PACE,
      meter: POOR,
    },
    {
      id: 'second-room',
      title: 'Second room',
      real: 'one heartbeat lasts 0.8 seconds at a normal heart rate',
      sped: false,
      sources: ['seer-cardiovascular', 'nhlbi-heart'],
      simple: 'A door called a valve leads into the next room, the right ventricle. The first room pumps the blood through it. Then the valve closes, so the blood cannot flow backward. Its closing makes the ‘lub’ of your heartbeat.',
      detail: 'The tricuspid valve lies between the right atrium and the right ventricle. In each heartbeat the atria pump blood into the ventricles, and then the valves between them close to stop blood flowing backward. Their closing is the ‘lub’ sound. The left side of the heart does the same at the same time. At a normal heart rate one such cycle lasts 0.8 second; at rest, 60 to 100 beats a minute is normal.',
      lit: ['Cavity of right atrium', 'Cavity of right ventricle', TRICUSPID, PAPILLARY_RIGHT],
      frame: [HEART],
      from: [0.1, 0.08, 0.99],
      tracks: [{ route: 'blood', from: ['Cavity of right atrium', 0.55], to: ['right ventricle, in'], marker: 'poor cell' }],
      motion: BEAT,
      pace: PACE,
      meter: POOR,
    },
    {
      id: 'to-lungs',
      title: 'Off to the lungs',
      sources: ['seer-cardiovascular', 'seer-lung', 'nhlbi-heart'],
      simple: 'Now the right ventricle squeezes. It pushes our cell out through another valve into an artery. An artery is a tube that carries blood away from the heart. This one divides in two, one branch for each lung. Then that valve closes too, with the ‘dub’ of your heartbeat.',
      detail: 'Blood leaves the right ventricle through the pulmonary valve into the pulmonary trunk. The pulmonary artery from the right side of the heart branches into two arteries, which carry the blood to both lungs. The pulmonary arteries carry blood low in oxygen from the right ventricle to the lungs, while the arteries of the rest of the body carry oxygen-rich blood. After the ventricles contract, the pulmonary and aortic valves close and make the ‘dub’ sound.',
      lit: ['Cavity of right ventricle', PULMONARY_VALVE, LUNG_ARTERIES],
      frame: [HEART, LUNG_ARTERIES],
      from: [0.3, 0.15, 0.94],
      tracks: [{ route: 'blood', from: ['right ventricle, out'], to: ['Left pulmonary artery'], marker: 'poor cell' }],
      motion: BEAT,
      pace: PACE,
      meter: POOR,
    },
    {
      id: 'oxygen',
      title: 'Picking up oxygen',
      sources: ['seer-cardiovascular', 'nhlbi-lungs', 'medlineplus-hba2', 'nigms-blood', 'fda-oximeter'],
      simple: 'In the lung the blood vessels get smaller and smaller. The smallest are called capillaries, and they surround the tiny air sacs. Oxygen passes from the air sacs into the blood, and our cell picks it up. Oxygen gives blood its bright red colour. The waste gas, carbon dioxide, moves out of the blood to be breathed out.',
      detail: 'Capillaries are the smallest and most numerous of the blood vessels; in the lungs they surround the air sacs. Oxygen passes across the walls of the sacs into the capillaries, where red blood cells pick it up using haemoglobin, a protein inside them that contains iron. A complete haemoglobin can carry four oxygen molecules at a time, and oxygen attached to haemoglobin gives blood its bright red colour. A pulse oximeter, a device usually placed on a fingertip, estimates how much oxygen the blood is carrying; for most healthy people it reads between 95 and 100 percent. Capillaries are too small to appear in the model.',
      lit: ['Left pulmonary artery', 'Left superior pulmonary vein'],
      frame: [LEFT_LUNG],
      from: [0.45, 0.1, 0.89],
      // From the end of the artery, through the finest vessels, to the start of the vein.
      tracks: [{ route: 'blood', from: ['Left pulmonary artery', 1], to: ['Left superior pulmonary vein', 0], marker: 'poor cell', becomes: 'rich cell' }],
      motion: BEAT,
      pace: PACE,
      meter: RICH,
      look: [['cell', 'red-blood-cell'], ['molecule', 'hemoglobin'], ['tissue', 'lung-alveolus']],
    },
    {
      id: 'third-room',
      title: 'Back to the heart',
      sources: ['seer-cardiovascular'],
      simple: 'Carrying its oxygen, our cell goes back to the heart through a vein from the lung. It flows into the third room, the left atrium.',
      detail: 'The pulmonary veins carry oxygen-rich blood from the lungs to the left atrium. The veins of the rest of the body carry blood low in oxygen to the right atrium. This model has four pulmonary veins, and the cell takes one from the left lung.',
      lit: [LUNG_VEINS, 'Wall of left atrium', 'Cavity of left atrium'],
      frame: [HEART, LUNG_VEINS],
      // The left atrium is at the back of the heart, so this step is seen from behind.
      from: [0.35, 0.12, -0.93],
      tracks: [{ route: 'blood', from: ['Left superior pulmonary vein'], to: ['Cavity of left atrium', 0.55], marker: 'rich cell' }],
      motion: BEAT,
      pace: PACE,
      aside: 'This step is seen from behind, because the left atrium is at the back of the heart.',
      meter: RICH,
    },
    {
      id: 'fourth-room',
      title: 'The high-pressure room',
      sources: ['seer-cardiovascular', 'nhlbi-heart'],
      simple: 'Down through a valve into the fourth room, the left ventricle. This room makes the high pressure needed to pump blood to your whole body.',
      detail: 'The mitral valve lies between the left atrium and the left ventricle. The two ventricles are thick-walled chambers that pump blood out of the heart with force, and the thickness of a chamber’s wall reflects how much force it has to produce. The left ventricle generates the high pressure needed to pump blood to the whole body.',
      lit: ['Cavity of left atrium', 'Cavity of left ventricle', MITRAL, PAPILLARY_LEFT],
      frame: [HEART],
      from: [0.75, 0.1, -0.65],
      tracks: [{ route: 'blood', from: ['Cavity of left atrium', 0.55], to: ['left ventricle, in'], marker: 'rich cell' }],
      motion: BEAT,
      pace: PACE,
      aside: 'This step is seen from behind and to the side.',
      meter: RICH,
    },
    {
      id: 'aorta',
      title: 'Out through the aorta',
      sources: ['seer-cardiovascular', 'nhlbi-heart'],
      simple: 'The left ventricle squeezes, and our cell goes out through a valve into a large artery called the aorta. The aorta rises, curves over in an arch, and runs down through your chest and belly. All the arteries that carry blood around your body branch from it. The branches from its first part feed the heart itself.',
      detail: 'Blood leaves the left ventricle through the aortic valve into a large artery, the aorta. Its parts are the ascending aorta, the aortic arch and the descending aorta, which is divided into the thoracic aorta and the abdominal aorta. All the arteries of the body’s main circuit branch from the aorta, directly or indirectly. The coronary arteries are the only vessels that branch from the ascending aorta; they supply blood to the heart muscle.',
      lit: ['Cavity of left ventricle', 'Wall of ventricle', AORTIC_VALVE, AORTA, /^trunk of (left|right) coronary artery$/],
      from: [0.85, 0.1, 0.5],
      tracks: [{ route: 'blood', from: ['left ventricle, out'], to: ['Abdominal aorta'], marker: 'rich cell' }],
      motion: BEAT,
      pace: PACE,
      meter: RICH,
    },
    {
      id: 'delivery',
      title: 'Delivering oxygen',
      sources: ['seer-cardiovascular', 'medlineplus-blood', 'seer-digestive'],
      simple: 'Our cell follows arteries that branch off down to the leg. The arteries get smaller and smaller, down to capillaries again. There the blood and the muscle around it exchange materials, and our cell delivers its oxygen.',
      detail: 'Branches of the external iliac artery supply blood to the leg. Arteries lead into arterioles, microscopic arteries that regulate the flow of blood into the capillaries. The main job of capillaries is the exchange of materials between the blood and the cells of the tissue; red blood cells deliver oxygen from the lungs to the tissues and organs. Capillaries are not in the model, so the marker crosses a dotted line here. Blood carries food as well: blood rich in nutrients from the digestive tract is carried to the liver by the hepatic portal vein.',
      lit: [LEG_ARTERIES, MUSCLE],
      from: [0.3, 0.05, 0.95],
      tracks: [{ route: 'blood', from: ['Left common iliac artery'], to: ['muscle'], marker: 'rich cell', becomes: 'poor cell', during: ['muscle'] }],
      meter: { oxygen: [1, 'low: delivered to the muscle'] },
    },
    {
      id: 'again',
      title: 'Round again',
      sources: ['seer-cardiovascular', 'nhlbi-blood-donor', 'medlineplus-blood', 'nhlbi-hemolytic-anemia'],
      simple: 'Capillaries join into small veins, and those into bigger ones, back up to the heart. One trip is done. On average a trip takes about a minute. A grown-up’s heart pumps about 5 litres of blood every minute, all through life.',
      detail: 'Capillaries merge into small veins called venules, which join into larger and larger veins. Almost 70 percent of the blood is in the veins, about 10 percent in the arteries of the body, about 5 percent in its capillaries and about 10 percent in the lungs. The normal adult heart pumps about 5 litres of blood every minute, and a healthy adult has about 5 to 6 litres of it, so on average the blood goes round about once a minute. A red blood cell lives about 120 days. New ones develop in the bone marrow, and old ones are most often removed by the spleen.',
      lit: [LEG_VEINS, GREAT_VEINS, HEART, AORTA, LEG_ARTERIES],
      from: [0.25, 0.05, 0.97],
      tracks: [{ route: 'blood', from: ['Left femoral vein'], to: ['Cavity of right atrium', 0.55], marker: 'poor cell' }],
      motion: BEAT,
      pace: PACE,
      aside: '“About a minute” is this atlas’s own sum from two sourced figures: the blood a healthy adult has, and what the heart pumps in a minute. The sources give no time for one trip.',
      meter: POOR,
    },
  ],

  quiz: [
    {
      ask: 'Which room of the heart pumps blood out to the whole body?',
      options: ['The left ventricle', 'The right atrium', 'The right ventricle'],
      right: 0,
      why: 'The left ventricle makes the high pressure needed to pump blood to the whole body. The right ventricle sends its blood to the lungs.',
    },
    {
      ask: 'Where does blood pick up oxygen?',
      options: ['In the lungs', 'In the heart', 'In the stomach'],
      right: 0,
      why: 'In the lungs, oxygen passes from the air sacs into the blood.',
    },
    {
      ask: 'What makes the “lub-dub” sound?',
      options: ['Valves closing', 'Blood splashing', 'The heart hitting the ribs'],
      right: 0,
      why: 'First the valves between the upper and lower rooms close. Then the valves at the ways out of the heart close.',
    },
    {
      ask: 'What colour is the blood in your veins?',
      options: ['Red', 'Blue', 'Green'],
      right: 0,
      why: 'Human blood is red. Veins can look blue, but that is a trick of the way skin filters light.',
    },
  ],
};
