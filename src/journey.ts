// A journey: a story told one step at a time, such as what happens to a bite
// of food. This file plays one. It fills the journey panel, lights up the
// organs of each step, and draws what travels through them: a line along the
// route, and the food itself, which changes as it goes.
//
// Where the route was measured from the organs' shapes the line is solid.
// Where no part exists to measure it is dotted.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import type { Atlas, PartInfo } from './atlas';
import { Motions, type Lead, type MotionSpec } from './motion';

export interface JourneyTrack {
  route: string;
  /** Where on the route it starts and stops, as point numbers. */
  from: number;
  to: number;
  marker: string;
  /** What the marker turns into on the way. */
  becomes?: string;
  mode?: 'travel' | 'squirts' | 'stream' | 'rest' | 'glow' | 'spread' | 'swap' | 'gather';
  /** For a stream: the stretch of another route its drops set out from. */
  gather?: { route: string; from: number; to: number };
  /** Dots spread through an organ, in place of a marker on a route. */
  cloud?: string;
  /** The stretch of the route, as point numbers, over which the marker changes into what it becomes. */
  during?: [number, number];
}

export interface JourneyRoute {
  points: number[];
  radius: number[];
  dotted: [number, number][];
  legs: { id: string; parts: string[]; from: number; to: number; kind: string }[];
}

export interface JourneyStep {
  id: string;
  title: string;
  /** How long this takes in real life, where a source says. */
  real: string | null;
  /** Whether what is shown runs faster than life. */
  sped: boolean;
  /** Something more to say under the step about what is drawn. */
  aside: string | null;
  simple: string;
  detail: string;
  /** The pages the step’s facts were checked against, by their names in the journey’s `sources`. */
  sources: string[];
  lit: string[];
  frame: string[];
  from: number[] | null;
  tracks: JourneyTrack[];
  /** Where each row of the meter stands, with a note. A share the sources give no figure for is null: it gets a note and no bar. */
  meter: Record<string, [number | null, string]> | null;
  look: [string, string][];
  /** How the organs move during the step. */
  motion: MotionSpec[];
  /** How the speed shown compares with life. */
  pace: string | null;
}

export interface JourneyData {
  id: string;
  title: string;
  blurb: string;
  file: string;
  parts: string[];
  outline: string[];
  /** Parts in this scene that the body itself does not have. */
  extras?: PartInfo[];
  routes: Record<string, JourneyRoute>;
  /** Rows that fill by stages, `of` of them; or, with `max`, rows that show a share of that many. */
  meter: { title: string; of?: number; max?: number; rows: { id: string; label: string; from: string; colour: string }[] } | null;
  /** The public-domain pages the steps name: who publishes each, its title and where it opens. */
  sources: Record<string, { by: string; title: string; url: string }>;
  /** What the marker is, and how true to life it is drawn. */
  drawn: string | null;
  /** Dots through an organ: where each one rests, and where it sets out from. */
  clouds: Record<string, { points: number[]; origins: number[] }>;
  steps: JourneyStep[];
  quiz: { ask: string; options: string[]; right: number; why: string }[];
}

export type Level = 'simple' | 'detail';

export interface JourneyEvents {
  /** The step on show changed. */
  step(index: number): void;
  leave(): void;
  /** A tissue, cell or molecule was asked for from a step. */
  look(kind: string, id: string): void;
  /** The name of something a step can lead to, or null if it is not there. */
  lookTitle(kind: string, id: string): string | null;
}

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const smoothstep = (a: number, b: number, v: number) => {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
/** A number from 0 to 1 that is always the same for the same `n`. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** A route as points, with how far along it each one is. */
class Path {
  readonly points: THREE.Vector3[] = [];
  readonly along: number[] = [];
  constructor(readonly route: JourneyRoute) {
    for (let i = 0; i < route.points.length; i += 3) this.points.push(new THREE.Vector3(route.points[i], route.points[i + 1], route.points[i + 2]));
    let total = 0;
    this.points.forEach((p, i) => {
      if (i) total += p.distanceTo(this.points[i - 1]);
      this.along.push(total);
    });
  }

  /** The place a given distance along the route. */
  at(distance: number, out: THREE.Vector3) {
    const a = this.along;
    const d = Math.min(Math.max(distance, 0), a[a.length - 1]);
    let lo = 0, hi = a.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (a[mid] <= d) lo = mid; else hi = mid;
    }
    const span = a[hi] - a[lo];
    return out.lerpVectors(this.points[lo], this.points[hi], span ? (d - a[lo]) / span : 0);
  }

  /** The number of the last point at or before a distance. */
  indexAt(distance: number) {
    const a = this.along;
    let lo = 0, hi = a.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (a[mid] <= distance) lo = mid; else hi = mid;
    }
    return distance >= a[hi] ? hi : lo;
  }

  /** A stretch of the route cut where it changes between measured and dotted. */
  pieces(from: number, to: number): { from: number; to: number; dotted: boolean }[] {
    const cuts = new Set([from, to]);
    for (const [a, b] of this.route.dotted) for (const c of [a, b]) if (c > from && c < to) cuts.add(c);
    const at = [...cuts].sort((x, y) => x - y);
    const out = [];
    for (let i = 0; i + 1 < at.length; i++) {
      const mid = (at[i] + at[i + 1]) / 2;
      out.push({ from: at[i], to: at[i + 1], dotted: this.route.dotted.some(([a, b]) => mid > a && mid < b) });
    }
    return out;
  }
}

