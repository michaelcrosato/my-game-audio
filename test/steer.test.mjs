// A controller's and a remote's presses in the studio (web/steer.mjs), without a browser. tools/pad_test.mjs drives the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGAIN, isTv, padFamily, padStep, readable, remoteAsks, slideStep, towards } from '../web/steer.mjs';

const DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
// a pad with these buttons down: numbers, or { number: value } for a trigger on its way
const pad = (down = [], axes = [0, 0, 0, 0], rest = {}) => ({
  id: DUALSENSE, mapping: 'standard', connected: true, axes,
  buttons: Array.from({ length: 18 }, (_, i) => {
    const value = Array.isArray(down) ? (down.includes(i) ? 1 : 0) : down[i] ?? 0;
    return { pressed: value > 0, value };
  }),
  ...rest,
});
// the frames of a pad in turn, [ms, pad]: everything they ask for
const play = (frames, repeats) => {
  const asks = [];
  let state = null;
  for (const [t, ...pads] of frames) {
    state = padStep(state, pads, t, repeats);
    for (const a of state.asks) asks.push(`${a.what}${a.again ? ' again' : ''}`);
  }
  return asks;
};

test('each button of a DualSense asks once as it goes down', () => {
  const names = { 0: 'press', 1: 'back', 2: 'pause', 3: 'tune', 4: 'before', 5: 'after', 6: 'pageUp', 7: 'pageDown', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
  for (const [i, what] of Object.entries(names)) assert.deepEqual(play([[0, pad()], [16, pad([+i])], [32, pad([+i])], [48, pad()]]), [what]);
  // two pads work the page together
  assert.deepEqual(play([[0, pad(), pad()], [16, pad([0]), pad([13])]]).sort(), ['down', 'press']);
  // the sticks' own buttons, the touchpad and PS ask for nothing
  assert.deepEqual(play([[0, pad()], [16, pad([10, 11, 16, 17])], [700, pad([16])]]), []);
});

test('a held direction comes again after a moment, and a held button does not', () => {
  const held = (i) => Array.from({ length: 61 }, (_, k) => [k * 16, pad([i])]); // 0.96 s
  const down = play(held(13));
  assert.equal(down[0], 'down');
  assert.ok(down.length >= 5 && down.length <= 7 && down.slice(1).every((x) => x === 'down again'), down.join());
  assert.deepEqual(play(held(0)), ['press']);
  assert.deepEqual(play(held(2)), ['pause']);
  assert.ok(play(held(2), new Set([...AGAIN, 'pause'])).length > 3, 'Square deletes again and again on the keyboard');
});

test('the left stick is a D-pad on its stronger axis, and a trigger counts past half way', () => {
  assert.deepEqual(play([[0, pad([], [0.3, 0.2, 0, 0])], [16, pad([], [0.7, 0.6, 0, 0])], [32, pad([], [0.4, 0.1, 0, 0])], [48, pad([], [0.2, 0, 0, 0])], [64, pad([], [0.4, 0, 0, 0])]]), ['right']);
  assert.deepEqual(play([[0, pad([], [0, -1, 0, 0])]]), ['up']);
  // the D-pad and the stick at once are one direction
  assert.deepEqual(play([[0, pad([13], [0, 1, 0, 0])], [16, pad([], [0, 1, 0, 0])]]), ['down']);
  assert.deepEqual(play([[0, pad({ 7: 0.3 })], [16, pad({ 7: 0.8 })]]), ['pageDown']);
  assert.equal(padStep(null, [pad([], [0, 0, 0, 0.1])], 0).scroll, 0);
  assert.equal(padStep(null, [pad([], [0, 0, 0, -1])], 0).scroll, -1);
  assert.ok(Math.abs(padStep(null, [pad([], [0, 0, 0, 0.6])], 0).scroll - 0.5) < 1e-9);
});

test('Create asks for the search as it comes up; with Options, and PS, it is the host\'s', () => {
  assert.deepEqual(play([[0, pad([8])], [100, pad([8])], [200, pad()]]), ['search']);
  for (const order of [[[8], [8, 9], [9], []], [[9], [8, 9], [8], []], [[8, 9], [8, 9], [8], []], [[8], [8, 9], []]]) {
    assert.deepEqual(play(order.map((down, i) => [i * 500, pad(down)])), [], JSON.stringify(order));
  }
  // and counts again once both have come up
  assert.deepEqual(play([[0, pad([8, 9])], [900, pad()], [1000, pad([8])], [1100, pad()]]), ['search']);
  assert.deepEqual(play([[0, pad([9])], [100, pad()], [200, pad([16])], [900, pad()]]), []);
});

test('only a pad whose buttons are where they should be is read', () => {
  const android = 'Mozilla/5.0 (Linux; Android 12; TV) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36';
  assert.ok(readable(pad()));
  assert.ok(!readable(pad([], [0, 0, 0, 0], { mapping: '' })) && !readable(null) && !readable(pad([], [0, 0, 0, 0], { connected: false })));
  assert.ok(readable(pad([], [0, 0, 0, 0], { mapping: '' }), android));
  assert.ok(!readable({ mapping: '', connected: true, buttons: Array(12).fill({}), axes: [0, 1] }, android), 'a wheel');
  assert.deepEqual([DUALSENSE, '054c-0ce6-DualSense', 'Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', undefined].map(padFamily), ['ps', 'ps', 'xbox', 'xbox']);
});

test('the remotes of Samsung, LG and Fire TV, by name or by number', () => {
  const by = (o) => remoteAsks(o);
  assert.deepEqual(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'MediaPlayPause', 'GoBack', 'Escape'].map((key) => by({ key })), ['up', 'down', 'left', 'right', 'press', 'pause', 'back', 'back']);
  // keys without a name, as some of those browsers give them
  const code = (n) => by({ key: 'Unidentified', keyCode: n });
  assert.deepEqual([37, 38, 39, 40, 13].map(code), ['left', 'up', 'right', 'down', 'press']);
  assert.deepEqual([10009, 461, 4].map(code), ['back', 'back', 'back']);
  assert.deepEqual([10252, 179, 415, 19, 413].map(code), ['pause', 'pause', 'resume', 'hold', 'stop']);
  assert.deepEqual([412, 417, 227, 228, 427, 428].map(code), ['before', 'after', 'before', 'after', 'pageUp', 'pageDown']);
  // a letter, a digit and the names every object has are no remote's
  assert.deepEqual([{ key: 'a', keyCode: 65 }, { key: '5', keyCode: 53 }, { key: 'constructor' }, { key: 'Tab', keyCode: 9 }].map(by), [null, null, null, null]);
});

