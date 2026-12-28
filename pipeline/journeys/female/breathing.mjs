// One breath of air on the female body. Her data has no diaphragm, no nose
// cartilage, no throat and no vocal folds, so the way through the nose and
// throat is drawn dotted between the parts around it, and the steps say what
// is not there. Her airways are hollow, so the line is measured from their walls.
import { near, tube, via } from '../../journeys.mjs';
import breathing from '../breathing.mjs';
import { retell, swap } from './retell.mjs';

const LEFT_LUNG = [/^left .*bronchopulmonary segment$/, /^lingula .*bronchopulmonary segment$/];
const RIGHT_LUNG = [/^right .*bronchopulmonary segment$/];
const LUNGS = [LEFT_LUNG, RIGHT_LUNG];
const BRONCHI = [/bronch(us|i)$/, 'Carina'];
const WINDPIPE = ['Trachea', 'Tracheal cartilage'];
const VOICE_BOX = ['Epiglottic cartilage', 'Thyroid cartilage', 'Cricoid cartilage', /(arytenoid|corniculate) cartilage$/];
const RIBS = [/ rib$/, /costal cartilage/, 'Sternum'];
const LUNG_VEINS = [/^(left|right) (upper|lower) pulmonary vein$/];
const SKULL = 'Cranium and upper jaw';
const HOLLOW = { shell: true };

// Places in the nose and throat, where there is no part for the hollow space
// itself. Each is given by the parts around it. The tip of the nose is where
// the skin of the face reaches furthest forward.
const NOSE_TIP = { of: 'Skin', peak: [2, 1], within: 2, where: [[0.42, 0.58], [0.9, 0.93], [0, 1]] };
const OUTSIDE = { ...NOSE_TIP, nudge: [6, -18, 6] };
const NOSTRIL = { ...NOSE_TIP, nudge: [6, -4, -9] };
const IN_NOSE = { of: 'Hard palate', at: [0.55, 1, 0.75], nudge: [0, 13, 0] };
const BACK_OF_NOSE = { of: 'Mucosa of soft palate', at: [0.5, 1, 0.2], nudge: [0, 9, 0] };
const BEHIND_TONGUE = { of: 'Posterior part of tongue', at: [0.5, 0.5, 0], nudge: [0, 0, -3] };
const ABOVE_VOICE_BOX = { of: 'Epiglottic cartilage', at: [0.5, 0.65, 0], nudge: [0, 0, -7] };
const BETWEEN_CORDS = { of: /arytenoid cartilage$/, at: [0.5, 0.45, 1], nudge: [0, 0, 3] };
const FORK = near({ of: 'Trachea', at: [0.5, 0, 0.1] });
const LEFT_ATRIUM = near({ of: 'Left cardiac atrium', at: [0.5, 0.5, 0.5] });

// As on the male body: 4 seconds a breath. Only the lungs move, since there is no diaphragm to draw.
const IN_THEN_OUT = { on: 'time', every: 4, keys: [[0, 0], [1.6, 1], [4, 0]] };
const OUT_THEN_IN = { on: 'time', every: 4, keys: [[0, 1], [2.4, 0], [4, 1]] };
const moving = (timing) => ({
  motion: [{ kind: 'swell', parts: LUNGS, centre: { of: LUNGS, at: [0.5, 1, 0.45] }, scale: [1.025, 1.055, 1.035], ...timing }],
  pace: 'The lungs move at a real resting pace, 15 breaths a minute. This body has no diaphragm in its data, so it is not shown. In life the ribs move too; here they are kept still.',
});

const step = (id) => breathing.steps.find((s) => s.id === id);

