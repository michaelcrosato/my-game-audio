// npm run pad:test: the studio with a controller alone, and with a TV's remote alone, in headless Chromium (web/pad.js). About a
// minute. There is no controller here: the page is given a made-up DualSense, laid out as the Gamepad API says, and a press of it
// is a button down for a few frames. A remote's keys are a keyboard's. Chromium keeps its own rule for sound here (none before a
// press), which tools/page_test.mjs turns off. It checks:
//   1. from the start of every view, at the size of a TV, a desktop and a phone, directions alone reach every control and come
//      back from it; and held down, they walk through a view from its top to its foot, and back to the tabs;
//   2. the DualSense plays a loop, turns its intensity, pauses it, tunes it, comes back, picks from a list, writes with the
//      keyboard on the screen, goes through the views, and leaves PS, and Create with Options, to the page around it;
//   3. the remote does the same in a frame on another origin's page, as 52in1 runs its games: its Back, a step back in the
//      history, closes, goes to the start, then to the view before, and then leaves;
//   4. the sound wakes at the first key or button in a page that never calls unlock(), and where a browser does not count a
//      controller's button, the page says what to do;
//   5. what an agent who tried to break it broke: a pause that undid itself, a second press that ended the blind test, a tap that
//      typed the letter beside, a slider that stayed in hand, a song that came late, and the like.
// usage: node tools/pad_test.mjs (CHROME=/path/to/chrome to use another browser)
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
execFileSync('node', ['tools/build.mjs'], { cwd: root, stdio: 'ignore' });
const { build, serve } = await import('../web/build.mjs');
const srv = await serve(0, await build({ out: null })), url = `http://localhost:${srv.address().port}/`;
const site = await serve(0, await build({ out: null, site: true }));
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const TV = 'Mozilla/5.0 (Linux; Android 12; Chromecast; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/150.0.0.0 Safari/537.36 52in1TV/0.1';
const BUTTONS = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, create: 8, options: 9, up: 12, down: 13, left: 14, right: 15, ps: 16 };

const problems = [];
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed++;
};
const dualsense = () => {
  const pad = {
    id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 })),
  };
  window.pad = pad;
  Navigator.prototype.getGamepads = () => [pad, null, null, null];
};
async function open({ pad = false, agent, width = 960, height = 540, address = url } = {}) {
  const page = await (await browser.newContext({ viewport: { width, height }, userAgent: agent })).newPage();
  await page.route(/^https:\/\/fonts\./, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/AudioContext was not allowed to start/.test(m.text()) && problems.push(`${m.type()}: ${m.text()} (${m.location().url})`));
  if (pad) await page.addInitScript(dualsense);
  await page.goto(address);
  if (address === url) await page.waitForFunction(() => window.demo?.pad);
  return page;
}
// one or more buttons down for MS, then up
const press = (page, names, ms = 50) => page.evaluate(async ([list, ms]) => {
  const wait = (t) => new Promise((r) => setTimeout(r, t));
  for (const i of list) Object.assign(window.pad.buttons[i], { pressed: true, value: 1 });
  await wait(ms);
  for (const i of list) Object.assign(window.pad.buttons[i], { pressed: false, value: 0 });
  await wait(50);
}, [names.split('+').map((n) => BUTTONS[n]), ms]);
const presses = async (page, names) => {
  for (const n of names.split(' ')) await press(page, n);
};
// Playwright's own evaluate() counts as a press of the player's, and lets a page sound: what has to be seen without one is asked
// over the protocol. And what Chromium does itself as a page reads a real controller with a button down: the press counts
const quietly = async (page, expression, userGesture = false) => {
  const cdp = page.cdp ??= await page.context().newCDPSession(page);
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', { expression, userGesture, returnByValue: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
};
const until = async (page, expression, ms = 30000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await page.waitForTimeout(50)) if (await quietly(page, expression)) return true;
  return false;
};
const down = (page, name, on) => quietly(page, `Object.assign(pad.buttons[${BUTTONS[name]}], { pressed: ${on}, value: ${+on} }); 0`, on && page.counts);
const pressQuietly = async (page, name) => {
  await down(page, name, true);
  await page.waitForTimeout(60);
  await down(page, name, false);
  await page.waitForTimeout(60);
};
const at = (page) => page.evaluate(() => {
  const el = document.activeElement;
  return el.id || (el.closest('.it') ? `${el.closest('.it').dataset.loop ?? el.closest('.it').dataset.id}: ${el.type === 'range' ? 'slider' : el.textContent.trim()}` : el.textContent.trim() || el.tagName);
});
// the focus on a control, as if somebody had gone there: in sight, and the page at rest
const focusOn = (page, selector) => page.evaluate(async (x) => {
  const rest = async () => {
    for (let y = NaN; y !== scrollY;) {
      y = scrollY;
      await new Promise((ok) => setTimeout(ok, 120));
    }
  };
  await rest();
  const el = document.querySelector(x);
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'center' });
  await rest();
}, selector);
const view = (page, name) => page.evaluate((v) => new Promise((ok) => {
  location.hash = v;
  const t = setInterval(() => window.demo.view === v && (clearInterval(t), ok()), 20);
}), name);

