// The studio page's script (web/page.html; web/build.mjs inlines it with the engine and the data): the deck and its
// note roll, Listen, Sounds, Write and Tune. web/compare.js, the Compare view, follows it in the same block and uses
// what is declared here. Everything is rendered by the engine in this browser; the only fetched files are library
// scores and the comparison's clips, beside the page.
const A = window.MyGameAudio;
const DATA = JSON.parse(document.getElementById('data').textContent);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Two that a TV's browser may lack (Samsung's of 2022 is Chromium 85; the engine's file brings the ones that it needs)
Element.prototype.replaceChildren ??= function (...kids) {
  this.textContent = '';
  this.append(...kids);
};
const copyOf = (x) => (window.structuredClone ? structuredClone(x) : JSON.parse(JSON.stringify(x)));
// conveniences kept on this device only (a remembered view, the last text written): the page works without them
const store = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off or full */ } },
};
const clock = (s) => {
  const t = Math.max(0, Math.round(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// search text without case or accents: "traumerei" finds Träumerei, "dvorak" Dvořák
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ICON = {
  play: '<svg viewBox="0 0 16 16"><path d="M3 1.5v13l11-6.5z"/></svg>',
  stop: '<svg viewBox="0 0 16 16"><path d="M2.5 2.5h11v11h-11z"/></svg>',
  pause: '<svg viewBox="0 0 16 16"><path d="M3 1.5h3.5v13H3zM9.5 1.5H13v13H9.5z"/></svg>',
};
const SONGS = DATA.songs;
const titleOf = (song) => (song.by && song.group !== 'game' ? `${song.title}, ${song.by}` : song.title ?? 'Untitled');
$('#version').textContent = `engine ${A.VERSION}`;

// A TV has a remote and no keyboard (?tv, for a browser that does not say that it is one's). Its chip is a cheap phone's: an
// orchestra begins with fewer players there, until its loop is ready
const tv = isTv(navigator.userAgent, matchMedia('(any-pointer: none)').matches) || /[?&]tv\b/.test(location.search);
const player = A.createPlayer({ stream: tv ? 'light' : true });
// the music volume is the page's slider (a page for listening: full, where a game starts at 10%). A host that hands
// its pages the player's volumes, as 52in1 does in window.AIHubSettings (music, and effects for every other sound,
// voices included), scales them as its games do, and again when they change.
const host = window.AIHubSettings;
const unit = (x, or = 1) => (Number.isFinite(Number(x)) && x !== null && x !== '' ? Math.min(1, Math.max(0, Number(x))) : or);
let ownMusic = unit(store.get('mga-studio:music'));
function volumes() {
  player.volume('music', ownMusic * unit(host?.music));
  player.volume('sfx', unit(host?.effects));
  player.volume('voice', unit(host?.effects));
}
volumes();
host?.addEventListener?.('change', volumes);
// hooks for tools/page_test.mjs, and for anyone poking at the page from the console
const demo = (window.demo = { player, songs: SONGS, log: [], playing: null });

// --- views: one at a time, named in the address (#listen, #sounds, #write, #tune, #compare) -----------------------
// a page built for another site (--site) ships no rendered audio, so it has no comparison and no Compare view
const VIEWS = ['listen', 'sounds', 'write', 'tune', ...(DATA.compare ? ['compare'] : [])];
if (!DATA.compare) $('nav.tabs a[data-view=compare]').remove();
function show(view) {
  if (!VIEWS.includes(view)) view = 'listen';
  for (const v of VIEWS) $(`#view-${v}`).hidden = v !== view;
  $$('nav.tabs a').forEach((a) => (a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  store.set('mga-studio:view', view);
  demo.view = view;
  demo.shown?.();
}
const steps = { add: true }; // (a remote's Back leaves the page from any view: web/pad.js)
const go = (view) => {
  if (location.hash === `#${view}`) return show(view);
  if (steps.add) return void (location.hash = view);
  history.replaceState(history.state, '', `#${view}`);
  show(view);
};
for (const a of $$('nav.tabs a')) a.addEventListener('click', (e) => {
  if (steps.add) return;
  e.preventDefault();
  go(a.dataset.view);
});
addEventListener('hashchange', () => location.hash !== `#${demo.view}` && show(location.hash.slice(1)));

// --- instrument families: the roll's colours and the Tune view's dots ------------------------------------------------
const FAMILIES = { strings: 'Strings', woodwinds: 'Woodwinds', brass: 'Brass', percussion: 'Percussion', keyboards: 'Keys', voices: 'Voices', band: 'Band', synth: 'Synth', chip: 'Chip' };
const BY_TYPE = { chip: 'chip', va: 'synth', fm: 'synth', pluck: 'band', bow: 'strings', reed: 'woodwinds', air: 'woodwinds', strings: 'strings', brass: 'brass', choir: 'voices', modal: 'percussion', drums: 'percussion', perc: 'percussion', piano: 'keyboards', wind: 'woodwinds', organ: 'keyboards', ensemble: 'strings' };
const rootStyle = getComputedStyle(document.documentElement);
const COLOR = Object.fromEntries(Object.keys(FAMILIES).map((f) => [f, rootStyle.getPropertyValue(`--${f}`).trim() || '#999']));
const PRESET = A.PRESETS.instruments;
const instOf = (song, part) => song.instruments?.[song.parts?.[part]?.inst];
const presetName = (ins) => (typeof ins === 'string' ? ins : ins?.preset ?? (PRESET[ins?.rangeName] ? ins.rangeName : null));
function familyOf(song, part) {
  const ins = instOf(song, part), name = presetName(ins);
  if (name && PRESET[name]) return PRESET[name].family;
  if (name === 'drum_kit') return 'percussion';
  if (name === 'chip_noise') return 'chip';
  return BY_TYPE[ins?.kind ?? ins?.type] ?? 'keyboards';
}
// a part whose notes are drum hits, not pitches: transposing leaves it be, the roll draws it on the floor
function unpitched(song, part) {
  const ins = instOf(song, part), name = presetName(ins);
  if (name === 'drum_kit' || name === 'chip_noise' || name === 'percussion') return true;
  return !!ins && typeof ins === 'object' && (ins.type === 'drums' || ins.type === 'perc' || !!ins.kit || (ins.type === 'chip' && ins.ch === 'noise'));
}

// --- the deck: what plays, where it is, its notes rolling past the playhead -------------------------------------------
const now = { kind: null, title: '', loop: false, length: 0, cue: null, song: null, tune: false };
const roll = { notes: [], lo: 48, hi: 84, maxDur: 0, arr: null, ready: false, job: 0 };
const clipAudio = new Audio();
clipAudio.preload = 'none';
const clip = { button: null, label: '' }; // the comparison's recorded clip playing, if one is
function stopClip() {
  if (!clipAudio.paused) clipAudio.pause();
  if (clip.button) {
    clip.button.innerHTML = ICON.play;
    clip.button.classList.remove('on');
  }
  clip.button = null;
}
// between a press of Play and the first sound (a render or an import starting), the deck says so at once
let playToken = 0;
function starting(title) {
  now.starting = title;
  $('#now-title').textContent = title;
  $('#pos').textContent = 'Starting…';
  return ++playToken;
}
function startFailed(token) {
  if (token !== playToken) return;
  now.starting = null;
  $('#now-title').textContent = now.kind ? now.title : 'Nothing playing';
}
function setNow(o) {
  now.starting = null;
  Object.assign(now, { kind: 'music', loop: false, length: 0, cue: null, tune: false, ended: false }, o);
  $('#now-title').textContent = now.title;
  demo.playing = o.name ?? null;
  kick();
}
// the notes of the song as it plays, from the arranger (no audio needed), coloured by family
function buildRoll(song, cue) {
  const job = ++roll.job;
  roll.ready = false;
  setTimeout(() => {
    if (job !== roll.job) return;
    let played = song;
    if (cue) {
      const def = A.cuesOf(song)[cue], ending = cue === 'end' && song.stingers?.end;
      if (def || ending) played = { ...song, form: def ? [...(def.intro ?? []), ...(def.body ?? [])] : ending };
    }
    let arr;
    try {
      arr = A.arrange(played);
    } catch {
      return;
    }
    const notes = [], fams = new Set();
    let lo = 127, hi = 0, maxDur = 0;
    for (const [p, P] of Object.entries(arr.parts)) {
      const fam = familyOf(played, p), drum = unpitched(played, p);
      fams.add(fam);
      for (const e of P.events) {
        const isDrum = drum || e.midi == null;
        notes.push({ t: e.t, d: e.dur, m: e.midi, fam, drum: isDrum });
        if (!isDrum) {
          if (e.midi < lo) lo = e.midi;
          if (e.midi > hi) hi = e.midi;
        }
        if (e.dur > maxDur) maxDur = e.dur;
      }
    }
    notes.sort((a, b) => a.t - b.t);
    Object.assign(roll, { notes, arr, maxDur, lo: lo <= hi ? lo - 2 : 48, hi: lo <= hi ? hi + 2 : 84, ready: true });
    if (!now.loop) now.length = arr.duration;
    $('#legend').replaceChildren(...Object.keys(FAMILIES).filter((f) => fams.has(f)).map((f) => h('span', {}, h('i', { class: 'dot', style: `background:${COLOR[f]}` }), FAMILIES[f])));
    kick();
  }, 30);
}
// the song's own time under the playhead: a loop's passes fold back onto its body
function songTime() {
  const p = player.pos, cur = player.cur;
  if (!p.playing || !cur || cur.t0 == null) return null;
  let t = p.time;
  const intro = cur.d?.intro ?? cur.intro ?? 0, body = cur.d?.body;
  if (now.loop && body > 0 && t >= intro) t = intro + ((t - intro) % body);
  return t;
}
const cv = $('#roll-c'), g = cv.getContext('2d');
let W = 0, H = 0, dpr = 1;
const rollSize = new ResizeObserver(() => {
  const r = cv.getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  W = r.width;
  H = r.height;
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  drawRoll();
});
rollSize.observe(cv);
function drawRoll() {
  if (!W) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const t = now.kind === 'music' ? songTime() : null;
  const idle = $('#roll-idle');
  if (!roll.ready || t == null) {
    idle.hidden = false;
    idle.textContent = now.kind === 'clip' ? `${clip.label}: a recorded clip, so no notes to show.` : now.kind === 'music' ? 'Reading the notes…' : 'The notes of whatever plays scroll here, coloured by instrument family.';
    return;
  }
  idle.hidden = true;
  const span = W < 520 ? 5 : 8, at = 0.28, start = t - span * at, end = start + span, px = W / span;
  const top = 8, floor = H - 14, rows = roll.hi - roll.lo + 1, rh = Math.max(2, (floor - top) / rows);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let m = Math.ceil(roll.lo / 12) * 12; m <= roll.hi; m += 12) g.fillRect(0, Math.round(floor - (m - roll.lo + 1) * rh), W, 1);
  const N = roll.notes;
  let lo = 0, hi = N.length;
  const from = start - roll.maxDur;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (N[mid].t < from) lo = mid + 1;
    else hi = mid;
  }
  for (let i = lo; i < N.length; i++) {
    const n = N[i];
    if (n.t > end) break;
    if (n.t + n.d < start) continue;
    const x = (n.t - start) * px, w = Math.max(2, n.d * px - 1), on = n.t <= t && t < n.t + n.d;
    g.globalAlpha = on ? 1 : n.t > t ? 0.7 : 0.3;
    g.fillStyle = COLOR[n.fam];
    if (n.drum) g.fillRect(x, H - 11, Math.min(w, 4), 7);
    else g.fillRect(x, floor - (n.m - roll.lo + 1) * rh, w, Math.max(2, rh - 1));
  }
  g.globalAlpha = 1;
  g.fillStyle = '#ff6a4f';
  g.fillRect(Math.round(W * at) - 1, 0, 2, H);
}
let raf = 0;
function frame() {
  raf = 0;
  drawRoll();
  if (now.kind === 'music' && player.pos.playing) raf = requestAnimationFrame(frame);
}
function kick() {
  if (!raf) raf = requestAnimationFrame(frame);
}
const beatDots = Array.from({ length: 4 }, () => h('i'));
$('#beat').append(...beatDots);
player.onBeat((p) => {
  demo.log.push({ t: performance.now(), bar: p.bar, beat: p.beat });
  if (demo.log.length > 400) demo.log.splice(0, 200);
  beatDots.forEach((d, i) => d.classList.toggle('on', i === p.beat));
});
function stopMusic() {
  player.stop({ fade: paused ? 0 : 0.4 }); // a start still pending is cancelled too
  clearTimeout(tuneT2);
  tuneT2 = 0;
  tune.late = false;
  stopClip();
  if (paused) pause(false);
  now.starting = null;
  playToken++;
  now.kind = null;
  now.ended = false;
  now.tune = false;
  demo.playing = null;
  $('#now-title').textContent = 'Nothing playing';
  refresh();
  kick();
}
function stopAll() {
  for (const [name, bed] of Object.entries(beds)) if (bed) {
    bed.stop(0.1);
    delete beds[name];
    document.getElementById('sfx-' + name).setAttribute('aria-pressed', 'false');
  }
  speechRequest++;
  demo.speaking?.stop();
  demo.speaking = null;
  stopMusic();
}
$('#stop-all').addEventListener('click', stopAll);
$('#mini-stop').addEventListener('click', stopAll);
// Everything stands still, the clock too, and goes on from there. What was on its way waits as well: a song still being fetched, or a
// change made in Tune (`tune.late`), which is heard once the music goes on
let paused = false;
function pause(on = !paused) {
  if (on === paused || (on && $('#pause-all').disabled)) return;
  paused = on;
  if (now.kind === 'clip' && clip.button) on ? clipAudio.pause() : clipAudio.play().catch(stopClip);
  player.pause(on);
  if (on && tuneT2) {
    clearTimeout(tuneT2);
    tuneT2 = 0;
    tune.late = true;
  } else if (!on && tune.late) {
    tune.late = false;
    if (now.tune) playTune(true);
  }
}
$('#pause-all').addEventListener('click', () => pause());
// a press that plays something: the page may sound, and a pause is over
const wake = () => {
  if (paused) {
    stopClip();
    tune.late = false;
    pause(false);
  }
  return player.unlock();
};
const vol = $('#music-vol');
vol.value = ownMusic;
vol.addEventListener('input', () => {
  ownMusic = unit(vol.value);
  volumes();
  store.set('mga-studio:music', ownMusic);
});
// the slim bar at the bottom keeps Stop in reach once the deck has scrolled away
let deckSeen = true;
// what is fixed at the page's foot (the bar that stands in for the deck, and a controller's buttons): the page keeps clear
// of it (html.foot-on), and what scrolls into view stops above it
const footRO = new ResizeObserver(() => {
  const px = $('#foot').offsetHeight;
  document.documentElement.style.setProperty('--foot', `${px}px`);
  document.documentElement.classList.toggle('foot-on', px > 0);
});
footRO.observe($('#foot'));
new IntersectionObserver((es) => { deckSeen = es[0].isIntersecting; }).observe($('#deck'));
setInterval(() => {
  const p = player.pos;
  if (now.kind === 'music' && !now.starting && !now.loop && !p.playing) {
    Object.assign(now, { kind: null, tune: false, ended: true });
    demo.playing = null;
  }
  const music = now.kind === 'music' && p.playing, clipOn = now.kind === 'clip' && (paused ? !!clip.button : !clipAudio.paused);
  let where = 'Press play on anything below.';
  if (now.starting) where = 'Starting…';
  else if (music) where = now.loop ? `cue ${p.cue} · bar ${p.bar + 1} · beat ${p.beat + 1}${p.inIntro ? ' · intro' : ''}` : `${clock(p.time)}${now.length ? ` of ${clock(now.length)}` : ''} · bar ${p.bar + 1}`;
  else if (clipOn) where = `${clock(clipAudio.currentTime)} of ${clock(clipAudio.duration)} · recorded clip`;
  else if (now.ended) where = 'Played to the end.';
  else if (now.kind) where = 'Stopped.';
  if (paused) where = `Paused · ${where}`;
  $('#pos').textContent = where;
  const sounds = music || clipOn || !!demo.speaking || Object.values(beds).some(Boolean);
  $('#stop-all').disabled = !sounds && !now.starting;
  $('#pause-all').disabled = !sounds && !paused;
  $('#pause-all').textContent = paused ? 'Resume' : 'Pause';
  const s = player.stats;
  $('#cache').textContent = s.renders || s.cacheHits ? `${plural(s.renders, 'render')}, ${s.cacheHits} from cache ` : '';
  const mini = $('#mini');
  mini.hidden = deckSeen || !(music || clipOn);
  if (!mini.hidden) $('#mini-t').textContent = `${now.title} · ${where}`;
  if (music && now.loop && p.cue && p.cue !== now.cue) {
    now.cue = p.cue;
    if (player.cur?.ending) now.loop = false; // the score's own last bars: they play once
    buildRoll(now.song, p.cue);
  }
  refresh();
  if (music) kick();
}, 100);

async function playLoop(song, o = {}, info = {}) {
  await player.unlock();
  stopClip();
  const fade = player.cur ? 1.5 : 0.05, token = starting(info.title ?? song.title);
  let inst;
  try {
    inst = await player.music(song, { fade, at: player.cur ? 'bar' : 'now', ...o });
  } catch (e) {
    startFailed(token);
    throw e;
  }
  if (token !== playToken) return inst; // another Play came after this one
  const cue = o.cue ?? inst?.cue ?? 'main';
  setNow({ title: info.title ?? song.title, loop: true, cue, song, name: info.name });
  buildRoll(song, cue);
  return inst;
}
async function playOnce(song, info = {}) {
  await player.unlock();
  stopClip();
  const token = starting(info.title ?? song.title);
  let inst;
  try {
    inst = await player.music(song, { loop: false, restart: true, fade: player.cur ? 0.4 : 0.05, at: 'now' });
  } catch (e) {
    startFailed(token);
    throw e;
  }
  if (token !== playToken) return inst;
  setNow({ title: info.title ?? song.title, loop: false, song, name: info.name, tune: !!info.tune });
  buildRoll(song);
  return inst;
}

// --- Listen: loops, game songs, concert pieces, the library -----------------------------------------------------------
const cards = {}, loopRows = [], libRows = [];
// a row's button: it plays, and while that plays it stops
function mark(r, on) {
  if (on === r.on) return;
  r.on = on;
  r.row.classList.toggle('on', on);
  r.button.classList.toggle('on', on);
  r.button.innerHTML = on ? ICON.stop : ICON.play;
  r.button.setAttribute('aria-label', `${on ? 'Stop' : 'Play'} ${r.it.title}`);
}
function refresh() {
  for (const r of loopRows) {
    const on = !!r.song && player.cur?.song === r.song;
    mark(r, on);
    r.controls.hidden = !on || !!player.cur.ending || !r.controls.childElementCount;
  }
  for (const r of libRows) mark(r, demo.playing === `lib:${r.it.id}`);
  for (const [name, c] of Object.entries(cards)) {
    const cur = player.cur && player.cur.song === SONGS[name] ? player.cur : null;
    c.card.classList.toggle('on', !!cur);
    c.play.textContent = cur ? 'Stop' : 'Play';
    c.status.textContent = cur ? (cur.streaming ? 'Playing while it renders' : cur.once ? 'Playing' : `Looping cue ${cur.cue}, rendered in ${((cur.d.stats?.renderMs ?? 0) / 1000).toFixed(1)} s`) : c.idle;
    for (const [cue, b] of Object.entries(c.cueButtons)) b.setAttribute('aria-pressed', String(!!cur && cur.cue === cue));
  }
}
demo.play = async (name, o = {}) => {
  const t0 = performance.now();
  await wake();
  const inst = await playLoop(SONGS[name], o, { name, title: titleOf(SONGS[name]) });
  demo.startMs = performance.now() - t0;
  refresh();
  return inst;
};
function songCard(name, song) {
  const cues = Object.keys(A.cuesOf(song)), layers = Object.keys(A.layersOf(song)).filter((l) => l !== 'base');
  const status = h('p', { class: 'status', id: `status-${name}` });
  const card = h('article', { class: 'card', id: `card-${name}` },
    h('h4', { text: song.title }), h('div', { class: 'meta', text: (song.group === 'game' ? [song.style?.split(':')[0], song.key, song.bpm && `${song.bpm} BPM`] : [song.by, song.key]).filter(Boolean).join(' · ') }));
  const cueButtons = {}, playing = () => player.cur?.song === song;
  const row = h('div', { class: 'row' });
  const play = (start) => h('button', { type: 'button', class: 'primary', id: `play-${name}`, onclick: () => (playing() ? stopMusic() : start()) }, 'Play');
  if (song.group === 'game') {
    row.append(play(() => demo.play(name)));
    if (cues.length > 1) for (const cue of cues) {
      cueButtons[cue] = h('button', { type: 'button', class: 'small', id: `cue-${name}-${cue}`, 'aria-pressed': 'false', onclick: async () => {
        await wake();
        if (player.cur?.song !== song) await demo.play(name, { cue });
        else await player.cue(cue, { at: 'bar' });
        refresh();
      } }, cue);
      row.append(cueButtons[cue]);
    }
    for (const st of Object.keys(song.stingers ?? {})) row.append(h('button', { type: 'button', class: 'small', id: `sting-${name}-${st}`, title: 'A stinger: a short tune over the music, on the beat', onclick: () => player.cur?.song === song && wake() && player.sting(st, { at: 'beat' }) }, `+ ${st}`));
  } else {
    row.append(play(() => wake() && playOnce(song, { name, title: titleOf(song) })));
  }
  row.append(h('button', { type: 'button', class: 'small tune-it', id: `tune-${name}`, onclick: () => openTune(song, { title: titleOf(song), origin: `song:${name}` }) }, 'Tune it'));
  card.append(row);
  if (layers.length) {
    const box = h('div', { class: 'layers' });
    for (const l of layers) box.append(h('label', {}, `Layer: ${l}`, h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: 1, id: `layer-${name}-${l}`, 'aria-label': `${l} layer`, oninput: (e) => player.cur?.song === song && player.layer(l, +e.target.value, 0.3) })));
    card.append(box);
  }
  const idle = song.group === 'game' ? `${plural(cues.length, 'cue')}${layers.length ? `, ${plural(layers.length, 'layer')}` : ''}${Object.keys(song.stingers ?? {}).length ? `, ${plural(Object.keys(song.stingers).length, 'stinger')}` : ''}` : `${plural(Object.keys(song.parts).length, 'part')}, plays once`;
  card.append(status, h('p', { class: 'note', text: song.note ?? '' }));
  cards[name] = { card, status, cueButtons, idle, play: $('button', row) };
  return card;
}
for (const [name, song] of Object.entries(SONGS)) $(song.group === 'game' ? '#songs' : '#concert').append(songCard(name, song));
refresh();

// loops for games, cut from the library's scores (library/loops.mjs): by scene, as the list that games choose from has them,
// with what a game can do to each. Its music is fetched beside the page when it is first asked for
const SCENES = DATA.scenes ?? {};
let scene = Object.keys(SCENES)[0];
$('#loops-note').textContent = `${DATA.loops.length} loops, nearly all cut from famous scores. Each goes round for ever with no seam. Intensity brings in more of the orchestra, or a fuller statement of the tune, as a game does when the fight heats up; the ending is the score's own last bars, from the next phrase on. Play another and it crossfades on the bar.`;
async function loopSong(it, say) {
  if (it.song) return SONGS[it.song];
  if (!it.music) {
    say('Fetching the score…');
    const res = await fetch(`library/loops/${it.id}.json`);
    if (!res.ok) throw new Error(`the loop is not beside this page (${res.status})`);
    it.music = await res.json();
  }
  return it.music;
}
// Tune, asked for with a song that is still to be fetched: twice is once, and whoever went on to something else meanwhile stays there.
// Whoever went ahead to Tune gets it there, until something is changed in the song that lies there
const wish = { of: null, view: '' };
function wished(of) {
  if (wish.of === of) return false;
  Object.assign(wish, { of, view: demo.view });
  return true;
}
function still(of) {
  if (wish.of !== of) return false;
  wish.of = null;
  return (demo.view === wish.view || demo.view === 'tune') && !demo.pad.layers.length;
}
async function loopOpen(r, what) {
  const { it, st } = r, say = (t) => { st.textContent = t ? `${r.about} · ${t}` : r.about; };
  if (what === 'tune' && !wished(it)) return;
  const token = what === 'play' ? starting(it.title) : null;
  try {
    if (what === 'play') await wake();
    r.song = await loopSong(it, say);
    if (token != null && token !== playToken) return say('');
    if (what === 'tune') {
      say('');
      return still(it) && openTune(r.song, { title: it.title, origin: `loop:${it.id}` });
    }
    say('Starting…');
    await playLoop(r.song, it.intensity ? { intensity: +r.intensity.value } : {}, { title: it.title, name: `loop:${it.id}` });
    say('');
    refresh();
  } catch (e) {
    startFailed(token);
    still(it);
    say(`could not play: ${e.message}. Open the published page, or run npm run page -- --serve.`);
  }
}
for (const it of DATA.loops) {
  const r = { it, song: null, about: [it.by, it.scoring].filter(Boolean).join(' · '), text: fold(`${it.title} ${it.by} ${it.scoring} ${it.feel} ${it.care} ${it.id}`) };
  const slider = (label, value, oninput) => h('input', { type: 'range', min: 0, max: 1, step: 0.01, value, 'aria-label': `${label}, ${it.title}`, oninput: (e) => oninput(+e.target.value) });
  const button = r.button = h('button', { type: 'button', class: 'play', id: `loop-${it.id}`, 'aria-label': `Play ${it.title}`, onclick: () => (r.on ? stopMusic() : loopOpen(r, 'play')) });
  button.innerHTML = ICON.play;
  r.st = h('div', { class: 's', text: r.about });
  r.intensity = it.intensity ? slider('Intensity', 1, (x) => player.intensity(x)) : null;
  r.controls = h('div', { class: 'do', hidden: true },
    r.intensity ? h('label', {}, 'Intensity', r.intensity) : it.layers.map((l) => h('label', {}, `Layer: ${l}`, slider(`${l} layer`, 1, (x) => player.layer(l, x, 0.3)))),
    it.ending && h('button', { type: 'button', class: 'small', onclick: () => player.finish() }, 'Play the ending'));
  r.row = h('div', { class: 'it', 'data-loop': it.id }, button,
    h('div', {}, h('div', { class: 't', text: it.title }), r.st, h('div', { class: 'f' }, it.feel, '. ', h('span', { text: it.care }))),
    h('div', { class: 'n' }, clock(it.seconds), h('br'), it.energy),
    h('button', { type: 'button', class: 'small tune-it', onclick: () => loopOpen(r, 'tune') }, 'Tune'), r.controls);
  loopRows.push(r);
}
const loopFilters = $('#loop-filters');
for (const [k, { label }] of [...Object.entries(SCENES), ['all', { label: 'All' }]]) loopFilters.append(h('button', { type: 'button', class: 'chip', 'data-scene': k, 'aria-pressed': String(k === scene), onclick: () => { scene = k; $('#loop-q').value = ''; filterLoops(); } }, label));
function filterLoops() {
  const q = fold($('#loop-q').value.trim()), list = SCENES[scene]?.loops;
  // a search looks through all of them; a scene has its own, the likeliest first
  const shown = q ? loopRows.filter((r) => q.split(/\s+/).every((w) => r.text.includes(w))) : list ? list.map((id) => loopRows.find((r) => r.it.id === id)) : loopRows;
  $('#loops').replaceChildren(...shown.map((r) => r.row));
  $$('[data-scene]', loopFilters).forEach((b) => b.setAttribute('aria-pressed', String(!q && b.dataset.scene === scene)));
  $('#loop-scene').textContent = q ? plural(shown.length, 'loop') : SCENES[scene]?.guidance ?? '';
}
$('#loop-q').addEventListener('input', filterLoops);
filterLoops();

// the library: public-domain scores, fetched beside the page and imported here, in a worker
const LIB = DATA.library ?? [];
const GROUPS = { orchestra: 'Orchestra', piano: 'Piano and organ', voices: 'Voices', chamber: 'Chamber', folk: 'Folk and carols' };
const libSongs = new Map(); // id -> { song, report }
$('#library-note').textContent = `${LIB.length} famous public-domain pieces, kept as their sheet music (MusicXML or MIDI, ${(DATA.libraryBytes / 1e6).toFixed(1)} MB in all). ${DATA.site ? 'Each was read ahead of time by the same importer, which leaves less to fetch and nothing to read. Play one and it is fetched and played' : DATA.libraryAhead ? 'This viewer serves no score files, so each was read ahead of time by the same importer. Play one and it is fetched and played' : 'Play one and its score is fetched, read and played'} while it renders: a symphony takes a few seconds to start. Enjoyment is the Audiobox score of its first minute, 1 to 10.`;
let libGroup = 'all';
const libFilters = $('#lib-filters');
for (const [k, w] of [['all', 'All'], ...Object.entries(GROUPS)]) libFilters.append(h('button', { type: 'button', class: 'chip', 'data-group': k, 'aria-pressed': String(k === 'all'), onclick: () => { libGroup = k; $$('[data-group]', libFilters).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.group === k))); filterLib(); } }, w));
libRows.push(...LIB.map((it) => {
  const btn = h('button', { type: 'button', class: 'play', id: `lib-${it.id}`, 'aria-label': `Play ${it.title}` });
  btn.innerHTML = ICON.play;
  const st = h('div', { class: 's', text: `${it.composer}${it.year ? `, ${it.year}` : ''} · ${it.scoring}` });
  const row = h('div', { class: 'it', 'data-id': it.id },
    btn, h('div', {}, h('div', { class: 't', text: it.title, title: it.source || undefined }), st),
    h('div', { class: 'n' }, it.seconds ? clock(it.seconds) : '', h('br'), h('span', { class: 'ce', text: it.CE ? `enjoy ${it.CE.toFixed(2)}` : '' })),
    h('button', { type: 'button', class: 'small tune-it', onclick: () => libOpen(it, row, st, 'tune') }, 'Tune'));
  const r = { it, row, button: btn, text: fold(`${it.title} ${it.composer} ${it.scoring} ${it.year}`) };
  btn.addEventListener('click', () => (r.on ? stopMusic() : libOpen(it, row, st, 'play')));
  return r;
}));
$('#library').append(...libRows.map((r) => r.row));
function filterLib() {
  const q = fold($('#lib-q').value.trim());
  for (const r of libRows) r.row.hidden = !((libGroup === 'all' || r.it.group === libGroup) && (!q || q.split(/\s+/).every((w) => r.text.includes(w))));
}
$('#lib-q').addEventListener('input', filterLib);
demo.libFrom = {};
async function libSong(it, say) {
  if (it.song) return { song: SONGS[it.song], report: null };
  if (libSongs.has(it.id)) return libSongs.get(it.id);
  say('Fetching the score…');
  let r;
  if (DATA.libraryAhead) {
    // the claude.ai viewer serves no .mxl or .mid: the page built to publish it carries each score read ahead of
    // time by the same importer (npm run page -- --publish)
    const res = await fetch(`library/songs/${it.id}.json`);
    if (!res.ok) throw new Error(`the score is not beside this page (${res.status})`);
    r = await res.json();
    demo.libFrom[it.id] = 'read ahead';
  } else {
    const res = await fetch(`library/${it.file}`);
    if (!res.ok) throw new Error(`the score is not beside this page (${res.status})`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    say(`Reading the score (${(bytes.length / 1024).toFixed(0)} KB)…`);
    r = await player.importScore(bytes, { fileName: it.file.split('/').pop(), ...(it.import ?? {}) });
    demo.libFrom[it.id] = 'score';
  }
  const got = { song: { ...r.song, ...(it.adjust ?? {}) }, report: r.report };
  libSongs.set(it.id, got);
  return got;
}
async function libOpen(it, row, st, what) {
  const base = `${it.composer}${it.year ? `, ${it.year}` : ''} · ${it.scoring}`;
  const say = (t) => { st.textContent = `${base} · ${t}`; };
  if (what === 'tune' && !wished(it)) return;
  const token = what === 'play' ? starting(it.title) : null;
  try {
    if (what === 'play') await wake();
    const { song, report } = await libSong(it, say);
    if (token != null && token !== playToken) {
      st.textContent = base;
      return;
    }
    if (what === 'tune') {
      st.textContent = base;
      return still(it) && openTune(song, { title: it.title, origin: `lib:${it.id}`, report });
    }
    say('Starting…');
    await playOnce(song, { title: it.title, name: `lib:${it.id}` });
    refresh();
    st.textContent = base;
  } catch (e) {
    startFailed(token);
    still(it);
    say(`could not play: ${e.message}. Open the published page, or run npm run page -- --serve.`);
  }
}

// --- Sounds: every sound effect, and the voices -----------------------------------------------------------------------
const SOUNDS = A.SOUNDS;
$('#board-note').textContent = `${Object.keys(SOUNDS).length} sound effects, each a few lines of data: synthesis models in layers, brought to a loudness. Every press plays another seeded take, so repeats vary. The ambient beds loop until you press them again.`;
const beds = {};
let sfxCat = 'all';
const sfxFilters = $('#sfx-filters');
for (const c of ['all', ...A.SOUND_CATEGORIES]) sfxFilters.append(h('button', { type: 'button', class: 'chip', 'data-cat': c, 'aria-pressed': String(c === 'all'), onclick: () => { sfxCat = c; $$('[data-cat]', sfxFilters).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === c))); filterSfx(); } }, c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)));
const sfxButtons = [];
for (const cat of A.SOUND_CATEGORIES) {
  const head = h('h4', { 'data-head': cat, text: cat[0].toUpperCase() + cat.slice(1) });
  $('#board').append(head);
  for (const n of A.soundNames(cat)) {
    const s = SOUNDS[n], loop = !!s.loop;
    const b = h('button', { type: 'button', id: `sfx-${n}`, 'aria-pressed': loop ? 'false' : undefined, title: n, onclick: async (e) => {
      const el = e.currentTarget;
      if (beds[n]) {
        beds[n].stop(0.8);
        beds[n] = null;
        return el.setAttribute('aria-pressed', 'false');
      }
      await wake();
      if (!loop) return player.sfx(n);
      beds[n] = player.sfx(n, { fade: 0.8 });
      el.setAttribute('aria-pressed', 'true');
    } }, n.replace(/^(ui|amb)_/, '').replace(/_/g, ' '), h('small', { text: s.desc ?? '' }));
    sfxButtons.push({ b, cat, text: fold(`${n} ${s.desc ?? ''} ${cat}`).replace(/_/g, ' ') });
    $('#board').append(b);
  }
}
function filterSfx() {
  const q = fold($('#sfx-q').value.trim());
  for (const x of sfxButtons) x.b.hidden = !((sfxCat === 'all' || x.cat === sfxCat) && (!q || q.split(/\s+/).every((w) => x.text.includes(w))));
  for (const head of $$('#board h4')) head.hidden = !sfxButtons.some((x) => x.cat === head.dataset.head && !x.b.hidden);
}
$('#sfx-q').addEventListener('input', filterSfx);
for (const v of Object.keys(A.VOICES)) $('#voice').append(h('option', { value: v }, v));
for (const e of Object.keys(A.EMOTIONS)) $('#emotion').append(h('option', { value: e }, e));
let speechRequest = 0;
demo.say = async (text, voice, emotion, speaks = '') => {
  const request = ++speechRequest;
  demo.speaking?.stop();
  await wake();
  $('#speaker').textContent = voice;
  $('#dialog-text').textContent = '';
  const v = await player.say(text, voice, { emotion, ...(speaks ? { words: speaks === 'words' } : {}), onSyllable: (s) => {
    if (speechRequest === request) $('#dialog-text').textContent = text.slice(0, s.to);
  } });
  if (request !== speechRequest) {
    v.stop(0);
    return v;
  }
  demo.speaking = v;
  v.done.then(() => {
    if (request !== speechRequest) return;
    $('#dialog-text').textContent = text;
    demo.speaking = null;
  });
  return v;
};
$('#say').addEventListener('click', () => demo.say($('#line').value, $('#voice').value, $('#emotion').value, $('#speaks').value));