test('a TV by what its browser says of itself', () => {
  for (const agent of [
    'Mozilla/5.0 (Linux; Android 12; Chromecast Build/STTE; wv) AppleWebKit/537.36 Version/4.0 Chrome/150.0.0.0 Safari/537.36 52in1TV/0.1',
    'Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.5) AppleWebKit/537.36 (KHTML, like Gecko) 85.0.4183.93/6.5 TV Safari/537.36',
    'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.128 Safari/537.36 WebAppManager',
    'Mozilla/5.0 (Linux; Android 9; AFTKA Build/PS7633) AppleWebKit/537.36 (KHTML, like Gecko) Silk/120.1 like Chrome/120.0 Safari/537.36',
    'Mozilla/5.0 (Linux; Android 10; BRAVIA 4K UR2) AppleWebKit/537.36 Chrome/149.0.0.0 Safari/537.36',
  ]) assert.ok(isTv(agent), agent);
  for (const agent of [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15',
    'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 Chrome/153.0.0.0 Mobile Safari/537.36',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Version/27.0 Mobile/15E148 Safari/604.1',
  ]) assert.ok(!isTv(agent), agent);
  // one that says nothing of itself: an Android with nothing to point with is a TV's box, a computer with none has a keyboard
  const box = 'Mozilla/5.0 (Linux; Android 11; MXQ-4K) AppleWebKit/537.36 Chrome/138.0.0.0 Safari/537.36';
  assert.deepEqual([isTv(box, true), isTv(box), isTv('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/153.0.0.0 Safari/537.36', true)], [true, false, false]);
});

const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
const grid = (rows) => rows.flatMap((row, y) => row.map(([name, left, width, height = 40]) => ({ name, box: box(left, y * 60 + (44 - height) / 2, width, height) })));
const from = (items, name, way) => {
  const at = items.find((x) => x.name === name);
  return towards(at.box, items.filter((x) => x !== at), way)?.name ?? null;
};

test('a press goes to the nearest that way, and the end of a row is an end', () => {
  const items = grid([[['a', 0, 50], ['b', 60, 200], ['c', 270, 50, 36]], [['d', 0, 50], ['e', 270, 50]], [['f', 0, 320]]]);
  assert.deepEqual(['a', 'b', 'c'].map((x) => from(items, x, 'right')), ['b', 'c', null]);
  assert.deepEqual(['a', 'b', 'c'].map((x) => from(items, x, 'left')), [null, 'a', 'b']);
  assert.deepEqual(['a', 'c', 'd', 'e', 'f'].map((x) => from(items, x, 'down')), ['d', 'e', 'f', 'f', null]);
  assert.deepEqual(['a', 'd', 'e', 'f'].map((x) => from(items, x, 'up')), [null, 'a', 'c', 'd']);
  // one a little lower in the same row is not below
  assert.equal(from(grid([[['tall', 0, 50, 44], ['low', 60, 50, 36]]]), 'tall', 'down'), null);
});

test('down keeps to its column of cards, and crosses over where the column ends', () => {
  const items = [
    { name: 'a1', box: box(0, 0, 80, 40) }, { name: 'a2', box: box(0, 120, 80, 40) },
    { name: 'b1', box: box(300, 0, 80, 40) }, { name: 'b2', box: box(300, 60, 80, 40) }, { name: 'b3', box: box(300, 300, 80, 40) },
  ];
  assert.equal(from(items, 'a1', 'down'), 'a2'); // b2 is nearer, and in another card
  assert.equal(from(items, 'a2', 'down'), 'b3');
  assert.equal(from(items, 'b3', 'up'), 'b2');
});

test('down from a row\'s button reaches the wide slider under it before the next row, whatever the width of the screen', () => {
  for (const width of [800, 1100, 1800]) {
    const items = [
      { name: 'play', box: box(50, 100, 44, 44) }, { name: 'tune', box: box(width - 70, 104, 60, 36) },
      { name: 'slider', box: box(107, 160, width - 300, 32) }, { name: 'ending', box: box(width - 170, 158, 160, 36) },
      { name: 'next play', box: box(50, 215, 44, 44) }, { name: 'next tune', box: box(width - 70, 219, 60, 36) },
    ];
    assert.deepEqual([from(items, 'play', 'down'), from(items, 'tune', 'down'), from(items, 'next play', 'up')], ['slider', 'ending', 'slider'], `${width}`);
  }
});

test('a slider moves by its own steps, or by a twentieth where those are many', () => {
  assert.equal(slideStep(0, 1, 0.01), 0.05);
  assert.equal(slideStep(50, 150, 5), 5);
  assert.equal(slideStep(-24, 12, 1), 1);
  assert.equal(slideStep(-1, 1, 0.05), 0.05);
  assert.equal(slideStep(0, 1000, 1), 50);
});