// What the food looks like at each stage. `spread` strings it out along the
// tube, the way a liquid lies; 0 keeps it a ball.
interface Blob { color: number; rough: number; size: number; spread: number; /** How thick it is for its width, for something disc-shaped. */ flat?: number }
const BLOBS: Record<string, Blob> = {
  bolus: { color: 0xdcb886, rough: 0.9, size: 1, spread: 0 },
  chyme: { color: 0xdcc47c, rough: 0.2, size: 0.8, spread: 1.05 },
  waste: { color: 0x7d5632, rough: 0.82, size: 0.86, spread: 0.72 },
  // Air, which cannot be seen, drawn as a pale puff; breathed-out air a shade greyer.
  air: { color: 0xd8eef8, rough: 0.35, size: 0.8, spread: 0.85 },
  stale: { color: 0xbdb4d6, rough: 0.35, size: 0.8, spread: 0.85 },
  // One red blood cell, a disc: bright red with a full load of oxygen, darker red once it has given some up. Never blue.
  'rich cell': { color: 0xe2362b, rough: 0.45, size: 1.05, spread: 0, flat: 0.42 },
  'poor cell': { color: 0x8f1d24, rough: 0.45, size: 1.05, spread: 0, flat: 0.42 },
};
// What flows in a stream of drops: bile, pancreatic juice, and what the gut wall takes in.
const DROPS: Record<string, number[]> = {
  bile: [0x93b83c],
  juice: [0xf3e7b0],
  nutrients: [0xe8b54a, 0xd9716b, 0x7fc4e8],
  oxygen: [0x8fd3f0],
  co2: [0xb9aed6],
  // Blood is red whatever it carries: bright with a full load of oxygen, darker without.
  'rich blood': [0xe2362b],
  'poor blood': [0x8f1d24],
};
const TRAIL = 0xf0b03c;
const PALE = 0xedf1ea;

const CAN_SPEAK = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

/** A voice for the text, which is in British English: that if the device has one, or else any English voice. */
function voiceFor(): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  const pick = (test: (v: SpeechSynthesisVoice) => boolean) => voices.find((v) => test(v) && v.default) ?? voices.find((v) => test(v) && v.localService) ?? voices.find(test);
  return pick((v) => /^en[-_]GB/i.test(v.lang)) ?? pick((v) => /^en/i.test(v.lang)) ?? null;
}

function numberWord(n: number) {
  return ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] ?? String(n);
}

/** Something drawn for a step that may move. `update` returns true while it still has moving to do. */
interface Actor {
  update(seconds: number): boolean;
}

export class JourneyPlayer {
  private data: JourneyData | null = null;
  private paths = new Map<string, Path>();
  private at = 0;
  private level: Level = 'simple';
  private started = 0;
  private actors: Actor[] = [];
  private filled = new Map<string, number>();
  private motions: Motions;
  /** Where the food is, for the organs that move with it. */
  private lead: Lead | null = null;
  private wasMoving = false;
  /** Seconds into the step at which what it shows came to rest, once it has. */
  private settled: number | null = null;

  /** Playing: the steps follow one another by themselves. */
  private playing = false;
  private playTimer = 0;
  /** Reading aloud: each step is spoken in the browser's own voice. */
  private reading = false;
  private speechRun = 0;
  /** When the voice finished the step on show, once it has. */
  private speechEnded: number | null = null;
  private quizFor: JourneyData | null = null;
  /** The journey the step dots and the meter were last drawn for. */
  private dotsFor: JourneyData | null = null;
  private meterFor: JourneyData | null = null;

  /** Everything this journey draws over the model. */
  private group = new THREE.Group();
  /** What belongs to the step on show; emptied when the step changes. */
  private stepGroup = new THREE.Group();
  private dashed: LineMaterial[] = [];
  private ball = new THREE.SphereGeometry(1, 20, 14);
  private glowMap = glowTexture();

  private el: Record<string, HTMLElement>;

