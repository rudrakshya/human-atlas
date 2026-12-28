// One trip of blood on the female body: from a kidney, through the heart and
// lungs, and back out to the kidney. Her data has no leg vessels, so she
// cannot take the male trip; the kidney's artery and vein are both there.
//
// Her vessels are modelled as hollow walls and the rooms of her heart as
// their muscle, so the line is measured from the walls (see centreline.mjs).
import { near, room, tube, via } from '../../journeys.mjs';
import blood from '../blood.mjs';
import { retell, swap } from './retell.mjs';

const RA = 'Right cardiac atrium', LA = 'Left cardiac atrium', RV = 'Right ventricle', LV = 'Left ventricle';
const SEPTUM = 'Interventricular septum';
const ATRIA = [RA, LA];
const VENTRICLES = [RV, LV, SEPTUM];
const TRICUSPID = 'Tricuspid valve', MITRAL = 'Mitral valve', PULMONARY_VALVE = 'Pulmonary valve', AORTIC_VALVE = 'Aortic valve';
const VALVES = [TRICUSPID, MITRAL, PULMONARY_VALVE, AORTIC_VALVE];
const PAPILLARY = /papillary muscle of heart$/;
const HEART = [ATRIA, VENTRICLES];
const WALLS = [HEART, VALVES];
const LOWER_VEIN = ['Inferior vena cava A', 'Inferior vena cava B'];
const GREAT_VEINS = [LOWER_VEIN, 'Superior vena cava'];
const AORTA = ['Ascending aorta', 'Aortic arch', 'Descending aorta A', 'Descending aorta B'];
const LUNG_ARTERIES = ['Pulmonary trunk', 'Left pulmonary artery', 'Right pulmonary artery'];
const LUNG_VEINS = [/^(left|right) (upper|lower) pulmonary vein$/];
const LEFT_LUNG = [/^left .*bronchopulmonary segment$/, /^lingula .*bronchopulmonary segment$/];
const VEIN = 'Left renal vein', ARTERY = 'Left renal artery';
const KIDNEY = ['Left outer cortex of kidney', 'Left renal column', /^left renal pyramid/];

const middleOf = (of) => ({ of, middle: true });
/** Where the kidney's vessels meet the great ones, in the middle of the body. */
const VEIN_MEETS = { of: VEIN, at: [0, 0.95, 0.3] };
const ARTERY_MEETS = { of: ARTERY, at: [0, 1, 0.85] };
const VEIN_STARTS = { of: VEIN, at: [1, 0.12, 0.5] };
const ARTERY_ENDS = { of: ARTERY, at: [1, 0.05, 0.9] };

const HOLLOW = { shell: true };
const chamber = (name, places, id = name) => room(name, places, { id, walls: WALLS });
// Low in each pumping room, so the route goes down into it and comes back up, as blood does.
const RV_LOW = { of: RV, at: [0.55, 0.145, 0.41] };
const LV_LOW = { of: LV, at: [0.53, 0.24, 0.53] };

// The heartbeat, timed as on the male body. The rooms here are the muscle itself, so they are drawn in a little less.
const HUB = { of: VALVES, at: [0.5, 0.5, 0.5] };
const TOP = { on: 'time', every: 0.8, keys: [[0, 0], [0.1, 1], [0.3, 0]] };
const BOTTOM = { on: 'time', every: 0.8, keys: [[0.1, 0], [0.24, 1], [0.37, 1], [0.62, 0]] };
const squeeze = (parts, by, timing) => ({ kind: 'swell', parts, centre: HUB, scale: [by, by, by], ...timing });
const BEAT = [squeeze(ATRIA, 0.93, TOP), squeeze([VENTRICLES, PAPILLARY], 0.91, BOTTOM)];
const PACE = blood.steps[0].pace;
const beating = { motion: BEAT, pace: PACE };

const [back] = blood.steps;