// --- Write: sheet music in, music out ----------------------------------------------------------------------------------
const FORMAT_NAME = { abc: 'ABC', musicxml: 'MusicXML', midi: 'MIDI', kern: 'Humdrum **kern', song: 'Song (text score)' };
const write = { bytes: null, name: 'score.abc', result: null, request: 0 };
const emptyReport = $('#w-report').cloneNode(true);
function resetResult() {
  if (write.result) {
    $('#w-report').replaceChildren(...emptyReport.cloneNode(true).childNodes);
    write.result = null;
  }
  $('#w-tune').disabled = $('#w-copy').disabled = $('#w-midi').disabled = true;
  $('#score-status').textContent = 'Press Play to check this score, tune it or export it.';
  return ++write.request;
}
const src = $('#src');
for (const ex of DATA.examples) $('#example').append(h('option', { value: ex.id }, ex.label));
$('#example').append(h('option', { value: '' }, 'Your own text'));
const isSongText = (t) => /^\s*(?:\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*(?:export\b|import\b|\{)/.test(t);
function formatOf() {
  if (write.bytes) {
    try {
      return A.scoreFormat(write.bytes);
    } catch {
      return null;
    }
  }
  const t = src.value;
  if (!t.trim()) return null;
  if (isSongText(t)) return 'song';
  try {
    return A.scoreFormat(t);
  } catch {
    return null;
  }
}
function showFormat() {
  const f = formatOf();
  $('#fmt').textContent = f ? `Reads as ${FORMAT_NAME[f] ?? f}` : 'Format not recognized';
}
// a binary score (compressed MusicXML, MIDI) is held as bytes; the text box says so until it is typed in
const binaryNote = (name, bytes) => {
  let f = null;
  try {
    f = A.scoreFormat(bytes);
  } catch { /* not a score the engine knows */ }
  return `// ${name}: a ${Math.max(1, Math.round(bytes.length / 1024))} KB ${FORMAT_NAME[f] ?? 'binary'} file, not text. Press Play to hear it.\n// Type here to go back to writing text.`;
};
function loadExample(id) {
  const ex = DATA.examples.find((x) => x.id === id);
  if (!ex) return;
  resetResult();
  write.name = ex.file;
  if (ex.b64) {
    write.bytes = Uint8Array.from(atob(ex.b64), (c) => c.charCodeAt(0));
    src.value = binaryNote(ex.file, write.bytes);
  } else {
    write.bytes = null;
    src.value = ex.text;
  }
  $('#example').value = id;
  showFormat();
}
demo.loadExample = loadExample;
src.addEventListener('input', () => {
  resetResult();
  if (write.bytes) write.bytes = null;
  write.name = 'score.txt';
  $('#example').value = '';
  store.set('mga-studio:write', src.value.length < 200000 ? src.value : null);
  clearTimeout(write.t);
  write.t = setTimeout(showFormat, 200);
});
$('#example').addEventListener('change', (e) => (e.target.value ? loadExample(e.target.value) : null));
const saved = store.get('mga-studio:write');
if (typeof saved === 'string' && saved.trim()) {
  src.value = saved;
  $('#example').value = '';
  showFormat();
} else loadExample(DATA.examples[0].id);
const scoreStatus = (t) => { $('#score-status').textContent = t; };
const took = (ms) => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`);
const BINARY = /\.(mxl|mid|midi)$/i;
async function openFile(f) {
  const request = resetResult();
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (request !== write.request) return null;
  write.name = f.name;
  const zipOrMidi = bytes[0] === 0x50 && bytes[1] === 0x4b || bytes[0] === 0x4d && bytes[1] === 0x54;
  if (BINARY.test(f.name) || zipOrMidi) {
    write.bytes = bytes;
    src.value = binaryNote(f.name, bytes);
  } else {
    write.bytes = null;
    src.value = new TextDecoder().decode(bytes);
  }
  $('#example').value = '';
  showFormat();
  return bytes;
}
// the song text format, read without running it: plain values only (no imports, names or calls)
function parseSongText(text) {
  const s = text.replace(/^﻿/, '');
  let i = 0;
  const fail = (msg) => {
    throw new Error(`line ${s.slice(0, i).split('\n').length}: ${msg}`);
  };
  const ws = () => {
    for (;;) {
      const c = s[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') i++;
      else if (s.startsWith('//', i)) {
        const j = s.indexOf('\n', i);
        i = j < 0 ? s.length : j + 1;
      } else if (s.startsWith('/*', i)) {
        const j = s.indexOf('*/', i + 2);
        if (j < 0) fail('a comment that never ends');
        i = j + 2;
      } else break;
    }
  };
  const str = () => {
    const q = s[i++];
    let out = '';
    for (;;) {
      if (i >= s.length) fail('a string that never ends');
      const c = s[i++];
      if (c === q) return out;
      if (q === '`' && c === '$' && s[i] === '{') fail('${…} in a template string is code: write the text out');
      if (c === '\\') {
        const e = s[i++];
        if (e === 'u') {
          const braced = s[i] === '{', hex = braced ? s.slice(i + 1, s.indexOf('}', i)) : s.slice(i, i + 4);
          i += braced ? hex.length + 2 : 4;
          out += String.fromCodePoint(parseInt(hex, 16) || 0);
        } else if (e === 'x') {
          out += String.fromCharCode(parseInt(s.slice(i, i + 2), 16) || 0);
          i += 2;
        } else if (e !== '\n') out += { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', 0: '\0' }[e] ?? e;
        continue;
      }
      if (c === '\n' && q !== '`') fail('a line break inside a quoted string');
      out += c;
    }
  };
  const strings = () => {
    let v = str();
    for (;;) {
      const k = i;
      ws();
      if (s[i] !== '+') {
        i = k;
        return v;
      }
      i++;
      ws();
      if (!['"', "'", '`'].includes(s[i])) fail('only strings can be joined with +');
      v += str();
    }
  };
  const value = () => {
    ws();
    const c = s[i];
    if (c === '{') return object();
    if (c === '[') return array();
    if (c === '"' || c === "'" || c === '`') return strings();
    const num = /^[+-]?(?:\d+\.?\d*(?:e[+-]?\d+)?|\.\d+(?:e[+-]?\d+)?|Infinity)/i.exec(s.slice(i, i + 40));
    if (num) {
      i += num[0].length;
      return Number(num[0]);
    }
    const id = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 80));
    if (id) {
      i += id[0].length;
      if (id[0] === 'true') return true;
      if (id[0] === 'false') return false;
      if (id[0] === 'null') return null;
      ws();
      if (s[i] === '(' || s[i] === '.') fail(`${id[0]}(…) is code: the page reads plain values. Render this song with node tools/render.mjs`);
      fail(`"${id[0]}" names something the page can't look up: write its value out`);
    }
    fail(`unexpected ${c === undefined ? 'end of text' : JSON.stringify(c)}`);
  };
  const object = () => {
    i++;
    const o = {};
    for (;;) {
      ws();
      if (s[i] === '}') return i++, o;
      if (s.startsWith('...', i)) fail('...spread is code');
      let k;
      if (s[i] === '"' || s[i] === "'") k = str();
      else {
        const m = /^[\w$]+/.exec(s.slice(i, i + 200));
        if (!m) fail('a key');
        k = m[0];
        i += k.length;
      }
      ws();
      if (s[i] !== ':') fail(`expected ":" after ${k}`);
      i++;
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') fail(`${k} is not a song field`);
      o[k] = value();
      ws();
      if (s[i] === ',') i++;
      else if (s[i] !== '}') fail('expected , or }');
    }
  };
  const array = () => {
    i++;
    const a = [];
    for (;;) {
      ws();
      if (s[i] === ']') return i++, a;
      a.push(value());
      ws();
      if (s[i] === ',') i++;
      else if (s[i] !== ']') fail('expected , or ]');
    }
  };
  ws();
  if (s.startsWith('import', i)) fail('this song imports code (generators or other files): the page reads plain song objects. Render it with node tools/render.mjs');
  if (s.startsWith('export', i)) {
    i += 6;
    ws();
    if (!s.startsWith('default', i)) fail('expected export default');
    i += 7;
  }
  const v = value();
  ws();
  if (s[i] === ';') i++;
  ws();
  if (i < s.length) fail('more text after the song: the page reads one song object');
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail('a song is an object: { title, instruments, parts, sections, form }');
  for (const k of ['parts', 'sections']) if (!v[k] || typeof v[k] !== 'object') fail(`a song needs ${k}`);
  if (!Array.isArray(v.form)) fail('a song needs a form: its sections in playing order');
  return v;
}
demo.parseSongText = parseSongText;
const td = (t, cls) => h('td', { class: cls, text: t ?? '' });
function showReport(r, ms) {
  const box = $('#w-report'), song = r.song, rep = r.report ?? {};
  const cues = Object.keys(A.cuesOf(song)), stingers = Object.keys(song.stingers ?? {});
  const parts = Array.isArray(rep.parts) ? rep.parts : Object.keys(song.parts).map((p) => ({ name: p, preset: presetName(instOf(song, p)) ?? instOf(song, p)?.type ?? '', how: 'written in the song' }));
  const bars = rep.bars ?? null;
  const head = [FORMAT_NAME[r.format] ?? r.format, bars && plural(bars, 'bar'), plural(parts.length, 'part'), cues.length > 1 && plural(cues.length, 'cue'), stingers.length && plural(stingers.length, 'stinger'), ms != null && `read in ${took(ms)}`].filter(Boolean).join(' · ');
  const kids = [h('h4', { text: song.title || 'Untitled' }), h('p', { class: 'note', text: head })];
  if (cues.length > 1 || stingers.length) {
    const row = h('div', { class: 'row' });
    for (const c of cues) row.append(h('button', { type: 'button', class: 'small', 'data-cue': c, onclick: async () => {
      await wake();
      if (player.cur?.song === song) await player.cue(c, { at: 'bar' });
      else await playLoop(song, { cue: c }, { title: song.title });
    } }, `Cue: ${c}`));
    for (const st of stingers) row.append(h('button', { type: 'button', class: 'small', onclick: async () => {
      await wake();
      if (player.cur?.song === song && !player.cur.once) player.sting(st, { at: 'beat' });
      else await playOnce({ ...song, form: song.stingers[st] }, { title: st });
    } }, `Stinger: ${st}`));
    kids.push(row);
  }
  const hasCue = parts.some((p) => p.cue);
  kids.push(h('div', { class: 'scroll' }, h('table', { class: 'parts' },
    h('thead', {}, h('tr', {}, h('th', { text: 'Part' }), hasCue && h('th', { text: 'Cue' }), h('th', { text: 'Plays as' }), h('th', { text: 'Matched by' }), h('th', { class: 'n', text: 'Notes' }))),
    h('tbody', {}, parts.map((p) => h('tr', {}, td(p.name), hasCue && td(p.cue), td((p.preset ?? '').replace(/_/g, ' ')), td(p.how), td(p.notes != null ? String(p.notes) : '', 'n')))))));
  const warns = rep.warnings ?? [];
  kids.push(h('h4', { text: `Import warnings: ${warns.length || 'none'}` }));
  if (warns.length) kids.push(h('ul', { class: 'warn' }, warns.slice(0, 30).map((w) => h('li', { text: w }))));
  const crit = h('ul', { class: 'warn' }, h('li', { text: 'Reading…' }));
  kids.push(h('h4', { text: "The critic's notes" }), crit);
  box.replaceChildren(...kids);
  setTimeout(() => {
    try {
      const arr = A.arrange(song), c = A.critic(song, arr), notes = [...arr.errors.map((e) => `error: ${e}`), ...c.warnings];
      crit.replaceChildren(...(notes.length ? notes.slice(0, 40).map((w) => h('li', { text: w })) : [h('li', { text: 'None: the parts are in range, on their chords and in time.' })]));
    } catch (e) {
      crit.replaceChildren(h('li', { text: `The critic could not read it: ${e.message}` }));
    }
  }, 60);
}
// read a score (bytes or text) in a worker, or a song text here, and play it: once, or its cues as game music
demo.playScore = async (input, name = write.name) => {
  const request = resetResult(), token = starting(name);
  await wake();
  const t0 = performance.now();
  scoreStatus(`Reading ${name}…`);
  demo.score = null;
  try {
    let r;
    if (typeof input === 'string' && isSongText(input)) {
      const song = parseSongText(input);
      const arr = A.arrange(song, { strict: false });
      if (arr.errors.length) throw new Error(arr.errors[0]);
      r = { song, text: input, report: null, format: 'song' };
    } else r = await player.importScore(input, { fileName: name });
    if (request !== write.request || token !== playToken) {
      startFailed(token);
      return;
    }
    const importMs = performance.now() - t0;
    write.result = r;
    $('#w-tune').disabled = false;
    $('#w-copy').disabled = false;
    $('#w-midi').disabled = false;
    showReport(r, importMs);
    const song = r.song, cues = Object.keys(A.cuesOf(song));
    const asGame = cues.length > 0 && (cues.length > 1 || Object.keys(song.stingers ?? {}).length > 0 || !!song.loops || !!song.loop);
    scoreStatus(`${song.title || name}: starting…`);
    demo.score = { report: r.report, importMs, title: song.title, t0, format: r.format };
    if (asGame) await playLoop(song, { cue: cues[0], restart: true }, { title: song.title });
    else await playOnce(song, { title: song.title || name });
    const wait = () => {
      if (request !== write.request || player.cur?.song !== song) return;
      if (player.cur && player.cur.t0 != null && player.ctx.currentTime >= player.cur.t0) {
        demo.score.startMs = performance.now() - t0;
        scoreStatus(`Playing ${song.title || name}: read in ${took(importMs)}, sounding ${took(demo.score.startMs)} after Play${asGame ? `, cue ${cues[0]} looping` : ', rendering ahead as it plays'}.`);
      } else setTimeout(wait, 50);
    };
    wait();
  } catch (e) {
    startFailed(token);
    if (request !== write.request) return;
    scoreStatus(`Could not read ${name}: ${e.message}`);
    demo.score = { error: e.message };
  }
};
$('#w-play').addEventListener('click', () => demo.playScore(write.bytes ?? src.value, write.name));
$('#w-tune').addEventListener('click', () => write.result && openTune(write.result.song, { title: write.result.song.title || write.name, origin: 'write', report: write.result.report }));
$('#w-copy').addEventListener('click', () => write.result && copyText(write.result.text ?? A.songText(write.result.song), $('#score-status')));
$('#w-midi').addEventListener('click', () => {
  if (!write.result) return;
  const song = write.result.song, name = fileName(song.title || write.name.replace(/\.\w+$/, ''));
  scoreStatus(`Saved ${saveFile(`${name}.mid`, A.exportMidi(song), 'audio/midi')}: the notes, for a DAW or a notation program.`);
});
$('#score-file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const bytes = await openFile(f);
  if (bytes) demo.playScore(write.bytes ?? new TextDecoder().decode(bytes), f.name);
});
// a file dropped anywhere on the page goes to Write and plays
document.addEventListener('dragover', (e) => {
  e.preventDefault();
  $('#drop').classList.add('drop-on');
});
document.addEventListener('dragleave', () => $('#drop').classList.remove('drop-on'));
document.addEventListener('drop', async (e) => {
  e.preventDefault();
  $('#drop').classList.remove('drop-on');
  const f = e.dataTransfer?.files?.[0];
  if (!f) return;
  go('write');
  const bytes = await openFile(f);
  if (bytes) demo.playScore(write.bytes ?? new TextDecoder().decode(bytes), f.name);
});
// a page opened on its own hands over a file, and so does a page built for another site (--site), whose frame there
// is not sandboxed (52in1's frames for its games are not); the claude.ai viewer's frame refuses downloads, and its
// downloads capability takes no .mid, so there the buttons stay hidden and the song file is copied instead
const canSave = DATA.site || (() => {
  try {
    return window.top === window.self;
  } catch {
    return false;
  }
})();
for (const id of ['#w-midi', '#t-midi']) $(id).hidden = !canSave;
const fileName = (title) => fold(title).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'song';
function saveFile(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return `${name} (${(data.length / 1024).toFixed(1)} KB)`;
}
async function copyText(text, statusEl) {
  try {
    await navigator.clipboard.writeText(text);
    statusEl.textContent = `Copied ${(text.length / 1024).toFixed(0)} KB: paste it into a .mjs file to keep the song.`;
  } catch {
    const ta = h('textarea', { rows: 6, readonly: true, 'aria-label': 'The song file, to copy' });
    ta.value = text;
    statusEl.replaceChildren('Copy the text below:', ta);
    ta.focus();
    ta.select();
  }
}

