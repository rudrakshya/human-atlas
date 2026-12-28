import './style.css';
import { Atlas, type CutAxis, type Insets, type JourneyInfo, type Manifest, type OrganInfo, type PartInfo, type Specimen, type SystemInfo } from './atlas';
import { JourneyPlayer, type JourneyData } from './journey';
import type { MoleculePart, MoleculeStyle } from './molecule';
import { Plate, loadPlate, type LoadedPlate } from './plate';
import { Sheet, pull } from './sheet';
import { TONES, SYSTEM_TONE, css } from './tones';
import { ORGAN_TEXT, noteFor } from './content/organ-text';
import { DEEP_TEXT, deepNote } from './content/deep-text';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stage = $('stage');
const canvas = $<HTMLCanvasElement>('world');
const statusEl = $('status');
const tip = $('tip');
const card = $('card');
const leader = document.getElementById('leader') as unknown as SVGSVGElement;
const leaderLine = document.getElementById('leader-line') as unknown as SVGLineElement;
const leaderDot = document.getElementById('leader-dot') as unknown as SVGCircleElement;
const q = $<HTMLInputElement>('q');
const results = $<HTMLUListElement>('results');
const legend = $('legend');

const ROOT = `${import.meta.env.BASE_URL}atlas/`;
const BODIES = ['male', 'female'];
// Systems drawn on arrival. Muscles and connective tissue cover everything
// else, so they wait until asked for.
const OPEN_AT_START = ['skeletal', 'cardiovascular', 'nervous', 'respiratory', 'digestive', 'urinary', 'reproductive', 'endocrine', 'lymphatic', 'sensory', 'integumentary'];
/** Every journey can be followed on this body. One that another body has no version of plays here. */
const JOURNEY_BODY = 'male';

/** A phone held sideways: panels stand beside the model. The same rule is in style.css. */
const sideways = matchMedia('(max-height: 500px) and (min-width: 501px) and (max-width: 1000px)');
const slim = matchMedia('(max-width: 820px)');
/** A phone or small tablet held upright: panels slide up from the bottom. */
const upright = () => slim.matches && !sideways.matches;
const small = () => slim.matches || sideways.matches;

/** Fingers and mice do different things, so the hints name what this device can do. */
const touch = matchMedia('(hover: none) and (pointer: coarse)');
const hintFor = (view: 'body' | 'journey' | 'organ' | DeepKind): string => {
  const t = touch.matches;
  const tap = t ? 'Tap' : 'Click';
  switch (view) {
    case 'body': return t ? 'Drag to turn. Pinch to zoom. Move with two fingers. Tap a part to name it.' : 'Drag to turn. Slide two fingers or right-drag to move. Pinch or use the wheel to zoom. Click a part to name it.';
    case 'journey': return `Press Next to go on. Drag to turn the body. ${tap} a lit part to name it.`;
    case 'tissue': return t ? 'Drag to move. Pinch to zoom. Tap a cell to name its type.' : 'Drag or slide two fingers to move the drawing. Pinch or use the wheel to zoom. Click a cell to name its type.';
    case 'molecule': return `Drag to turn it. ${tap} a chain to name it. “Backbone” shows how each chain is folded.`;
    default: return `Drag to turn it. ${tap} a part to name it. Use “Cut away” to look inside.`;
  }
};

const toneColor = (tone: string) => css((TONES[tone] ?? TONES.default).color);
const systemColor = (id: string) => toneColor(SYSTEM_TONE[id]);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** A title as it reads in the middle of a sentence: "Liver lobule" loses its capital, "DNA double helix" keeps it. */
const midSentence = (s: string) => (/^[A-Z]([a-z]| [a-z])/.test(s) ? lowerFirst(s) : s);

// ---------- the levels below the organ ----------

type DeepKind = 'tissue' | 'cell' | 'molecule';
const DEEP_KINDS: DeepKind[] = ['tissue', 'cell', 'molecule'];
const KIND_LABEL: Record<DeepKind, string> = { tissue: 'Tissue plate', cell: 'Cell', molecule: 'Molecule' };
const KIND_HEADING: Record<DeepKind, string> = { tissue: 'Tissues', cell: 'Cells', molecule: 'Molecules' };
/** The ladder, top to bottom. */
const LEVELS = ['body', 'organ', 'tissue', 'cell', 'molecule'] as const;
type Level = (typeof LEVELS)[number];
const LEVEL_LABEL: Record<Level, string> = { body: 'Body', organ: 'Organ', tissue: 'Tissue', cell: 'Cell', molecule: 'Molecule' };

interface DeepPart {
  id: string;
  name: string;
  tone: string;
  ref?: string;
  shell?: boolean;
  /** Tissue plates: how many cells of this type are outlined. */
  shapes?: number;
  /** Something one level down that this part leads to. */
  link?: [DeepKind, string];
  atoms?: [number, number];
  traces?: [number, number][];
  kind?: MoleculePart['kind'];
}

interface DeepItem {
  kind: DeepKind;
  id: string;
  title: string;
  file: string;
  /** Where the specimen comes from, in a few words: species, or how it was made. */
  from: string;
  /** The same in a word or two, for lists. */
  tag?: string;
  source: string;
  parts: DeepPart[];
  groups: { title: string; parts: string[] }[];
  /** Organ views this belongs to. */
  organs?: string[];
  links: { kind: DeepKind; id: string; title: string }[];
  unit?: number;
  view?: number[];
  /** A cut to open with: which way, and how far in percent. */
  cut?: [CutAxis, number];
  // tissue plates
  picture?: string;
  size?: [number, number];
  // molecules
  pdb?: string;
  atoms?: number;
  tracePoints?: number;
  radius?: number;
}

/** The colour a cell type is marked in on a plate: hues spread evenly round the wheel. */
const plateColor = (i: number) => `oklch(0.66 0.19 ${Math.round((i * 137.5 + 20) % 360)})`;

interface Route {
  body: string;
  organ: string | null;
  deep: { kind: DeepKind; id: string } | null;
  part: string | null;
  /** A journey and the step of it to show, counted from 0. */
  journey?: { id: string; step: number } | null;
}

/** `#FMA7205`, `#organ/heart/FMA7088`, `#female/organ/heart`, `#molecule/hemoglobin/c1`, `#female/cell/whole-cell`, `#journey/eating/5`. */
function readRoute(): Route {
  const bits = decodeURIComponent(location.hash.slice(1)).split('/').filter(Boolean);
  let body = 'male';
  if (BODIES.includes(bits[0])) body = bits.shift()!;
  if (bits[0] === 'journey' && bits[1]) {
    const step = Math.max(1, Math.floor(Number(bits[2])) || 1);
    return { body, organ: null, deep: null, part: null, journey: { id: bits[1], step: step - 1 } };
  }
  if (bits[0] === 'organ') return { body, organ: bits[1] ?? null, deep: null, part: bits[2] ?? null };
  if (DEEP_KINDS.includes(bits[0] as DeepKind)) {
    return { body, organ: null, deep: bits[1] ? { kind: bits[0] as DeepKind, id: bits[1] } : null, part: bits[2] ?? null };
  }
  return { body, organ: null, deep: null, part: bits[0] ?? null };
}

/** Everything that depends on which body is open. */
interface Body {
  id: string;
  manifest: Manifest;
  systems: Map<string, SystemInfo>;
  parts: Map<string, PartInfo>;
  organs: Map<string, OrganInfo>;
  /** The organ view each part appears in, if any. */
  organOf: Map<string, OrganInfo>;
  rows: Map<string, { toggle: HTMLButtonElement; only: HTMLButtonElement }>;
  index: Entry[];
  /** How much of what is shown on arrival has downloaded, from 0 to 1. */
  arrived: number;
}