// 1. every control, from the start, by directions alone, and back
const graph = () => {
  const P = window.demo.pad, items = P.controls(), all = items.map((x) => x.el), start = P.start();
  const to = new Map(), from = new Map(all.map((el) => [el, []]));
  for (const el of all) {
    to.set(el, ['up', 'down', 'left', 'right'].map((way) => P.next(el, way, items)).filter(Boolean));
    for (const x of to.get(el)) from.get(x).push(el);
  }
  const walk = (edges) => {
    const seen = new Set([start]), todo = [start];
    while (todo.length) for (const x of edges.get(todo.shift())) if (!seen.has(x)) seen.add(x), todo.push(x);
    return seen;
  };
  const there = walk(to), back = walk(from), name = (el) => el.id || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 20);
  return { n: all.length, lost: all.filter((el) => !there.has(el)).map(name), stuck: all.filter((el) => !back.has(el)).map(name) };
};
const reached = await Promise.all([[960, 540, 'a TV'], [1920, 1080, 'a desktop'], [390, 844, 'a phone']].map(async ([width, height, what]) => {
  const page = await open({ width, height }), seen = [];
  const look = async (name) => seen.push({ name, ...(await page.evaluate(graph)) });
  await look('Listen');
  await page.click('[data-scene=racing]');
  await page.click('#loop-open-road');
  await page.waitForSelector('[data-loop=open-road] .do', { timeout: 60000 });
  await look('with a loop playing');
  for (const v of ['sounds', 'write', 'tune']) {
    await view(page, v);
    await look(v[0].toUpperCase() + v.slice(1));
  }
  await page.evaluate(() => document.querySelector('#tune-beethoven-symphony-5-i').click());
  await page.waitForSelector('#t-parts .grp');
  await look('with a symphony in it');
  await view(page, 'compare');
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('#view-compare :disabled')) el.disabled = false; // (a checkout has no recordings)
    window.demo.compare.start('moonlight');
    document.querySelector('.blind .whyb').click();
  });
  await look('Compare, in a blind test');
  await page.close();
  return { what, seen };
}));
for (const { what, seen } of reached) {
  const wrong = seen.filter((x) => x.lost.length || x.stuck.length);
  check(!wrong.length && seen.length === 7, `on ${what}, directions alone reach every control and come back: ${wrong.length ? JSON.stringify(wrong).slice(0, 400) : seen.map((x) => `${x.name} ${x.n}`).join(', ')}`);
}

