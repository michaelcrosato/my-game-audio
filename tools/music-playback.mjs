// Only the opt-in browser check executes page code. No server, dashboard,
// file:// access, browser profile or Node bindings are shared with the game.
import { chromium } from 'playwright';
import { sha256 } from './library.mjs';
import { selection } from './game-list.mjs';

export async function offlinePage(html, run, { init, timeout = 180000 } = {}) {
  const browser = await chromium.launch({ channel: process.env.MGA_BROWSER_CHANNEL || undefined, chromiumSandbox: true });
  const url = 'http://127.0.0.1:47893/game.html';
  const policy = "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src blob:; connect-src data: blob:; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  const problems = [];
  let timer;
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    let loaded = false;
    await context.route('**/*', async (route) => {
      if (/^(data|blob):/.test(route.request().url())) return route.continue(); // what the page carries itself
      if (!loaded && route.request().url() === url) {
        loaded = true;
        return route.fulfill({ contentType: 'text/html; charset=utf-8', headers: { 'Content-Security-Policy': policy }, body: html });
      }
      problems.push('Attempted to load another resource. Supply one offline page.');
      return route.abort();
    });
    page.on('pageerror', (e) => problems.push(e.message.slice(0, 240)));
    page.on('popup', (p) => { problems.push('Unexpected popup'); p.close().catch(() => {}); });
    if (init) await page.addInitScript(init);
    await page.goto(url);
    const result = await Promise.race([run(page), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Playback probe timed out. Check the action path and render.')), timeout);
    })]);
    if (problems.length) throw Error(problems[0]);
    return result;
  } finally {
    clearTimeout(timer);
    await browser.close();
  }
}

