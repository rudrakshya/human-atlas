// A tissue plate: a flat drawing that can be moved and zoomed, with every cell
// of a type picked out when you point at one.
//
// The drawing arrives as two files. The picture is shown as an image. Over it
// lies a small SVG holding only the outlines of the cells, grouped by type;
// those outlines are invisible until one is pointed at, selected or marked.

import { ScrollReader, ease } from './gestures';

const still = matchMedia('(prefers-reduced-motion: reduce)');

export interface PlateType {
  id: string;
  name: string;
  /** CSS colour used when the type is marked. */
  color: string;
}

export interface PlateInfo {
  picture: string;
  outlines: string;
  size: [number, number];
  types: PlateType[];
}

export interface PlateEvents {
  /** Pointer is over a cell of this type (or left it). x and y are viewport pixels. */
  hover(type: string | null, x: number, y: number): void;
  select(type: string | null): void;
  /** The drawing moved, so anything pinned to it must follow. */
  frame(): void;
}

/** A plate that has downloaded and is ready to show. */
export interface LoadedPlate {
  info: PlateInfo;
  image: HTMLImageElement;
  svg: SVGSVGElement;
  groups: Map<string, SVGElement>;
}

const STYLE = `
  :host { position: absolute; inset: 0; }
  svg { display: block; width: 100%; height: 100%; }
  svg * { fill: none; stroke: none; pointer-events: none; }
  [data-type], [data-type] * {
    pointer-events: all; cursor: pointer;
    fill: var(--c); fill-opacity: 0;
    stroke: var(--c); stroke-opacity: 0; stroke-width: 1.5px; vector-effect: non-scaling-stroke; stroke-linejoin: round;
    transition: fill-opacity 0.12s, stroke-opacity 0.12s;
  }
  [data-type][data-marked], [data-type][data-marked] * { fill-opacity: 0.45; stroke-opacity: 0.9; }
  [data-type][data-hover], [data-type][data-hover] * { fill: #f0b03c; stroke: #8a5a00; fill-opacity: 0.4; stroke-opacity: 1; }
  [data-type][data-selected], [data-type][data-selected] * { fill: #f0b03c; stroke: #5c3b00; fill-opacity: 0.62; stroke-opacity: 1; stroke-width: 2px; }
  @media (prefers-reduced-motion: reduce) { [data-type], [data-type] * { transition: none; } }
`;

const SHAPES = 'path, polygon, polyline, rect, circle, ellipse';

/** Removes anything from a parsed drawing that could run or fetch. The pipeline already did; this is the second lock. */
function disarm(svg: SVGSVGElement) {
  for (const el of svg.querySelectorAll('script, foreignObject, iframe, object, embed, image, use, style, a')) el.remove();
  for (const el of svg.querySelectorAll('*')) {
    for (const attr of [...el.attributes]) {
      if (/^on/i.test(attr.name) || /href$/i.test(attr.name) || attr.name === 'style') el.removeAttribute(attr.name);
    }
  }
}

export async function loadPlate(info: PlateInfo): Promise<LoadedPlate> {
  const image = new Image();
  image.alt = '';
  image.draggable = false;
  image.src = info.picture;
  const [text] = await Promise.all([
    fetch(info.outlines).then((res) => {
      if (!res.ok || !res.headers.get('content-type')?.includes('svg')) throw new Error(String(res.status));
      return res.text();
    }),
    image.decode(),
  ]);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement as unknown as SVGSVGElement;
  if (svg.nodeName !== 'svg') throw new Error('The outline file is not a drawing');
  disarm(svg);
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('aria-hidden', 'true');
  for (const type of info.types) {
    const el = svg.querySelector<SVGElement>(`[id="${CSS.escape(type.id)}"]`);
    if (!el) continue;
    el.setAttribute('data-type', type.id);
    el.style.setProperty('--c', type.color);
  }
  // `groups` is filled when the plate is shown, from the copy that lives in the page.
  return { info, image, svg: document.importNode(svg, true), groups: new Map() };
}

export class Plate {
  private sheet = document.createElement('div');
  private layer = document.createElement('div');
  private shadow = this.layer.attachShadow({ mode: 'open' });
  private now: LoadedPlate | null = null;

  /** Top-left corner of the sheet in the host, and pixels per drawing unit. */
  private x = 0;
  private y = 0;
  private k = 1;
  /** The scale the sheet is laid out at; between it and `k` the sheet is stretched. */
  private laid = 1;
  private settle = 0;
  private fit = 1;

