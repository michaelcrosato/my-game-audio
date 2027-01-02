// The sound wakes at the player's first tap, key or controller button (engine/wake.mjs), on a page made up here.
// tools/pad_test.mjs checks it in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onInput } from '../engine/wake.mjs';

// a page: its listeners, its frames (each runs when told to), and its controllers
function page({ pads = [], active = true } = {}) {
  const on = {}, frames = new Map();
  let id = 0;
  return {
    document: {}, on, frames, pads, seen: 0,
    navigator: { userActivation: { hasBeenActive: active }, getGamepads() { return pads; } },
    addEventListener: (kind, fn) => (on[kind] ??= new Set()).add(fn),
    removeEventListener: (kind, fn) => on[kind]?.delete(fn),
    requestAnimationFrame: (fn) => (frames.set(++id, fn), id),
    cancelAnimationFrame: (k) => frames.delete(k),
    fire(kind) { for (const fn of on[kind] ?? []) fn(); },
    frame() { const all = [...frames.values()]; frames.clear(); for (const fn of all) fn(); },
    listeners: () => Object.values(on).reduce((n, s) => n + s.size, 0),
  };
}
const pad = (...down) => ({ buttons: Array.from({ length: 18 }, (_, i) => ({ pressed: down.includes(i), value: +down.includes(i) })) });

test('a tap and a key, until it is told to stop', () => {
  const p = page();
  let n = 0;
  const stop = onInput(() => n++, p);
  for (const kind of ['pointerup', 'click', 'keydown', 'touchend']) p.fire(kind);
  assert.equal(n, 4);
  assert.equal(p.frames.size, 0, 'no controller, and so nothing to read at each frame');
  stop();
  p.fire('keydown');
  assert.deepEqual([n, p.listeners(), p.frames.size], [4, 0, 0]);
});

test('a controller\'s button, once as it goes down', () => {
  const p = page();
  let n = 0;
  const stop = onInput(() => n++, p);
  // a browser shows a controller at its first press: the button is down already
  p.pads.push(null, pad(0));
  p.fire('gamepadconnected');
  assert.equal(n, 1);
  p.frame();
  p.frame();
  assert.equal(n, 1, 'held');
  p.pads[1] = pad();
  p.frame();
  p.pads[1] = pad(9);
  p.frame();
  assert.equal(n, 2);
  p.fire('gamepadconnected');
  assert.equal(p.frames.size, 1, 'one reading a frame');
  stop();
  assert.deepEqual([p.listeners(), p.frames.size], [0, 0]);
});

test('where a controller\'s button does not count with the browser, it asks for nothing', () => {
  const p = page({ pads: [pad(0)], active: false });
  let n = 0;
  onInput(() => n++, p);
  p.frame();
  assert.equal(n, 0);
  p.fire('keydown');
  assert.equal(n, 1);
});

test('a page that may not read controllers, and no page at all', () => {
  const p = page();
  p.navigator.getGamepads = () => { throw new Error('Access to the feature "gamepad" is disallowed by permissions policy.'); };
  let n = 0;
  onInput(() => n++, p);
  p.fire('gamepadconnected');
  p.fire('click');
  assert.equal(n, 1);
  assert.equal(typeof onInput(() => n++, {}), 'function');
});