  constructor(
    private atlas: Atlas,
    private root: HTMLElement,
    private events: JourneyEvents,
  ) {
    const $ = (id: string) => root.querySelector<HTMLElement>(`#journey-${id}`)!;
    this.el = Object.fromEntries(['back', 'level', 'name', 'dots', 'count', 'title', 'real', 'text', 'tools', 'speak', 'quiz', 'meter', 'look', 'prev', 'again', 'play', 'next', 'source'].map((id) => [id, $(id)]));
    this.group.add(this.stepGroup);
    this.motions = new Motions(atlas, this.paths);

    this.el.back.addEventListener('click', () => this.events.leave());
    this.el.prev.addEventListener('click', () => this.go(this.at - 1));
    this.el.next.addEventListener('click', () => this.go(this.at === this.last ? 0 : this.at + 1));
    this.el.again.addEventListener('click', () => this.go(this.at));
    this.el.play.addEventListener('click', () => this.setPlaying(!this.playing));
    this.el.speak.hidden = !CAN_SPEAK;
    this.el.speak.addEventListener('click', () => {
      this.reading = !this.reading;
      this.el.speak.setAttribute('aria-pressed', String(this.reading));
      this.say();
    });
    for (const b of this.el.level.querySelectorAll<HTMLButtonElement>('button')) {
      b.addEventListener('click', () => {
        this.level = b.dataset.level as Level;
        this.write();
        this.say();
      });
    }
    // A voice left talking would carry on after the page has gone.
    window.addEventListener('pagehide', () => this.hush());
  }

  /** The number of the last thing to show: the last step, or the questions after it. */
  private get last() {
    const data = this.data;
    return data ? data.steps.length - (data.quiz?.length ? 0 : 1) : 0;
  }

  /** Whether the questions are on show, not a step. */
  private get asking() {
    return !!this.data && this.at === this.data.steps.length;
  }

  get isOpen() {
    return this.data !== null;
  }

  get journey() {
    return this.data;
  }

  get index() {
    return this.at;
  }

  /** Starts a journey whose scene is already open in the atlas. */
  open(data: JourneyData, step = 0) {
    this.close();
    this.data = data;
    for (const [name, route] of Object.entries(data.routes)) this.paths.set(name, new Path(route));
    this.filled.clear();

    // The main route, faint, so the whole way is always in sight.
    const main = this.paths.values().next().value as Path | undefined;
    if (main) for (const piece of main.pieces(0, main.points.length - 1)) this.group.add(this.line(main, piece.from, piece.to, piece.dotted, PALE, 1.4, 0.22));

    this.atlas.overlay.add(this.group);
    this.atlas.onTick = (now) => this.tick(now);
    this.at = -1;
    this.go(step);
  }

  close() {
    if (!this.data) return;
    this.setPlaying(false);
    this.hush();
    this.atlas.onTick = null;
    this.motions.stop();
    this.atlas.overlay.remove(this.group);
    this.clear(this.stepGroup);
    for (const child of [...this.group.children]) {
      if (child === this.stepGroup) continue;
      this.group.remove(child);
      dispose(child);
    }
    this.dashed = [];
    this.actors = [];
    this.paths.clear();
    this.data = null;
    this.atlas.redraw();
  }

  /** Shows a step, or after the last one the questions. Showing the one already on show plays it again. */
  go(index: number, byItself = false) {
    const data = this.data;
    if (!data) return;
    // Choosing a step is taking over from Play.
    if (!byItself) this.setPlaying(false);
    const next = Math.min(Math.max(index, 0), this.last);
    const changed = next !== this.at;
    this.at = next;
    // Behind the questions, the last step stays on show.
    const step = data.steps[Math.min(next, data.steps.length - 1)];

    this.atlas.setSpotlight(step.lit);
    this.atlas.frame(step.frame, step.from, 1.3);
    this.clear(this.stepGroup);
    this.lead = null;
    this.actors = step.tracks.map((t) => this.actor(t)).filter((a): a is Actor => a !== null);
    // With "reduce motion" set, the organs keep still.
    this.motions.start(reducedMotion.matches ? [] : step.motion ?? []);
    this.started = performance.now();
    this.settled = null;
    this.write();
    this.say();
    this.atlas.redraw();
    if (changed) this.events.step(next);
  }

  /** Looks again at the organs of the step on show. */
  refit() {
    const data = this.data;
    const step = data?.steps[Math.min(this.at, data.steps.length - 1)];
    if (step) this.atlas.frame(step.frame, step.from, 1.3);
  }

  // ---------- playing by itself ----------

  private setPlaying(on: boolean) {
    if (on === this.playing || (on && !this.data)) return;
    this.playing = on;
    this.el.play.setAttribute('aria-pressed', String(on));
    this.el.play.querySelector('span')!.textContent = on ? 'Pause' : 'Play';
    window.clearInterval(this.playTimer);
    this.root.style.removeProperty('--wait');
    if (!on) {
      window.removeEventListener('pointerdown', this.takeOver, true);
      window.removeEventListener('keydown', this.takeOver, true);
      return;
    }
    // From the end there is nothing left to play, so it starts from the top.
    if (this.at >= this.data!.steps.length - 1) this.go(0, true);
    this.playTimer = window.setInterval(() => this.playOn(), 200);
    // Any click or key hands control back.
    window.addEventListener('pointerdown', this.takeOver, true);
    window.addEventListener('keydown', this.takeOver, true);
  }