/** What can be found inside a tissue, cell or molecule. Copies of one chain ("1 of 4") are listed once. */
function insideEntries(item: DeepItem): Entry[] {
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const part of item.parts) {
    const name = part.name.replace(/, \d+ of \d+$/, '');
    if (seen.has(name) || name.toLowerCase() === item.title.toLowerCase()) continue;
    seen.add(name);
    out.push({ key: name.toLowerCase(), deep: item, inside: part, name });
  }
  return out;
}

/** One thing the search box can find. */
interface Entry { key: string; part?: PartInfo; organ?: OrganInfo; deep?: DeepItem; /** A cell type, organelle or chain inside `deep`. */ inside?: DeepPart; name?: string; journey?: Trip }

function say(text: string, error = false) {
  statusEl.textContent = text;
  statusEl.toggleAttribute('data-error', error);
  statusEl.removeAttribute('data-hint');
}

/** Says how to use what is open. On a small screen it goes once the user has got the idea. */
function hint(view: Parameters<typeof hintFor>[0]) {
  say(hintFor(view));
  statusEl.setAttribute('data-hint', '');
}
for (const name of ['pointerdown', 'wheel']) {
  for (const el of [canvas, $('plate')]) el.addEventListener(name, () => { if (statusEl.hasAttribute('data-hint')) statusEl.setAttribute('data-hint', 'done'); }, { passive: true });
}

/** Fetches a JSON file. A missing file comes back as the app's own HTML page on some hosts, so the type is checked. */
async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) throw new Error(String(res.status));
  return res.json() as Promise<T>;
}

const manifests = new Map<string, Promise<Manifest>>();
function manifestOf(body: string): Promise<Manifest> {
  let p = manifests.get(body);
  if (!p) {
    p = getJson<Manifest>(`${ROOT}${body}/manifest.json`);
    p.catch(() => manifests.delete(body));
    manifests.set(body, p);
  }
  return p;
}

/** A journey, and the body it plays on. */
type Trip = JourneyInfo & { body: string };

/** The journeys there are to follow from a body: its own version of each, or where it has none, the one on `JOURNEY_BODY`. */
async function journeysFrom(body: string): Promise<Trip[]> {
  const of = (id: string) => manifestOf(id).then((m) => (m.journeys ?? []).map((j) => ({ ...j, body: id })), () => []);
  const [own, all] = await Promise.all([of(body), of(JOURNEY_BODY)]);
  return all.length ? all.map((j) => own.find((o) => o.id === j.id) ?? j) : own;
}

/** The catalogue of tissues, cells and molecules. Empty if that level has not been built. */
const catalogue: Promise<DeepItem[]> = getJson<{ items: DeepItem[] }>(`${ROOT}deep/index.json`).then((c) => c.items, () => []);