// 2. the DualSense
await Promise.all([(async () => {
  const page = await open({ pad: true });
  await press(page, 'down', 400); // (the page looks for a controller three times a second, where no event says that there is one)
  check(await at(page) === 'loop-pit-lane' && await page.isVisible('#hints'), `the first press only shows where it begins (${await at(page)}), and what the buttons do (${(await page.innerText('#hints')).replace(/\s+/g, ' ')})`);
  await presses(page, 'up right right right right');
  const scene = await at(page);
  await presses(page, 'cross');
  for (let k = 0; k < 5 && !(await at(page)).startsWith('loop-'); k++) await press(page, 'down'); // (the scenes take more than one line)
  const first = await at(page);
  await press(page, 'cross');
  await page.waitForFunction(() => window.demo.playing?.startsWith('loop:') && window.demo.player.ctx.state === 'running' && window.demo.player.pos.time > 0, null, { timeout: 60000 });
  check(/^[A-Z]/.test(scene) && first.startsWith('loop-'), `Cross picks a scene (${scene}) and plays a loop in it (${first})`);

  // the intensity of a race's loop: nothing lies left of the slider, so left takes hold of it
  await page.evaluate(() => document.querySelector('[data-scene=racing]').click());
  await page.waitForTimeout(900); // (the row that had the focus has gone: for a moment a press counts for nothing)
  await focusOn(page, '#loop-open-road');
  await press(page, 'cross');
  await page.waitForSelector('[data-loop=open-road] .do', { timeout: 60000 });
  await presses(page, 'down left left left left left left left left left left cross');
  const slid = await page.evaluate(() => ({ x: +document.activeElement.value, brass: window.demo.player.layers().brass, held: !!window.demo.pad.held }));
  await presses(page, 'right');
  check(slid.x === 0.5 && slid.brass < 1 && !slid.held && await at(page) === 'open-road: Play the ending', `its intensity slides to ${slid.x} (brass ${slid.brass.toFixed(2)}), and once let go, right goes on to its ending`);
  await press(page, 'square');
  await page.waitForFunction(() => window.demo.player.ctx.state === 'suspended' && /^Paused/.test(document.getElementById('pos').textContent));
  await press(page, 'square');
  await page.waitForFunction(() => window.demo.player.ctx.state === 'running' && !/^Paused/.test(document.getElementById('pos').textContent));
  check(true, 'Square pauses, and goes on');

  // PS, and Create with Options, are the page's around this one
  const before = await page.evaluate(() => [window.demo.view, window.demo.pad.layers.length, scrollY].join());
  await press(page, 'ps', 700);
  await press(page, 'create+options', 1100);
  check(before === await page.evaluate(() => [window.demo.view, window.demo.pad.layers.length, scrollY].join()), 'PS, and Create held with Options, do nothing here');

  await press(page, 'triangle');
  await page.waitForFunction(() => window.demo.view === 'tune' && !document.getElementById('t-main').hidden, null, { timeout: 30000 });
  await page.waitForTimeout(200);
  const tune = await at(page);
  // a list, and a part's buttons, which are painted again as one is pressed
  await presses(page, 'up cross');
  const list = await page.evaluate(() => document.querySelectorAll('.pick button').length);
  await presses(page, 'down circle');
  await focusOn(page, '#t-parts .ms button');
  await presses(page, 'cross');
  const muted = await page.evaluate(() => [document.activeElement.textContent, document.activeElement.getAttribute('aria-pressed'), document.querySelector('#t-changes').textContent]);
  check(tune === 't-play' && list > 20 && muted[0] === 'Mute' && muted[1] === 'true' && /muted/.test(muted[2]), `Triangle tunes it (${tune}), Cross opens the list of songs (${list}) and Circle closes it; Mute keeps the focus (${muted[2].slice(0, 40)})`);
  await presses(page, 'circle circle');
  await page.waitForFunction(() => window.demo.view === 'listen');
  await page.waitForTimeout(200);
  check(await at(page) === 'open-road: Play the ending', `Circle goes to where the view begins, then back to what was left (${await at(page)})`);

  // the keyboard on the screen: "sea", a letter too many taken back, then Done goes to the first that was found
  await press(page, 'create');
  await presses(page, 'down right cross up right cross down left left cross cross square r2');
  const found = await page.evaluate(() => [document.getElementById('loop-q').value, document.querySelectorAll('#loops .it').length, window.demo.pad.layers.length]);
  check(found[0] === 'sea' && found[1] > 0 && found[1] < 40 && !found[2] && (await at(page)).startsWith('loop-'), `Create searches: "${found[0]}" finds ${found[1]} loops, and Done goes to the first`);
  await presses(page, 'r1');
  const next = await page.evaluate(() => window.demo.view);
  await presses(page, 'l1 l1');
  check(next === 'sounds' && await page.evaluate(() => window.demo.view) === 'compare', 'R1 and L1 go through the views');
  await page.close();
})(), (async () => {
  // a whole view walked through, held down: to its foot, and back up to the tabs. Written into: a tune, by the signs' page too
  const page = await open({ pad: true });
  await view(page, 'tune');
  await page.evaluate(() => document.querySelector('#tune-beethoven-symphony-5-i').click());
  await page.waitForSelector('#t-parts .grp');
  const walk = (i, ms) => page.evaluate(async ([i, ms]) => {
    const rows = new Set(), ys = [];
    Object.assign(window.pad.buttons[i], { pressed: true, value: 1 });
    for (const t0 = performance.now(); performance.now() - t0 < ms;) {
      await new Promise((r) => setTimeout(r, 15));
      const row = document.activeElement.closest('.grp');
      if (row) rows.add(row.dataset.group);
      ys.push(scrollY);
    }
    Object.assign(window.pad.buttons[i], { pressed: false, value: 0 });
    await new Promise((r) => setTimeout(r, 100));
    return { rows: rows.size, foot: Math.abs(document.documentElement.scrollHeight - innerHeight - Math.max(...ys)) < 2, tab: !!document.activeElement.closest('nav.tabs'), y: scrollY };
  }, [i, ms]);
  await presses(page, 'down right right');
  await focusOn(page, '#t-parts .ms button');
  const down = await walk(13, 6500), up = await walk(12, 8000), parts = await page.locator('#t-parts .grp').count();
  check(down.rows === parts && down.foot && up.tab && up.y === 0, `held down, it walks through all ${parts} parts of a symphony to the foot of the page, and up again to the tabs (${JSON.stringify({ down, up })})`);
  await press(page, 'l1');
  await page.evaluate(() => {
    const src = document.getElementById('src');
    src.value = '';
    src.dispatchEvent(new Event('input'));
  });
  // c| and a new line: up from Play to the text, the letter, the signs by L2, then the way down to New line
  await presses(page, 'up cross down down right right cross l2 up up left left cross up up');
  await page.evaluate(() => [...document.querySelectorAll('.keys button')].find((b) => b.textContent === 'New line').focus());
  await presses(page, 'cross triangle l1 circle');
  const text = await page.evaluate(() => JSON.stringify(document.getElementById('src').value));
  check(text === '"c|\\n "' && await at(page) === 'src', `a tune can be written with it (${text})`);
  await page.close();
})(), (async () => {
  // 4. a browser that takes no controller's button for the player's doing, as Safari: it says so, and a key starts it
  const plays = "demo.player.ctx?.state === 'running' && demo.player.pos.time > 0";
  const page = await open({ pad: true, address: `${url}?` });
  await until(page, 'window.demo?.pad');
  await page.waitForTimeout(400);
  for (const name of ['down', 'cross']) await pressQuietly(page, name);
  const said = await until(page, "/keeps the sound off/.test(document.getElementById('hints').textContent)"), waits = await quietly(page, 'demo.player.ctx.state');
  await page.keyboard.press('x');
  check(said && waits === 'suspended' && await until(page, plays), 'where a controller\'s button starts no sound, the page says what does, and the music goes on from there');
  await page.close();
  // and where it counts, as in Chromium, or with a remote's OK, nothing else is needed
  const pad = await open({ pad: true, address: `${url}?` }), tv = await open({ agent: TV, address: `${url}?` });
  pad.counts = true;
  for (const p of [pad, tv]) await until(p, 'window.demo?.pad');
  await pad.waitForTimeout(400);
  for (const name of ['down', 'cross']) await pressQuietly(pad, name);
  for (const k of ['ArrowDown', 'Enter']) await tv.keyboard.press(k);
  check(await until(pad, plays) && await until(tv, plays) && !/sound off/.test(await quietly(pad, "document.getElementById('hints').textContent")), 'from a page just opened, two presses play a loop: of a controller where its buttons count, and of a remote');
  for (const p of [pad, tv]) await p.close();
  // a TV that hands a controller's press on as a key of the remote's too: it counts once, whichever comes first
  const both = await open({ pad: true, agent: TV });
  await press(both, 'down', 400);
  const rows = await both.evaluate(async () => {
    const key = (name) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })), down = window.pad.buttons[13], out = [];
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)), at = () => [...document.querySelectorAll('#loops .play')].indexOf(document.activeElement);
    for (const first of ['key', 'pad']) {
      if (first === 'key') key('ArrowDown');
      Object.assign(down, { pressed: true, value: 1 });
      await wait(40);
      if (first === 'pad') key('ArrowDown');
      Object.assign(down, { pressed: false, value: 0 });
      await wait(200);
      out.push(at());
    }
    key('ArrowDown');
    await wait(200);
    return [...out, at()];
  });
  check(rows.join() === '1,2,3', `a press that comes as a controller's and as a remote's counts once (rows ${rows.join(', ')})`);
  await both.close();
  // the comparison's recorded clips, for which a checkout has none: three seconds of silence stand in
  const clips = await open({ pad: true }), wav = Buffer.alloc(44 + 48000);
  wav.write('RIFF', 0), wav.writeUInt32LE(36 + 48000, 4), wav.write('WAVEfmt ', 8), wav.writeUInt32LE(16, 16), wav.writeUInt16LE(1, 20), wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24), wav.writeUInt32LE(16000, 28), wav.writeUInt16LE(2, 32), wav.writeUInt16LE(16, 34), wav.write('data', 36), wav.writeUInt32LE(48000, 40);
  await clips.route(/\.mp3$/, (r) => r.fulfill({ contentType: 'audio/wav', body: wav }));
  await clips.evaluate(() => { for (const el of document.querySelectorAll('#view-compare :disabled')) el.disabled = false; });
  await view(clips, 'compare');
  await press(clips, 'down', 400);
  const deck = async () => {
    await clips.waitForTimeout(250);
    return clips.evaluate(() => [document.getElementById('now-title').textContent, /^Paused/.test(document.getElementById('pos').textContent) ? 'paused' : 'plays', document.getElementById('pause-all').textContent].join(' '));
  };
  const heard = [];
  for (const names of ['cross', 'square', 'down cross', 'square', 'cross']) {
    await presses(clips, names);
    heard.push(await deck());
  }
  const [one, held, two, still, on] = heard;
  check(/ plays Pause$/.test(one) && held === one.replace('plays Pause', 'paused Resume') && two !== one && / plays Pause$/.test(two) && still === two.replace('plays Pause', 'paused Resume') && on === two,
    `a recorded clip is paused, another one ends the pause, and its own button goes on (${heard.join('; ')})`);
  await clips.close();
  // a wheel, or a controller that the browser has no table for, rests with an axis at its end: it moves nothing, and is told why
  const wheel = await open({ pad: true });
  await wheel.evaluate(() => Object.assign(window.pad, { mapping: '', axes: [0, -1, 0, 1], id: 'Racing Wheel' }));
  await wheel.waitForTimeout(700);
  const rest = await wheel.evaluate(() => [window.demo.pad.using, scrollY, document.getElementById('hints').textContent]);
  await press(wheel, 'cross', 400);
  await wheel.waitForFunction(() => /can't tell this controller's buttons apart/.test(document.getElementById('hints').textContent));
  check(rest.join() === 'false,0,' && !(await wheel.evaluate(() => window.demo.pad.using)), 'a controller whose buttons the browser does not know moves nothing, and is told why');
  await wheel.close();
})()]);