export default retell(blood, {
  blurb: 'Follow one red blood cell through the heart, to the lungs, and out to a kidney.',
  context: [LEFT_LUNG],

  routes: {
    blood: [
      near(VEIN_STARTS),
      tube(VEIN, HOLLOW),
      // The kidney's vein joins the great vein part-way up it.
      tube('Inferior vena cava B', { ...HOLLOW, enterAt: VEIN_MEETS }),
      tube('Inferior vena cava A', HOLLOW),
      chamber(RA, [{ of: RA, at: [0.47, 0.43, 0.51] }, middleOf(TRICUSPID)]),
      chamber(RV, [middleOf(TRICUSPID), RV_LOW], 'right ventricle, in'),
      chamber(RV, [RV_LOW, { of: RV, at: [0.39, 0.46, 0.71] }, middleOf(PULMONARY_VALVE)], 'right ventricle, out'),
      tube('Pulmonary trunk', HOLLOW),
      // Its far end opens into the lung, where no wall is there to close it.
      tube('Left pulmonary artery', { ...HOLLOW, within: 0.8 }),
      tube('Left upper pulmonary vein', HOLLOW),
      chamber(LA, [{ of: LA, at: [0.59, 0.72, 0.25] }, { of: LA, at: [0.49, 0.57, 0.44] }, middleOf(MITRAL)]),
      chamber(LV, [middleOf(MITRAL), LV_LOW], 'left ventricle, in'),
      chamber(LV, [LV_LOW, { of: LV, at: [0.36, 0.54, 0.56] }, middleOf(AORTIC_VALVE)], 'left ventricle, out'),
      tube('Ascending aorta', HOLLOW),
      tube('Aortic arch', HOLLOW),
      tube('Descending aorta A', HOLLOW),
      tube('Descending aorta B', { ...HOLLOW, leaveAt: ARTERY_MEETS }),
      near(ARTERY_MEETS),
      tube(ARTERY, HOLLOW),
      // The vessels inside the kidney are not in the model, so this stretch is drawn dotted.
      via('kidney', [ARTERY_ENDS, { of: 'Left outer cortex of kidney', at: [0.72, 0.5, 0.55] }, VEIN_STARTS]),
    ],
  },

  steps: {
    back: {
      sources: [...back.sources, 'niddk-kidneys'],
      simple: swap(back.simple, 'This one has just delivered oxygen to a muscle in the leg.', 'This one has just been through a kidney.'),
      detail: swap(back.detail, 'Veins carry blood toward the heart. They join into larger and larger veins until the blood reaches the superior vena cava or the inferior vena cava, two large veins that drain into the right atrium. In this model the cell travels up the inferior one.', 'Blood leaves a kidney through the renal vein. In this model that vein opens into the inferior vena cava, one of the two large veins that drain into the right atrium.'),
      lit: [VEIN, GREAT_VEINS],
      tracks: [{ route: 'blood', from: [VEIN], to: ['Inferior vena cava A', 0.8], marker: 'poor cell' }],
      ...beating,
    },
    'first-room': {
      lit: [RA, GREAT_VEINS, 'Coronary sinus'],
      frame: [HEART],
      tracks: [{ route: 'blood', from: ['Inferior vena cava A', 0.8], to: [RA, 0.55], marker: 'poor cell' }],
      ...beating,
    },
    'second-room': {
      lit: [RA, RV, TRICUSPID, PAPILLARY],
      frame: [HEART],
      tracks: [{ route: 'blood', from: [RA, 0.55], to: ['right ventricle, in'], marker: 'poor cell' }],
      ...beating,
    },
    'to-lungs': {
      lit: [RV, PULMONARY_VALVE, LUNG_ARTERIES],
      frame: [HEART, LUNG_ARTERIES],
      tracks: [{ route: 'blood', from: ['right ventricle, out'], to: ['Left pulmonary artery'], marker: 'poor cell' }],
      ...beating,
    },
    oxygen: {
      // “Capillaries are too small to appear in the model.”
      modelHolds: true,
      lit: ['Left pulmonary artery', 'Left upper pulmonary vein'],
      frame: [LEFT_LUNG],
      tracks: [{ route: 'blood', from: ['Left pulmonary artery', 0.5], to: ['Left upper pulmonary vein', 0.4], marker: 'poor cell', becomes: 'rich cell' }],
      ...beating,
    },
    'third-room': {
      // “This model has four pulmonary veins, and the cell takes one from the left lung.”
      modelHolds: true,
      lit: [LUNG_VEINS, LA],
      frame: [HEART, LUNG_VEINS],
      tracks: [{ route: 'blood', from: ['Left upper pulmonary vein', 0.4], to: [LA, 0.55], marker: 'rich cell' }],
      aside: 'This step is seen from behind, because the left atrium is at the back of the heart.',
      ...beating,
    },
    'fourth-room': {
      lit: [LA, LV, MITRAL, PAPILLARY],
      frame: [HEART],
      tracks: [{ route: 'blood', from: [LA, 0.55], to: ['left ventricle, in'], marker: 'rich cell' }],
      aside: 'This step is seen from behind and to the side.',
      ...beating,
    },
    aorta: {
      lit: [LV, SEPTUM, AORTIC_VALVE, AORTA, /^(left|right) coronary artery$/],
      tracks: [{ route: 'blood', from: ['left ventricle, out'], to: ['Descending aorta B'], marker: 'rich cell' }],
      ...beating,
    },
    delivery: {
      title: 'Through a kidney',
      sources: ['niddk-kidneys', 'seer-cardiovascular'],
      simple: 'Our cell turns off the aorta into the renal artery, which leads to a kidney. Your two kidneys are each about the size of a fist, just below your ribs. Inside, the vessels get smaller and smaller. The kidneys clean the blood: they take out wastes and extra water, which become urine, or wee. Our cell stays in the blood. The kidney works hard, so it needs plenty of oxygen, and our cell gives it some.',
      detail: 'The renal artery is a branch of the abdominal aorta. It branches into smaller and smaller vessels until the blood reaches the nephrons, about a million in each kidney. Each has a filter, the glomerulus, and a tubule. Small molecules, wastes and fluid, mostly water, pass through the filter; proteins and blood cells stay in the vessel. A vessel beside the tubule takes back almost all of the water, with minerals and nutrients. The kidneys filter about half a cup of blood every minute. They have extensive networks of capillaries, because they are active and need an abundant supply of oxygen. The vessels inside the kidney are not in this model, so the marker crosses a dotted line.',
      lit: [ARTERY, VEIN, KIDNEY],
      tracks: [{ route: 'blood', from: [ARTERY], to: ['kidney'], marker: 'rich cell', becomes: 'poor cell', during: ['kidney'] }],
      meter: { oxygen: [1, 'lower: the kidney has used some'] },
      aside: 'The sources do not say how much of the oxygen a kidney takes, so the meter shows only that it is less.',
      look: [['tissue', 'kidney-nephron'], ['tissue', 'kidney-filter']],
    },
    again: {
      lit: [VEIN, GREAT_VEINS, HEART, AORTA, ARTERY],
      tracks: [{ route: 'blood', from: [VEIN], to: [RA, 0.55], marker: 'poor cell' }],
      aside: blood.steps.at(-1).aside,
      ...beating,
    },
  },

  quiz: [
    {
      ask: 'What do the kidneys take out of the blood?',
      options: ['Wastes and extra water', 'Red blood cells', 'Proteins'],
      right: 0,
      why: 'They become urine. Blood cells and proteins stay in the blood.',
    },
  ],
});