// --- Tune: one song, changed as it plays -------------------------------------------------------------------------------
const tune = { base: null, info: null, groups: [], s: null, live: false, playFrom: 0, late: false };
const r2 = (x) => Math.round(x * 100) / 100;
const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const shiftName = (name, n) => {
  const m = /^([A-G])([#b]?)/.exec(name);
  if (!m) return name;
  const pc = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + n + 120) % 12;
  return NOTE[pc] + name.slice(m[0].length);
};
const transposeChords = (line, n) => line.replace(/(^|[\s|/])([A-G][#b]?)(?=[^#b]|$)/g, (_, pre, root) => pre + shiftName(root, n));
// the parts as the score names them: an import's parts (each maybe several lanes), else the song's own
function groupsOf(song, report) {
  const lanesOf = report?.partLanes, parts = report?.parts;
  if (lanesOf && Array.isArray(parts) && Object.keys(lanesOf).length === parts.length) {
    const out = Object.keys(lanesOf).map((pid, k) => ({ id: pid, label: parts[k].name, lanes: lanesOf[pid].filter((l) => song.parts[l]) })).filter((x) => x.lanes.length);
    if (out.length) return out;
  }
  return Object.keys(song.parts).map((p) => ({ id: p, label: p, lanes: [p] }));
}
// how far apart a song's loud and soft are, beside its marks: a number, or a loop's { range, about }
const apart = (d) => (typeof d === 'number' ? d : d?.range ?? 1);
const defaults = (song) => ({ tempo: 100, transpose: 0, reverb: 0, dynamics: apart(song.dynamics), seed: song.seed ?? 1, seat: song.stage?.seat && typeof song.stage.seat === 'string' ? song.stage.seat : null, groups: {} });
// a part on another preset: at that preset's calibrated level and through its effects, keeping the score's own offset
function swapInstrument(song, lane, preset) {
  const p = song.parts[lane], old = instOf(song, lane);
  const baked = old && typeof old === 'object' && !old.preset && PRESET[old.rangeName] ? PRESET[old.rangeName] : null; // an importer's spec: its level is in the part
  const key = `${lane}~${preset}`;
  song.instruments[key] = preset;
  p.inst = key;
  if (baked) {
    p.gain = r2((p.gain ?? 0) - (baked.gain ?? 0));
    const to = PRESET[preset];
    if (p.sends && baked.send != null && to?.send != null) for (const k of Object.keys(p.sends)) {
      if (isRoom(song.buses?.[k])) p.sends[k] = r2(p.sends[k] + to.send - baked.send);
    }
  }
  // Keep the kick-driven volume changes written in the score when replacing the tone.
  if (p.fx) p.fx = p.fx.filter(([type]) => type === 'duck');
}
// Keep preset references so the renderer still applies their calibrated
// levels and effects. A baked instrument already carries its own settings.
// 'piano', 'bow' (all bowed strings), 'pluck'...
const instrumentType = (ins) => {
  const spec = ins?.type ? ins : PRESET[presetName(ins)]?.spec;
  return spec?.kind ?? spec?.type;
};
const isRoom = (bus) => bus?.type === 'reverb' || bus?.type === 'hall';
function tunedSong() {
  const b = tune.base, s = tune.s, song = copyOf(b);
  const f = s.tempo / 100;
  if (f !== 1) {
    song.bpm = r2(song.bpm * f);
    for (const sec of Object.values(song.sections)) {
      if (sec.bpm) sec.bpm = r2(sec.bpm * f);
      if (Array.isArray(sec.rit)) sec.rit = sec.rit.map((x) => r2(x * f));
      if (typeof sec.tempo === 'string') sec.tempo = sec.tempo.replace(/\d+(?:\.\d+)?/g, (m) => String(r2(+m * f)));
    }
  }
  if (s.transpose) {
    for (const sec of Object.values(song.sections)) {
      for (const [p, line] of Object.entries(sec.parts ?? {})) if (typeof line === 'string' && song.parts[p] && !unpitched(song, p)) sec.parts[p] = A.transposeLine(line, s.transpose);
      if (typeof sec.chords === 'string') sec.chords = transposeChords(sec.chords, s.transpose);
    }
    if (typeof song.key === 'string') song.key = shiftName(song.key, s.transpose);
  }
  for (const grp of tune.groups) {
    const gs = s.groups[grp.id];
    if (!gs) continue;
    for (const lane of grp.lanes) {
      const p = song.parts[lane];
      if (!p) continue;
      if (gs.preset) swapInstrument(song, lane, gs.preset);
      if (gs.vol) p.gain = r2((p.gain ?? 0) + gs.vol);
      if (gs.pan != null) p.pan = gs.pan;
    }
  }
  const solo = tune.groups.filter((x) => s.groups[x.id]?.solo), out = new Set();
  for (const grp of tune.groups) if ((solo.length && !solo.includes(grp)) || s.groups[grp.id]?.mute) grp.lanes.forEach((l) => out.add(l));
  if (out.size) {
    for (const l of out) delete song.parts[l];
    for (const sec of Object.values(song.sections)) for (const l of out) {
      if (sec.parts) delete sec.parts[l];
      if (sec.dyn && typeof sec.dyn === 'object') delete sec.dyn[l];
    }
    if (song.layers) for (const k of Object.keys(song.layers)) song.layers[k] = song.layers[k].filter((l) => !out.has(l));
  }
  if (s.reverb) for (const p of Object.values(song.parts)) if (p.sends) for (const k of Object.keys(p.sends)) {
    if (isRoom(song.buses?.[k]) || (song.room && k === 'hall')) p.sends[k] = r2(p.sends[k] + s.reverb);
  }
  if (s.dynamics !== apart(b.dynamics)) song.dynamics = b.dynamics?.about != null ? { ...b.dynamics, range: s.dynamics } : s.dynamics;
  if (s.piano || s.bows) {
    for (const key of new Set(Object.values(song.parts).map((p) => p.inst))) {
      const ins = song.instruments[key], type = instrumentType(ins);
      const spec = typeof ins === 'string' ? { preset: ins } : ins;
      if (type === 'piano' && s.piano) song.instruments[key] = { ...spec, tone: s.piano };
      if (type === 'bow' && s.bows) song.instruments[key] = { ...spec, shortBows: s.bows === 'short' };
    }
  }
  song.seed = s.seed;
  if (s.seat && song.stage) song.stage = { ...song.stage, seat: s.seat };
  return song;
}
demo.tunedSong = () => tunedSong();
// every song the page holds, to pick from
function fillPick() {
  const sel = $('#t-pick'), cur = sel.value;
  sel.replaceChildren(h('option', { value: '' }, 'Choose a song to tune'));
  const og = (label, list) => list.length && sel.append(h('optgroup', { label }, list.map(([v, t]) => h('option', { value: v }, t))));
  if (write.result) og('From Write', [['write', write.result.song.title || write.name]]);
  og('Game music', Object.entries(SONGS).filter(([, s]) => s.group === 'game').map(([n, s]) => [`song:${n}`, s.title]));
  og('Loops, opened', loopRows.filter((r) => r.song && !r.it.song).map((r) => [`loop:${r.it.id}`, r.it.title]));
  og('Concert pieces', Object.entries(SONGS).filter(([, s]) => s.group !== 'game').map(([n, s]) => [`song:${n}`, titleOf(s)]));
  og('The library, opened', [...libSongs.keys()].map((id) => [`lib:${id}`, LIB.find((x) => x.id === id)?.title ?? id]));
  sel.value = [...sel.options].some((o) => o.value === cur) ? cur : '';
}
$('#t-pick').addEventListener('change', async (e) => {
  const v = e.target.value;
  if (v === 'write' && write.result) openTune(write.result.song, { title: write.result.song.title || write.name, origin: 'write', report: write.result.report });
  else if (v.startsWith('song:')) openTune(SONGS[v.slice(5)], { title: titleOf(SONGS[v.slice(5)]), origin: v });
  else if (v.startsWith('loop:')) loopOpen(loopRows.find((r) => r.it.id === v.slice(5)), 'tune');
  else if (v.startsWith('lib:')) {
    const got = libSongs.get(v.slice(4));
    if (got) openTune(got.song, { title: LIB.find((x) => x.id === v.slice(4))?.title, origin: v, report: got.report });
  }
});
function openTune(song, info) {
  clearTimeout(tuneT2);
  tuneT2 = 0;
  tune.late = false;
  tune.base = song;
  tune.info = info;
  tune.groups = groupsOf(song, info.report);
  tune.s = defaults(song);
  tune.live = false;
  fillPick();
  $('#t-pick').value = info.origin ?? '';
  $('#t-main').hidden = false;
  $('#t-more').hidden = false;
  $('#tune-h').textContent = info.title ?? song.title ?? 'Tune';
  // where to start: each section of the form, by its first bar
  const from = $('#t-from');
  from.replaceChildren();
  let bar = 1;
  song.form.forEach((name, k) => {
    from.append(h('option', { value: k }, `Bar ${bar}: ${name}`));
    bar += song.sections[name]?.bars ?? 0;
  });
  from.value = '0';
  $('#t-rev-k').hidden = !Object.values(song.parts).some((p) => p.sends);
  $('#t-seat-l').hidden = !song.stage;
  paintKnobs();
  paintParts();
  tuneChanged({ replay: false });
  go('tune');
  demo.tune = tune;
}
const knob = (id, v, text) => {
  $(`#${id}`).value = v;
  $(`#${id}-o`).textContent = text;
};
function paintKnobs() {
  const s = tune.s, b = tune.base;
  knob('t-tempo', s.tempo, `${s.tempo}%`);
  knob('t-tr', s.transpose, s.transpose > 0 ? `+${s.transpose}` : String(s.transpose));
  knob('t-rev', s.reverb, s.reverb > 0 ? `+${s.reverb} dB` : `${s.reverb} dB`);
  knob('t-dyn', s.dynamics, `${s.dynamics.toFixed(1)}×`);
  if (s.seat) $('#t-seat').value = s.seat;
  $('#t-seed-o').textContent = `take ${s.seed}`;
  $('#t-tempo-o').title = `${r2(b.bpm * s.tempo / 100)} BPM`;
}
const PRESET_OPTIONS = (() => {
  const fams = {};
  for (const [n, P] of Object.entries(PRESET)) (fams[P.family] ??= []).push(n);
  return fams;
})();
function paintParts() {
  const box = $('#t-parts'), b = tune.base, s = tune.s;
  const types = new Set(tune.groups.flatMap(({ id, lanes }) => lanes.map((lane) =>
    instrumentType(s.groups[id]?.preset ?? instOf(b, lane)))));
  for (const [name, type] of [['piano', 'piano'], ['bows', 'bow']]) {
    const show = types.has(type);
    $(`#t-${name}-l`).hidden = !show;
    if (!show) delete s[name];
    $(`#t-${name}`).value = s[name] ?? '';
  }
  const at = box.contains(document.activeElement) && document.activeElement, row = at && at.closest('.grp');
  const back = row && [row.dataset.group, $$('select,input,button', row).indexOf(at)];
  box.replaceChildren(...tune.groups.map((grp) => {
    const gs = s.groups[grp.id] ?? {}, lane = grp.lanes[0], drum = unpitched(b, lane), fam = PRESET[gs.preset]?.family ?? familyOf(b, lane);
    const cur = presetName(instOf(b, lane)), pan = gs.pan ?? b.parts[lane].pan ?? 0;
    const sel = h('select', { 'aria-label': `${grp.label}: instrument`, disabled: drum ? true : undefined });
    if (drum || !cur) sel.append(h('option', { value: '' }, drum ? `${(cur ?? instOf(b, lane)?.type ?? 'kit').replace(/_/g, ' ')} (drums)` : `as written (${instOf(b, lane)?.type ?? 'custom'})`));
    else if (!gs.preset) sel.append(h('option', { value: '' }, `${cur.replace(/_/g, ' ')} (as written)`));
    for (const [f, names] of Object.entries(PRESET_OPTIONS)) if (!drum) sel.append(h('optgroup', { label: FAMILIES[f] ?? f }, names.map((n) => h('option', { value: n }, n.replace(/_/g, ' ')))));
    sel.value = gs.preset ?? '';
    sel.addEventListener('change', () => setGroup(grp.id, { preset: sel.value || undefined }));
    const volIn = h('input', { type: 'range', min: -24, max: 12, step: 1, value: gs.vol ?? 0, 'aria-label': `${grp.label}: level` });
    const volOut = h('output', { text: `${gs.vol > 0 ? '+' : ''}${gs.vol ?? 0} dB` });
    volIn.addEventListener('input', () => {
      volOut.textContent = `${+volIn.value > 0 ? '+' : ''}${volIn.value} dB`;
      setGroup(grp.id, { vol: +volIn.value || undefined }, false);
    });
    const panIn = h('input', { type: 'range', min: -1, max: 1, step: 0.05, value: pan, 'aria-label': `${grp.label}: left to right` });
    panIn.addEventListener('input', () => setGroup(grp.id, { pan: +panIn.value }, false));
    const toggle = (k, w) => h('button', { type: 'button', 'aria-pressed': String(!!gs[k]), onclick: (e) => setGroup(grp.id, { [k]: e.currentTarget.getAttribute('aria-pressed') !== 'true' || undefined }) }, w);
    const lanes = grp.lanes.length > 1 ? ` · ${grp.lanes.length} lanes` : '';
    const row = h('div', { class: `grp${gs.mute || (Object.values(s.groups).some((x) => x.solo) && !gs.solo) ? ' out' : ''}`, 'data-group': grp.id },
      h('div', { class: 'nm' }, h('i', { class: 'dot', style: `background:${COLOR[fam]}` }), h('span', {}, grp.label, h('small', { text: `${FAMILIES[fam]}${lanes}` }))),
      sel, h('label', {}, h('span', {}, 'Level ', volOut), volIn), h('label', {}, 'Left to right', panIn),
      h('div', { class: 'ms' }, toggle('mute', 'Mute'), toggle('solo', 'Solo')));
    return row;
  }));
  if (back) $$('select,input,button', $$('.grp', box).find((r) => r.dataset.group === back[0]))[back[1]]?.focus({ preventScroll: true });
}
function setGroup(id, change, repaint = true) {
  const gs = { ...(tune.s.groups[id] ?? {}), ...change };
  for (const k of Object.keys(gs)) if (gs[k] === undefined) delete gs[k];
  if (Object.keys(gs).length) tune.s.groups[id] = gs;
  else delete tune.s.groups[id];
  if (repaint) paintParts();
  tuneChanged();
}
for (const [id, key, parse] of [['t-tempo', 'tempo', Number], ['t-tr', 'transpose', Number], ['t-rev', 'reverb', Number], ['t-dyn', 'dynamics', Number]]) {
  $(`#${id}`).addEventListener('input', (e) => {
    tune.s[key] = parse(e.target.value);
    paintKnobs();
    tuneChanged();
  });
}
$('#t-seat').addEventListener('change', (e) => {
  tune.s.seat = e.target.value;
  tuneChanged();
});
for (const name of ['piano', 'bows']) $(`#t-${name}`).addEventListener('change', (e) => {
  tune.s[name] = e.target.value;
  tuneChanged();
});
$('#t-seed').addEventListener('click', () => {
  tune.s.seed = (tune.s.seed % 9999) + 1;
  paintKnobs();
  tuneChanged();
});
$('#t-reset').addEventListener('click', () => {
  tune.s = defaults(tune.base);
  paintKnobs();
  paintParts();
  tuneChanged();
});
function changesOf() {
  const s = tune.s, b = tune.base, out = [];
  if (s.tempo !== 100) out.push(`Tempo ${s.tempo}%: ${r2(b.bpm * s.tempo / 100)} BPM, was ${b.bpm}`);
  if (s.transpose) out.push(`Key ${s.transpose > 0 ? 'up' : 'down'} ${plural(Math.abs(s.transpose), 'semitone')}${b.key ? `: ${shiftName(b.key, s.transpose)}, was ${b.key}` : ''}`);
  if (s.reverb) out.push(`Reverb ${s.reverb > 0 ? '+' : ''}${s.reverb} dB`);
  if (s.dynamics !== apart(b.dynamics)) out.push(`Dynamics ${s.dynamics.toFixed(1)}× as far apart`);
  if (s.seed !== (b.seed ?? 1)) out.push(`Take ${s.seed} (the humanizing and noise seed)`);
  if (s.seat && s.seat !== b.stage?.seat) out.push(`Seat: ${s.seat}`);
  if (s.piano) out.push({ concert: 'Concert piano', grand: 'Grand piano', standard: 'Standard piano' }[s.piano]);
  if (s.bows) out.push(s.bows === 'short' ? 'Short bows for fast notes' : 'Standard bowing');
  for (const grp of tune.groups) {
    const gs = s.groups[grp.id];
    if (!gs) continue;
    const bits = [];
    if (gs.preset) bits.push(`plays ${gs.preset.replace(/_/g, ' ')}, was ${(presetName(instOf(b, grp.lanes[0])) ?? 'its own instrument').replace(/_/g, ' ')}`);
    if (gs.vol) bits.push(`${gs.vol > 0 ? '+' : ''}${gs.vol} dB`);
    if (gs.pan != null) bits.push(`at ${gs.pan < 0 ? `${Math.round(-gs.pan * 100)}% left` : gs.pan > 0 ? `${Math.round(gs.pan * 100)}% right` : 'the centre'}`);
    if (gs.mute) bits.push('muted');
    if (gs.solo) bits.push('solo');
    if (bits.length) out.push(`${grp.label}: ${bits.join(', ')}`);
  }
  return out;
}
let tuneT1 = 0, tuneT2 = 0;
function tuneChanged({ replay = true } = {}) {
  wish.of = null;
  const ch = changesOf();
  $('#t-changes').replaceChildren(...(ch.length ? ch.map((c) => h('li', { text: c })) : [h('li', { text: 'Nothing yet: it plays as written.' })]));
  clearTimeout(tuneT1);
  tuneT1 = setTimeout(() => {
    let song;
    try {
      song = tunedSong();
    } catch (e) {
      $('#t-status').textContent = `This change could not be made: ${e.message}`;
      return;
    }
    $('#t-text').value = A.songText(song, `// ${song.title ?? 'song'}: written by the my-game-audio studio${ch.length ? `, tuned (${ch.join('; ')})` : ''}\n`);
    $('#t-text-s').textContent = '';
    try {
      const arr = A.arrange(song), c = A.critic(song, arr);
      const notes = [...arr.errors.map((e) => `error: ${e}`), ...c.warnings];
      const ranges = Object.entries(c.report).filter(([, r]) => r.range).slice(0, 24).map(([p, r]) => `${p}: ${r.range}${r.chordTones ? `, ${r.chordTones} on the chord` : ''}`);
      $('#t-checks').replaceChildren(...[...notes, ...ranges].slice(0, 60).map((w) => h('li', { text: w })));
    } catch (e) {
      $('#t-checks').replaceChildren(h('li', { text: `The arranger could not read it: ${e.message}` }));
    }
  }, 250);
  if (replay && tune.live && now.tune && player.pos.playing) {
    clearTimeout(tuneT2);
    if (paused) return void (tune.late = true);
    $('#t-status').textContent = 'Changing…';
    tuneT2 = setTimeout(() => {
      tuneT2 = 0;
      playTune(true);
    }, 450);
  }
}
// the section the music is in now, as an index of the whole form
function sectionNow() {
  const t = songTime();
  if (!roll.ready || t == null || !roll.arr?.starts) return tune.playFrom;
  let k = 0;
  roll.arr.starts.forEach((st, i) => {
    if ((roll.arr.timeline[st.bar0]?.t0 ?? Infinity) <= t + 0.05) k = i;
  });
  return tune.playFrom + k;
}
async function playTune(resume = false) {
  const from = resume ? sectionNow() : Number($('#t-from').value) || 0;
  if (!resume) await wake();
  let song;
  try {
    song = tunedSong();
  } catch (e) {
    $('#t-status').textContent = `This change could not be made: ${e.message}`;
    return;
  }
  if (from > 0) song.form = song.form.slice(from);
  tune.playFrom = from;
  tune.live = true;
  const t0 = performance.now();
  $('#t-status').textContent = 'Rendering…';
  await playOnce(song, { title: `${tune.info.title ?? song.title} (tuned)`, tune: true, name: 'tune' });
  const wait = () => {
    if (!now.tune || player.cur?.song !== song) return;
    if (player.cur && player.cur.t0 != null && player.ctx.currentTime >= player.cur.t0) $('#t-status').textContent = `Playing from bar ${barOf(from)}, sounding ${took(performance.now() - t0)} after the change. A change while it plays takes it up from the section you are in.`;
    else setTimeout(wait, 60);
  };
  wait();
}
const barOf = (k) => 1 + tune.base.form.slice(0, k).reduce((n, name) => n + (tune.base.sections[name]?.bars ?? 0), 0);
$('#t-play').addEventListener('click', () => playTune(false));
$('#t-from').addEventListener('change', () => tune.live && now.tune && playTune(false));
$('#t-copy').addEventListener('click', () => copyText($('#t-text').value, $('#t-text-s')));
$('#t-midi').addEventListener('click', () => {
  try {
    const song = tunedSong();
    $('#t-text-s').textContent = `Saved ${saveFile(`${fileName(`${tune.info.title ?? song.title ?? 'song'} tuned`)}.mid`, A.exportMidi(song), 'audio/midi')}, with your changes.`;
  } catch (e) {
    $('#t-text-s').textContent = `Not saved: ${e.message}`;
  }
});
$('#t-apply').addEventListener('click', () => {
  try {
    const song = parseSongText($('#t-text').value);
    const arr = A.arrange(song);
    if (arr.errors.length) throw new Error(arr.errors[0]);
    openTune(song, { title: song.title ?? tune.info.title, origin: tune.info.origin });
    $('#t-status').textContent = 'Using your text: press Play.';
  } catch (e) {
    $('#t-text-s').textContent = `Not used: ${e.message}`;
  }
});
fillPick();