  private pointers = new Map<number, { x: number; y: number }>();
  private down: { x: number; y: number; t: number } | null = null;
  private dragging = false;
  private pinch = 0;
  /** The middle of the two fingers, so moving them moves the drawing. */
  private between = { x: 0, y: 0 };
  /** True from a second finger going down until all are up: letting go is then not a tap. */
  private several = false;
  private lastTap = { x: 0, y: 0, at: -Infinity };
  private scrolls = new ScrollReader();
  /** A wheel zoom still on its way: how much is left, and where on screen it is aimed. */
  private glide: { left: number; x: number; y: number; time: number } | null = null;
  private hovered: string | null = null;
  private selected: string | null = null;
  /** The selected point as a share of the sheet's width and height. */
  private anchor = { fx: 0.5, fy: 0.5 };

  constructor(
    private host: HTMLElement,
    private events: PlateEvents,
  ) {
    this.sheet.className = 'sheet';
    host.append(this.sheet);

    host.addEventListener('pointerdown', (e) => this.onDown(e));
    host.addEventListener('pointermove', (e) => this.onMove(e));
    host.addEventListener('pointerup', (e) => this.onUp(e));
    host.addEventListener('pointercancel', (e) => this.onUp(e));
    host.addEventListener('pointerleave', () => this.setHover(null, 0, 0));
    host.addEventListener('wheel', (e) => {
      if (!this.now) return;
      e.preventDefault();
      const asks = this.scrolls.read(e as WheelEvent & { wheelDeltaY?: number }, performance.now());
      if ('zoom' in asks) this.glideTo(asks.zoom, e.clientX, e.clientY, e.ctrlKey || e.metaKey ? 0.025 : 0.05);
      else {
        this.x -= asks.dx;
        this.y -= asks.dy;
        this.setHover(null, 0, 0);
        this.place();
      }
    }, { passive: false });
    this.watchSafariPinch();
    host.addEventListener('keydown', (e) => this.onKey(e));
    new ResizeObserver(() => { if (this.now) this.reset(); }).observe(host);
  }

  get open() {
    return this.now !== null;
  }

  show(plate: LoadedPlate) {
    this.close();
    this.now = plate;
    const style = document.createElement('style');
    style.textContent = STYLE;
    this.shadow.replaceChildren(style, plate.svg);
    plate.groups.clear();
    for (const el of plate.svg.querySelectorAll<SVGElement>('[data-type]')) {
      el.removeAttribute('data-marked');
      el.removeAttribute('data-hover');
      el.removeAttribute('data-selected');
      plate.groups.set(el.dataset.type!, el);
    }
    this.sheet.replaceChildren(plate.image, this.layer);
    this.host.hidden = false;
    this.reset();
  }

  close() {
    if (!this.now) return;
    this.select(null);
    this.setHover(null, 0, 0);
    this.now = null;
    this.host.hidden = true;
    this.sheet.replaceChildren();
    this.shadow.replaceChildren();
  }

  // ---------- what is picked out ----------

  get selection() {
    return this.selected;
  }

  /** Selects a cell type. With a point, the label line starts there instead of at the type's first cell. */
  select(type: string | null, at?: { x: number; y: number }) {
    if (!this.now) return;
    const next = type && this.now.groups.has(type) ? type : null;
    const prev = this.selected;
    if (prev) this.now.groups.get(prev)?.removeAttribute('data-selected');
    this.selected = next;
    if (next) {
      const el = this.now.groups.get(next)!;
      el.setAttribute('data-selected', '');
      const r = this.sheet.getBoundingClientRect();
      const c = at ?? this.centreOf(el);
      this.anchor = { fx: (c.x - r.left) / r.width, fy: (c.y - r.top) / r.height };
    }
    if (prev !== next) this.events.select(next);
    else this.events.frame();
  }

  /** Tints every cell of a type in its own colour, or stops. */
  setMarked(type: string, on: boolean) {
    this.now?.groups.get(type)?.toggleAttribute('data-marked', on);
  }

  /** Where the selected point is on screen, in viewport pixels. */
  anchorOnScreen(): { x: number; y: number } | null {
    if (!this.now || !this.selected) return null;
    const r = this.sheet.getBoundingClientRect();
    const host = this.host.getBoundingClientRect();
    const x = r.left + this.anchor.fx * r.width, y = r.top + this.anchor.fy * r.height;
    if (x < host.left || x > host.right || y < host.top || y > host.bottom) return null;
    return { x, y };
  }

