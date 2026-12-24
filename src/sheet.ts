// A panel that slides up from the bottom of a phone screen and is pulled
// taller or shorter by a handle. The handle is also a button, so everything a
// drag does can be done with a tap or a key.

/** Follows a drag up or down that starts on `grip`. `speed` is in pixels a millisecond, down being positive. */
export function pull(grip: HTMLElement, on: { start?(): boolean | void; move(dy: number): void; end(dy: number, speed: number): void }) {
  let from: { id: number; y: number } | null = null;
  let pulling = false;
  let trail: { y: number; t: number }[] = [];

  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || from) return;
    from = { id: e.pointerId, y: e.clientY };
    pulling = false;
    trail = [{ y: e.clientY, t: e.timeStamp }];
    // A quick pull is off the handle before the first move is heard, so the whole page listens.
    addEventListener('pointermove', follow);
    addEventListener('pointerup', stop);
    addEventListener('pointercancel', stop);
  });
  const release = () => {
    from = null;
    removeEventListener('pointermove', follow);
    removeEventListener('pointerup', stop);
    removeEventListener('pointercancel', stop);
  };
  const follow = (e: PointerEvent) => {
    if (from?.id !== e.pointerId) return;
    const dy = e.clientY - from.y;
    if (!pulling) {
      if (Math.abs(dy) < 6) return;
      if (on.start?.() === false) { release(); return; }
      pulling = true;
      grip.setPointerCapture(e.pointerId);
    }
    trail = [...trail.filter((p) => e.timeStamp - p.t < 100), { y: e.clientY, t: e.timeStamp }];
    on.move(dy);
  };
  const stop = (e: PointerEvent) => {
    if (from?.id !== e.pointerId) return;
    const dy = e.clientY - from.y;
    release();
    if (!pulling) return;
    const first = trail[0], last = trail[trail.length - 1];
    on.end(e.type === 'pointercancel' ? 0 : dy, last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0);
    // The click that follows letting go is part of the drag.
    window.setTimeout(() => { pulling = false; }, 0);
  };
  grip.addEventListener('click', (e) => { if (pulling) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}

export class Sheet {
  /** Which of the heights it stands at; -1 is closed. */
  private at = -1;

  constructor(
    private el: HTMLElement,
    private grip: HTMLButtonElement,
    private options: {
      /** The heights it can stand at, in pixels, lowest first. */
      stops(): number[];
      /** Whether pulling it down far enough closes it. */
      closes(): boolean;
      changed(open: boolean): void;
    },
  ) {
    let height = 0;
    pull(grip, {
      start: () => { height = el.offsetHeight; el.dataset.pulled = ''; },
      move: (dy) => {
        const stops = options.stops();
        this.size(Math.min(Math.max(height - dy, 44), stops[stops.length - 1]));
      },
      end: (dy, speed) => {
        delete el.dataset.pulled;
        const stops = options.stops();
        // Where it would come to rest if it kept sliding a little.
        const rest = height - dy - speed * 140;
        if (options.closes() && rest < stops[0] * 0.6) { this.hide(); return; }
        this.show(stops.reduce((best, h, i) => (Math.abs(h - rest) < Math.abs(stops[best] - rest) ? i : best), 0));
      },
    });
    grip.addEventListener('click', () => this.show(this.at + 1 < options.stops().length ? this.at + 1 : 0));
    grip.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') this.show(this.at + 1);
      else if (e.key === 'ArrowDown' && (this.at > 0 || !options.closes())) this.show(this.at - 1);
      else if (e.key === 'ArrowDown') this.hide();
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }

  get open() {
    return this.at >= 0;
  }

  get heights() {
    return this.options.stops();
  }

  /** Which height it stands at, counted from the lowest; -1 when closed. */
  get level() {
    return this.at;
  }

  private size(px: number) {
    this.el.style.setProperty('--h', `${Math.round(px)}px`);
  }

  show(index: number) {
    const stops = this.options.stops();
    this.at = Math.min(Math.max(index, 0), stops.length - 1);
    this.size(stops[this.at]);
    this.el.toggleAttribute('data-open', true);
    this.grip.setAttribute('aria-label', this.at === stops.length - 1 ? 'Make this panel shorter' : 'Make this panel taller');
    this.options.changed(true);
  }

  hide() {
    this.at = -1;
    this.el.toggleAttribute('data-open', false);
    this.options.changed(false);
  }

  /** The screen changed size, so the heights did too. */
  refit() {
    if (this.open) this.show(this.at);
  }
}