// 5. what broke once
await Promise.all([(async () => {
  // a pause holds: with a change made in Tune just before it, or in it, and with a song still on its way
  const page = await open({ pad: true }), sounds = () => page.evaluate(() => [window.demo.player.ctx.state, /^Paused/.test(document.getElementById('pos').textContent)].join());
  await page.evaluate(() => document.querySelector('#tune-chiptune').click());
  await press(page, 'down', 400);
  await press(page, 'cross');
  await page.waitForFunction(() => window.demo.playing === 'tune' && window.demo.player.pos.time > 0, null, { timeout: 30000 });
  await focusOn(page, '#t-tempo');
  await presses(page, 'cross left square');
  await page.waitForTimeout(700);
  const held = [await sounds()];
  await presses(page, 'left');
  await page.waitForTimeout(700);
  held.push(await sounds());
  await presses(page, 'square');
  await page.waitForFunction(() => window.demo.player.cur?.song.bpm === window.demo.tunedSong().bpm && window.demo.player.ctx.state === 'running' && window.demo.player.pos.time > 0, null, { timeout: 30000 });
  const tempo = await page.evaluate(() => window.demo.tunedSong().bpm / window.demo.songs.chiptune.bpm);
  await page.route(/library\/loops\//, async (r) => {
    await new Promise((ok) => setTimeout(ok, 1000));
    await r.continue();
  });
  await view(page, 'listen');
  await page.waitForTimeout(200);
  await focusOn(page, '#loop-spring-streams');
  await presses(page, 'cross square');
  await page.waitForFunction(() => window.demo.playing === 'loop:spring-streams', null, { timeout: 30000 });
  held.push(await sounds());
  await presses(page, 'square');
  await page.waitForFunction(() => window.demo.player.ctx.state === 'running' && window.demo.player.pos.time > 0);
  check(held.every((x) => x === 'suspended,true') && Math.abs(tempo - 0.9) < 0.001, `a pause holds through changes in Tune and a loop on its way, and they are heard once it is over (${held.join('; ')}; tempo ${tempo})`);

  // Tune, asked for with a loop that comes late: twice is once, and it does not come up over a search begun meanwhile
  await focusOn(page, '#loop-brandenburg-engine');
  await presses(page, 'triangle create');
  await page.waitForTimeout(1600);
  const late = await page.evaluate(() => [window.demo.view, window.demo.pad.layers.length].join());
  await presses(page, 'circle');
  await focusOn(page, '#loop-brandenburg-engine');
  await presses(page, 'triangle');
  await page.waitForFunction(() => window.demo.view === 'tune');
  // it comes to whoever went ahead to Tune, but not once something is changed there
  const ahead = [];
  for (const [id, change] of [['swan', false], ['jesu-joy', true]]) {
    await view(page, 'listen');
    await focusOn(page, `#loop-${id}`);
    await presses(page, 'triangle');
    await view(page, 'tune');
    if (change) await page.evaluate(() => {
      const el = document.getElementById('t-tempo');
      el.stepDown();
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(1600);
    ahead.push(await page.evaluate(() => `${window.demo.view} ${document.getElementById('tune-h').textContent}`));
  }
  check(late === 'listen,1' && ahead.join() === 'tune The swan,tune The swan', `a song that comes late to Tune leaves a search alone (${late}), and comes to who went ahead to Tune and changed nothing there (${ahead.join('; ')})`);

  // a slider in hand is let go as the person goes elsewhere
  await focusOn(page, '#music-vol');
  await presses(page, 'cross left');
  const before = await page.evaluate(() => [document.getElementById('music-vol').value, !!window.demo.pad.held].join());
  await presses(page, 'r1 right right');
  const after = await page.evaluate(() => [document.getElementById('music-vol').value, !!window.demo.pad.held].join());
  check(before === '0.95,true' && after === '0.95,false', `a slider in hand is let go with the view (${before}, then ${after})`);
  await page.close();
})(), (async () => {
  // the keyboard on the screen, by other hands: a mouse's press counts where it was, and a real keyboard's Enter is its own
  const page = await open({ pad: true });
  await press(page, 'down', 400);
  await press(page, 'create');
  await page.locator('.keys button', { hasText: /^g$/ }).click();
  const tapped = await page.evaluate(() => document.getElementById('loop-q').value);
  await press(page, 'circle');
  await press(page, 'create');
  await page.keyboard.type('igue');
  await page.keyboard.press('Enter');
  const typed = await page.evaluate(() => [document.getElementById('loop-q').value, window.demo.pad.layers.length].join());
  await view(page, 'sounds');
  await focusOn(page, '#line');
  await presses(page, 'cross square square circle');
  const line = await page.evaluate(() => document.getElementById('line').value.slice(-12));
  check(tapped === 'g' && typed === 'gigue,0' && line === 'lades in tow', `on the keyboard, a click types what it was on ("${tapped}"), a real one's Enter ends the search ("${typed}"), and Square takes the last letter away ("${line}")`);

  // a press of the mouse whose end never comes, as with a right click's menu, leaves the row of hints to work on
  const hints = () => page.evaluate(() => (document.getElementById('hints').hidden ? '' : document.getElementById('hints').textContent));
  await view(page, 'listen');
  await page.evaluate(() => {
    const q = document.getElementById('loop-q');
    q.value = '';
    q.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await focusOn(page, '#loop-pit-lane');
  await press(page, 'down');
  const shown = [await hints()];
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 2 })));
  await press(page, 'r1');
  await page.waitForTimeout(400);
  shown.push(await hints());
  await page.mouse.move(300, 200);
  await page.mouse.move(320, 220);
  await page.waitForTimeout(400);
  shown.push(await hints());
  check(/Tune/.test(shown[0]) && /Views/.test(shown[1]) && !/Tune/.test(shown[1]) && !shown[2], `the hints go on after a click that never ended (${shown.map((x) => x || 'none').join('; ')})`);

  // a page that was scrolled first goes on from what is on the screen
  await page.reload();
  await page.waitForFunction(() => window.demo?.pad);
  await view(page, 'listen');
  await page.evaluate(() => scrollTo(0, 0));
  await press(page, 'r2', 400);
  for (let k = 0; k < 4; k++) await press(page, 'r2');
  const far = await page.evaluate(() => scrollY);
  await press(page, 'down');
  await page.waitForTimeout(600);
  const near = await page.evaluate(() => scrollY);
  check(far > 1000 && Math.abs(near - far) < 540, `after pages down, the first direction goes on from there (${far}, then ${near})`);

  // the blind test: the button that began a round is off, and another press of it does not end the test. Links to other sites are passed by
  await view(page, 'compare');
  const links = await page.evaluate(() => {
    for (const el of document.querySelectorAll('#view-compare :disabled')) el.disabled = false;
    const c = window.demo.compare, id = 'moonlight';
    c.start(id);
    c.ko[id].rounds[0].order.forEach((x, k) => c.thumb(id, x, k < 3 ? 'up' : 'down'));
    return window.demo.pad.controls().filter(({ el }) => el.matches('a') && !el.dataset.view).length;
  });
  await focusOn(page, '.blind .next');
  await presses(page, 'cross');
  const on = await page.evaluate(() => [document.activeElement.getAttribute('aria-label'), window.demo.compare.ko.moonlight?.rounds.length].join());
  check(links === 0 && on === 'Play A,2', `the next round of the blind test begins on its first clip (${on}), and no link leads out of the studio`);
  await page.close();
})(), (async () => {
  // a TV with a pointer beside its arrows: a click on a tab stays, and Back after it is Back. A key held down is one press
  const page = await open({ agent: TV }), cdp = await page.context().newCDPSession(page);
  const back = async () => {
    const { currentIndex, entries } = await cdp.send('Page.getNavigationHistory');
    await cdp.send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex - 1].id });
    await page.waitForTimeout(250);
  };
  for (const k of ['ArrowDown', 'ArrowDown']) await page.keyboard.press(k);
  await page.click('nav a[data-view=sounds]');
  await page.waitForTimeout(250);
  const clicked = await page.evaluate(() => window.demo.view);
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 320);
  await back();
  const start = await page.evaluate(() => [window.demo.view, window.demo.pad.at === window.demo.pad.start()].join());
  await back();
  const was = await page.evaluate(() => window.demo.view);
  check(clicked === 'sounds' && start === 'sounds,true' && was === 'listen', `on a TV with a pointer, a click on a tab stays (${clicked}), and Back goes to its start and then back (${start}; ${was})`);
  await page.evaluate(() => window.demo.play('chiptune'));
  await page.waitForFunction(() => !document.getElementById('pause-all').disabled);
  for (let k = 0; k < 5; k++) await page.keyboard.down('MediaPlayPause');
  await page.keyboard.up('MediaPlayPause');
  await page.waitForTimeout(250);
  check(/^Paused/.test(await page.evaluate(() => document.getElementById('pos').textContent)), 'play/pause held down pauses once');
  await page.close();
})()]);