  /** The middle of the first drawn cell of a type, in viewport pixels. */
  private centreOf(el: SVGElement) {
    const first = el.matches(SHAPES) ? el : el.querySelector(SHAPES) ?? el;
    const r = first.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  private typeAt(e: Event): string | null {
    const target = e.composedPath()[0];
    return target instanceof Element ? (target.closest('[data-type]') as SVGElement | null)?.dataset.type ?? null : null;
  }

  private setHover(type: string | null, x: number, y: number) {
    if (type !== this.hovered) {
      if (this.hovered) this.now?.groups.get(this.hovered)?.removeAttribute('data-hover');
      this.hovered = type;
      if (type) this.now?.groups.get(type)?.setAttribute('data-hover', '');
    }
    this.events.hover(type, x, y);
  }

  // ---------- moving and zooming ----------

  /** Pixels at the edges that panels cover on a small screen; null on a large one. */
  private inset: { left: number; top: number; right: number; bottom: number } | null = null;

  /** Tells the drawing how much of a small screen is covered. It is fitted again unless the user has moved it. */
  setInsets(inset: { left: number; top: number; right: number; bottom: number } | null) {
    const same = JSON.stringify(inset) === JSON.stringify(this.inset);
    const untouched = this.now && this.home.k === this.k && this.home.x === this.x && this.home.y === this.y;
    this.inset = inset;
    if (!same && untouched) this.reset();
  }

  /** Where the last fit put the drawing. */
  private home = { x: 0, y: 0, k: 0 };

  /** The part of the host the drawing should sit in, clear of the panels. */
  private room() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const i = this.inset;
    const [left, right, top, bottom] = i ? [i.left + 12, i.right + 12, i.top + 12, i.bottom + 12] : [322, 40, 92, 76];
    return { left, top, width: Math.max(w - left - right, 80), height: Math.max(h - top - bottom, 80) };
  }

  /** Fits the whole drawing in view. */
  reset() {
    if (!this.now) return;
    this.glide = null;
    const [w, h] = this.now.info.size;
    const room = this.room();
    this.fit = Math.min(room.width / w, room.height / h);
    this.k = this.fit;
    this.x = room.left + (room.width - w * this.k) / 2;
    this.y = room.top + (room.height - h * this.k) / 2;
    this.place(true);
    this.home = { x: this.x, y: this.y, k: this.k };
  }

  zoom(factor: number) {
    const r = this.host.getBoundingClientRect();
    const room = this.room();
    this.glideTo(Math.log(factor), r.left + room.left + room.width / 2, r.top + room.top + room.height / 2);
  }

  /** Brings every cell of a type into view. */
  focus(type: string) {
    const el = this.now?.groups.get(type);
    if (!el || !this.now) return;
    const sheet = this.sheet.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    // The type's box in drawing units.
    const scale = sheet.width / this.now.info.size[0];
    const box = { x: (r.left - sheet.left) / scale, y: (r.top - sheet.top) / scale, w: r.width / scale, h: r.height / scale };
    const room = this.room();
    this.k = Math.min(Math.max(Math.min(room.width / box.w, room.height / box.h) * 0.7, this.fit), this.fit * 8);
    this.x = room.left + room.width / 2 - (box.x + box.w / 2) * this.k;
    this.y = room.top + room.height / 2 - (box.y + box.h / 2) * this.k;
    this.place();
  }

  /** Slides the drawing by so many pixels. */
  panBy(dx: number, dy: number) {
    this.x += dx;
    this.y += dy;
    this.sheet.classList.add('gliding');
    this.place();
    window.setTimeout(() => {
      this.sheet.classList.remove('gliding');
      this.events.frame();
    }, 260);
  }