function start() {
  let atlas: Atlas;
  try {
    atlas = new Atlas(canvas, { hover: (part, x, y) => showTip(part, x, y), select: showCard, frame: onFrame });
  } catch {
    say('This browser could not start WebGL, which the model needs.', true);
    return;
  }
  const plate = new Plate($('plate'), {
    hover: (type, x, y) => showTip(type ? deep?.parts.find((p) => p.id === type) ?? null : null, x, y),
    select: (type) => showCard(type ? deep?.parts.find((p) => p.id === type) ?? null : null),
    frame: drawLeader,
  });

  let cur: Body | null = null;
  let organ: OrganInfo | null = null;
  let deep: DeepItem | null = null;
  let items: DeepItem[] = [];
  let journeys: Trip[] = [];
  let journey: Trip | null = null;
  /** The journey step to go back to from a closer view that was opened from it. */
  let resume: { journey: Trip; step: number } | null = null;
  /** Goes up whenever what is being opened changes, so a slow load cannot land late. */
  let turn = 0;
  /** The turn on which the whole body was last put on show. */
  let atRest = -1;

  const flat = () => deep?.kind === 'tissue';
  const selectedId = () => (flat() ? plate.selection : atlas.selection?.id) ?? null;
  const findDeep = (kind: string, id: string) => items.find((i) => i.kind === kind && i.id === id) ?? null;
  const viewKey = (item: DeepItem) => `${item.kind}/${item.id}`;

  // ---------- bodies ----------

  async function openBody(id: string, route: Route | null = null) {
    const mine = ++turn;
    say(`Loading the ${id} body…`);
    let manifest: Manifest;
    try {
      [manifest, items, journeys] = await Promise.all([manifestOf(id), catalogue, journeysFrom(id)]);
    } catch {
      if (mine !== turn) return;
      say(id === 'male'
        ? 'The atlas data did not load. Run “npm run assets” to build it, then reload.'
        : 'The female body has not been built yet. See the README for the data it needs.', true);
      syncSwitch();
      return;
    }
    if (mine !== turn) return;

    plate.close();
    stage.dataset.view = 'model';
    player.close();
    atlas.setBody(manifest, `${ROOT}${id}/`);
    organ = null;
    deep = null;
    journey = null;
    // A closer view opened from a journey leads back to that journey on this body.
    const back = resume && route?.deep && journeys.find((j) => j.id === resume!.journey.id);
    resume = back ? { journey: back, step: resume!.step } : null;
    const body: Body = {
      id,
      manifest,
      systems: new Map(manifest.systems.map((s) => [s.id, s])),
      parts: new Map(manifest.parts.map((p) => [p.id, p])),
      organs: new Map(manifest.organs.map((o) => [o.id, o])),
      organOf: new Map(),
      rows: new Map(),
      index: [],
      arrived: 0,
    };
    for (const o of manifest.organs) for (const p of o.parts) if (!body.organOf.has(p)) body.organOf.set(p, o);
    body.index = [
      ...journeys.map((j) => ({ key: `${j.title} journey`.toLowerCase(), journey: j })),
      ...manifest.organs.map((o) => ({ key: o.title.toLowerCase(), organ: o })),
      // The id is searched too, so "hemoglobin" finds "Haemoglobin".
      ...items.map((d) => ({ key: `${d.title} ${d.id.replace(/-/g, ' ')}`.toLowerCase(), deep: d })),
      ...manifest.parts.map((p) => ({ key: p.name.toLowerCase(), part: p })),
      ...items.flatMap(insideEntries),
    ];
    cur = body;
    buildLegend(body);
    showPanel();
    syncSwitch();
    const first = OPEN_AT_START.filter((s) => body.systems.has(s));
    for (const s of first) atlas.setVisible(s, true);
    syncLegend();

    // What a link points at has a file of its own and does not need the body, so
    // it comes first, with nothing else downloading. The body follows behind it.
    // The address keeps the link meanwhile, so reloading the page tries it again.
    if (route && opensView(route)) {
      await follow(route);
      if (cur === body) void loadBody(body, first);
      return;
    }
    writeRoute();
    atRest = mine;
    await loadBody(body, first);
    if (route && mine === turn) await follow(route);
  }

  /** Whether a link opens a view that is drawn from its own file. */
  function opensView(route: Route): boolean {
    if (route.journey) return journeys.some((j) => j.id === route.journey!.id);
    if (route.deep) return findDeep(route.deep.kind, route.deep.id) !== null;
    if (route.organ) return cur!.organs.has(route.organ);
    return route.part !== null && homeOf(route.part) !== null;
  }

  /** Downloads the systems shown on arrival. How far it has got is said only while the whole body is on show. */
  async function loadBody(body: Body, first: string[]) {
    const total = first.reduce((a, s) => a + body.systems.get(s)!.bytes, 0);
    let done = 0;
    const settled = await Promise.allSettled(first.map((s) =>
      ensureLoaded(s).then(() => {
        done += body.systems.get(s)!.bytes;
        body.arrived = done / total;
        if (cur === body && atRest === turn && done < total) sayBody();
      }),
    ));
    body.arrived = 1;
    if (cur === body && atRest === turn && settled.every((r) => r.status === 'fulfilled')) hint('body');
  }

  /** What is said under the whole body: how far it has loaded, then how to use it. */
  function sayBody() {
    if (!cur || cur.arrived === 1) hint('body');
    else say(`Loading the ${cur.id} body…${cur.arrived ? ` ${Math.round(cur.arrived * 100)}%` : ''}`);
  }

  /** Opens whatever a link points at, within the body that is already open. */
  async function follow(route: Route) {
    if (!cur) return;
    const wantedJourney = route.journey ? journeys.find((j) => j.id === route.journey!.id) ?? null : null;
    if (wantedJourney) {
      await openJourney(wantedJourney, route.journey!.step);
      return;
    }
    const item = route.deep ? findDeep(route.deep.kind, route.deep.id) : null;
    if (item) {
      await openDeep(item, route.part);
      return;
    }
    const wanted = route.organ ? cur.organs.get(route.organ) ?? null : null;
    if (wanted) {
      await openOrgan(wanted, route.part);
    } else {
      if (organ || deep || journey) closeView();
      if (route.part && cur.parts.has(route.part)) await goTo(route.part, true);
      else if (!route.part) atlas.select(null);
    }
  }

  function writeRoute() {
    if (!cur) return;
    const bits: string[] = [];
    if (cur.id !== 'male') bits.push(cur.id);
    if (organ) bits.push('organ', organ.id);
    if (deep) bits.push(deep.kind, deep.id);
    if (journey) bits.push('journey', journey.id, String(player.index + 1));
    const part = journey ? null : selectedId();
    if (part) bits.push(part);
    const hash = bits.length ? `#${bits.join('/')}` : '';
    if (hash !== location.hash) history.replaceState(null, '', location.pathname + location.search + hash);
  }

  const switchButtons = [...document.querySelectorAll<HTMLButtonElement>('#body-switch button')];
  function syncSwitch() {
    for (const b of switchButtons) b.setAttribute('aria-pressed', String(b.dataset.body === cur?.id));
  }
  for (const b of switchButtons) {
    b.addEventListener('click', () => {
      if (b.dataset.body === cur?.id) return;
      // Tissues, cells and molecules are shared by both bodies, so one of those stays open. A journey goes on at the same step.
      const body = b.dataset.body!;
      const stays = { body, organ: null, deep: null, part: null };
      void openBody(body, deep ? { ...stays, deep: { kind: deep.kind, id: deep.id } } : journey ? { ...stays, journey: { id: journey.id, step: player.index } } : null);
    });
  }

  // ---------- systems list ----------

  /** A row that opens something: its name on the left, a short note on the right. */
  function openRow(title: string, note: string, open: () => void) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'organ-open';
    button.innerHTML = '<span></span><span class="count"></span>';
    button.children[0].textContent = title;
    button.children[1].textContent = note;
    button.addEventListener('click', open);
    li.append(button);
    return li;
  }

  const deepNoteFor = (d: DeepItem) => (d.kind === 'tissue' ? `${d.parts.length} cell types` : d.tag ?? d.from);

  function buildLegend(body: Body) {
    const trips = $('journeys');
    trips.replaceChildren(...journeys.map((j) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'journey-open';
      button.innerHTML = '<b></b><span class="count"></span><small></small>';
      button.children[0].textContent = j.title;
      button.children[1].textContent = `${j.steps} steps`;
      button.children[2].textContent = j.blurb;
      button.addEventListener('click', () => void openJourney(j));
      li.append(button);
      return li;
    }));
    $('journeys-block').hidden = journeys.length === 0;

    const list = $('systems');
    list.replaceChildren();
    for (const s of body.manifest.systems) {
      const li = document.createElement('li');
      li.className = 'sys';
      li.style.setProperty('--c', systemColor(s.id));

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'sys-toggle';
      toggle.title = s.blurb;
      toggle.setAttribute('aria-label', `${s.title}, ${s.parts} parts`);
      toggle.innerHTML = `<span class="dot"></span><span>${s.title}<span class="count">${s.parts}</span></span>`;
      toggle.setAttribute('aria-pressed', 'false');
      toggle.addEventListener('click', () => setSystem(s.id, !atlas.isVisible(s.id)));

      const only = document.createElement('button');
      only.type = 'button';
      only.className = 'sys-only';
      only.textContent = 'Only';
      only.setAttribute('aria-label', `Show only ${s.title.toLowerCase()}`);
      only.setAttribute('aria-pressed', 'false');
      only.addEventListener('click', () => setSolo(atlas.solo === s.id ? null : s.id));

      li.append(toggle, only);
      list.append(li);
      body.rows.set(s.id, { toggle, only });
    }

    const organs = $('organs');
    organs.replaceChildren();
    for (const o of body.manifest.organs) organs.append(openRow(o.title, `${o.parts.length} parts`, () => void openOrgan(o)));

    // Below the organs: one folding list per deeper level.
    const deeper = $('deeper');
    deeper.replaceChildren();
    for (const kind of DEEP_KINDS) {
      const of = items.filter((d) => d.kind === kind);
      if (!of.length) continue;
      const fold = document.createElement('details');
      const summary = document.createElement('summary');
      summary.innerHTML = '<span></span><span class="count"></span>';
      summary.children[0].textContent = KIND_HEADING[kind];
      summary.children[1].textContent = String(of.length);
      const ul = document.createElement('ul');
      for (const d of of) ul.append(openRow(d.title, deepNoteFor(d), () => void openDeep(d)));
      fold.append(summary, ul);
      deeper.append(fold);
    }
    $('organs-block').hidden = body.manifest.organs.length === 0 && items.length === 0;

    const note = $('body-note');
    note.hidden = !body.manifest.note;
    note.textContent = body.manifest.note ?? '';
  }

  function syncLegend() {
    if (!cur) return;
    for (const [id, row] of cur.rows) {
      row.toggle.setAttribute('aria-pressed', String(atlas.solo ? atlas.solo === id : atlas.isVisible(id)));
      row.only.setAttribute('aria-pressed', String(atlas.solo === id));
    }
    const n = flat() ? 0 : atlas.hiddenCount;
    $('hidden-note').hidden = n === 0;
    $('hidden-count').textContent = n === 1 ? '1 part hidden.' : `${n} parts hidden.`;
  }

  async function ensureLoaded(id: string) {
    if (!cur || atlas.isLoaded(id)) return atlas.loadSystem(id);
    const row = cur.rows.get(id)!;
    const title = cur.systems.get(id)!.title.toLowerCase();
    row.toggle.setAttribute('data-loading', '');
    try {
      await atlas.loadSystem(id);
    } catch {
      say(`The ${title} system did not load. Check your connection and try again.`, true);
      throw new Error('load failed');
    } finally {
      row.toggle.removeAttribute('data-loading');
    }
  }

  async function setSystem(id: string, on: boolean) {
    if (atlas.solo) atlas.setSolo(null);
    atlas.setVisible(id, on);
    syncLegend();
    if (on) await ensureLoaded(id).catch(() => { atlas.setVisible(id, false); syncLegend(); });
  }

  async function setSolo(id: string | null) {
    atlas.setSolo(id);
    syncLegend();
    if (id) await ensureLoaded(id).catch(() => { atlas.setSolo(null); syncLegend(); });
  }

  $('show-all').addEventListener('click', () => {
    if (!cur) return;
    atlas.setSolo(null);
    for (const s of cur.manifest.systems) {
      atlas.setVisible(s.id, true);
      void ensureLoaded(s.id).catch(() => {});
    }
    syncLegend();
  });

  $('restore').addEventListener('click', () => { atlas.restoreHidden(); syncLegend(); });

  // ---------- small screens ----------

  const toggle = $('systems-toggle');
  /** The bottom bar's height. A journey does without it. */
  const barHeight = () => (journey ? 0 : $('foot').offsetHeight);
  const sheet = new Sheet(legend, $<HTMLButtonElement>('legend-grip'), {
    stops: () => {
      const h = innerHeight, bar = barHeight();
      const full = h - bar - 58;
      // A journey can also be lowered until only its title and buttons show.
      return journey ? [$('journey-nav').offsetHeight + 74, Math.round(h * 0.46), full] : [Math.round((h - bar) * 0.48), full];
    },
    closes: () => journey === null,
    changed: (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      legend.toggleAttribute('data-low', journey !== null && upright() && sheet.level === 0);
      arrange();
    },
  });
  toggle.addEventListener('click', () => (sheet.open ? sheet.hide() : sheet.show(0)));

  /** The card opens short, with the rest of what it says a swipe or a press away. */
  function openCard(whole: boolean) {
    card.toggleAttribute('data-whole', whole);
    $('card-grip').setAttribute('aria-expanded', String(whole));
    $('card-grip').setAttribute('aria-label', whole ? 'Show less about this part' : 'Show more about this part');
    drawLeader();
  }
  $('card-grip').addEventListener('click', () => openCard(!card.hasAttribute('data-whole')));
  pull(card, {
    start: () => upright() && !journey,
    move: (dy) => { card.dataset.pulled = ''; card.style.transform = `translateY(${Math.max(dy, dy / 6)}px)`; drawLeader(); },
    end: (dy, speed) => {
      delete card.dataset.pulled;
      card.style.transform = '';
      const rest = dy + speed * 140;
      if (rest < -36) openCard(true);
      else if (rest > 60) { if (card.hasAttribute('data-whole') && rest < 260) openCard(false); else deselect(); }
      drawLeader();
    },
  });

  /** Set while a part has been flown to, so that it is centred in what the card leaves free. */
  let aimed = false;
  const cardShows = () => !card.hidden && !(upright() && !journey && sheet.open);

  /** The line above the bottom bar where the hint is written. */
  const HINT_ROOM = 26;

  /** How much of each edge of the model is covered. */
  function covered(withCard: boolean): Insets {
    const out: Insets = { left: 0, top: 0, right: 0, bottom: 0 };
    if (!small()) {
      if (journey) out.left = Math.max(0, Math.round(legend.getBoundingClientRect().right));
      return out;
    }
    out.top = Math.round($('top').getBoundingClientRect().bottom) + 4;
    if (upright()) {
      const bar = barHeight();
      const stops = sheet.open ? sheet.heights : [];
      // Pulled up to full height the sheet hides the model anyway, so the view stays as it was.
      out.bottom = bar + (sheet.open ? Math.min(stops[sheet.level], stops[stops.length - 2]) : HINT_ROOM);
      if (withCard && cardShows()) {
        if (journey) out.top = card.offsetTop + card.offsetHeight;
        else out.bottom = bar + 10 + card.offsetHeight;
      }
    } else {
      // The buttons take only a corner, so the model may reach part of the way down beside them.
      if (!journey) out.bottom = 26;
      if (sheet.open || journey) out.left = legend.offsetWidth;
      if (withCard && cardShows()) out.right = innerWidth - card.offsetLeft;
    }
    return out;
  }
  
  /** Fits the view to the space the panels leave, unless the user has moved it themself. */
  function arrange() {
    const changed = syncInsets();
    if (!changed || !small() || !cur || flat() || atlas.moved) return;
    if (journey) player.refit();
    else atlas.reset();
  }
  const relayout = () => { sheet.refit(); openCard(card.hasAttribute('data-whole')); arrange(); if (journey && !small()) player.refit(); };
  for (const query of [sideways, slim]) query.addEventListener('change', relayout);

  // ---------- closer views: organ, tissue, cell, molecule ----------

  const cutAmount = $<HTMLInputElement>('cut-amount');
  const cutButtons = [...document.querySelectorAll<HTMLButtonElement>('#cut-axis button')];
  const styleButtons = [...document.querySelectorAll<HTMLButtonElement>('#mol-style button')];

  let inJourney = false;

  function showPanel() {
    const close = organ !== null || deep !== null;
    $('body-panel').hidden = close || journey !== null;
    $('organ-panel').hidden = !close;
    $('journey-panel').hidden = journey === null;
    legend.toggleAttribute('data-journey', journey !== null);
    stage.toggleAttribute('data-journey', journey !== null);
    toggle.querySelector('span')!.textContent = deep?.kind === 'tissue' ? 'Cells' : close ? 'Parts' : 'Explore';
    $('reset').textContent = journey ? 'This step' : close ? 'Fit in view' : 'Whole body';
    // From a closer view that a journey led to, the way back is to the journey.
    $('organ-back').lastChild!.textContent = resume && close ? ' Back to the journey' : ' Whole body';
    $('legend-scroll').scrollTop = 0;
    // A journey is read while the body is watched, so its panel stays up.
    if (inJourney !== (journey !== null)) {
      inJourney = journey !== null;
      if (inJourney) sheet.show(1);
      else sheet.hide();
    } else syncInsets();
  }

  /** Tells the camera and the drawing which part of the screen is free. Returns whether that changed. */
  function syncInsets(): boolean {
    const next = covered(aimed);
    const changed = atlas.setInsets(next);
    plate.setInsets(small() ? next : null);
    return changed;
  }
  addEventListener('resize', () => { if (small()) { sheet.refit(); arrange(); } else syncInsets(); });

  // ---------- journeys ----------

  const journeyFiles = new Map<string, Promise<JourneyData>>();
  function journeyData(j: Trip): Promise<JourneyData> {
    const key = `${j.body}/${j.data}`;
    let p = journeyFiles.get(key);
    if (!p) {
      p = getJson<JourneyData>(ROOT + key);
      p.catch(() => journeyFiles.delete(key));
      journeyFiles.set(key, p);
    }
    return p;
  }

  const player = new JourneyPlayer(atlas, $('journey-panel'), {
    step: () => {
      atlas.select(null);
      // Said once, on arriving from the other body.
      $('journey-note').hidden = true;
      writeRoute();
      // The panel may have grown or shrunk with the new text.
      syncInsets();
    },
    leave: () => closeView(),
    look: (kind, id) => {
      const item = findDeep(kind, id);
      if (!item || !journey) return;
      resume = { journey, step: player.index };
      void openDeep(item);
    },
    lookTitle: (kind, id) => findDeep(kind, id)?.title ?? null,
  });

  /** Starts a journey, or moves to one of its steps. From another body, the atlas changes body first. */
  async function openJourney(j: Trip, step = 0) {
    if (!cur) return;
    if (cur.id !== j.body) {
      const from = cur.id;
      await openBody(j.body, { body: j.body, organ: null, deep: null, part: null, journey: { id: j.id, step } });
      if (journey?.id === j.id) {
        const note = $('journey-note');
        // Why the other body cannot play it is said where that has been checked.
        note.textContent = `This journey plays on the ${j.body} body, so the atlas has switched to it from the ${from} one.${j.lacks ? ` ${j.lacks}` : ''}`;
        note.hidden = false;
      }
      return;
    }
    const mine = ++turn;
    if (journey !== j) {
      say(`Opening “${j.title}”…`);
      let data: JourneyData;
      try {
        data = await journeyData(j);
        await atlas.openSpecimen({ key: `journey/${j.id}`, file: `${ROOT}${cur.id}/${data.file}`, outline: data.outline, extras: data.extras });
      } catch {
        if (mine === turn) say(`“${j.title}” did not load. Check your connection and try again.`, true);
        return;
      }
      if (mine !== turn) return;
      plate.close();
      stage.dataset.view = 'model';
      organ = null;
      deep = null;
      journey = j;
      resume = null;
      card.hidden = true;
      $('journey-note').hidden = true;
      showPanel();
      syncLegend();
      player.open(data, step);
      // The first step's text decides how tall the panel is.
      syncInsets();
      player.refit();
      hint('journey');
    } else if (step !== player.index) {
      player.go(step);
    }
    writeRoute();
  }

  async function openOrgan(o: OrganInfo, part: string | null = null) {
    if (!cur) return;
    const mine = ++turn;
    if (organ !== o) {
      say(`Opening the ${lowerFirst(o.title)}…`);
      try {
        await atlas.openSpecimen({ key: `organ/${o.id}`, file: `${ROOT}${cur.id}/${o.file}` });
      } catch {
        if (mine === turn) say(`The ${lowerFirst(o.title)} view did not load. Check your connection and try again.`, true);
        return;
      }
      if (mine !== turn) return;
      plate.close();
      stage.dataset.view = 'model';
      player.close();
      organ = o;
      deep = null;
      journey = null;
      resume = null;
      buildPanel();
      showPanel();
      syncLegend();
      hint('organ');
      // A part that stayed selected keeps its card, minus the button that led here.
      const kept = atlas.selection;
      if (kept) showCard(kept);
      else card.hidden = true;
    }
    if (part && o.parts.includes(part)) {
      atlas.select(part);
      flyToPart(part);
    }
    writeRoute();
  }

  function specimenOf(item: DeepItem): Specimen {
    return {
      key: viewKey(item),
      file: `${ROOT}deep/${item.file}`,
      parts: item.parts.map((p) => ({ id: p.id, name: p.name, system: '', tone: p.tone, trail: [], ref: p.ref, shell: p.shell })),
      unit: item.unit,
      view: item.view,
      molecule: item.kind === 'molecule'
        ? { atoms: item.atoms!, tracePoints: item.tracePoints!, radius: item.radius!, parts: item.parts.map((p) => ({ id: p.id, atoms: p.atoms!, traces: p.traces!, kind: p.kind! })) }
        : undefined,
    };
  }

  const plates = new Map<string, Promise<LoadedPlate>>();
  function plateOf(item: DeepItem): Promise<LoadedPlate> {
    let p = plates.get(item.id);
    if (!p) {
      p = loadPlate({
        picture: `${ROOT}deep/${item.picture}`,
        outlines: `${ROOT}deep/${item.file}`,
        size: item.size!,
        types: item.parts.map((t, i) => ({ id: t.id, name: t.name, color: plateColor(i) })),
      });
      p.catch(() => plates.delete(item.id));
      plates.set(item.id, p);
    }
    return p;
  }

  async function openDeep(item: DeepItem, part: string | null = null) {
    if (!cur) return;
    const mine = ++turn;
    if (deep !== item) {
      say(`Opening ${midSentence(item.title)}…`);
      try {
        if (item.kind === 'tissue') {
          const loaded = await plateOf(item);
          if (mine !== turn) return;
          atlas.closeSpecimen();
          atlas.select(null);
          plate.show(loaded);
          stage.dataset.view = 'plate';
        } else {
          await atlas.openSpecimen(specimenOf(item));
          if (mine !== turn) return;
          plate.close();
          stage.dataset.view = 'model';
        }
      } catch {
        if (mine === turn) say(`${item.title} did not load. Check your connection and try again.`, true);
        return;
      }
      player.close();
      organ = null;
      deep = item;
      journey = null;
      card.hidden = true;
      buildPanel();
      if (item.cut) {
        for (const b of cutButtons) b.setAttribute('aria-pressed', String(b.dataset.axis === item.cut[0]));
        cutAmount.value = String(item.cut[1]);
        syncCut();
      }
      showPanel();
      syncLegend();
      hint(item.kind);
    }
    if (part && item.parts.some((p) => p.id === part)) pick(part, true);
    writeRoute();
    drawLeader();
  }

  /** Back to the whole body, or to the journey that a closer view was opened from. */
  function closeView() {
    if (!organ && !deep && !journey) return;
    if (resume && (organ || deep)) {
      const back = resume;
      resume = null;
      void openJourney(back.journey, back.step);
      return;
    }
    atRest = ++turn;
    plate.close();
    stage.dataset.view = 'model';
    player.close();
    atlas.closeSpecimen();
    organ = null;
    deep = null;
    journey = null;
    resume = null;
    showPanel();
    syncLegend();
    sayBody();
    const sel = atlas.selection;
    if (sel) showCard(sel);
    else card.hidden = true;
    writeRoute();
    drawLeader();
  }

  /** Selects a part of the open tissue, cell or molecule. */
  function pick(id: string, fly: boolean) {
    if (flat()) plate.select(id);
    else atlas.select(id);
    if (fly) flyToPart(id);
  }

  /** What each rung of the ladder leads to from the open view: nothing, or one or more places. */
  function rungs(): Record<Level, { title: string; go: () => void }[]> {
    const out: Record<Level, { title: string; go: () => void }[]> = { body: [], organ: [], tissue: [], cell: [], molecule: [] };
    out.body.push({ title: 'Whole body', go: () => { resume = null; closeView(); } });
    if (organ) {
      for (const d of items) if (d.organs?.includes(organ.id)) out[d.kind].push({ title: d.title, go: () => void openDeep(d) });
    } else if (deep) {
      for (const id of deep.organs ?? []) {
        const o = cur?.organs.get(id);
        if (o) out.organ.push({ title: o.title, go: () => void openOrgan(o) });
      }
      for (const l of deep.links) {
        const d = findDeep(l.kind, l.id);
        if (d) out[d.kind].push({ title: d.title, go: () => void openDeep(d) });
      }
    }
    return out;
  }

  function buildPanel() {
    if (!cur || (!organ && !deep)) return;
    const level: Level = deep ? deep.kind : 'organ';
    const targets = rungs();

    // The ladder: where this view sits between the body and a molecule.
    const ladder = $('ladder');
    ladder.replaceChildren();
    for (const l of LEVELS) {
      const li = document.createElement('li');
      const to = targets[l];
      if (l === level) {
        li.textContent = LEVEL_LABEL[l];
        li.setAttribute('aria-current', 'true');
      } else if (to.length === 1) {
        // One place to go: the rung takes you there.
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = LEVEL_LABEL[l];
        b.title = to[0].title;
        b.setAttribute('aria-label', `${LEVEL_LABEL[l]}: ${to[0].title}`);
        b.addEventListener('click', to[0].go);
        li.append(b);
      } else {
        li.textContent = LEVEL_LABEL[l];
        if (!to.length) li.className = 'none';
      }
      ladder.append(li);
    }

    $('organ-title').textContent = organ ? organ.title : deep!.title;
    $('organ-text').textContent = organ ? ORGAN_TEXT[organ.id] ?? '' : DEEP_TEXT[viewKey(deep!)] ?? '';
    const from = $('organ-from');
    from.hidden = !deep;
    from.textContent = deep ? (deep.kind === 'tissue' ? `${deep.from}. A drawing, not a scan.` : `${deep.from}.`) : '';
    const source = $('organ-source');
    source.hidden = !deep;
    source.textContent = deep?.source ?? '';

    const isMolecule = deep?.kind === 'molecule';
    $('mol-style').hidden = !isMolecule;
    if (isMolecule) syncStyle();
    $('cut').hidden = flat();
    cutAmount.value = '0';
    if (!flat()) syncCut();

    const head = $('groups-head');
    head.hidden = !flat();
    head.children[0].textContent = 'Cell types';

    const list = $('groups');
    list.replaceChildren();
    if (flat()) {
      deep!.parts.forEach((t, i) => list.append(typeRow(t, plateColor(i))));
    } else if (organ) {
      organ.groups.forEach((g, i) => list.append(groupRow(g.title, g.parts.map((id) => cur!.parts.get(id)!).filter(Boolean), i, (id) => void goTo(id, true))));
    } else {
      const byId = new Map(deep!.parts.map((p) => [p.id, p]));
      deep!.groups.forEach((g, i) => list.append(groupRow(g.title, g.parts.map((id) => byId.get(id)!).filter(Boolean), i, (id) => pick(id, true))));
    }

    // Where to go from here, one list per level.
    const links = $('links');
    links.replaceChildren();
    const here = LEVELS.indexOf(level);
    const sections: [string, Level[]][] = [
      ['Found in', LEVELS.slice(1, here)],
      ['Related', deep ? [level] : []],
      ['Go deeper', LEVELS.slice(here + 1)],
    ];
    for (const [title, levels] of sections) {
      const rows = levels.flatMap((l) => targets[l].map((t) => openRow(t.title, LEVEL_LABEL[l], t.go)));
      if (!rows.length) continue;
      const headEl = document.createElement('div');
      headEl.className = 'panel-head';
      headEl.innerHTML = '<h2></h2>';
      headEl.children[0].textContent = title;
      const ul = document.createElement('ul');
      ul.append(...rows);
      links.append(headEl, ul);
    }
  }

  /** A row for a group of parts: a switch that shows or hides them, and a way to reach each one. */
  function groupRow(title: string, parts: { id: string; name: string; tone: string }[], i: number, choose: (id: string) => void) {
    const li = document.createElement('li');
    li.className = 'grp';

    const row = document.createElement('div');
    row.className = 'sys';
    row.style.setProperty('--c', toneColor(parts[0]?.tone ?? 'default'));

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'sys-toggle';
    toggle.setAttribute('aria-label', parts.length === 1 ? title : `${title}, ${parts.length} parts`);
    toggle.setAttribute('aria-pressed', 'true');
    toggle.innerHTML = '<span class="dot"></span><span><span></span><span class="count"></span></span>';
    toggle.children[1].children[0].textContent = title;
    toggle.children[1].children[1].textContent = parts.length === 1 ? '' : String(parts.length);
    toggle.addEventListener('click', () => {
      const on = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', String(on));
      atlas.setPartsShown(parts.map((p) => p.id), on);
      syncLegend();
    });
    const show = () => { if (toggle.getAttribute('aria-pressed') !== 'true') toggle.click(); };

    const side = document.createElement('button');
    side.type = 'button';
    side.className = 'sys-only';
    row.append(toggle, side);
    li.append(row);

    if (parts.length === 1) {
      // Nothing to list: the button selects the one part.
      side.textContent = 'Find';
      side.setAttribute('aria-label', `Find ${midSentence(title)}`);
      side.addEventListener('click', () => { show(); choose(parts[0].id); });
      return li;
    }

    const names = document.createElement('ul');
    names.className = 'grp-parts';
    names.id = `grp-${i}`;
    names.hidden = true;
    for (const p of parts) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = p.name;
      button.addEventListener('click', () => { show(); choose(p.id); });
      item.append(button);
      names.append(item);
    }
    side.textContent = 'List';
    side.setAttribute('aria-label', `List the parts in ${midSentence(title)}`);
    side.setAttribute('aria-expanded', 'false');
    side.setAttribute('aria-controls', names.id);
    side.addEventListener('click', () => {
      names.hidden = !names.hidden;
      side.setAttribute('aria-expanded', String(!names.hidden));
    });
    li.append(names);
    return li;
  }

  /** A row for one cell type on a tissue plate: a switch that tints its cells, and a way to find them. */
  function typeRow(t: DeepPart, color: string) {
    const li = document.createElement('li');
    li.className = 'grp';
    const row = document.createElement('div');
    row.className = 'sys';
    row.style.setProperty('--c', color);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'sys-toggle';
    toggle.title = 'Colour every cell of this type';
    toggle.setAttribute('aria-label', `Colour every ${midSentence(t.name)} on the drawing`);
    toggle.setAttribute('aria-pressed', 'false');
    toggle.innerHTML = '<span class="dot"></span><span><span></span><span class="count"></span></span>';
    toggle.children[1].children[0].textContent = t.name;
    toggle.children[1].children[1].textContent = String(t.shapes ?? '');
    toggle.addEventListener('click', () => {
      const on = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', String(on));
      plate.setMarked(t.id, on);
    });

    const find = document.createElement('button');
    find.type = 'button';
    find.className = 'sys-only';
    find.textContent = 'Find';
    find.setAttribute('aria-label', `Find ${midSentence(t.name)}`);
    find.addEventListener('click', () => pick(t.id, true));

    row.append(toggle, find);
    li.append(row);
    return li;
  }

  function syncCut() {
    const axis = (cutButtons.find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.axis ?? 'front') as CutAxis;
    atlas.setCut(axis, Number(cutAmount.value) / 100);
  }
  cutAmount.addEventListener('input', syncCut);
  for (const b of cutButtons) {
    b.addEventListener('click', () => {
      for (const other of cutButtons) other.setAttribute('aria-pressed', String(other === b));
      // Choosing a direction with nothing cut would show no change, so start a third of the way in.
      if (cutAmount.value === '0') cutAmount.value = '35';
      syncCut();
    });
  }

  function syncStyle() {
    for (const b of styleButtons) b.setAttribute('aria-pressed', String(b.dataset.style === atlas.style));
  }
  for (const b of styleButtons) {
    b.addEventListener('click', () => {
      atlas.setStyle(b.dataset.style as MoleculeStyle);
      syncStyle();
      drawLeader();
    });
  }

  $('organ-back').addEventListener('click', closeView);

  // ---------- hover name ----------

  function showTip(part: { id: string; name: string } | null, x: number, y: number) {
    if (!part || part.id === selectedId()) { tip.hidden = true; return; }
    tip.textContent = part.name;
    tip.hidden = false;
    const w = tip.offsetWidth;
    const left = Math.min(x + 14, innerWidth - w - 8);
    tip.style.transform = `translate(${Math.round(left)}px, ${Math.round(y + 16)}px)`;
  }

  // ---------- specimen tag ----------

  /** Where the card's link button goes, if the selected part leads somewhere deeper. */
  let cardLink: DeepItem | null = null;

  function showCard(part: { id: string; name: string } | null) {
    card.hidden = !part;
    tip.hidden = true;
    if (!part || !cur) {
      aimed = false;
      syncInsets();
      writeRoute();
      syncLegend();
      drawLeader();
      return;
    }
    const trail = $('card-trail');
    trail.replaceChildren();
    const openBtn = $('act-organ');
    const linkBtn = $('act-link');
    cardLink = null;

    if (deep) {
      const i = deep.parts.findIndex((p) => p.id === part.id);
      const p = deep.parts[i];
      if (!p) { card.hidden = true; return; }
      card.style.setProperty('--c', flat() ? plateColor(i) : toneColor(p.tone));
      $('card-system-name').textContent = deep.title;
      $('card-name').textContent = p.name;
      $('card-blurb').textContent = deepNote(viewKey(deep), p.name)
        ?? (flat() ? `One of the cell types marked on this drawing. ${p.shapes === 1 ? 'One cell of this type is' : `${p.shapes} cells of this type are`} outlined.` : `Part of ${midSentence(deep.title)}.`);
      openBtn.hidden = true;
      cardLink = p.link ? findDeep(p.link[0], p.link[1]) : null;
      $('card-ref').textContent = p.ref
        ?? (deep.kind === 'molecule' ? `From Protein Data Bank entry ${deep.pdb}` : deep.kind === 'cell' ? deep.from : 'HuBMAP Human Reference Atlas');
      $('act-isolate').hidden = flat();
      $('act-hide').hidden = flat();
    } else {
      // A journey may show a part that the body itself does not have.
      const body = cur.parts.get(part.id) ?? (journey ? part as PartInfo : undefined);
      if (!body) { card.hidden = true; return; }
      const sys = cur.systems.get(body.system)!;
      card.style.setProperty('--c', toneColor(body.tone));
      $('card-system-name').textContent = sys.title;
      $('card-name').textContent = body.name;
      $('card-blurb').textContent = noteFor(body.name) ?? sys.blurb;
      if (body.trail.length) {
        [...body.trail.slice(-4), body.name].forEach((name, i) => {
          const li = document.createElement('li');
          li.style.setProperty('--i', String(i));
          li.textContent = name;
          trail.append(li);
        });
      }
      const inOrgan = cur.organOf.get(body.id);
      openBtn.hidden = !inOrgan || organ !== null || journey !== null;
      if (inOrgan) openBtn.textContent = `Open the ${lowerFirst(inOrgan.title)}`;
      const fma = /^FMA(\d+)$/.exec(body.id);
      $('card-ref').textContent = body.ref ?? (fma ? `FMA ${fma[1]} in the Foundational Model of Anatomy` : `BodyParts3D part ${body.id}`);
      // In a journey the step decides what is shown, so a part is only named.
      $('act-isolate').hidden = journey !== null;
      $('act-hide').hidden = journey !== null;
    }
    linkBtn.hidden = !cardLink;
    if (cardLink) linkBtn.textContent = `Open ${midSentence(cardLink.title)}`;
    if (small()) {
      openCard(false);
      if (!journey) sheet.hide();
      syncInsets();
    }
    uncover();
    $('act-isolate').setAttribute('aria-pressed', String(!flat() && atlas.isolating));
    writeRoute();
    drawLeader();
  }

  /** The card can land on top of what was just picked; if so, the view moves to show it. */
  function uncover() {
    if (!flat()) {
      if (small()) atlas.reveal(covered(true));
      return;
    }
    const at = plate.anchorOnScreen();
    if (!at) return;
    const r = card.getBoundingClientRect();
    if (upright()) {
      if (at.y > r.top - 36) plate.panBy(0, r.top - 36 - at.y);
    } else if (at.x > r.left - 48 && at.y < r.bottom + 24) plate.panBy(r.left - 48 - at.x, 0);
  }

  /** Flies to a part, into the middle of the space its card leaves. */
  function flyToPart(id: string) {
    aimed = small();
    if (aimed) openCard(false);
    syncInsets();
    if (flat()) plate.focus(id);
    else atlas.focus(id);
  }

  function drawLeader() {
    const at = !cardShows() ? null : flat() ? plate.anchorOnScreen() : atlas.anchorOnScreen();
    if (!at) { leader.setAttribute('data-off', ''); return; }
    leader.removeAttribute('data-off');
    const r = card.getBoundingClientRect();
    const stacked = r.left < 40; // the card sits under the model on narrow screens
    const tx = stacked ? r.left + r.width / 2 : r.left;
    const ty = !stacked ? r.top + 34 : at.y > r.bottom ? r.bottom : r.top;
    leaderLine.setAttribute('x1', String(at.x));
    leaderLine.setAttribute('y1', String(at.y));
    leaderLine.setAttribute('x2', String(tx));
    leaderLine.setAttribute('y2', String(ty));
    leaderDot.setAttribute('cx', String(at.x));
    leaderDot.setAttribute('cy', String(at.y));
  }
  addEventListener('resize', drawLeader);

  function deselect() {
    if (flat()) plate.select(null);
    else atlas.select(null);
  }

  $('card-close').addEventListener('click', deselect);
  $('act-isolate').addEventListener('click', (e) => {
    atlas.setIsolated(!atlas.isolating);
    (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(atlas.isolating));
  });
  $('act-hide').addEventListener('click', () => {
    const id = atlas.selection?.id;
    if (id) { atlas.hidePart(id); syncLegend(); }
  });
  $('act-zoom').addEventListener('click', () => {
    const id = selectedId();
    if (id) flyToPart(id);
  });
  $('act-organ').addEventListener('click', () => {
    const id = atlas.selection?.id;
    const o = id ? cur?.organOf.get(id) : null;
    if (o) void openOrgan(o, id);
  });
  $('act-link').addEventListener('click', () => {
    if (cardLink) void openDeep(cardLink);
  });

  /**
   * The view a part must be shown in, if it is not drawn in the whole body:
   * tissue under the skin, and parts that do not fit among the others.
   */
  function homeOf(id: string): OrganInfo | null {
    const part = cur?.parts.get(id);
    const apart = part && (part.detached || (part.system === 'integumentary' && part.tone !== 'skin'));
    return (apart && cur!.organOf.get(id)) || null;
  }

  /** Selects a part of the body by id. In the whole-body view its system is turned on first. */
  async function goTo(id: string, fly: boolean) {
    if (!cur) return;
    const part = cur.parts.get(id);
    if (!part) return;
    resume = null;
    if (deep || journey || (organ && !organ.parts.includes(id))) closeView();
    const home = homeOf(id);
    if (!organ && home) {
      await openOrgan(home, id);
      return;
    }
    if (!organ) {
      if (atlas.solo && atlas.solo !== part.system) atlas.setSolo(null);
      if (!atlas.solo && !atlas.isVisible(part.system)) atlas.setVisible(part.system, true);
      syncLegend();
      try {
        await ensureLoaded(part.system);
      } catch {
        return;
      }
    }
    atlas.select(id);
    if (fly) flyToPart(id);
  }

  // ---------- scale bar ----------

  const scaleBar = $('scale-bar');
  const scaleLabel = $('scale-label');
  const UNITS: [number, string][] = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm']];
  let scaleShown = '';
  function drawScale() {
    const perPixel = atlas.metresPerPixel();
    // The largest round length that fits in about 110 pixels.
    const want = perPixel * 110;
    const power = Math.pow(10, Math.floor(Math.log10(want)));
    const step = [5, 2, 1].find((m) => m * power <= want) ?? 1;
    const length = step * power;
    // The largest unit that gives a number of at least 1; nanometres below that.
    const [size, name] = UNITS.find(([u]) => length >= u * 0.999) ?? UNITS[UNITS.length - 1];
    const label = `${Number((length / size).toPrecision(1))} ${name}`;
    const width = Math.round(length / perPixel);
    const key = `${label}:${width}`;
    if (key === scaleShown) return;
    scaleShown = key;
    scaleBar.style.width = `${width}px`;
    scaleLabel.textContent = label;
  }

  function onFrame() {
    if (stage.hasAttribute('data-moved') !== atlas.moved) stage.toggleAttribute('data-moved', atlas.moved);
    drawLeader();
    drawScale();
  }

  // ---------- search ----------

  let matches: Entry[] = [];
  let active = -1;

  function search(text: string): Entry[] {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length || !cur) return [];
    const scored: { match: Entry; score: number }[] = [];
    for (const entry of cur.index) {
      let score = 0;
      for (const w of words) {
        const at = entry.key.indexOf(w);
        if (at < 0) { score = -1; break; }
        score += at === 0 ? 0 : entry.key[at - 1] === ' ' ? 1 : 3;
      }
      // A view ranks just ahead of the part of the same name.
      if (score >= 0) scored.push({ match: entry, score: score * 100 + entry.key.length - (entry.part || entry.inside ? 0 : 0.5) });
    }
    scored.sort((a, b) => a.score - b.score);
    return scored.slice(0, 12).map((s) => s.match);
  }

  function renderResults() {
    const text = q.value.trim();
    matches = search(text);
    active = matches.length ? 0 : -1;
    results.replaceChildren();
    if (!text) { closeResults(); return; }
    if (!matches.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = `Nothing is named “${text}”. Try a shorter word.`;
      results.append(li);
    }
    matches.forEach((m, i) => {
      const li = document.createElement('li');
      li.id = `r-${i}`;
      li.setAttribute('role', 'option');
      const tone = m.journey ? 'default' : m.part?.tone ?? (m.organ ? cur!.parts.get(m.organ.parts[0])?.tone : m.deep!.kind === 'tissue' ? 'cortex' : (m.inside ?? m.deep!.parts[0])?.tone) ?? 'default';
      li.style.setProperty('--c', m.journey ? 'var(--iodine)' : toneColor(tone));
      li.innerHTML = '<span class="dot"></span><span></span><small></small>';
      li.children[1].textContent = m.journey?.title ?? m.part?.name ?? m.organ?.title ?? m.name ?? m.deep!.title;
      li.children[2].textContent = m.journey ? `Journey, ${m.journey.steps} steps` : m.part
        ? cur!.systems.get(m.part.system)!.title
        : m.organ ? `Organ view, ${m.organ.parts.length} parts`
        : m.inside ? `In ${midSentence(m.deep!.title)}` : `${KIND_LABEL[m.deep!.kind]}, ${lowerFirst(deepNoteFor(m.deep!))}`;
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); choose(i); });
      results.append(li);
    });
    results.hidden = false;
    q.setAttribute('aria-expanded', 'true');
    markActive();
  }

  function markActive() {
    [...results.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    if (active >= 0) {
      q.setAttribute('aria-activedescendant', `r-${active}`);
      results.children[active]?.scrollIntoView({ block: 'nearest' });
    } else q.removeAttribute('aria-activedescendant');
  }

  function closeResults() {
    results.hidden = true;
    q.setAttribute('aria-expanded', 'false');
    q.removeAttribute('aria-activedescendant');
  }

  function choose(i: number) {
    const m = matches[i];
    if (!m) return;
    q.value = '';
    closeResults();
    q.blur();
    resume = null;
    if (m.journey) void openJourney(m.journey);
    else if (m.organ) void openOrgan(m.organ);
    else if (m.deep) void openDeep(m.deep, m.inside?.id ?? null);
    else if (m.part) void goTo(m.part.id, true);
  }

  q.addEventListener('input', renderResults);
  q.addEventListener('focus', () => { if (q.value.trim()) renderResults(); });
  q.addEventListener('blur', closeResults);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && matches.length) { active = (active + 1) % matches.length; markActive(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && matches.length) { active = (active - 1 + matches.length) % matches.length; markActive(); e.preventDefault(); }
    else if (e.key === 'Enter') { choose(active); e.preventDefault(); }
    else if (e.key === 'Escape') { q.value = ''; closeResults(); q.blur(); }
  });

  addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
      e.preventDefault();
      q.focus();
    } else if (e.key === 'Escape' && !typing && !$<HTMLDialogElement>('about').open) {
      if (small() && !journey && sheet.open) sheet.hide();
      else deselect();
    } else if (e.key === '0' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !$<HTMLDialogElement>('about').open) {
      e.preventDefault();
      $('reset').click();
    } else if (journey && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !$<HTMLDialogElement>('about').open) {
      // Left and right walk through the steps, wherever the keyboard is.
      if (e.target instanceof HTMLElement && e.target.closest('[role="group"], input')) return;
      e.preventDefault();
      player.go(player.index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  });

  // ---------- view buttons, about ----------

  // One press is a step; holding the button keeps going.
  const zoomButton = (id: string, closer: number) => {
    const by = (amount: number) => (flat() ? plate.zoom(amount) : atlas.zoom(1 / amount));
    const button = $(id);
    let held = 0, stepped = false;
    const stop = () => { window.clearTimeout(held); window.clearInterval(held); held = 0; };
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      stop();
      stepped = false;
      held = window.setTimeout(() => {
        stepped = true;
        held = window.setInterval(() => by(closer ** 0.18), 50);
      }, 320);
    });
    for (const end of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(end, stop);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    button.addEventListener('click', () => { if (!stepped) by(closer); stepped = false; });
  };
  zoomButton('zoom-in', 1.5);
  zoomButton('zoom-out', 1 / 1.5);
  $('reset').addEventListener('click', () => { aimed = false; syncInsets(); return journey ? player.refit() : flat() ? plate.reset() : atlas.reset(); });
  for (const id of ['about-open', 'about-open-narrow']) {
    $(id).addEventListener('click', () => $<HTMLDialogElement>('about').showModal());
  }

  // ---------- first load, links ----------

  // The switch, and each credit, only appear once the data they belong to is known to be there.
  manifestOf('female').then((m) => {
    $('body-switch').hidden = false;
    $('credit-denver').hidden = !m.parts.some((p) => p.ref?.includes('Denver'));
    $('credit-bones').hidden = !m.parts.some((p) => p.ref?.includes('BoneHub'));
    $('credit-traced').hidden = !m.parts.some((p) => p.ref?.includes('TotalSegmentator'));
  }, () => {});
  void catalogue.then((list) => { $('credit-deep').hidden = list.length === 0; });
  void journeysFrom(JOURNEY_BODY).then((list) => { $('credit-journeys').hidden = list.length === 0; });

  syncInsets();
  const first = readRoute();
  void openBody(first.body, first);

  addEventListener('hashchange', () => {
    const route = readRoute();
    if (route.body !== cur?.id) { void openBody(route.body, route); return; }
    const same = (route.organ ?? null) === (organ?.id ?? null)
      && (route.deep ? `${route.deep.kind}/${route.deep.id}` : null) === (deep ? viewKey(deep) : null)
      && (route.journey?.id ?? null) === (journey?.id ?? null)
      && (!route.journey || route.journey.step === player.index)
      && (journey !== null || (route.part ?? null) === selectedId());
    if (same) return;
    // A link typed or followed by hand is not a step back from a closer view.
    resume = null;
    void follow(route);
  });
}

start();
