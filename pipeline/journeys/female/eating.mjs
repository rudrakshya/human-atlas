// What happens to one bite, on the female body. She has some parts the male
// data lacks (the caecum, the sigmoid colon, all six large salivary glands)
// and lacks others (the throat, the muscles at the way out). Her stomach and
// food pipe were traced from her CT scan. The food pipe has gaps, so it is
// used in this journey only, with the gaps drawn dotted.
import { bag, near, room, tube, via } from '../../journeys.mjs';
import eating from '../eating.mjs';
import { retell, swap } from './retell.mjs';

const UPPER_TEETH = 'Teeth of upper jaw', LOWER_TEETH = 'Teeth of lower jaw';
const TEETH = [UPPER_TEETH, LOWER_TEETH];
const TONGUE = ['Dorsal tongue', 'Ventral tongue', 'Posterior part of tongue', /papillae$/];
const SKULL = 'Cranium and upper jaw';
const PIPE = 'Food pipe', STOMACH = 'Stomach';
const FIRST = 'Superior part of duodenum', SECOND = 'Descending part of duodenum';
const DUODENUM = [FIRST, SECOND, 'Horizontal part of duodenum', 'Ascending part of duodenum'];
const SMALL = [DUODENUM, 'Jejunum', 'Ileum', 'Terminal ileum'];
// The two bends of the colon are left out: in this data they are second copies lying on the parts they join, which meet without them.
const COLON = ['Ascending colon', 'Transverse colon', 'Descending colon', 'Sigmoid colon'];
const LARGE = ['Ileocecal valve', 'Cecum', 'Vermiform appendix', COLON];
const LIVER = [/^(left|right) (antero|postero|infero|supero)\w+ segment/, 'Quadrate lobe', 'Caudate lobe'];
const PANCREAS = [/ of pancreas$/, 'Uncinate process'];
const DUCT = 'Ventral pancreatic duct';
const VEINS = ['Superior mesenteric vein', 'Hepatic portal vein'];
const LIVER_BRANCH = 'Right branch of portal vein';

const HOLLOW = { shell: true };
/** The bowel lies in loops that touch, so its line is measured on its outer face alone. */
const LOOPED = { outer: true };

// Places in the mouth and throat, where there is no part for the hollow space itself.
const AT_TEETH = { of: TEETH, at: [0.5, 0.55, 0.96] };
const BEFORE_LIPS = { ...AT_TEETH, nudge: [0, 0, 34] };
const ON_TONGUE = { of: 'Dorsal tongue', at: [0.5, 1, 0.55], nudge: [0, 3, 0] };
const BACK_OF_TONGUE = { of: 'Posterior part of tongue', at: [0.5, 0.8, 0], nudge: [0, 0, -2] };
const BEHIND_FLAP = { of: 'Epiglottic cartilage', at: [0.5, 0.5, 0], nudge: [0, 0, -10] };

// The same movements as on the male body, on her parts.
const LOWER_JAW = ['Mandible', LOWER_TEETH, 'Gingiva of lower jaw'];
const JAW_JOINT = { of: 'Mandible', peak: [1, 1], within: 4, where: [[0, 1], [0, 1], [0, 0.2]] };
const jaw = (angle, timing) => ({ kind: 'hinge', parts: LOWER_JAW, pivot: JAW_JOINT, axis: [1, 0, 0], angle, ...timing });
const push = (parts, from, to, depth, width, behind, mix = null) => ({ kind: 'squeeze', parts, route: 'food', from, to, depth, width: width / 1000, follow: { behind: behind / 1000 }, ...(mix ? { mix } : {}) });
const STIR = { kind: 'squeeze', parts: [STOMACH], route: 'food', from: [STOMACH, 0.2], to: [STOMACH, 1], depth: 0.44, width: 0.026, waves: { every: 3.6, together: 2 } };

const step = (id) => eating.steps.find((s) => s.id === id);
const TRACED = 'This stomach was traced by software from her CT scan, not checked by a medical professional.';