  /** Zooms over a few frames instead of all at once. */
  private glideTo(amount: number, x: number, y: number, time = 0.07) {
    const left = (this.glide?.left ?? 0) + amount;
    if (still.matches) { this.glide = null; this.zoomAt(Math.exp(left), x, y); return; }
    const running = this.glide !== null;
    this.glide = { left, x, y, time };
    if (running) return;
    let last = performance.now();
    const step = () => {
      const g = this.glide;
      if (!g || !this.now) { this.glide = null; return; }
      const now = performance.now();
      const part = Math.abs(g.left) < 0.004 ? g.left : g.left * ease(Math.min((now - last) / 1000, 0.1), g.time);
      last = now;
      this.zoomAt(Math.exp(part), g.x, g.y);
      if (part === g.left) { this.glide = null; return; }
      g.left -= part;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /** Safari on a Mac reports a trackpad pinch with events of its own. */
  private watchSafariPinch() {
    type Pinch = UIEvent & { scale: number; clientX: number; clientY: number };
    let scale = 1;
    const on = (name: string, run: (e: Pinch) => void) =>
      this.host.addEventListener(name, (e) => { e.preventDefault(); if (this.now && !this.pointers.size) run(e as Pinch); }, { passive: false });
    on('gesturestart', () => { scale = 1; });
    on('gesturechange', (e) => {
      if (!(e.scale > 0)) return;
      this.zoomAt((e.scale / scale) ** 1.3, e.clientX, e.clientY);
      scale = e.scale;
    });
    on('gestureend', () => {});
  }

  private zoomAt(factor: number, clientX: number, clientY: number) {
    if (!this.now) return;
    const r = this.host.getBoundingClientRect();
    const px = clientX - r.left, py = clientY - r.top;
    const next = Math.min(Math.max(this.k * factor, this.fit * 0.6), this.fit * 8);
    const ratio = next / this.k;
    this.x = px - (px - this.x) * ratio;
    this.y = py - (py - this.y) * ratio;
    this.k = next;
    this.place();
  }

  /**
   * Moves the sheet. While zooming it is only stretched, which is instant;
   * shortly after the last change it is laid out at its true size, so the
   * browser redraws the picture sharp.
   */
  private place(now = false) {
    if (!this.now) return;
    // Keep some of the drawing on screen.
    const [w, h] = this.now.info.size;
    const hw = this.host.clientWidth, hh = this.host.clientHeight;
    this.x = Math.min(Math.max(this.x, 80 - w * this.k), hw - 80);
    this.y = Math.min(Math.max(this.y, 80 - h * this.k), hh - 80);

    clearTimeout(this.settle);
    if (now) this.layout();
    else this.settle = window.setTimeout(() => this.layout(), 180);
    this.sheet.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.k / this.laid})`;
    this.events.frame();
  }

  private layout() {
    if (!this.now) return;
    const [w, h] = this.now.info.size;
    this.laid = this.k;
    this.sheet.style.width = `${w * this.k}px`;
    this.sheet.style.height = `${h * this.k}px`;
    this.sheet.style.transform = `translate(${this.x}px, ${this.y}px)`;
  }

  // ---------- input ----------

  private onDown(e: PointerEvent) {
    if (!this.now) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1) this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    else {
      this.down = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = Math.hypot(a.x - b.x, a.y - b.y);
      this.between = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.several = true;
    }
    this.glide = null;
    this.host.setPointerCapture(e.pointerId);
  }

  private onMove(e: PointerEvent) {
    if (!this.now) return;
    const last = this.pointers.get(e.pointerId);
    if (!last) {
      if (e.pointerType === 'mouse') this.setHover(this.typeAt(e), e.clientX, e.clientY);
      return;
    }
    if (this.pointers.size === 2) {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...this.pointers.values()];
      const span = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      this.x += mid.x - this.between.x;
      this.y += mid.y - this.between.y;
      this.between = mid;
      if (this.pinch > 0) this.zoomAt((span / this.pinch) ** 1.15, mid.x, mid.y);
      this.pinch = span;
      this.dragging = true;
      return;
    }
    if (!this.dragging && this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) {
      this.dragging = true;
      this.host.classList.add('dragging');
      this.setHover(null, 0, 0);
    }
    if (this.dragging) {
      this.x += e.clientX - last.x;
      this.y += e.clientY - last.y;
      this.place();
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  private onUp(e: PointerEvent) {
    if (!this.pointers.delete(e.pointerId)) return;
    if (this.pointers.size) return;
    const pinched = this.several;
    this.several = false;
    const wasClick = e.type === 'pointerup' && !pinched && this.down && !this.dragging && performance.now() - this.down.t < 600;
    this.down = null;
    this.dragging = false;
    this.host.classList.remove('dragging');
    if (!wasClick || !this.now) return;
    const now = performance.now(), last = this.lastTap;
    const twice = now - last.at < 350 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24;
    this.lastTap = { x: e.clientX, y: e.clientY, at: twice ? -Infinity : now };
    if (twice) { this.glideTo(Math.log(2.2), e.clientX, e.clientY, 0.11); return; }
    // The pointer is captured by the host, so look up what lies under it.
    const under = this.shadow.elementFromPoint(e.clientX, e.clientY);
    const type = (under?.closest('[data-type]') as SVGElement | null)?.dataset.type ?? null;
    this.select(type, type ? { x: e.clientX, y: e.clientY } : undefined);
  }

  private onKey(e: KeyboardEvent) {
    if (!this.now) return;
    const step = 60;
    if (e.key === 'ArrowLeft') this.x += step;
    else if (e.key === 'ArrowRight') this.x -= step;
    else if (e.key === 'ArrowUp') this.y += step;
    else if (e.key === 'ArrowDown') this.y -= step;
    else if (e.key === '+' || e.key === '=') { this.zoom(1.25); e.preventDefault(); return; }
    else if (e.key === '-') { this.zoom(0.8); e.preventDefault(); return; }
    else return;
    e.preventDefault();
    this.place();
  }
}