  private takeOver = (e: Event) => {
    // The Play button stops it by its own click.
    if (e.target instanceof Node && this.el.play.contains(e.target)) return;
    if (e instanceof KeyboardEvent && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    this.setPlaying(false);
  };

  /** Moves on once the step has been shown and there has been time to read it, or to hear it. */
  private playOn() {
    const data = this.data;
    if (!data || !this.playing) return;
    const now = performance.now();
    const elapsed = (now - this.started) / 1000;
    const step = data.steps[this.at];
    // Time to read: a child reads about two words a second; the fuller text is for quicker readers.
    const words = `${step.title} ${step[this.level]}`.split(/\s+/).length;
    const reading = 2.5 + words / (this.level === 'simple' ? 2 : 3);
    // Time to watch: until the food has arrived, and a moment more. Things that never stop are given a fixed time.
    const watching = this.settled !== null ? this.settled + 1.5 : 13;
    let need = Math.max(reading, watching);
    let heard = true;
    if (this.reading && CAN_SPEAK) {
      // With the voice on, the voice sets the pace, not the time it takes to read.
      // A voice that never starts does not hold things up for longer than reading would.
      const silent = !speechSynthesis.speaking && !speechSynthesis.pending;
      heard = this.speechEnded !== null ? now - this.speechEnded > 1200 : silent && elapsed > reading;
      need = this.speechEnded !== null ? watching : Math.max(watching, elapsed + 3);
    }
    this.root.style.setProperty('--wait', Math.min(1, elapsed / need).toFixed(3));
    if (elapsed < need || !heard) return;
    if (this.at >= data.steps.length - 1) this.setPlaying(false);
    else this.go(this.at + 1, true);
  }

  // ---------- reading aloud ----------

  private hush() {
    this.speechRun++;
    this.speechEnded = null;
    if (CAN_SPEAK) speechSynthesis.cancel();
  }

  /** Speaks the step on show, if reading aloud is on. Whatever was being said stops. */
  private say() {
    this.hush();
    const data = this.data;
    if (!CAN_SPEAK || !this.reading || !data || this.asking) return;
    const step = data.steps[this.at];
    const run = this.speechRun;
    // One sentence at a time: some browsers cut off a long speech part-way.
    const sentences = `${step.title}. ${step[this.level]}`.split(/(?<=[.!?])\s+/).filter(Boolean);
    const voice = voiceFor();
    sentences.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence);
      u.lang = voice?.lang ?? 'en-GB';
      if (voice) u.voice = voice;
      u.rate = this.level === 'simple' ? 0.9 : 1;
      if (i === sentences.length - 1) {
        u.onend = u.onerror = () => {
          if (run === this.speechRun) this.speechEnded = performance.now();
        };
      }
      speechSynthesis.speak(u);
    });
  }

  // ---------- the panel ----------

  private write() {
    const data = this.data;
    if (!data) return;
    const asking = this.asking;
    const step = data.steps[Math.min(this.at, data.steps.length - 1)];
    const { el } = this;

    for (const b of el.level.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.level === this.level));
    this.root.dataset.level = this.level;
    el.name.textContent = data.title;
    el.count.textContent = asking ? 'Questions' : `Step ${this.at + 1} of ${data.steps.length}`;
    el.title.textContent = asking ? 'Check yourself' : step.title;
    el.real.hidden = asking || !step.real;
    el.real.textContent = step.real ? `In real life: ${step.real}.${step.sped === false ? '' : ' Shown sped up.'}` : '';
    el.text.textContent = asking
      ? `${numberWord(data.quiz.length)} quick question${data.quiz.length === 1 ? '' : 's'} about the journey. Pick an answer to see if you were right, and why. Nothing is scored or saved.`
      : step[this.level];
    el.level.hidden = asking;
    el.tools.hidden = asking;
    el.quiz.hidden = !asking;
    if (asking && this.quizFor !== data) this.writeQuiz();

    // The steps as a trail of dots: behind, here, ahead. The questions come last.
    const stops = data.steps.length + (data.quiz?.length ? 1 : 0);
    if (this.dotsFor !== data || el.dots.children.length !== stops) {
      this.dotsFor = data;
      el.dots.replaceChildren(...Array.from({ length: stops }, (_, i) => {
        const s = data.steps[i] as JourneyStep | undefined;
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', s ? `Step ${i + 1}: ${s.title}` : 'Check yourself');
        b.title = s ? s.title : 'Check yourself';
        if (!s) li.className = 'ask';
        b.addEventListener('click', () => this.go(i));
        li.append(b);
        return li;
      }));
    }
    [...el.dots.children].forEach((li, i) => {
      const b = li.firstElementChild!;
      li.classList.toggle('done', i < this.at);
      if (i === this.at) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });

    this.writeMeter(step);
    if (asking) el.meter.hidden = true;

    const links = (asking ? [] : step.look)
      .map(([kind, id]) => ({ kind, id, title: this.events.lookTitle(kind, id) }))
      .filter((l): l is { kind: string; id: string; title: string } => l.title !== null);
    el.look.hidden = links.length === 0;
    el.look.replaceChildren(...links.map((l) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<small>Look closer</small><span></span>';
      b.children[1].textContent = l.title;
      b.addEventListener('click', () => this.events.look(l.kind, l.id));
      return b;
    }));

    (el.prev as HTMLButtonElement).disabled = this.at === 0;
    (el.play as HTMLButtonElement).disabled = asking;
    el.next.textContent = this.at === this.last ? 'Start again' : this.at === this.last - 1 && data.quiz?.length ? 'Check yourself' : 'Next';
    if (asking) {
      el.source.textContent = 'Each answer is explained in the steps of this journey, which name their sources. Not reviewed by a doctor or a teacher.';
      return;
    }
    // The pages the step rests on, each a link to the page itself.
    const pages = step.sources.map((id) => data.sources?.[id]).filter((s) => s !== undefined).map((s) => {
      const a = document.createElement('a');
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `${s.by}, “${s.title}”`;
      return a;
    });
    const cited: (string | Node)[] = [`Facts checked against ${pages.length === 1 ? 'this public-domain page' : 'these public-domain pages'}: `];
    pages.forEach((a, i) => cited.push(i === 0 ? '' : i === pages.length - 1 ? ' and ' : '; ', a));
    // What is drawn but not measured is said on every step.
    const lines = step.tracks.filter((t) => !t.cloud);
    const dotted = lines.some((t) => this.paths.get(t.route)?.pieces(t.from, t.to).some((p) => p.dotted));
    el.source.replaceChildren(...cited, '. Not reviewed by a doctor or a teacher. '
      + (lines.length ? `The line is measured from the shapes of the organs${dotted ? '; where it is dotted, the model has no part to measure' : ''}. ` : '')
      + `${data.drawn ?? 'What moves along the line is drawn much bigger than it is.'} `
      + (!step.motion?.length ? 'How it moves is an illustration.'
        : reducedMotion.matches ? 'The organs move in this step. They are kept still here because this device is set to reduce motion.'
        : `Movement is an illustration: the shapes are the model’s own, and how they move is drawn.${step.pace ? ` ${step.pace}` : ''}`)
      + (step.aside ? ` ${step.aside}` : ''));
  }

  /** The questions, their answers in a fresh order each time so the right one is not always first. */
  private writeQuiz() {
    const data = this.data!;
    this.quizFor = data;
    const list = document.createElement('ol');
    for (const q of data.quiz) {
      const li = document.createElement('li');
      const ask = document.createElement('p');
      ask.className = 'q-ask';
      ask.textContent = q.ask;
      const options = document.createElement('div');
      options.className = 'q-options';
      const why = document.createElement('p');
      why.className = 'q-why';
      why.hidden = true;
      why.setAttribute('aria-live', 'polite');
      const order = q.options.map((_, i) => i);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      const buttons = order.map((o) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.append(Object.assign(document.createElement('span'), { textContent: q.options[o] }), document.createElement('small'));
        b.addEventListener('click', () => {
          if (b.hasAttribute('aria-disabled')) return;
          const right = o === q.right;
          // The answer picked is marked, and the right one is always shown.
          buttons.forEach((other, k) => {
            other.setAttribute('aria-disabled', 'true');
            if (order[k] === q.right) {
              other.classList.add('right');
              other.lastElementChild!.textContent = right ? 'Yes' : 'The answer';
            }
          });
          if (!right) {
            b.classList.add('wrong');
            b.lastElementChild!.textContent = 'Not quite';
          }
          why.textContent = `${right ? 'Yes.' : `Not quite. It is “${q.options[q.right].toLowerCase()}”.`} ${q.why}`;
          why.hidden = false;
        });
        return b;
      });
      options.append(...buttons);
      li.append(ask, options, why);
      list.append(li);
    }
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'link q-reset';
    reset.textContent = 'Try the questions again';
    reset.addEventListener('click', () => this.writeQuiz());
    this.el.quiz.replaceChildren(list, reset);
  }

  private writeMeter(step: JourneyStep) {
    const meter = this.data!.meter;
    const box = this.el.meter;
    box.hidden = !meter || !step.meter;
    if (!meter || !step.meter) return;
    box.querySelector('h3')!.textContent = meter.title;
    const list = box.querySelector('ul')!;
    const share = meter.max ?? 0;
    const of = meter.of ?? 4;
    if (this.meterFor !== this.data || list.children.length !== meter.rows.length) {
      this.meterFor = this.data;
      list.classList.toggle('share', share > 0);
      list.replaceChildren(...meter.rows.map((row) => {
        const li = document.createElement('li');
        li.style.setProperty('--c', row.colour);
        li.innerHTML = `<span class="m-name"><b></b> <small></small></span><span class="m-bar" role="img">${'<i></i>'.repeat(share ? 1 : of)}</span><span class="m-note"></span>`;
        if (!share) li.querySelector<HTMLElement>('.m-bar')!.style.gridTemplateColumns = `repeat(${of}, 1fr)`;
        li.querySelector('b')!.textContent = row.label;
        li.querySelector('small')!.textContent = row.from;
        return li;
      }));
    }
    meter.rows.forEach((row, r) => {
      const [stage, note] = step.meter![row.id] ?? [0, ''];
      const li = list.children[r] as HTMLElement;
      const before = this.filled.get(row.id) ?? stage ?? 0;
      if (share) {
        // A share of the whole: the bar is as long as the share is big. Where the sources give no figure, there is no bar.
        const bar = li.querySelector<HTMLElement>('.m-bar')!;
        bar.hidden = stage === null;
        if (stage !== null) {
          bar.querySelector<HTMLElement>('i')!.style.width = `${Math.max(1.5, (stage / share) * 100).toFixed(1)}%`;
          bar.setAttribute('aria-label', `${stage} in every 100`);
        }
        li.querySelector('.m-note')!.textContent = note;
        return;
      }
      if (stage === null) return;
      [...li.querySelectorAll('i')].forEach((seg, i) => {
        seg.classList.toggle('on', i < stage);
        // A part of the bar that has just filled shows that it did.
        seg.classList.toggle('new', i < stage && i >= before);
      });
      li.querySelector('.m-bar')!.setAttribute('aria-label', `Stage ${stage} of ${of}`);
      li.querySelector('.m-note')!.textContent = note;
      this.filled.set(row.id, stage);
    });
  }

  // ---------- what is drawn over the model ----------

  private clear(group: THREE.Group) {
    for (const child of [...group.children]) {
      group.remove(child);
      dispose(child);
    }
    this.dashed = this.dashed.filter((m) => !m.userData.gone);
  }

  /** A stretch of a route as a line of a given width in pixels. */
  private line(path: Path, from: number, to: number, dotted: boolean, color: number, width: number, opacity: number) {
    const flat: number[] = [];
    for (let i = from; i <= to; i++) flat.push(path.points[i].x, path.points[i].y, path.points[i].z);
    const material = new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false, dashed: dotted, dashSize: 0.45, gapSize: 0.55 });
    const line = new Line2(new LineGeometry().setPositions(flat), material);
    if (dotted) {
      line.computeLineDistances();
      this.dashed.push(material);
    }
    return line;
  }

  /** The lines for one track: the way ahead, and over it the way already come, which grows. */
  private rails(path: Path, track: JourneyTrack, bright: boolean) {
    const pieces = path.pieces(track.from, track.to).map((piece) => {
      this.stepGroup.add(this.line(path, piece.from, piece.to, piece.dotted, PALE, 2.2, 0.5));
      const done = this.line(path, piece.from, piece.to, piece.dotted, TRAIL, 3.6, 0.95);
      done.visible = bright;
      this.stepGroup.add(done);
      return { ...piece, done };
    });
    /** Shows the bright line as far as a point on the route. */
    return (index: number) => {
      for (const piece of pieces) {
        const n = Math.min(Math.max(index - piece.from, 0), piece.to - piece.from);
        piece.done.visible = n > 0;
        piece.done.geometry.instanceCount = n;
      }
    };
  }

  private sphere(color: number, rough: number) {
    return new THREE.Mesh(this.ball, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 }));
  }

  private glow(color = TRAIL) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowMap, color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    sprite.userData.shared = true;
    return sprite;
  }

  /** How big, in the scene, something should be drawn at a place to be easy to see. */
  private sizeAt(at: THREE.Vector3) {
    return Math.min(Math.max(this.atlas.unitsPerPixel(at) * 12, 0.0042), 0.013);
  }

  private actor(track: JourneyTrack): Actor | null {
    if (track.cloud) return this.scatter(track);
    const path = this.paths.get(track.route);
    if (!path) return null;
    const mode = track.mode ?? 'travel';
    if (mode === 'stream') return this.stream(path, track);
    if (mode === 'glow') return this.sweep(path, track);
    return this.traveller(path, track, mode === 'squirts' || mode === 'rest' ? mode : 'travel');
  }

  /** The food itself: it goes from one end of the track to the other, changing as it goes. */
  private traveller(path: Path, track: JourneyTrack, mode: 'travel' | 'squirts' | 'rest'): Actor {
    const show = this.rails(path, track, false);
    const start = path.along[track.from], end = path.along[track.to];
    const moving = mode === 'travel' && end > start;
    const seconds = Math.min(Math.max((end - start) / 0.05, 2.4), 11);

    const first = BLOBS[track.marker] ?? null;
    const last = track.becomes ? BLOBS[track.becomes] ?? first : first;
    const blobs = first || last ? [0, 1, 2, 3].map(() => this.sphere((first ?? last)!.color, (first ?? last)!.rough)) : [];
    const bite = track.marker === 'bite' ? biteOfSandwich() : null;
    const halo = this.glow();
    this.stepGroup.add(halo, ...blobs);
    if (bite) this.stepGroup.add(bite);

    // A little at a time: a small squirt leaves the stomach again and again.
    const squirt = mode === 'squirts' ? this.sphere(BLOBS.chyme.color, BLOBS.chyme.rough) : null;
    if (squirt) this.stepGroup.add(squirt);

    const here = new THREE.Vector3(), tmp = new THREE.Color();
    return {
      update: (t) => {
        const k = moving ? (reducedMotion.matches ? 1 : ease(clamp01((t - 0.8) / seconds))) : mode === 'rest' ? 1 : 0;
        const d = moving ? start + (end - start) * k : start;
        if (moving) this.lead = { route: track.route, distance: d, progress: k };
        path.at(d, here);
        const r = this.sizeAt(here);
        if (moving) show(path.indexAt(d));

        // How far the change from one form to the next has gone.
        const m = !track.becomes ? 0
          : track.during ? smoothstep(path.along[track.during[0]], path.along[track.during[1]], moving ? d : end)
          : smoothstep(0.2, 0.85, moving ? k : 1);
        if (bite) {
          bite.position.copy(here);
          bite.scale.setScalar(r * 1.25 * (1 - m));
          bite.visible = m < 0.98;
        }
        if (blobs.length) {
          const a = first ?? last!, b = last ?? a;
          const grow = bite ? m : 1;
          const size = r * (a.size + (b.size - a.size) * m) * grow;
          const spread = (a.spread + (b.spread - a.spread) * m) * r;
          tmp.setHex(a.color).lerp(new THREE.Color(b.color), m);
          blobs.forEach((blob, i) => {
            // Strung out behind the first one, along the tube.
            path.at(Math.max(d - i * spread, path.along[0]), blob.position);
            blob.scale.setScalar(size * (1 - i * 0.07));
            if (a.flat) {
              // A disc, tipped so that its shape shows.
              blob.scale.y *= a.flat;
              blob.rotation.set(0.5, 0, 0.35);
            }
            blob.visible = grow > 0.02 && (i === 0 || spread > 1e-5);
            const mat = blob.material as THREE.MeshStandardMaterial;
            mat.color.copy(tmp);
            mat.roughness = a.rough + (b.rough - a.rough) * m;
          });
        }
        halo.position.copy(here);
        halo.scale.setScalar(r * 6);
        halo.visible = track.marker !== 'none';

        let looping = false;
        if (squirt) {
          const u = reducedMotion.matches ? 0.5 : (t / 2.2) % 1;
          path.at(start + (end - start) * u, squirt.position);
          squirt.scale.setScalar(r * 0.42 * Math.sin(Math.PI * u));
          show(path.indexAt(start + (end - start) * u));
          looping = !reducedMotion.matches;
        }
        return looping || (moving && k < 1);
      },
    };
  }

  /**
   * Dots all through an organ, for what fills it and has no one place: air in
   * the lungs. They spread out from where they came in, change where they
   * rest, or gather to leave again.
   */
  private scatter(track: JourneyTrack): Actor | null {
    const cloud = this.data?.clouds?.[track.cloud!];
    if (!cloud) return null;
    const mode = track.mode ?? 'rest';
    const first = new THREE.Color(DROPS[track.marker]?.[0] ?? PALE);
    const last = new THREE.Color(DROPS[track.becomes ?? track.marker]?.[0] ?? PALE);
    const count = cloud.points.length / 3;
    const rest = Array.from({ length: count }, (_, i) => new THREE.Vector3().fromArray(cloud.points, i * 3));
    const origin = Array.from({ length: count }, (_, i) => new THREE.Vector3().fromArray(cloud.origins, i * 3));
    const dots = rest.map(() => this.sphere(first.getHex(), 0.35));
    this.stepGroup.add(...dots);
    const still = () => reducedMotion.matches;
    const travel = 2.8, stagger = 1.8;
    return {
      update: (t) => {
        dots.forEach((dot, i) => {
          // They do not all set off at once.
          const k = still() ? 1 : ease(clamp01((t - 0.7 - chance(i + 7) * stagger) / travel));
          let size = 1;
          if (mode === 'spread') {
            dot.position.lerpVectors(origin[i], rest[i], k);
            size = k > 0 ? 0.55 + 0.45 * k : 0;
          } else if (mode === 'gather') {
            dot.position.lerpVectors(rest[i], origin[i], k);
            size = k < 1 ? 1 - 0.55 * k : 0;
          } else {
            dot.position.copy(rest[i]);
            if (mode === 'swap') {
              // One gas goes into the blood where it is, and the other comes out in its place.
              (dot.material as THREE.MeshStandardMaterial).color.copy(first).lerp(last, k);
              size = 1 - 0.75 * Math.sin(Math.PI * k);
            }
          }
          dot.visible = size > 0;
          dot.scale.setScalar(this.sizeAt(dot.position) * 0.3 * size);
        });
        return !still() && t < 0.7 + stagger + travel;
      },
    };
  }

  /** A stream of drops that keeps flowing along the track for as long as the step is on show. */
  private stream(path: Path, track: JourneyTrack): Actor {
    this.rails(path, track, false);
    const colours = DROPS[track.marker] ?? [PALE];
    const source = track.gather ? this.paths.get(track.gather.route) ?? null : null;
    const count = source ? 24 : 11;
    const drops = Array.from({ length: count }, (_, i) => this.sphere(colours[i % colours.length], 0.3));
    this.stepGroup.add(...drops);
    const start = path.along[track.from], end = path.along[track.to];
    const period = source ? 7 : 4;
    // Where each drop sets out from, when the stream is gathered from another route.
    const origins = source
      ? drops.map((_, i) => source.points[Math.round(track.gather!.from + (track.gather!.to - track.gather!.from) * chance(i + 1))])
      : [];
    const entry = path.at(start, new THREE.Vector3());
    return {
      update: (t) => {
        drops.forEach((drop, i) => {
          const u = ((reducedMotion.matches ? 0 : t / period) + i / count + chance(i + 40) * 0.03) % 1;
          if (source) {
            // First from the gut wall to the vein, then along the vein.
            const lead = 0.38;
            if (u < lead) drop.position.lerpVectors(origins[i], entry, ease(u / lead));
            else path.at(start + (end - start) * ((u - lead) / (1 - lead)), drop.position);
          } else {
            path.at(start + (end - start) * u, drop.position);
          }
          drop.scale.setScalar(this.sizeAt(drop.position) * 0.36 * Math.sin(Math.PI * Math.min(1, u * 1.04)) ** 0.5);
        });
        return !reducedMotion.matches;
      },
    };
  }

  /** The whole way lit up, with a light running along it. */
  private sweep(path: Path, track: JourneyTrack): Actor {
    const show = this.rails(path, track, true);
    show(track.to);
    const light = this.glow(0xffe2a6);
    this.stepGroup.add(light);
    const start = path.along[track.from], end = path.along[track.to];
    return {
      update: (t) => {
        const u = reducedMotion.matches ? 1 : ((t - 0.8) / 9) % 1;
        path.at(start + (end - start) * Math.max(u, 0), light.position);
        light.scale.setScalar(this.sizeAt(light.position) * 7);
        return !reducedMotion.matches;
      },
    };
  }

  private tick(now: number) {
    if (!this.data) return false;
    // Dashes keep the same size on screen however far away the camera is.
    if (this.dashed.length) {
      const scale = 1 / (this.atlas.unitsPerPixel(this.atlas.lookingAt) * 9);
      for (const m of this.dashed) m.dashScale = scale;
    }
    const t = (now - this.started) / 1000;
    let moving = false;
    for (const actor of this.actors) if (actor.update(t)) moving = true;
    if (!moving && this.settled === null) this.settled = t;
    if (this.motions.update(t, this.lead)) moving = true;
    // One frame more after the last movement, so that what is drawn is where things came to rest.
    const draw = moving || this.wasMoving;
    this.wasMoving = moving;
    return draw;
  }
}

