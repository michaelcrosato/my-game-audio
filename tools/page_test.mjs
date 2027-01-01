// npm run page:test: the studio page (web/page.html) in headless Chromium, on the player in dist/. Builds dist and the
// page first, and serves it as it is published: library scores and the comparison's clips beside it.
// It checks, and prints the numbers for:
//   1. music starts within 2 seconds of pressing Play, on a cold cache (it streams while the exact loop renders);
//   2. the exact loop takes over, and the loop seams are clean: an OfflineAudioContext player renders the head and
//      two passes of the loop, and its output must equal the stems laid end to end, sample for sample, across both
//      seams (no gap, no click), with no sample-to-sample jump at the seams beyond the music's own;
//   3. layers fade, a second song crossfades in on a bar line, a section change lands on the next bar, a stinger
//      lands on a beat, and bar and beat callbacks keep time;
//   4. sound effects and voices through their buses; the sound board and the dialog box;
//      (and a loop of the game list: cut from its score, its layers following the intensity, its ending played once);
//   5. sheet music: a dropped MusicXML symphony and ABC tune play, and so does every example in Write, one for each
//      format (ABC, an ABC songbook, Humdrum, MusicXML, MIDI and the song text format); a library score is fetched
//      from beside the page and played, and in the page built to publish, from its score read ahead of time; the
//      page built for another site, in a frame on another origin as 52in1 runs its games, plays the library read
//      ahead, follows the host's volumes (AIHubSettings), has no Compare view and fetches nothing from elsewhere;
//   6. Tune: tempo, key, an instrument, a mute and a solo change the song, a change while it plays takes it up again,
//      and the tuned song saves as a MIDI file, from the page and from the site page's frame;
//   7. Compare: the blind knockout, round by round, to a pick, then the names and marks it would save;
//   8. render speed, here and at a phone-class CPU, the same golden hashes as Node, and no console or page errors.
// usage: node tools/page_test.mjs (CHROME=/path/to/chrome to use another browser)
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { LINE, loadScore } from '../test/helpers.mjs';
import { prepareScore } from './score-export.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
execFileSync('node', ['tools/build.mjs'], { cwd: root, stdio: 'inherit' });
const { build, serve, librarySongs, loopSongs } = await import('../web/build.mjs');
const srv = await serve(0, await build());
await new Promise((r) => (srv.listening ? r() : srv.once('listening', r)));
const url = `http://localhost:${srv.address().port}/`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME || (existsSync('/opt/pw-browsers/chromium') ? undefined : undefined),
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const problems = [];
// A page whose errors and warnings count. Its fonts come from another site, which may not answer: they are left out here
async function openPage(where = '') {
  const page = await browser.newPage({ viewport: { width: 1100, height: 1400 } });
  await page.route(/^https:\/\/fonts\./, (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  page.on('pageerror', (e) => problems.push(`page error${where}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`console ${m.type()}${where}: ${m.text()} (${m.location().url})`);
  });
  return page;
}
const page = await openPage();
let failed = 0;
// every step in the page gets a time limit, so a promise that never settles fails the test instead of hanging it
const within = (ms, what, fn, arg) => Promise.race([page.evaluate(fn, arg), new Promise((_, no) => setTimeout(() => no(new Error(`${what}: no answer in ${ms / 1000} s`)), ms))]);
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failed++;
};

await page.goto(url);
await page.waitForFunction(() => window.demo && window.MyGameAudio);
console.log(`page: ${url} (engine ${await page.evaluate(() => MyGameAudio.VERSION)})`);

// 1. music starts within 2 seconds, from a cold cache
const t0 = Date.now();
await page.click('#play-chiptune');
await page.waitForFunction(() => {
  const p = window.demo.player;
  return p.cur && p.cur.t0 != null && p.ctx.currentTime >= p.cur.t0;
}, null, { timeout: 30000 });
const startMs = Date.now() - t0;
check(startMs <= 2000, `music sounding ${startMs} ms after Play (cold cache, streamed; limit 2000 ms)`);

// 2. the exact loop takes over, then the seams, rendered offline from the cache
await page.waitForFunction(() => window.demo.player.cur && !window.demo.player.cur.streaming, null, { timeout: 120000 });
console.log(`     the exact loop took over ${((Date.now() - t0) / 1000).toFixed(1)} s after Play`);
const seam = await within(90000, 'offline seam render', async () => {
  const A = window.MyGameAudio, song = window.demo.songs.chiptune;
  const t = A.cueTiming(song);
  const sr = 44100, lead = 0.05;
  const probe = await window.demo.player.prepare(song); // from the memory cache: no render
  const headDur = probe.head[probe.layers[0]].duration;
  const len = Math.ceil((lead + headDur + 2 * t.body + 0.5) * sr);
  const off = new OfflineAudioContext(2, len, sr);
  const p2 = A.createPlayer({ context: off, stream: false });
  p2.volume('music', 1); // the seams are checked against the cue's own samples, at full level
  const inst = await p2.music(song);
  const d = inst.d;
  const out = await off.startRendering();
  // the expected signal: every layer's head, then its loop from headLoopAt, then the loop again, from t0
  const L = new Float32Array(len), R = new Float32Array(len);
  const i0 = Math.round(inst.t0 * sr);
  for (const n of d.layers) {
    const h = d.head[n], l = d.loop[n];
    const hl = h.getChannelData(0), hr = h.getChannelData(1), ll = l.getChannelData(0), lr = l.getChannelData(1);
    let o = i0;
    for (let i = 0; i < hl.length && o + i < len; i++) { L[o + i] += hl[i]; R[o + i] += hr[i]; }
    o += hl.length;
    const j = Math.round(d.headLoopAt * sr);
    for (let k = j; o < len; k++, o++) {
      const q = k % ll.length;
      L[o] += ll[q];
      R[o] += lr[q];
    }
  }
  const gl = out.getChannelData(0), gr = out.getChannelData(1);
  const H = Math.round(headDur * sr), Lb = d.loop[d.layers[0]].length, Tw = Math.round(d.headLoopAt * sr);
  const seams = [i0 + H, i0 + H + Lb - Tw, i0 + H + 2 * Lb - Tw].filter((s) => s + 2000 < len);
  const res = [];
  for (const s of seams) {
    let maxDiff = 0, rms = 0, jump = 0, local = 0;
    for (let i = s - 2000; i < s + 2000; i++) {
      maxDiff = Math.max(maxDiff, Math.abs(gl[i] - L[i]), Math.abs(gr[i] - R[i]));
      rms += gl[i] * gl[i];
    }
    for (let i = s - 441; i < s + 441; i++) {
      const dj = Math.abs(gl[i] - gl[i - 1]);
      if (Math.abs(i - s) <= 1) jump = Math.max(jump, dj);
      else local = Math.max(local, dj);
    }
    res.push({ at: +(s / sr).toFixed(3), maxDiff, rms: Math.sqrt(rms / 4000), jumpRatio: jump / (local || 1e-9) });
  }
  const dbs = indexedDB.databases ? (await indexedDB.databases()).map((x) => x.name) : [];
  return { seams: res, headDur, body: d.body, loops: Math.floor((len - i0 - H) / Lb), p2: p2.stats, dbs };
});
check(seam.p2.renders === 0 && seam.p2.cacheHits === 1, `a second player found the cue in IndexedDB (renders ${seam.p2.renders}, cache hits ${seam.p2.cacheHits})`);
check(seam.dbs.includes(`my-game-audio:${new URL(url).pathname}`) && !seam.dbs.includes('my-game-audio'), `the cache is the page's own database (${seam.dbs.join(', ')}), so games on one site keep apart`);
check(seam.seams.length >= 2, `rendered offline: head ${seam.headDur.toFixed(2)} s, then the ${seam.body.toFixed(1)} s loop; ${seam.seams.length} seams`);
for (const s of seam.seams) {
  check(s.maxDiff < 1e-4 && s.rms > 0.01 && s.jumpRatio <= 1.5,
    `seam at ${s.at} s: output equals the stems end to end (largest difference ${s.maxDiff.toExponential(1)}), level ${(20 * Math.log10(s.rms)).toFixed(1)} dBFS (no gap), jump ${s.jumpRatio.toFixed(2)}x the largest nearby (no click)`);
}

// 3. layers, crossfade on a bar, section change on the next bar, stinger on a beat, callbacks
await page.fill('#layer-chiptune-drums', '0').catch(() => {});
await page.evaluate(() => window.demo.player.layer('drums', 0, 0.3));
await page.waitForTimeout(500);
const lay = await page.evaluate(() => ({ want: window.demo.player.layers().drums, now: window.demo.player.cur.layers.drums.gain.value }));
check(lay.want === 0 && lay.now < 0.01, `the drums layer faded out (gain ${lay.now.toFixed(3)})`);
await page.evaluate(() => window.demo.player.layer('drums', 1, 0.1));

const sting = await within(30000, 'stinger', async () => {
  const p = window.demo.player;
  const s = await p.sting('win', { at: 'beat' });
  const beat = 60 / 150, pos = s.at - p.cur.t0; // the chiptune's intro is whole bars, so beats count from t0
  const off = ((pos % beat) + beat) % beat;
  return { off: Math.min(off, beat - off), asked: s.at - p.ctx.currentTime };
});
check(sting.off < 1e-6, `the stinger starts on a beat (${sting.off.toExponential(1)} s off the grid)`);

// a small two-cue song made in the test: a cue change lands on the old cue's next bar line
const cueRes = await within(60000, 'cue change', async () => {
  const p = window.demo.player;
  const kit = { k: { type: 'kick', f0: 50, f1: 140, d: 0.25, pd: 0.03, gain: 0.8 } };
  const song = {
    title: 'Cue test', bpm: 120, meter: [4, 4], grid: 16, seed: 3, tail: 1,
    instruments: { sq: { type: 'chip', ch: 'pulse', duty: [2], vol: [12, 10, 8], release: [3, 1] }, dr: { type: 'drums', kit } },
    parts: { lead: { inst: 'sq' }, drums: { inst: 'dr' } },
    sections: {
      calm: { bars: 2, parts: { lead: '| C5:8 E5:8 | G5:8 E5:8 |', drums: '| k . . . . . . . k . . . . . . . |' } },
      fight: { bars: 2, parts: { lead: '| A5:4 A5:4 G5:4 E5:4 | D5:8 E5:8 |', drums: '| k . k . k . k . k . k . k . k . |' } },
    },
    loops: { calm: { body: ['calm'] }, fight: { body: ['fight'] } },
  };
  await p.prepare(song, 'calm');
  await p.prepare(song, 'fight');
  const before = p.cur;
  await p.music(song, { cue: 'calm', fade: 0.5, at: 'bar' }); // crossfades from the chiptune on its next bar
  const a = p.cur;
  const sinceChip = a.t0 - before.t0; // the chiptune's bars are 1.6 s, its intro two of them
  const crossOff = Math.abs(sinceChip / 1.6 - Math.round(sinceChip / 1.6)) * 1.6;
  // wait until the new song has played 0.7 s, then change cue: it must land on the next 2 s bar line
  while (p.ctx.currentTime < a.t0 + 0.7) await new Promise((r) => setTimeout(r, 20));
  const asked = p.ctx.currentTime;
  await p.cue('fight', { at: 'bar' });
  const b = p.cur;
  return { crossOk: a.song === song && before.stopped, crossOff, cueAt: b.t0, asked, sinceStart: b.t0 - a.t0, cue: b.cue };
});
check(cueRes.crossOk && cueRes.crossOff < 1e-6, `a second song crossfaded in on the first one's bar line (${cueRes.crossOff.toExponential(1)} s off)`);
check(cueRes.cue === 'fight' && Math.abs(cueRes.sinceStart - 2) < 1e-6 && cueRes.cueAt >= cueRes.asked,
  `the cue change landed on the next bar line (${cueRes.sinceStart.toFixed(3)} s after the cue began, 2 s bars)`);
await page.waitForTimeout(2500);
const beats = await page.evaluate(() => window.demo.log.slice(-5));
const gaps = beats.slice(1).map((b, i) => b.t - beats[i].t);
check(beats.length === 5 && gaps.every((g) => Math.abs(g - 500) < 80), `beat callbacks every ${gaps.map((g) => Math.round(g)).join(', ')} ms (120 BPM: 500)`);

// 4. sound effects and voices through their buses: offline players render exactly what the engine renders, at
// the bus's volume; muting the bus silences it
const buses = await within(60000, 'sfx and voice buses', async () => {
  const A = window.MyGameAudio, sr = 44100;
  const diff = (out, want, at, g) => {
    const i0 = Math.round(at * sr);
    let d = 0, e = 0;
    for (let c = 0; c < 2; c++) {
      const o = out.getChannelData(c), w = c ? want.R : want.L;
      for (let i = 0; i < w.length && i0 + i < o.length; i++) {
        d = Math.max(d, Math.abs(o[i0 + i] - w[i] * g));
        e = Math.max(e, Math.abs(o[i0 + i]));
      }
    }
    return { d, e };
  };
  const off1 = new OfflineAudioContext(2, sr, sr);
  const p1 = A.createPlayer({ context: off1 });
  const musicStart = p1.volume('music'); // a new player's music level, before a game sets one
  p1.volume('sfx', 0.5);
  await p1.preload(['coin']); // its first take renders in the quick worker; ready, it plays at once
  p1.sfx('coin');
  const coin = diff(await off1.startRendering(), A.renderSfx(A.SOUNDS.coin, { seed: 1 }), Math.ceil(0.005 * sr) / sr, 0.5);
  // A single frame can contain many pickups. Isolated sound checks miss their summed peak.
  const burst = new OfflineAudioContext(2, sr, sr);
  const many = A.createPlayer({ context: burst });
  await many.preload(['coin']);
  for (let k = 0; k < 8; k++) many.sfx('coin');
  const signal = await burst.startRendering();
  const burstPeak = A.ears(signal.getChannelData(0), signal.getChannelData(1)).true_peak_dbtp;
  many.dispose();
  const off2 = new OfflineAudioContext(2, sr, sr);
  const p2 = A.createPlayer({ context: off2 });
  p2.mute('sfx', true);
  await p2.preload(['explosion']);
  p2.sfx('explosion');
  const muted = diff(await off2.startRendering(), A.renderSfx(A.SOUNDS.explosion, { seed: 1 }), Math.ceil(0.005 * sr) / sr, 0);
  const off3 = new OfflineAudioContext(2, sr * 3, sr);
  const p3 = A.createPlayer({ context: off3 });
  await p3.say('Hello there!', 'villager');
  const voice = diff(await off3.startRendering(), A.speak('Hello there!', 'villager'), 0.02, 1);
  return { coin, muted, voice, musicStart, burstPeak, sounds: Object.keys(A.SOUNDS).length };
});
check(buses.coin.d < 1e-5 && buses.coin.e > 0.05, `a sound effect plays through the sfx bus at its volume (0.5: largest difference ${buses.coin.d.toExponential(1)})`);
check(buses.muted.e === 0, 'muting the sfx bus silences it');
check(buses.burstPeak <= -1 && buses.burstPeak > -12, `eight coins in one frame peak at ${buses.burstPeak} dBTP`);
check(buses.musicStart === 0.1, `music starts at 10% until a game sets it (volume('music') is ${buses.musicStart})`);
check(buses.voice.d < 1e-5 && buses.voice.e > 0.05, `a voice plays through the voice bus (largest difference ${buses.voice.d.toExponential(1)})`);

// Real workers and Web Audio, with a game-owned context. No "main" cue in this songbook.
const game = await within(20000, 'player lifecycle', async () => {
  const A = window.MyGameAudio, sr = A.SR;
  const song = Object.freeze({
    bpm: 240, meter: [2, 4], grid: 8, tail: 0.1,
    instruments: { i: 'chip_pulse' }, parts: { p: { inst: 'i' } },
    sections: { intro: { bars: 1, parts: { p: '| .:8 |' } }, body: { bars: 1, parts: { p: '| G4:8 |' } } },
    loops: { play: { intro: ['intro'], body: ['body'] } }, form: ['intro', 'body'],
  });
  const peak = (buf, start = 0, end = buf.length) => buf.getChannelData(0).subarray(start, end).reduce((x, y) => Math.max(x, Math.abs(y)), 0);
  const off = new OfflineAudioContext(2, sr * 2, sr);
  const p = A.createPlayer({ context: off, cache: false });
  let error;
  try { await p.music({ ...song, parts: { p: { inst: 'i', fx: [['bad insert']] } } }, { loop: false }); }
  catch (e) { error = e.message; }
  await p.music(song, { loop: false });
  const once = await off.startRendering();
  const done = !p.pos.playing;
  p.dispose();
  const ctx = new OfflineAudioContext(2, sr, sr);
  const q = A.createPlayer({ context: ctx, cache: false, buses: { sfx: ctx.destination } });
  await q.music(song, { cue: 'play', intro: false });
  const cold = await ctx.startRendering();
  q.dispose();
  const host = new OfflineAudioContext(2, sr, sr);
  const r = A.createPlayer({ context: host, buses: { sfx: host.destination } });
  await r.preload(['coin']);
  r.mute('master', true);
  r.sfx('coin');
  const muted = await host.startRendering();
  r.dispose();
  const level = new OfflineAudioContext(2, sr, sr);
  const s = A.createPlayer({ context: level });
  await s.preload(['coin']);
  s.sfx('coin', { loop: true });
  const voice = await s.say('Hello');
  s.dispose();
  await voice.done;
  const stopped = await level.startRendering();
  return { error, done, intro: peak(once, 0, sr / 3), body: peak(once, sr / 2), cold: peak(cold, 0, sr / 3), muted: peak(muted), stopped: peak(stopped) };
});
check(/bad insert/.test(game.error) && game.done && game.intro === 0 && game.body > 0, 'a failed worker job rejects, then a songbook streams its form once and ends');
check(game.cold > 0, 'intro: false skips the silent intro on a cold stream');
check(game.muted === 0 && game.stopped === 0, 'master mute reaches the host mixer and dispose silences effects and voices on a shared context');

// the sound board and the dialog box: the music ducks while a character talks, the text follows the syllables
await page.click('nav a[data-view=sounds]');
for (const n of ['coin', 'step_gravel', 'explosion', 'door_open', 'ui_confirm']) await page.click(`#sfx-${n}`);
await page.click('#sfx-amb_rain');
await page.waitForTimeout(300);
check(await page.getAttribute('#sfx-amb_rain', 'aria-pressed') === 'true', 'an ambient loop stays selected while playing');
await page.click('#stop-all');
check(await page.getAttribute('#sfx-amb_rain', 'aria-pressed') === 'false', 'Stop also ends ambient loops');
await page.evaluate(() => window.demo.play('chiptune'));
await page.waitForTimeout(300);
const talk = await within(30000, 'dialog', async () => {
  const p = window.demo.player, text = 'Is that a sword? I sell the finest blades in town.';
  const v = await window.demo.say(text, 'merchant', 'happy');
  await new Promise((r) => setTimeout(r, 700));
  const during = p.bus('music').gain.value, partial = document.getElementById('dialog-text').textContent;
  await v.done;
  await new Promise((r) => setTimeout(r, 1500));
  return { during, after: p.bus('music').gain.value, partial, full: document.getElementById('dialog-text').textContent, text, syllables: v.syllables.length };
});
const vol = await page.evaluate(() => window.demo.player.volume('music'));
check(Math.abs(talk.during - 0.6 * vol) < 0.05 && talk.after > 0.95 * vol, `the music ducks to ${talk.during.toFixed(2)} while the merchant talks and returns to ${talk.after.toFixed(2)} (its volume ${vol})`);
check(talk.partial.length > 0 && talk.partial.length < talk.text.length && talk.text.startsWith(talk.partial) && talk.full === talk.text,
  `the dialog box shows the line syllable by syllable (${talk.partial.length} of ${talk.text.length} characters after 0.7 s, then all; ${talk.syllables} syllables)`);
check(buses.sounds >= 40, `the sound board has ${buses.sounds} sounds`);

// a sound's first play renders in the quick worker, so the page's own thread stays free for drawing (through 0.19.0
// the first take rendered here: the thunder held the page for about a quarter of a second)
const first = await within(30000, 'first play', async () => {
  const p = window.MyGameAudio.createPlayer({ cache: false });
  p.context();
  const ch = new MessageChannel();
  let last = performance.now(), block = 0, on = true;
  ch.port1.onmessage = () => {
    const t = performance.now();
    block = Math.max(block, t - last);
    last = t;
    if (on) ch.port2.postMessage(0);
  };
  ch.port2.postMessage(0);
  const t0 = performance.now();
  const h = p.sfx('thunder');
  const call = performance.now() - t0;
  while (!(h.duration > 0) && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 5));
  const start = performance.now() - t0;
  on = false;
  h.stop(0.01);
  p.dispose();
  return { call, start, block };
});
check(first.call < 20 && first.block < 100 && first.start < 20000,
  `a sound's first play leaves the page's thread free: sfx() returned in ${first.call.toFixed(1)} ms, the thread was never busy for more than ${first.block.toFixed(0)} ms, and the thunder started ${first.start.toFixed(0)} ms later`);

// 5. a MusicXML score dropped on the page plays, streamed, within seconds: read in the browser, no Python
const mxl = readFileSync(root + 'library/scores/beethoven-symphony-5-i.mxl');
const dt = await page.evaluateHandle(({ b64, name }) => {
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  const d = new DataTransfer();
  d.items.add(new File([bytes], name, { type: 'application/vnd.recordare.musicxml' }));
  return d;
}, { b64: mxl.toString('base64'), name: 'Beethoven_Op.67_1.mxl' });
const dropT0 = Date.now();
await page.dispatchEvent('#drop', 'drop', { dataTransfer: dt });
await page.waitForFunction(() => window.demo.score && (window.demo.score.startMs != null || window.demo.score.error), null, { timeout: 60000 });
const drop = await page.evaluate(() => ({ ...window.demo.score, once: !!window.demo.player.cur?.once, status: document.getElementById('score-status').textContent }));
check(!drop.error && drop.report.bars === 626 && drop.report.parts.length === 18, `a dropped .mxl (Beethoven 5, I) was read in the browser in ${(drop.importMs / 1000).toFixed(2)} s: ${drop.report?.bars} bars, ${drop.report?.parts.length} parts${drop.error ? ' ERROR ' + drop.error : ''}`);
check(drop.once && drop.startMs <= 8000, `it sounded ${(drop.startMs / 1000).toFixed(2)} s after the drop, streamed (${((Date.now() - dropT0) / 1000).toFixed(1)} s wall clock)`);
await page.waitForTimeout(3000);
const still = await page.evaluate(() => ({ playing: window.demo.player.pos.playing, bar: window.demo.player.pos.bar, time: window.demo.player.pos.time }));
check(still.playing && still.time > 2, `three seconds later it is still playing: ${still.time.toFixed(1)} s in, bar ${still.bar + 1}`);

// an ABC tune dropped on the page plays
const abc = `X:1\nT:Lantern Reel\nM:4/4\nL:1/8\nQ:1/4=110\nK:D\n|:"D"A2 FA dAFA|"G"B2 GB "D"AFDF|"Em"E2 EF GFEF|"A7"(3ABc ec dcBA:|\n`;
const dt2 = await page.evaluateHandle((text) => {
  const d = new DataTransfer();
  d.items.add(new File([text], 'reel.abc', { type: 'text/plain' }));
  return d;
}, abc);
await page.evaluate(() => { window.demo.score = null; });
await page.dispatchEvent('#drop', 'drop', { dataTransfer: dt2 });
await page.waitForFunction(() => window.demo.score && (window.demo.score.startMs != null || window.demo.score.error), null, { timeout: 30000 });
const tune = await page.evaluate(() => window.demo.score);
check(!tune.error && tune.format === 'abc' && tune.report.bars === 8, `a dropped ABC tune plays: ${tune.title}, ${tune.report?.bars} bars with its repeat, ${tune.report?.chordSymbols} chord symbols, sounding ${(tune.startMs / 1000).toFixed(2)} s after the drop${tune.error ? ' ERROR ' + tune.error : ''}`);

// every example in Write plays: one for each format the page reads
await page.click('nav a[data-view=write]');
const examples = await page.evaluate(() => [...document.querySelectorAll('#example option')].map((o) => o.value).filter(Boolean));
const formats = [];
for (const id of examples) {
  await page.selectOption('#example', id);
  await page.evaluate(() => { window.demo.score = null; });
  await page.click('#w-play');
  await page.waitForFunction(() => window.demo.score && (window.demo.score.startMs != null || window.demo.score.error), null, { timeout: 60000 });
  const r = await page.evaluate(() => window.demo.score);
  formats.push(`${r.format ?? id} ${r.error ? `ERROR ${r.error}` : `${(r.startMs / 1000).toFixed(1)} s`}`);
  if (r.error) problems.push(`example ${id}: ${r.error}`);
}
const fmts = new Set(formats.map((f) => f.split(' ')[0]));
check(formats.every((f) => !f.includes('ERROR')) && ['abc', 'kern', 'musicxml', 'midi', 'song'].every((f) => fmts.has(f)), `every example in Write plays, one for each format (${formats.join(', ')})`);
await page.fill('#src', 'X:1\nT:Win\n%%stinger win\nM:4/4\nL:1/4\nQ:1/4=120\nK:C\nV:1 name="Flute"\nc e g c |]');
check(await page.isDisabled('#w-copy') && await page.isDisabled('#w-midi') && await page.isDisabled('#w-tune'), 'editing the score disables actions on the old import');
await page.click('#w-play');
await page.waitForFunction(() => window.demo.score?.title === 'Win' && window.demo.score.startMs != null || window.demo.score?.error, null, { timeout: 30000 });
check(await page.evaluate(() => window.demo.player.cur?.once && !window.demo.score.error), 'a book of only a stinger plays once without a main cue');

// a loop of the game list, cut from its score by the server: played, quietened, and brought to its own end
await page.click('nav a[data-view=listen]');
await page.click('[data-scene=racing]');
const scene = await page.evaluate(() => [...document.querySelectorAll('#loops .it')].map((r) => r.dataset.loop));
await page.fill('#loop-q', 'brahms dash');
await page.click('#loop-open-road');
await page.waitForFunction(() => window.demo.playing === 'loop:open-road' && window.demo.player.pos.playing && !window.demo.player.cur.streaming, null, { timeout: 90000 });
const round = await page.evaluate(() => ({ shown: document.querySelectorAll('#loops .it').length, loops: window.demo.player.cur.sources.some((s) => s.loop), layers: window.demo.player.layers() }));
await page.locator('[data-loop=open-road] input[type=range]').evaluate((e) => { e.value = 0; e.dispatchEvent(new Event('input')); });
const calm = await page.evaluate(() => window.demo.player.layers());
await page.click('[data-loop=open-road] .do button');
await page.waitForFunction(() => window.demo.player.pos.cue === 'end', null, { timeout: 30000 });
const closing = await page.waitForFunction(() => { const t = document.getElementById('pos').textContent; return / of 0:/.test(t) && t; }, null, { timeout: 5000 }).then((x) => x.jsonValue());
check(scene.length > 20 && scene.includes('open-road') && round.shown === 1 && round.loops && Object.values(round.layers).every((g) => g === 1) && calm.brass === 0 && calm.base === 1,
  `a loop plays from its scene (${scene.length} for a race) and goes round, and its intensity moves its layers (${Object.keys(calm).join(', ')})`);
check(!await page.isVisible('[data-loop=open-road] .do'), `its ending plays once (${closing})`);

// a library score, fetched from beside the page, read in a worker and played
await page.fill('#lib-q', 'traumerei');
await page.click('#lib-schumann-traumerei');
await page.waitForFunction(() => window.demo.playing === 'lib:schumann-traumerei' && window.demo.player.pos.playing, null, { timeout: 30000 });
const lib = await page.evaluate(() => ({ shown: [...document.querySelectorAll('#library .it')].filter((r) => !r.hidden).length, title: document.getElementById('now-title').textContent, from: window.demo.libFrom['schumann-traumerei'] }));
check(lib.shown === 1 && lib.title.includes('Träumerei') && lib.from === 'score', `a library score was fetched beside the page, read and played (${lib.title}); the search left ${lib.shown} row`);
// the page built to publish: the claude.ai viewer serves no score files, so there the piece comes read ahead of time
const songs = join(root, 'out', 'page-test', 'songs');
await librarySongs(songs, { only: ['schumann-traumerei'] });
const cut = join(root, 'out', 'page-test', 'loops');
await loopSongs(cut, { only: ['swan-theme'] });
const pub = await serve(0, await build({ out: null, published: true }), { songs, loops: cut });
await new Promise((r) => (pub.listening ? r() : pub.once('listening', r)));
const page2 = await openPage(' (as published)');
await page2.goto(`http://localhost:${pub.address().port}/`);
await page2.waitForFunction(() => window.demo && window.MyGameAudio);
await page2.fill('#lib-q', 'traumerei');
await page2.click('#lib-schumann-traumerei');
await page2.waitForFunction(() => window.demo.playing === 'lib:schumann-traumerei' && window.demo.player.pos.playing, null, { timeout: 30000 });
const from2 = await page2.evaluate(() => window.demo.libFrom['schumann-traumerei']);
check(from2 === 'read ahead', `as published, with no score files beside the page, it plays from its score read ahead of time (${from2})`);
await page2.fill('#loop-q', 'swan lake');
await page2.click('#loop-swan-theme');
await page2.waitForFunction(() => window.demo.playing === 'loop:swan-theme' && window.demo.player.pos.playing, null, { timeout: 30000 });
check(true, 'and so does a loop');
const kept = await page2.evaluate(() => ({ clips: document.querySelectorAll('.crow button.play').length, off: document.querySelectorAll('.crow button.play[disabled]').length }));
check(kept.clips > 0 && (kept.off === 0 || existsSync(join(root, 'out', 'compare', 'web'))), `as published, the comparison counts on the recordings that are on the page already (${kept.clips - kept.off} of ${kept.clips})`);
await page2.close();
pub.close();
// the page built for another site (--site), in a frame on another origin's page as 52in1 runs its games, with the
// player's volumes in window.AIHubSettings as 52in1 hands them over: nothing from other sites, no Compare view, the
// library read ahead of time, music and effects scaled by the host's volumes, and a MIDI file saved from the frame
const site = await serve(0, await build({ out: null, site: true }), { songs, loops: cut });
await new Promise((r) => (site.listening ? r() : site.once('listening', r)));
const page3 = await openPage(' (for a site)');
const away = [];
page3.on('request', (q) => {
  const u = new URL(q.url());
  if (!['data:', 'blob:', 'about:'].includes(u.protocol) && u.port !== String(site.address().port)) away.push(q.url());
});
await page3.addInitScript(() => {
  if (window.top === window.self) return;
  window.AIHubSettings = Object.assign(new EventTarget(), { music: 0.5, effects: 0.25 });
});
await page3.setContent(`<iframe src="http://127.0.0.1:${site.address().port}/" allow="autoplay" style="width:1060px;height:1360px;border:0"></iframe>`);
const frame = await (await page3.waitForSelector('iframe')).contentFrame();
await frame.waitForFunction(() => window.demo && window.MyGameAudio);
const volsIn = () => frame.evaluate(() => ['music', 'sfx', 'voice'].map((b) => window.demo.player.volume(b)).join('/'));
const s3 = await frame.evaluate(() => ({
  framed: window.top !== window.self, tabs: [...document.querySelectorAll('nav.tabs a')].map((a) => a.dataset.view).join(', '),
  saves: ['#w-midi', '#t-midi'].every((id) => !document.querySelector(id).hidden),
}));
s3.vols = await volsIn();
await frame.evaluate(() => {
  window.AIHubSettings.music = 0.2;
  window.AIHubSettings.dispatchEvent(new Event('change'));
});
const vols2 = await volsIn();
check(s3.framed && s3.tabs === 'listen, sounds, write, tune' && s3.saves, `for another site, in a frame: the views ${s3.tabs}, no Compare; Save as MIDI offered`);
check(s3.vols === '0.5/0.25/0.25' && vols2 === '0.2/0.25/0.25', `the host's volumes scale music and effects (music/effects/voices ${s3.vols}), and again when they change (${vols2})`);
await frame.fill('#lib-q', 'traumerei');
await frame.click('#lib-schumann-traumerei');
await frame.waitForFunction(() => window.demo.playing === 'lib:schumann-traumerei' && window.demo.player.pos.playing, null, { timeout: 30000 });
const from3 = await frame.evaluate(() => window.demo.libFrom['schumann-traumerei']);
await frame.click('#tune-chiptune');
const [framedSave] = await Promise.all([page3.waitForEvent('download', { timeout: 10000 }), frame.click('#t-midi')]);
const mid3 = readFileSync(await framedSave.path());
check(from3 === 'read ahead' && mid3.subarray(0, 4).toString('latin1') === 'MThd',
  `for another site, the library plays read ahead of time (${from3}), and the frame saves a MIDI file (${framedSave.suggestedFilename()}, ${mid3.length} bytes)`);
await frame.click('#stop-all');
check(away.length === 0, `for another site, nothing is fetched from another origin${away.length ? `: ${away.slice(0, 3).join(', ')}` : ''}`);
await page3.close();
site.close();

// 6. Tune: the orchestral song, changed as it plays
await page.click('#tune-orchestral');
const tuned = await page.evaluate(() => {
  const set = (id, v) => {
    const el = document.getElementById(id);
    el.value = v;
    el.dispatchEvent(new Event('input'));
  };
  set('t-tempo', 120);
  set('t-tr', 2);
  const rows = [...document.querySelectorAll('#t-parts .grp')];
  const sel = rows.map((r) => r.querySelector('select')).find((x) => !x.disabled);
  sel.value = 'horn';
  sel.dispatchEvent(new Event('change'));
  document.querySelector('#t-parts .grp:last-child .ms button').click(); // mute the last part
  const s = window.demo.tunedSong(), base = window.demo.songs.orchestral;
  return { bpm: s.bpm, base: base.bpm, key: s.key, baseKey: base.key, parts: Object.keys(s.parts).length, baseParts: Object.keys(base.parts).length, horn: Object.values(s.instruments).includes('horn'), changes: document.querySelectorAll('#t-changes li').length };
});
check(Math.abs(tuned.bpm - tuned.base * 1.2) < 0.01 && tuned.key !== tuned.baseKey && tuned.horn && tuned.parts === tuned.baseParts - 1 && tuned.changes === 4,
  `Tune changes the song: ${tuned.base} to ${tuned.bpm} BPM, ${tuned.baseKey} to ${tuned.key}, a part on the horn, one part muted (${tuned.changes} changes listed)`);
await page.click('#t-play');
await page.waitForFunction(() => /^Playing from bar/.test(document.getElementById('t-status').textContent), null, { timeout: 30000 });
await page.waitForTimeout(1500);
await page.evaluate(() => {
  const el = document.getElementById('t-dyn');
  el.value = 1.3;
  el.dispatchEvent(new Event('input'));
});
await page.waitForFunction(() => /^Changing/.test(document.getElementById('t-status').textContent), null, { timeout: 5000 });
await page.waitForFunction(() => /^Playing from bar/.test(document.getElementById('t-status').textContent), null, { timeout: 30000 });
check(await page.evaluate(() => window.demo.player.pos.playing && window.demo.playing === 'tune'), `a change while it plays takes it up again: ${await page.$eval('#t-status', (e) => e.textContent)}`);
const [saved] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('#t-midi')]);
const mid = readFileSync(await saved.path());
check(mid.subarray(0, 4).toString('latin1') === 'MThd' && mid.length > 1000 && saved.suggestedFilename().endsWith('.mid'),
  `"Save as MIDI" saves the tuned song as a Standard MIDI File (${saved.suggestedFilename()}, ${mid.length} bytes)`);
await page.click('#stop-all');
const remaining = await page.evaluate(() => {
  const rows = document.querySelectorAll('#t-parts .grp').length;
  for (let i = 0; i < rows; i++) {
    const button = document.querySelectorAll('#t-parts .grp')[i].querySelector('.ms button');
    if (button.getAttribute('aria-pressed') !== 'true') button.click();
  }
  return Object.keys(window.demo.tunedSong().parts).length;
});
check(remaining === 0, 'muting every part keeps the mix silent');

// Alternate performances are ordinary editable scores. Changing the tone in
// Tune must leave both the score on the Listen card and its source alone.
await page.selectOption('#t-pick', 'song:beethoven_moonlight');
await page.selectOption('#t-piano', 'concert');
check(await page.evaluate(() => {
  const demo = window.demo;
  return demo.tunedSong().instruments.piano.tone === 'concert' &&
    !demo.songs.beethoven_moonlight.instruments.piano.tone && document.querySelector('#t-bows-l').hidden;
}), 'Tune offers concert piano for an existing score without changing the original');
const tones = [];
for (const tone of ['concert', 'grand', 'standard']) {
  await page.selectOption('#t-piano', tone);
  tones.push(await page.evaluate(() => `${window.demo.tunedSong().instruments.piano.tone}: ${document.querySelector('#t-changes').textContent}`));
}
check(tones.join() === 'concert: Concert piano,grand: Grand piano,standard: Standard piano', `Tune names the piano tone it plays (${tones.join(', ')})`);
await page.click('#t-reset');
check(await page.evaluate(() => !window.demo.tunedSong().instruments.piano.tone), 'reset restores the original piano');
await page.selectOption('#t-pick', 'song:summer-bows');
await page.selectOption('#t-bows', 'standard');
check(await page.evaluate(() => {
  const demo = window.demo;
  return demo.songs['summer-bows'].instruments.violins.shortBows &&
    !demo.tunedSong().instruments.violins.shortBows && document.querySelector('#t-piano-l').hidden &&
    demo.songs['moonlight-phrased'].credit.id === 'beethoven-moonlight-i' &&
    demo.songs['night-run'].layers.push.includes('guitar') && demo.songs['pit-lane'].layers.groove.includes('beat');
}), 'the new arrangements have their source and layers, and short bows can be switched off');

// a loop of the game list, pasted as the song it is: its loud and soft are { range, about }, and Tune turns the range
await page.click('nav a[data-view=write]');
await page.fill('#src', `export default ${JSON.stringify((await prepareScore('open-road')).song)};`);
await page.click('#w-play');
await page.waitForFunction(() => window.demo.score?.error || window.demo.score?.title === 'Open road' && window.demo.score.startMs != null, null, { timeout: 60000 });
await page.click('#w-tune');
await page.evaluate(() => { const x = document.getElementById('t-dyn'); x.value = 1; x.dispatchEvent(new Event('input', { bubbles: true })); });
const wide = await page.evaluate(() => ({ error: window.demo.score.error, now: window.demo.tunedSong().dynamics, text: document.getElementById('t-dyn-o').textContent }));
check(!wide.error && wide.now?.range === 1 && wide.now.about > 0 && wide.text === '1.0×', `a loop opens in Tune, and its range turns about its own middle (${JSON.stringify(wide)})`);

// 7. Compare: the blind knockout to a pick. With no store behind this page, finishing offers the picks to copy.
await page.click('nav a[data-view=compare]');
const availability = await page.evaluate(() => [...document.querySelectorAll('section.piece')].map((sec) => ({
  buttons: [...sec.querySelectorAll('button.play')].map((b) => [b.dataset.file, b.disabled]),
  disabled: sec.querySelector('.koB').disabled, note: !!sec.querySelector('.clip-note'),
})));
check(availability.length > 0 && availability.every(({ buttons, disabled, note }) => {
  const missing = buttons.some(([, off]) => off);
  return buttons.every(([file, off]) => off === !existsSync(join(root, 'out/compare', file))) && disabled === missing && note === missing;
}), 'Compare keeps rankings and enables only available clips and complete listening tests');
const ko = await within(30000, 'knockout', async () => {
  const c = window.demo.compare, id = 'moonlight';
  c.start(id);
  const sec = document.getElementById(`cmp-${id}`), shown = () => [...sec.querySelectorAll('.crow[data-id]')].filter((r) => getComputedStyle(r).display !== 'none');
  const r1 = c.ko[id].rounds[0].order;
  const blind = shown().length === r1.length && shown().every((r) => getComputedStyle(r.querySelector('.name')).display === 'none');
  r1.forEach((x, k) => c.thumb(id, x, k < 4 ? 'up' : 'down'));
  c.next(id);
  const r2 = c.ko[id].rounds[1].order;
  r2.forEach((x, k) => c.thumb(id, x, k < 2 ? 'up' : 'down'));
  c.next(id);
  const r3 = c.ko[id].rounds[2].order;
  c.thumb(id, r3[0], 'up');
  c.thumb(id, r3[1], 'down');
  const o = c.outcome(c.ko[id]);
  c.next(id); // one left: it finishes
  await new Promise((r) => setTimeout(r, 300));
  const pick = sec.querySelector(`.crow[data-id="${CSS.escape(o.pick)}"]`);
  return {
    blind, sizes: [r1.length, r2.length, r3.length], left: shown().length, pick: o.pick, depth: o.depth[o.pick],
    better: o.marks.filter((m) => m.mark === 'better').length, good: o.marks.filter((m) => m.mark === 'good').length, none: o.marks.filter((m) => !m.mark).length,
    verdict: pick.querySelector('.verdict').textContent, first: sec.querySelector('.crow[data-id]') === pick, msg: sec.querySelector('.after .msg').textContent,
  };
});
check(ko.blind && ko.sizes.join() === '19,4,2' && ko.pick && ko.depth === 3 && ko.better === 2 && ko.good === 2 && ko.none === 15,
  `the blind knockout: ${ko.sizes.join(' then ')} clips, names hidden; the pick, kept three rounds, and the runner-up count Better, the two out in round 2 Good, the rest not good`);
check(ko.first && ko.left === 19 && /your pick/.test(ko.verdict) && /copy your picks/i.test(ko.msg), `finishing shows every name, the pick first (${ko.verdict}), and with no store offers the picks to copy`);

// 8. render speed. A cue on one worker, then its parts across four (the same samples); then on a phone-class CPU:
// Chromium's 4x CPU slowdown (what Lighthouse uses for a mid-range phone), which slows the page's own thread, so that
// render runs there (workers: 0).
await page.evaluate(() => window.demo.player.stop({ fade: 0.05 }));
const cueOf = async (opts, name) => {
  return within(240000, `render speed (${name})`, async ({ o, n }) => {
    const A = window.MyGameAudio, song = window.demo.songs[n];
    const p = A.createPlayer({ cache: false, stream: false, ...o });
    const t = performance.now();
    const d = await p.prepare(song, 'main');
    const ms = performance.now() - t;
    // the decoded loop: an AudioBuffer per layer; its energy, summed in a fixed order, fingerprints the samples
    let sum = 0;
    for (const buf of Object.values(d.loop ?? {})) for (let c = 0; c < buf.numberOfChannels; c++) for (const x of buf.getChannelData(c)) sum += x * x;
    const secs = (d.body ?? d.meta?.body ?? 0) + (d.intro ?? d.meta?.intro ?? 0);
    p.dispose();
    return { ms: Math.round(ms), secs, energy: sum };
  }, { o: opts, n: name });
};
const one = await cueOf({ workers: 1, parallel: false }, 'orchestral');
const four = await cueOf({ workers: 4, parallel: true }, 'orchestral');
console.log(`     orchestral cue: ${one.ms} ms on one worker, ${four.ms} ms with its parts on four (${(one.ms / four.ms).toFixed(1)}x)`);
check(four.energy === one.energy && one.energy > 0, 'a cue rendered part by part on four workers equals the one-worker render');
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
const phone = await cueOf({ workers: 0 }, 'chiptune');
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
const desk = await cueOf({ workers: 0 }, 'chiptune');
console.log(`     chiptune cue (${phone.secs.toFixed(1)} s of music) on this thread: ${desk.ms} ms here, ${phone.ms} ms at a 4x CPU slowdown (phone-class)`);
check(phone.ms > 2 * desk.ms, 'the CPU slowdown took effect');

// Native math has differed even across V8 releases. Compare the bytes from the game
// bundle with the very same reference buffers used by the Node tests.
const golden = JSON.parse(readFileSync(join(root, 'test/golden.json')));
// the library scores with a hash that the page does not carry
const carried = await page.evaluate(() => Object.keys(window.demo.songs));
const others = Object.fromEntries(await Promise.all(Object.keys(golden.songs).filter((id) => !carried.includes(id)).map(async (id) => [id, await loadScore(id)])));
const mismatches = await within(480000, 'browser render hashes', async ({ golden, line, others }) => {
  const A = window.MyGameAudio, failed = [];
  async function match(id, expected, { L, R }) {
    const both = new Float32Array(L.length + R.length);
    both.set(L);
    both.set(R, L.length);
    const hash = await crypto.subtle.digest('SHA-256', both);
    const hex = [...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (hex !== expected) failed.push(id);
  }
  for (const [id, hash] of Object.entries(golden.songs)) {
    const s = window.demo.songs[id] ?? others[id];
    await match(id, hash, A.renderSong({ ...s, form: s.form.slice(0, 2), tail: 1.5 }));
  }
  for (const [id, hash] of Object.entries(golden.sounds)) {
    const [kind, name] = id.split(':');
    await match(id, hash, kind === 'sfx' ? A.renderSfx(A.SOUNDS[name], { seed: 1 }) : A.speak(line, name));
  }
  return failed;
}, { golden, line: LINE, others });
check(!mismatches.length, `Chromium matches Node's ${Object.keys(golden.songs).length} song and ${Object.keys(golden.sounds).length} sound and voice hashes${mismatches.length ? ': different ' + mismatches.join(', ') : ''}`);

// no console errors
await page.evaluate(() => window.demo.player.stop({ fade: 0.2 }));
await page.waitForTimeout(400);
mkdirSync(root + 'out', { recursive: true });
await page.screenshot({ path: root + 'out/page.png', fullPage: true });
check(problems.length === 0, `no console errors or warnings${problems.length ? ': ' + problems.join(' | ') : ''}`);

await browser.close();
srv.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall page checks passed');
process.exit(failed ? 1 : 0);