export default retell(breathing, {
  routes: {
    air: [
      via('nose', [OUTSIDE, NOSTRIL, IN_NOSE, BACK_OF_NOSE]),
      via('throat', [BACK_OF_NOSE, BEHIND_TONGUE, ABOVE_VOICE_BOX]),
      via('voice box', [ABOVE_VOICE_BOX, BETWEEN_CORDS]),
      tube('Trachea', HOLLOW),
    ],
    // The far end of each opens into its branches.
    left: [FORK, tube('Left main bronchus', { ...HOLLOW, walls: BRONCHI })],
    right: [FORK, tube('Right main bronchus', { ...HOLLOW, walls: BRONCHI })],
    out: [
      FORK,
      tube('Trachea', HOLLOW),
      via('voice box', [BETWEEN_CORDS, ABOVE_VOICE_BOX]),
      via('throat', [ABOVE_VOICE_BOX, BEHIND_TONGUE, BACK_OF_NOSE]),
      via('nose', [BACK_OF_NOSE, IN_NOSE, NOSTRIL, OUTSIDE]),
    ],
    'vein left': [near({ of: LEFT_LUNG, at: [0.4, 0.45, 0.4] }), tube('Left upper pulmonary vein', HOLLOW), LEFT_ATRIUM],
    'vein right': [near({ of: RIGHT_LUNG, at: [0.6, 0.45, 0.4] }), tube('Right upper pulmonary vein', HOLLOW), LEFT_ATRIUM],
  },

  clouds: {
    lungs: [
      { in: LEFT_LUNG, count: 44, from: { route: 'left' } },
      { in: RIGHT_LUNG, count: 52, from: { route: 'right' } },
    ],
  },

  steps: {
    pull: {
      lit: [LUNGS, RIBS],
      tracks: [],
      ...moving(IN_THEN_OUT),
    },
    nose: {
      detail: swap(step('nose').detail, 'The model has the nose’s bones and cartilage; the hollow space inside is not a part in the data.', 'In this model the skull is one piece, so the bones of the nose light up with it. It has no nose cartilage, and the hollow space inside is not a part in the data.'),
      lit: [SKULL],
      tracks: [{ route: 'air', from: ['nose'], to: ['nose'], marker: 'air' }],
    },
    voice: {
      detail: `${step('voice').detail} The vocal folds and the muscles of the throat are not in this model.`,
      lit: [VOICE_BOX],
      tracks: [{ route: 'air', from: ['throat'], to: ['voice box'], marker: 'air' }],
    },
    windpipe: {
      lit: [WINDPIPE, 'Cricoid cartilage'],
      tracks: [{ route: 'air', from: ['Trachea'], to: ['Trachea'], marker: 'air' }],
    },
    tree: {
      // “The model has the branches down to those that serve each segment of a lung; the finer ones are not in the data.”
      modelHolds: true,
      lit: [WINDPIPE, BRONCHI],
      frame: [LUNGS],
      tracks: [
        { route: 'left', from: ['Left main bronchus'], to: ['Left main bronchus'], marker: 'air' },
        { route: 'right', from: ['Right main bronchus'], to: ['Right main bronchus'], marker: 'air' },
      ],
    },
    sacs: {
      // “The sacs are too small to appear in the model.”
      modelHolds: true,
      lit: [LUNGS],
      tracks: [{ cloud: 'lungs', marker: 'oxygen', mode: 'spread' }],
      ...moving(IN_THEN_OUT),
    },
    swap: {
      lit: [LUNGS, LUNG_VEINS],
      tracks: [
        { cloud: 'lungs', marker: 'oxygen', becomes: 'co2', mode: 'swap' },
        { route: 'vein left', from: ['Left upper pulmonary vein'], to: ['Left upper pulmonary vein'], marker: 'rich blood', mode: 'stream' },
        { route: 'vein right', from: ['Right upper pulmonary vein'], to: ['Right upper pulmonary vein'], marker: 'rich blood', mode: 'stream' },
      ],
      aside: 'The red drops are blood carrying oxygen away to the heart. Two of the model’s four lung veins are followed.',
      ...moving(IN_THEN_OUT),
    },
    out: {
      lit: [LUNGS, WINDPIPE],
      tracks: [
        { cloud: 'lungs', marker: 'co2', mode: 'gather' },
        { route: 'out', from: ['Trachea'], to: ['Trachea'], marker: 'stale' },
      ],
      ...moving(OUT_THEN_IN),
    },
  },
});