// Insert before the first script. Snapshot each actual argument before music()
// freezes it. Inspect the current instance as well as the request, including
// the post-volume music bus. Preloads and sounds on other buses cannot pass.
function install() {
  const events = [], meters = new WeakMap(), prepared = new Map();
  let player, api, wrapped, gesture = false, instance, scheduledMs, inside = false;
  for (const type of ['pointerdown', 'keydown', 'click']) addEventListener(type, (e) => { if (e.isTrusted) gesture = true; }, true);
  const record = (event) => {
    if (events.length >= 256) throw Error('Too many music events to verify in one probe');
    events.push(event);
  };
  function create(opts) {
    if (player) record({ error: 'Use one music player.' });
    if (opts?.destination || opts?.buses?.music) record({ review: 'Custom music routing requires an independent meter at the host.' });
    const p = player = api.createPlayer(opts);
    const fx = p.sfx, define = p.define;
    // The page's own sounds, which can also replace the library's: look a name up as the player does.
    const own = new Map();
    p.define = (name, spec) => {
      own.set(name, spec);
      return define(name, spec);
    };
    p.sfx = (sound, options) => {
      const spec = typeof sound === 'string' ? own.get(sound) ?? api.SOUNDS[sound] : sound;
      if (spec?.cat === 'jingles') record({ review: 'Review the musical jingle on the effects bus. No listed track supplies a stinger.' });
      try {
        return fx(sound, options);
      } catch (e) {
        record({ error: `A sound failed. ${e.message}` });
        throw e;
      }
    };
    const say = p.say;
    p.say = (...args) => {
      const said = say(...args);
      said.catch((e) => record({ error: `A spoken line failed. ${e.message}` }));
      return said;
    };
    // intensity() and finish() turn layers, cues and the piece's ending themselves: what they call is theirs, not the game's
    for (const name of ['intensity', 'finish']) {
      const call = p[name];
      p[name] = (...args) => {
        // a game may ask at every frame: one record of how low and how high it asked since the last look
        const x = { calm: 0.15, tense: 0.55, full: 1 }[args[0]] ?? args[0], last = events.at(-1);
        if (name === 'finish') record({ name });
        else if (args.length && last?.name === name) Object.assign(last, { lo: Math.min(last.lo, x), hi: Math.max(last.hi, x) });
        else if (args.length) record({ name, lo: x, hi: x });
        inside = true;
        try {
          return call(...args);
        } finally {
          inside = false;
        }
      };
    }
    for (const name of ['music', 'prepare', 'cue', 'sting', 'layer']) {
      const call = p[name];
      p[name] = (value, opt, ...rest) => {
        if (inside) return call(value, opt, ...rest);
        const start = performance.now();
        if (name === 'prepare' || (name === 'music' && value)) {
          record({ name, raw: JSON.stringify(value), gesture, options: name === 'prepare' && typeof opt === 'string' ? { cue: opt } : { ...opt } });
        } else if (name === 'layer') record({ name, layer: value, gain: opt ?? 1 });
        else if (name !== 'music') record({ error: `Unapproved ${name} call. Use intensity() and finish(), which choose the cue and the ending.` });
        const result = call(value, opt, ...rest);
        if (name === 'prepare') prepared.set(value.credit?.loop ?? value.credit?.arrangement ?? value.credit?.id, value);
        if (name === 'music' || name === 'prepare') result.then((inst) => {
          if (name === 'music' && inst) scheduledMs = Math.round(performance.now() - start + (inst.t0 - p.ctx.currentTime) * 1000);
        }, (e) => record({ error: `Music render failed. ${e.message}` }));
        return result;
      };
    }
    return p;
  }
  Object.defineProperty(window, 'MyGameAudio', {
    set(value) {
      if (api) record({ error: 'The game replaced the pinned engine.' });
      api = value;
      wrapped = { ...api, createPlayer: create };
    },
    get() { return wrapped; },
  });
  function peak(node) {
    if (!node) return 0;
    if (!meters.has(node)) {
      const meter = node.context.createAnalyser();
      meter.fftSize = 2048;
      node.connect(meter);
      meters.set(node, meter);
    }
    const samples = new Float32Array(2048);
    meters.get(node).getFloatTimeDomainData(samples);
    let max = 0;
    for (const x of samples) max = Math.max(max, Math.abs(x));
    return max;
  }
  // the tier an intensity stands for (once in, a tier is kept a little below where it starts), and the gains of its layers
  function tierAt(tiers, x, now) {
    const i = tiers.findIndex((t) => t.cue === now), to = tiers.findLastIndex((t) => x >= t.from - 1e-9);
    return tiers[i > to && x > tiers[i].from - 0.1 ? i : Math.max(0, to)].cue;
  }
  const joined = (names, x) => Object.fromEntries(names.map((n, i) => [n, Math.round(Math.sin((Math.max(0, Math.min(1, x * names.length - i)) * Math.PI) / 2) * 1000) / 1000]));
  // `next`: the intensity planned for a loop that must be ready
  Object.defineProperty(window, '__scoreProbe', { value: (next) => {
    const p = player, pos = p?.pos, cur = p?.cur, x = p?.intensity();
    if (cur && cur !== instance) record({ name: 'instance', raw: JSON.stringify(cur.song) });
    instance = cur;
    const buses = p?._buses;
    return {
      events: events.splice(0), player: !!p, prepared: [...prepared.keys()],
      ready: [...prepared].filter(([, s]) => p.ready(s, next == null ? 'main' : { intensity: next })).map(([id]) => id),
      active: !!cur, fading: p?._fading.size, time: pos?.time, t0: cur?.t0, scheduledMs,
      running: p?.ctx?.state === 'running' && pos?.playing && p.ctx.currentTime >= cur?.t0,
      cue: pos?.cue, tier: cur?.song.tiers ? tierAt(cur.song.tiers, x, pos.cue) : undefined, mode: cur?.once ? 'once' : 'loop', layers: p?.layers(), asked: joined(cur?.song.intensity ?? [], x), intensity: x, volume: p?.volume('music'),
      gains: Object.fromEntries(Object.entries(cur?.layers ?? {}).map(([n, g]) => [n, g.gain.value])),
      output: peak(cur?.out), music: peak(buses?.music), master: peak(buses?.master),
    };
  } });
}

const NAMED = { calm: 0.15, tense: 0.55, full: 1 };
/** Whether an intensity is the one planned, or lies between the two planned. */
const within = (x, plan) => (Array.isArray(plan) ? (NAMED[x] ?? x) >= plan[0] - 1e-9 && (NAMED[x] ?? x) <= plan[1] + 1e-9 : (NAMED[x] ?? x) === plan);