/** A bite of cheese sandwich: two pieces of bread with cheese between, a corner bitten away. */
function biteOfSandwich() {
  const group = new THREE.Group();
  const bread = new THREE.MeshStandardMaterial({ color: 0xe9cf9b, roughness: 0.95 });
  const crust = new THREE.MeshStandardMaterial({ color: 0xb9813f, roughness: 0.9 });
  const cheese = new THREE.MeshStandardMaterial({ color: 0xf4c53a, roughness: 0.5 });
  const slab = (y: number, h: number, w: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.86), material);
    mesh.position.y = y;
    return mesh;
  };
  group.add(slab(0.34, 0.3, 1.5, bread), slab(0.52, 0.08, 1.52, crust), slab(0, 0.2, 1.62, cheese), slab(-0.34, 0.3, 1.5, bread), slab(-0.52, 0.08, 1.52, crust));
  group.rotation.set(0.35, 0.6, 0.12);
  return group;
}

/** A soft round patch of light. */
function glowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const fade = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, 'rgba(255,255,255,0.55)');
  fade.addColorStop(0.35, 'rgba(255,255,255,0.2)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/** Frees what an object was drawn with, except what the player shares between objects. */
function dispose(object: THREE.Object3D) {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const material = mesh.material as THREE.Material | undefined;
    if (material) {
      material.userData.gone = true;
      material.dispose();
    }
    const geometry = mesh.geometry as THREE.BufferGeometry | undefined;
    if (geometry && !(geometry instanceof THREE.SphereGeometry)) geometry.dispose();
  });
}