// 3. the remote, in a frame on another origin's page; that page's own history lies under it
const host = createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(q.url === '/engine'
  ? `<script>${readFileSync(`${root}dist/my-game-audio.game.js`, 'utf8').replace(/<\/script/gi, '<\\/script')}</script>`
  : `<title>host</title><script>addEventListener('hashchange', () => { document.title = location.hash || 'left'; });
     onload = () => setTimeout(() => { location.hash = '/play'; const f = document.createElement('iframe'); f.src = 'http://127.0.0.1:${site.address().port}/'; f.allow = 'autoplay; gamepad'; f.style = 'position:fixed;top:0;left:0;width:100%;height:100%;border:0'; f.onload = () => f.focus(); document.body.append(f); }, 100)</script>`));
await new Promise((ok) => host.listen(0, ok));
const hostUrl = `http://localhost:${host.address().port}/`;
await Promise.all([(async () => {
  const page = await open({ agent: TV, address: hostUrl }), cdp = await page.context().newCDPSession(page);
  const frame = await (await page.waitForSelector('iframe')).contentFrame();
  await frame.waitForFunction(() => window.demo?.pad);
  const key = async (...list) => {
    for (const k of list) {
      await page.keyboard.press(k);
      await page.waitForTimeout(50);
    }
  };
  // a TV's Back is its browser's
  const back = async () => {
    const { currentIndex, entries } = await cdp.send('Page.getNavigationHistory');
    await cdp.send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex - 1].id });
    await page.waitForTimeout(250);
  };
  const state = () => frame.evaluate(() => ({ view: window.demo.view, over: window.demo.pad.layers.length, start: window.demo.pad.at === window.demo.pad.start() }));
  await key('ArrowDown', 'ArrowDown', 'Enter');
  await frame.waitForFunction(() => window.demo.playing === 'loop:spring-streams' && window.demo.player.ctx.state === 'running' && window.demo.player.pos.time > 0, null, { timeout: 60000 });
  check(await frame.evaluate(() => window.demo.pad.tv && !document.querySelector('#hints').innerText && getComputedStyle(document.querySelector('.files')).display === 'none'), 'on a TV, OK plays a loop, and nothing asks for a file');
  await key('Enter');
  await frame.waitForFunction(() => !window.demo.playing);
  await key('Enter', 'MediaPlayPause');
  check(true, 'the button that played it stops it: most remotes have no key for that');
  await key('ArrowUp', 'ArrowUp', 'ArrowLeft', 'Enter', 'ArrowRight', 'Enter', '7', 'MediaPlayPause', 'MediaPlayPause');
  const typed = await frame.evaluate(() => [document.getElementById('loop-q').value, window.demo.pad.layers.length]);
  await back();
  const closed = await state();
  await key('ArrowDown', 'ArrowDown', 'ArrowDown');
  await back();
  const start = await state();
  check(typed.join() === 'w7,1' && !closed.over && start.start, `OK opens the keyboard and types ("${typed[0]}", a digit of the remote's too); Back closes it, and another goes to where the view begins (${JSON.stringify(start)})`);
  await key('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowRight', 'Enter', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  const went = await state();
  await back();
  const top = await state();
  await back();
  const before = await state();
  if (!before.start) await back();
  const first = await state(), stayed = await page.title();
  await back();
  const left = await page.title(), all = [went, top, before, first].map((x) => `${x.view}${x.start ? ', its start' : ''}`).join('; ');
  check(all === `sounds; sounds, its start; ${before.start ? 'listen, its start' : 'listen'}; listen, its start` && stayed === '#/play' && left === 'left', `in another view, Back goes to its start, to the view before, and only then out of the page (${all}; ${left})`);
  await page.close();
})(), (async () => {
  // 4. a game that never calls unlock(): a remote's OK wakes its sound, and a controller's button does
  const address = `${hostUrl}engine`, pages = [await open({ address }), await open({ pad: true, address }), await open({ address })], [tv, pad, tap] = pages;
  const play = '(window.player = MyGameAudio.createPlayer({ cache: false })).context().state', state = 'player.ctx.state';
  const off = await Promise.all(pages.map((p) => quietly(p, play)));
  await pad.waitForTimeout(300);
  const still = await Promise.all(pages.map((p) => quietly(p, state)));
  pad.counts = true;
  await tv.keyboard.press('Enter');
  await pressQuietly(pad, 'cross');
  await tap.mouse.click(50, 50);
  const woke = await Promise.all(pages.map((p) => until(p, `${state} === 'running'`, 5000)));
  check([...off, ...still].every((x) => x === 'suspended') && woke.every(Boolean), `a game's sound wakes at the first OK, button of a controller or click, with no unlock() in it (${off.join(', ')}; then ${woke.map((x) => (x ? 'running' : 'still off')).join(', ')})`);
  for (const page of pages) await page.close();
})()]);

check(!problems.length, `no errors on the way${problems.length ? `: ${[...new Set(problems)].slice(0, 5).join(' | ')}` : ''}`);
await browser.close();
for (const s of [srv, site, host]) s.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall controller and remote checks passed');
process.exit(failed ? 1 : 0);