// One thing the page did, against the row of its scene. While one scene gives way to the next, what either plans is right:
// `rows` are both
function verifyCall(event, rows, plan, list, review) {
  rows = rows.filter(Boolean);
  const row = rows[0];
  if (event.review) review.add(event.review);
  if (event.error) throw Error(event.error);
  if (event.name === 'layer' && !rows.some((r) => r.id && r.layers[event.layer] === event.gain)) throw Error(`Unplanned layer ${event.layer} or level. Follow the scene row.`);
  if (event.name === 'intensity' && rows.some((r) => r.id)) {
    const odd = [event.lo, event.hi].find((x) => !rows.some((r) => r.id && within(x, r.intensity)));
    if (odd !== undefined) throw Error(`Unplanned intensity ${odd} in "${row.scene}", which plans ${row.intensity === undefined ? 'none' : [row.intensity].flat().join('..')}. Follow the scene row, or plan a range such as intensity=0.2..1 for a value the game moves.`);
  }
  if (event.name === 'finish' && !rows.some((r) => r.finish)) throw Error('finish() is not in the plan for this scene. Follow the scene row.');
  if (!['music', 'prepare', 'instance'].includes(event.name)) return;
  const digest = event.raw && sha256(event.raw);
  const track = list.tracks.find((t) => t.sha256 === digest);
  if (!track || !plan.ids.includes(track.id)) throw Error('An unplanned or edited score reached the player. Use the supplied score object unchanged.');
  const o = event.options ?? {};
  if ((o.cue ?? 'main') !== 'main' || 'intro' in o) throw Error('Unapproved entry. Use the start of the supplied score.');
  if (event.name === 'prepare') {
    if (track.mode !== 'loop') throw Error('Only prepare authored loops. Stream the whole work once.');
    return;
  }
  if (event.name === 'music') {
    if (!event.gesture) throw Error('Music requested without a user gesture.');
    if (row?.id !== track.id) throw Error(`Unexpected music request for ${track.id}. Follow the scene order.`);
    if ((o.loop === false ? 'once' : 'loop') !== track.mode) throw Error(`${track.id} must play ${track.mode}. Check the loop option.`);
    if (Object.keys(o).some((k) => !['cue', 'loop', 'fade', 'at', 'layers', 'intensity'].includes(k))) throw Error('Unsupported music option. Use listed controls only.');
    if (o.intensity !== undefined && !within(o.intensity, row.intensity)) throw Error(`Unplanned intensity ${o.intensity}.`);
    for (const [key, gain] of Object.entries(o.layers ?? {})) {
      if (row.layers[key] !== gain) throw Error(`Unplanned layer ${key} or level.`);
    }
  }
  return track.id;
}

// What the page was doing when the check gave up, for whoever has to mend it
function whatWasSeen(s, row, requested, current) {
  const { id } = row, off = (n, v) => `${n} is at ${v === undefined ? 'nothing' : Math.round(v * 1000) / 1000}`;
  if (!s.player) return 'The page has made no player yet.';
  if (!id) return s.active || s.fading ? `${current ?? 'Music'} still plays.` : 'Something else still sounds on the music bus.';
  if (!s.active && requested !== id) return 'The page has not asked for it. Check the gesture and the action of this row.';
  if (!s.active || !s.running) return 'The page asked for it and it has not begun: it is still being rendered (a busy machine may take longer: --timeout 120), or the audio is still locked (unlock() on the gesture).';
  if (current !== id) return `${current ?? 'Another score'} plays instead.`;
  const layers = Object.entries({ base: 1, ...(row.intensity === undefined ? {} : s.asked), ...row.layers }).filter(([n, v]) => Math.abs(s.layers[n] - v) >= 0.0015);
  if (row.intensity !== undefined && !within(s.intensity, row.intensity)) return `It plays, but its ${off('intensity', s.intensity)} where the plan has ${[row.intensity].flat().join('..')}.`;
  if (s.tier && s.cue !== s.tier) return `It plays, and is still on its way from ${s.cue} to ${s.tier}.`;
  if (layers.length) return `It plays, but its layer ${layers.map(([n, v]) => `${off(n, s.layers[n])}, planned ${Math.round(v * 1000) / 1000}`).join(' and ')}.`;
  return 'It plays, but nothing of it reaches the output. Check the mute, the volumes and the buses.';
}

/**
 * How long a plan's whole route may take: each scene's planned wait or click, and up to TIMEOUT to be ready and TIMEOUT
 * to be verified. A scene that hangs still fails on its own timeout.
 */
export const routeBudget = (rows, timeout = 45000) => Math.max(180000, 30000 + rows.reduce((ms, { action, ready, finish }) =>
  ms + (action.startsWith('wait:') ? +action.slice(5) * 1000 : 5000) + timeout * (ready || finish ? 2 : 1), 0));

