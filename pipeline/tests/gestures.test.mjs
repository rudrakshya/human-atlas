// Tests for what scrolls and pinches mean, and the sums behind moving the view.
// The events are the shapes browsers really send, worked out from the source of
// Chromium (web_input_event_builders_mac.mm, touchpad_pinch_event_queue.cc)
// and WebKit (WebEventFactory.mm).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOTCH, ScrollReader, ease, fitBox, fromWheel, keepInside, meaning, scaleAbout } from '../../src/gestures.ts';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
const scroll = (o) => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, metaKey: false, ...o });

const WHEELS = {
  'Chrome on Windows, one notch': scroll({ deltaY: 100, wheelDeltaY: -120 }),
  'Chrome on a Mac, one slow notch': scroll({ deltaY: 4.000244140625, wheelDeltaY: -120 }),
  'Safari on a Mac, one slow notch': scroll({ deltaY: 4.000244140625, wheelDeltaY: -12 }),
  'Firefox, three lines': scroll({ deltaY: 3, deltaMode: 1, wheelDeltaY: -120 }),
  'Chrome with the page at 110%': scroll({ deltaY: 100 / 1.1, wheelDeltaY: -109 }),
};

test('a wheel is recognised in every browser, and one notch is about one step', () => {
  for (const [name, e] of Object.entries(WHEELS)) {
    assert.ok(fromWheel(e), name);
    near(new ScrollReader().read(e, 0).zoom / -NOTCH, 1, 0.1);
  }
});

test('five notches come five times closer', () => {
  const reader = new ScrollReader();
  let zoom = 0;
  for (let i = 0; i < 5; i++) zoom += reader.read(scroll({ deltaY: -100, wheelDeltaY: 120 }), i * 60).zoom;
  near(Math.exp(zoom), 5);
});

test('a trackpad slide moves the view by the pixels slid', () => {
  for (const e of [scroll({ deltaY: 7, wheelDeltaY: -21 }), scroll({ deltaY: 40, wheelDeltaY: -120 }), scroll({ deltaX: 12, wheelDeltaY: 0 }), scroll({ deltaX: 3, deltaY: 90, wheelDeltaY: -270 })]) {
    assert.ok(!fromWheel(e));
    assert.deepEqual(new ScrollReader().read(e, 0), { dx: e.deltaX, dy: e.deltaY });
  }
});

test('a pinch follows the fingers, though Chrome labels each step a full wheel notch', () => {
  const reader = new ScrollReader();
  let zoom = 0;
  // Fingers spread to twice the distance in 40 steps.
  for (let i = 0; i < 40; i++) zoom += reader.read(scroll({ deltaY: (-100 * Math.log(2)) / 40, wheelDeltaY: 120, ctrlKey: true }), i * 16).zoom;
  const closer = Math.exp(zoom);
  assert.ok(closer > 2 && closer < 3, `${closer} times closer`);
});

test('a wheel turned with Ctrl held still zooms by notches', () => {
  near(new ScrollReader().read(scroll({ deltaY: -100, wheelDeltaY: 120, ctrlKey: true }), 0).zoom, NOTCH);
});

test('Cmd turns a slide into a zoom', () => {
  assert.ok(meaning(scroll({ deltaY: -10, wheelDeltaY: 30, metaKey: true }), false).zoom > 0);
});

test('a slide keeps its kind until it stops', () => {
  const reader = new ScrollReader();
  reader.read(scroll({ deltaY: 6, wheelDeltaY: -18 }), 0);
  assert.ok('dx' in reader.read(scroll({ deltaY: 100, wheelDeltaY: -120 }), 50));
  assert.ok('zoom' in reader.read(scroll({ deltaY: 100, wheelDeltaY: -120 }), 500));
});

test('one huge event cannot zoom more than three notches', () => {
  near(new ScrollReader().read(scroll({ deltaY: -5000, wheelDeltaY: 6000 }), 0).zoom, 3 * NOTCH);
});

test('zooming towards a spot leaves that spot where it is on screen', () => {
  const eye = [0.3, 1.2, 4], target = [0, 1, 0], spot = [0.4, 1.5, 0.2];
  const project = (from, to) => {
    // The spot's direction seen from the eye, measured against the direction of view.
    const d = [0, 1, 2].map((k) => to[k] - from[k]);
    const l = Math.hypot(...d);
    return d.map((v) => v / l);
  };
  for (const factor of [0.2, 0.7, 1.8]) {
    const e2 = scaleAbout(eye, spot, factor), t2 = scaleAbout(target, spot, factor);
    project(e2, spot).forEach((v, k) => near(v, project(eye, spot)[k]));
    project(e2, t2).forEach((v, k) => near(v, project(eye, target)[k]));
  }
});

test('the view cannot leave the model behind', () => {
  assert.deepEqual(keepInside([9, 0.5, -9], [0, 0, 0], [1, 1, 1]), [1, 0.5, 0]);
  assert.deepEqual(keepInside([9, 0.5, -9], [0, 0, 0], [1, 1, 1], 0.5), [1.5, 0.5, -0.5]);
});

test('gliding covers the same way at any frame rate', () => {
  const left = (fps) => { let l = 1; for (let i = 0; i < fps / 10; i++) l *= 1 - ease(1 / fps, 0.05); return l; };
  near(left(60), left(120));
  assert.ok(left(60) < 0.15);
});

test('a fitted box is wholly in view, and touches an edge of it', () => {
  const min = [-1, -2, -0.5], max = [1, 2, 0.5];
  const d = fitBox(min, max, [0, 0, 1], 0.2, 0.4);
  // The nearest face is half a unit closer than the middle of the box.
  near(d, 0.5 + Math.max(1 / 0.2, 2 / 0.4));
});