export default retell(eating, {
  // Without the parts traced from her scan this journey cannot be told.
  needs: [PIPE, STOMACH, SKULL],

  routes: {
    food: [
      via('lips', [BEFORE_LIPS, AT_TEETH]),
      via('mouth', [AT_TEETH, ON_TONGUE]),
      via('throat', [ON_TONGUE, BACK_OF_TONGUE, BEHIND_FLAP], { dotted: true }),
      tube(PIPE),
      bag(STOMACH),
      ...DUODENUM.map((name) => tube(name, { ...HOLLOW, walls: STOMACH })),
      tube('Jejunum', LOOPED),
      tube('Ileum', LOOPED),
      tube('Terminal ileum', HOLLOW),
      // Entered from the side, above its blind lower end.
      room('Cecum', [{ of: 'Ileocecal valve', middle: true }, { of: 'Cecum', at: [0.5, 0.72, 0.4] }], { walls: 'Ascending colon' }),
      ...COLON.map((name) => tube(name, HOLLOW)),
      tube('Rectum', HOLLOW),
    ],
    // Hers has the whole way down to the small intestine.
    bile: [
      near({ of: 'Gallbladder', at: [0, 0, 1] }),
      tube('Gallbladder', HOLLOW),
      tube('Cystic duct', HOLLOW),
      tube('Common bile duct', HOLLOW),
      near({ of: 'Hepatopancreatic ampulla', at: [0.5, 0.5, 0.5] }),
    ],
    juice: [
      near({ of: 'Tail of pancreas', at: [1, 0.8, 0.2] }),
      tube(DUCT, HOLLOW),
      near({ of: SECOND, at: [0.5, 0.5, 0.5] }),
    ],
    portal: [
      near({ of: 'Ileum', at: [0.4, 0.5, 0.5] }),
      ...VEINS.map((name) => tube(name, { ...HOLLOW, walls: /^(left|right) branch of portal vein$/ })),
      tube(LIVER_BRANCH, HOLLOW),
      near({ of: 'Right anterosuperior segment', at: [0.5, 0.5, 0.5] }),
    ],
  },

  steps: {
    bite: {
      // “This model has 28 teeth: the four at the very back, the third molars, are not in its data.”
      modelHolds: true,
      lit: [TEETH, 'Mandible', SKULL],
      frame: [TEETH, 'Mandible'],
      tracks: [{ route: 'food', from: ['lips'], to: ['lips'], marker: 'bite' }],
      motion: [jaw(13, { on: 'travel', keys: [[0, 0], [0.3, 1], [0.82, 1], [1, 0.12]] })],
    },
    chew: {
      detail: swap(step('chew').detail, 'This model has two of the pairs, under the tongue (sublingual) and below the jaw (submandibular); it lacks the parotid glands, which lie in front of and just below each ear.', 'This model has all three pairs of large glands: in front of the ears (parotid), below the jaw (submandibular) and under the tongue (sublingual).'),
      lit: [TEETH, TONGUE, /(parotid|sublingual|submandibular) gland$/, 'Mandible'],
      tracks: [{ route: 'food', from: ['mouth'], to: ['mouth'], marker: 'bite', becomes: 'bolus' }],
      motion: [jaw(8, { on: 'time', start: 0.5, every: 0.85, count: 10, keys: [[0, 0], [0.4, 1], [0.85, 0]] })],
    },
    swallow: {
      lit: [TONGUE, 'Epiglottic cartilage', 'Mucosa of soft palate'],
      tracks: [{ route: 'food', from: ['throat'], to: ['throat'], marker: 'bolus' }],
      motion: [{ kind: 'hinge', parts: ['Epiglottic cartilage'], pivot: { of: 'Epiglottic cartilage', at: [0.5, 0.08, 0.7] }, axis: [1, 0, 0], angle: -62, on: 'travel', keys: [[0.4, 0], [0.68, 1], [1, 1]] }],
      aside: 'This body has no throat muscles in its data, so the way through the throat is dotted.',
    },
    pipe: {
      lit: [PIPE],
      tracks: [{ route: 'food', from: [PIPE], to: [PIPE], marker: 'bolus' }],
      motion: [push([PIPE], [PIPE], [PIPE], 0.5, 30, 20)],
      pace: step('pipe').pace,
      aside: 'This food pipe was traced by software from her CT scan, not checked by a medical professional. Short stretches are missing at the top, in the middle and at the bottom. They are drawn dotted. In life it is one whole tube.',
    },
    stomach: {
      lit: [STOMACH],
      tracks: [{ route: 'food', from: [STOMACH, 0], to: [STOMACH, 0.55], marker: 'bolus', becomes: 'chyme' }],
      motion: [STIR],
      pace: step('stomach').pace,
      aside: TRACED,
    },
    gate: {
      lit: [STOMACH, DUODENUM],
      tracks: [{ route: 'food', from: [STOMACH, 0.55], to: [FIRST, 0.9], marker: 'chyme', mode: 'squirts' }],
      motion: [STIR],
      pace: step('gate').pace,
      aside: TRACED,
    },
    helpers: {
      lit: [LIVER, 'Gallbladder', 'Cystic duct', 'Common hepatic duct', 'Common bile duct', /^(left|right) hepatic duct$/, PANCREAS, DUCT, DUODENUM],
      frame: ['Gallbladder', PANCREAS, DUODENUM, 'Common hepatic duct'],
      tracks: [
        { route: 'bile', from: ['Gallbladder'], to: ['Common bile duct'], marker: 'bile', mode: 'stream' },
        { route: 'juice', from: [DUCT], to: [DUCT], marker: 'juice', mode: 'stream' },
        { route: 'food', from: [FIRST, 0.9], to: [SECOND, 0.9], marker: 'chyme' },
      ],
    },
    small: {
      lit: [SMALL],
      tracks: [{ route: 'food', from: [SECOND, 0.9], to: ['Terminal ileum'], marker: 'chyme' }],
      motion: [push([SMALL], [FIRST], ['Terminal ileum'], 0.42, 26, 20, { spacing: 0.03, reach: 0.11, every: 2.4 })],
      pace: step('small').pace,
    },
    blood: {
      // “Lymph vessels are not in this model, so that path is not shown.”
      modelHolds: true,
      lit: ['Jejunum', 'Ileum', 'Terminal ileum', VEINS, /^(left|right) branch of portal vein$/, LIVER],
      tracks: [
        { route: 'portal', from: [VEINS[0]], to: [LIVER_BRANCH], marker: 'nutrients', mode: 'stream', gather: { route: 'food', from: ['Jejunum'], to: ['Ileum'] } },
        { route: 'food', from: ['Terminal ileum', 1], to: ['Terminal ileum', 1], marker: 'chyme', mode: 'rest' },
      ],
    },
    large: {
      detail: swap(step('large').detail, ' This model has no separate part for the caecum or the sigmoid colon.', ''),
      lit: [LARGE],
      tracks: [{ route: 'food', from: ['Cecum'], to: ['Sigmoid colon'], marker: 'chyme', becomes: 'waste' }],
      motion: [push(['Cecum', COLON], ['Cecum'], ['Sigmoid colon'], 0.3, 50, 38)],
      pace: step('large').pace,
    },
    leaving: {
      lit: ['Rectum'],
      frame: ['Rectum', 'Sigmoid colon'],
      tracks: [{ route: 'food', from: ['Rectum'], to: ['Rectum'], marker: 'waste' }],
      aside: 'The rings of muscle are not in this model.',
    },
    whole: {
      lit: [TEETH, TONGUE, PIPE, STOMACH, SMALL, LARGE, 'Rectum'],
      frame: [TONGUE, 'Rectum', STOMACH, 'Ascending colon', 'Descending colon'],
      tracks: [{ route: 'food', from: ['lips'], to: ['Rectum'], marker: 'none', mode: 'glow' }],
      aside: 'Here the stomach and the large intestine overlap, because they come from different models. In life they lie side by side.',
    },
  },
});