export async function observe(html, plan, list, { timeout = 45000 } = {}) {
  return offlinePage(html, async (page) => {
    const scenes = [], review = new Set();
    let current, previous, requested, finished;
    async function sample(row, next = row, before = null) {
      const s = await page.evaluate((x) => window.__scoreProbe(x), [next?.intensity].flat()[0]);
      for (const event of s.events) {
        const id = verifyCall(event, [row, before], plan, list, review);
        if (event.name === 'instance') current = id;
        if (event.name === 'music') requested = id;
        if (event.name === 'finish') finished = true;
      }
      if (!s.active) current = null;
      return s;
    }
    await sample(null);
    for (const row of plan.rows) {
      const { scene, id, action, ready } = row;
      requested = finished = null;
      const repeat = id && previous?.id === id;
      if (ready) {
        const until = Date.now() + timeout;
        while (!(await sample(previous, row)).ready.includes(id)) {
          if (Date.now() > until) throw Error(`${scene}: ${id} never ready. Check prepare() and the worker.`);
          await page.waitForTimeout(75);
        }
      }
      try {
        if (action.startsWith('#')) await page.locator(action).click({ timeout: Math.min(timeout, 5000) });
        else if (action.startsWith('key:')) await page.keyboard.press(action.slice(4));
        else for (let left = +action.slice(5) * 1000; left > 0; left -= 250) { // what happens meanwhile is the scene before's
          await page.waitForTimeout(Math.min(left, 250));
          await sample(previous, row, left <= 500 ? row : null);
        }
      } catch (e) {
        if (action.startsWith('wait:')) throw e;
        review.add(`${scene}: could not exercise ${action}. Supply a reproducible route before approval.`);
        break;
      }
      const until = Date.now() + timeout * (row.finish ? 2 : 1); // an ending waits for its phrase, then plays out
      let first, seen, peak = 0;
      const track = id && selection(list, id);
      while (true) {
        await page.waitForTimeout(65);
        const s = seen = await sample(row, row, previous);
        const prepared = !row.prepare || s.prepared.includes(row.prepare);
        if (!id) {
          if (!s.active && !s.fading && !s.music && s.player) {
            if (row.finish && !finished) throw Error(`${scene}: the plan ends this loop with finish(), and the page stopped it another way.`);
            if (first && prepared) { scenes.push({ scene, id: 'off' }); break; }
            first = true;
          } else first = false;
        } else if (current === id && s.running && s.time > 0) {
          if (s.mode !== track.mode || (s.cue !== 'main' && track.intensity !== 'tiers')) throw Error(`${scene}: wrong active mode or entry.`);
          if (s.volume !== 0.1) throw Error(`${scene}: restore the default 10% music level.`);
          // a tier takes over in the same place of the music, so its clock has the same start
          if (repeat && Math.abs(s.t0 - previous.t0) > 0.001) throw Error(`${scene}: music restarted. Change the intensity or layer of the active song.`);
          if (!repeat && requested !== id) throw Error(`${scene}: missing gesture-driven music request.`);
          // A cold stream can remember a requested layer before it has
          // separate stems. Confirm the actual ramp on a continuing track.
          // A tier takes over on a bar line, once it is rendered.
          const moving = Array.isArray(row.intensity), turned = (row.intensity === undefined || within(s.intensity, row.intensity)) && (!s.tier || s.cue === s.tier);
          const layersOK = turned && Object.entries({ base: 1, ...(row.intensity === undefined ? {} : s.asked), ...row.layers }).every(([n, v]) =>
            Math.abs(s.layers[n] - v) < 0.0015 && (moving && n in s.asked ? true : n in s.gains ? Math.abs(s.gains[n] - v) < 0.002 : !repeat || n === 'base'));
          if (layersOK && s.output > 1e-6 && s.music > 1e-6 && s.master > 1e-6) {
            peak = Math.max(s.music, peak);
            if (first && s.time - first.time >= 0.12 && first.t0 === s.t0 && prepared) {
              scenes.push({ scene, id, mode: s.mode, cue: s.cue, layers: s.layers, ...(row.intensity === undefined ? {} : { intensity: s.intensity }), peak, advanced: s.time - first.time,
                ...(repeat ? { continued: true } : { scheduledMs: s.scheduledMs }), sha256: track.sha256 });
              previous = { ...row, t0: s.t0 };
              break;
            }
            first ??= s;
          }
        }
        if (Date.now() > until && !prepared) throw Error(`${scene}: call prepare() for ${row.prepare} before leaving this scene.`);
        if (Date.now() > until) throw Error(`${scene}: no verified ${id ?? 'music-off'} playback in ${Math.round(timeout / 1000)} s. ${whatWasSeen(seen, row, requested, current)}`);
      }
      if (!id) previous = row;
    }
    return { scenes, review: [...review] };
  }, { init: install, timeout: routeBudget(plan.rows, timeout) });
}
