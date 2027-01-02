// The Compare view (web/page.html, after web/studio.js in the same block, whose helpers it uses): my-game-audio next to
// the other sheet-music renderers on the same scores, version by version, and the blind test as a knockout: every
// clip a thumb up or down, the downs drop out, the ups come back shuffled under new letters, until one is left or the
// listener is done. Rounds save with the page (the artifact's db, collection `audits`); `npm run compare -- audits`
// reads them (compare/LISTENING.md).
const C = DATA.compare;
const f2 = (x) => (x == null ? '-' : Number(x).toFixed(2));
const READS = { mxl: 'MusicXML', mid: 'MIDI', abc: 'ABC', krn: 'Humdrum', ly: 'LilyPond', mml: 'MML', '-': 'a recording' };
const LO = 3, HI = 9, at = (x) => `${3 + (94 * (Math.min(HI, Math.max(LO, x)) - LO)) / (HI - LO)}%`;
const TAGS = [['real', 'Real'], ['game', 'Game-like'], ['clear', 'Clear'], ['rich', 'Rich'], ['harsh', 'Harsh'], ['muddy', 'Muddy'], ['thin', 'Thin'], ['dry', 'Dry'], ['echoey', 'Echoey'], ['robotic', 'Robotic'], ['unbalanced', 'Unbalanced'], ['glitchy', 'Glitchy']];
const LIKED = 4, TAG = new Map(TAGS);
const ON = new Map([['headphones', 'Headphones'], ['earbuds', 'Earbuds'], ['phone', 'Phone speaker'], ['laptop', 'Laptop speakers'], ['speakers', 'Speakers'], ['car', 'Car'], ['other', 'Something else']]);
const letter = (k) => (k < 26 ? String.fromCharCode(65 + k) : `A${String.fromCharCode(39 + k)}`);
// the listener's name and device, and rounds not yet saved, stay on this device (the keys the first page used)
const KEY = { me: 'mga-compare:listener', ko: (id) => `mga-compare:ko:${id}`, unsent: 'mga-compare:unsent', briefed: 'mga-compare:briefed' };
const when = (iso) => {
  const s = String(iso ?? ''), day = /^\d{4}-\d{2}-\d{2}$/.test(s), d = new Date(day ? `${s}T12:00:00` : s);
  if (Number.isNaN(d.getTime())) return 'earlier';
  return !day && d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};
const AWAY = 'target="_blank" rel="noopener"'; // (another site opens beside the studio; a controller, which could not come back, passes it by)
const UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11v10H3V11zM7 11l4-8c1.7 0 3 1.3 3 3v3h5.4c1.3 0 2.2 1.1 2 2.4l-1.4 7.4c-.2 1-1 1.7-2 1.7H7"/></svg>';
const DOWN = UP.replace('<path', '<path transform="rotate(180 12 12)"');
const FADE = 3; // every clip fades out over its last 3 s (tools/compare.mjs, excerpt)
const pieces = C?.pieces ?? [];
const pieceOf = (id) => pieces.find((p) => p.id === id);
const ranked = (p) => p.items.filter((i) => i.audiobox).sort((a, b) => b.audiobox.CE - a.audiobox.CE);
const placesOf = (p) => Object.fromEntries(ranked(p).map((i, k, all) => [i.id, 1 + all.filter((x) => x.audiobox.CE > i.audiobox.CE).length]));
const isMga = (id) => id === 'mga' || id.startsWith('mga-') || id.startsWith('mga@');
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth'];
const CARD = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'];
let heard = []; // every saved round, as this page reads it

if (!C) $('#c-lede').textContent = 'This build has no comparison: npm run compare makes it.';
else {
  // the finding, from the numbers: my-game-audio from the MusicXML against the other renderers (not its own other routes)
  const field = (p) => ranked(p).filter((i) => i.id === 'mga' || !isMga(i.id));
  const places = pieces.map((p) => ({ p, list: field(p), k: field(p).findIndex((i) => i.id === 'mga') }));
  const words = places.map(({ p, list, k }) => (k < 0 ? '' : `${ORD[k] ?? `#${k + 1}`} of ${CARD[list.length] ?? list.length} on ${p.short ?? p.title.split(',')[0]}`)).filter(Boolean);
  $('#finding').textContent = words.length ? `my-game-audio places ${words.join(' and ')}` : 'Sheet music in, sound out';
  const others = new Set(pieces.flatMap((p) => p.items.map((i) => i.id).filter((id) => !isMga(id)))).size;
  const complete = pieces.every((p) => p.items.every((i) => i.available));
  $('#c-lede').textContent = `The same public-domain scores, played by my-game-audio ${C.engine} and ${CARD[others] ?? others} other renderers, cut to the same ${C.excerpt} seconds and matched in loudness. Ranked by Audiobox enjoyment, 1 to 10. ` +
    (complete ? 'Press play on any row, or take the blind test.' : 'The scores are available here. Listening tests need a full set of clips for each piece.');
  $('#said').innerHTML = (C.finding ?? []).map((x) => `<p>${x}</p>`).join(''); // compare/README.md's own text, escaped when built
  $('#figs').innerHTML = places.map(({ p, list, k }) => {
    if (!list.length || k < 0) return '';
    const m = list[k], best = list[0].id === 'mga' ? list[1] : list[0], rec = p.recording?.audiobox;
    return `<div class="fig"><b class="hot">${f2(m.audiobox.CE)}</b><span>my-game-audio's enjoyment on ${esc(p.short ?? p.title.split(',')[0])}, #${k + 1} of ${list.length}; the best other renderer, ${esc(best?.name ?? '')}, scores ${f2(best?.audiobox.CE)}${rec ? `, people playing it ${f2(rec.CE)}` : ''}</span></div>`;
  }).join('') + `<div class="fig"><b>0 bytes</b><span>of recorded sound in my-game-audio: it synthesizes every note${C.sampleRange ? `; the sampled renderers load ${esc(C.sampleRange)} for these two pieces` : ''}</span></div>`;
  $('#c-how').textContent = `Each score went to each renderer as the format that renderer reads: the MusicXML itself, a MIDI file MuseScore made from it, ABC written from it, LilyPond, Humdrum or MML from their own converters. Every render was cut to the same excerpt from its first sound, faded over its last 3 seconds, brought to -16 LUFS and limited at -1 dBTP, so no renderer wins by being louder. The scores are Meta's Audiobox Aesthetics on each excerpt's first minute, 1 to 10: enjoyment (CE), production quality (PQ). It is a learned model, good at ranking renders of the same notes, not a verdict: listen, and take the blind test. The brief is compare/LISTENING.md in the my-game-audio repository.`;
  $('#stamp').textContent = `Rendered and measured ${C.date} with my-game-audio ${C.engine}; excerpts of ${C.excerpt} s, 160 kbps MP3. The other renderers' sounds are under their own licences (compare/README.md); the scores are CC0.`;
  $('#how').innerHTML = `<thead><tr><th>Piece</th><th>Renderer</th><th>Reads</th><th>Sound</th><th>Called as</th><th class="n">CE</th><th class="n">PQ</th><th class="n">PC</th><th class="n">CU</th><th class="n">Speed</th><th class="n">Same notes</th><th>Ears</th></tr></thead><tbody>${pieces.flatMap((p) => p.items.filter((i) => !i.id.includes('@')).map((i) => `<tr><td>${esc(p.title.split(',')[0])}</td><td>${esc(i.name)}</td><td>${esc(READS[i.input] ?? i.input)}</td><td>${esc(i.sound)}</td><td><code>${esc(i.how)}</code></td><td class="n">${f2(i.audiobox?.CE)}</td><td class="n">${f2(i.audiobox?.PQ)}</td><td class="n">${f2(i.audiobox?.PC)}</td><td class="n">${f2(i.audiobox?.CU)}</td><td class="n">${i.renderSeconds ? `${(i.length / i.renderSeconds).toFixed(i.length / i.renderSeconds < 10 ? 1 : 0)}×` : '-'}</td><td class="n">${f2(i.sameNotes)}</td><td>${esc((i.warnings ?? []).join('; ') || 'no flags')}</td></tr>`)).join('')}</tbody>`;

  const chips = (list) => list.map(([t, w]) => `<button type="button" class="chip" data-tag="${t}" aria-pressed="false">${w}</button>`).join('');
  const crow = (p, i) => `<div class="crow${i.id === 'mga' ? ' mga' : ''}" data-id="${esc(i.id)}">
      <button type="button" class="play" aria-label="Play ${esc(i.name)}" data-file="${esc(i.file)}" ${i.available ? '' : 'disabled title="Clip unavailable in this build"'}>${ICON.play}</button>
      <div><span class="letter"></span><div class="name">${esc(i.name)}</div><div class="sub">reads ${esc(READS[i.input] ?? i.input)}; ${esc(i.sound)}${isMga(i.id) ? `; engine ${esc(i.engine ?? C.engine)}, ${esc(i.measured ?? C.date)}` : ''}</div><div class="verdict"></div></div>
      <div class="track"><div class="rule"></div>${p.recording?.audiobox ? `<div class="ref" style="left:${at(p.recording.audiobox.CE)}" title="people playing it"></div>` : ''}${i.audiobox ? `<div class="pt" style="left:${at(i.audiobox.CE)}"></div>` : ''}</div>
      <div class="num">${f2(i.audiobox?.CE)}<small>enjoy</small></div><div class="num">${f2(i.audiobox?.PQ)}<small>quality</small></div>
      <div class="thumbs"><button type="button" class="thumb up" aria-pressed="false" aria-label="Thumbs up">${UP}</button><button type="button" class="thumb down" aria-pressed="false" aria-label="Thumbs down">${DOWN}</button><button type="button" class="small whyb" aria-expanded="false">Why</button></div>
      <div class="why" hidden><span class="tl">What you liked</span>${chips(TAGS.slice(0, LIKED))}<span class="tl">What you didn't</span>${chips(TAGS.slice(LIKED))}</div></div>`;
  const BRIEF = `<details class="brief"${store.get(KEY.briefed) ? '' : ' open'}><summary>How the blind test works</summary><ul class="warn" style="font-size:15px">
      <li>For every clip: <strong>would you be happy to hear this as the music for this piece?</strong> Thumbs up if yes, thumbs down if not. The notes and the loudness are the same on every clip; only the sound differs.</li>
      <li>When every clip has a thumb, <strong>Next round</strong> drops the thumbs down and plays the rest again, shuffled, under new letters. Keep going until one is left: your pick.</li>
      <li>Had enough? <strong>I'm done</strong> ends it where it is: the clips still standing tie for first.</li>
      <li><strong>Why</strong>, if you like: the words that made up your mind. Real and Game-like are different things to like; say which.</li>
      <li>Play each clip for 20 to 30 seconds. With Switch at the same moment on, the next clip goes on from the same bar. Keep the same headphones and volume throughout: a phone speaker drops the low notes.</li></ul></details>`;
  $('#pieces').innerHTML = pieces.map((p, n) => {
    const list = [...ranked(p), ...p.items.filter((i) => !i.audiobox)], rec = p.recording;
    const src = `<a href="${esc(p.source.musescore ?? p.source.url)}" ${AWAY}>${esc(p.source.corpus)} (CC0)</a>`;
    return `<section class="piece" id="cmp-${esc(p.id)}" data-piece="${esc(p.id)}">
      <h3 style="margin-top:0">${esc(p.title)}</h3><div class="meta">${esc(p.composer)}, ${esc(p.year)}; ${esc(p.scoring)}. Score: ${src}.</div>
      <div class="row" style="margin-bottom:12px"><button type="button" class="koB primary">Blind test: thumbs up or down</button>
      <label class="row note" style="gap:6px"><input type="checkbox" class="sync" checked> Switch at the same moment</label></div>
      <div class="ko">${BRIEF}
        <div class="fields"><label class="f">Your name<input class="who" type="text" maxlength="40" autocomplete="off" placeholder="name or initials"></label>
        <label class="f">Listening on<select class="device"><option value="">Choose</option>${[...ON].map(([v, w]) => `<option value="${v}">${w}</option>`).join('')}</select></label></div>
        <p class="note resumed" hidden></p>
        <div class="round"><span class="rl"></span><span class="steps"></span><span class="note cnt"></span></div></div>
      <div class="axis open-only"><span></span><span></span><div class="ticks">${[3, 4, 5, 6, 7, 8, 9].map((t) => `<span style="left:${at(t)}">${t}</span>`).join('')}</div><span>CE</span><span>PQ</span></div>
      <div class="rows"${n ? '' : ' data-pad-start'}>${list.map((i) => crow(p, i)).join('')}
      ${rec?.audiobox ? `<div class="crow rec"><span></span><div><div class="name">People playing it</div><div class="sub"><a href="${esc(rec.url)}" ${AWAY}>${esc(rec.performer)}</a>, ${esc(rec.licence)}; measured, not included</div></div>
      <div class="track"><div class="rule"></div><div class="ref" style="left:${at(rec.audiobox.CE)}"></div></div><div class="num">${f2(rec.audiobox.CE)}<small>enjoy</small></div><div class="num">${f2(rec.audiobox.PQ)}<small>quality</small></div></div>` : ''}</div>
      <div class="ko" style="margin-top:12px"><p class="note hint" role="status"></p>
        <div class="row"><button type="button" class="next primary">Next round</button><button type="button" class="done">I'm done</button><button type="button" class="restart">Start over</button><button type="button" class="leave">Leave the test</button></div>
        <label class="f">Anything else about this test? (optional)<textarea class="note-in" rows="2" maxlength="1000"></textarea></label>
        <p class="note privacy">Saved with this page when you finish: your name as you type it, what you listened on, your thumbs, words and note, and when. The page's owner and anyone it is shared with can read them.</p></div>
      <div class="after" hidden><p class="msg" role="status"></p><div class="row"><button type="button" class="undo" hidden>Undo</button><button type="button" class="retry" hidden>Save it</button><button type="button" class="copy" hidden>Copy my picks</button><button type="button" class="drop" hidden>Forget it</button></div><textarea class="copied" rows="4" readonly hidden aria-label="Your picks, to copy"></textarea></div>
      <div class="heard"><p class="note heard-note"></p><div class="heard-body"></div></div>
    </section>`;
  }).join('');

  for (const p of pieces) {
    const sec = document.getElementById(`cmp-${p.id}`);
    const count = p.items.filter((i) => i.available).length;
    if (count === p.items.length) continue;
    const button = $('.koB', sec);
    button.disabled = true;
    $('.sync', sec).disabled = count < 2;
    const help = DATA.libraryAhead ? 'Try Listen to play the music.'
      : ['Run ', h('code', {}, 'npm run compare'), ' with the renderers in compare/README.md, then rebuild the studio.'];
    button.parentElement.after(h('p', { class: 'note clip-note' }, `${count} of ${p.items.length} clips available. `, help));
  }

  // --- clips: one at a time, through the page's audio element --------------------------------------------------------
  let seekTo = 0;
  clipAudio.addEventListener('loadedmetadata', () => {
    if (seekTo) clipAudio.currentTime = Math.min(seekTo, clipAudio.duration - FADE);
    seekTo = 0;
  });
  clipAudio.addEventListener('ended', () => {
    stopClip();
    now.ended = true;
  });
  function playClip(b) {
    const sec = b.closest('section.piece'), row = b.closest('.crow');
    if (clip.button === b && paused) return pause(false); // it goes on
    if (clip.button === b && !clipAudio.paused) return stopClip();
    // another clip of the same piece goes on from the same moment; once one has ended, or is fading, the next starts over
    const t = clipAudio.readyState ? clipAudio.currentTime : seekTo;
    const goOn = clip.button && clip.button !== b && sec.querySelector('.sync')?.checked && clip.button.closest('section.piece') === sec && !clipAudio.ended && !(clipAudio.duration - t < FADE);
    if (player.pos.playing) player.stop({ fade: paused ? 0 : 0.2 });
    const was = clip.button;
    stopClip();
    pause(false); // (whatever is played next ends a pause)
    if (was !== b) {
      seekTo = goOn ? t : 0;
      clipAudio.src = b.dataset.file;
    } else if (clipAudio.ended) clipAudio.currentTime = 0;
    clip.button = b;
    clip.label = sec.classList.contains('blind') ? `Clip ${row.querySelector('.letter').textContent}` : row.querySelector('.name').textContent;
    b.innerHTML = ICON.pause;
    b.classList.add('on');
    now.kind = 'clip';
    now.ended = false;
    $('#now-title').textContent = clip.label;
    drawRoll();
    clipAudio.play().catch((e) => {
      if (clip.button !== b || e.name === 'AbortError') return;
      stopClip();
      now.kind = null;
      $('#now-title').textContent = 'This clip could not be played.';
    });
  }

  // --- the knockout ------------------------------------------------------------------------------------------------
  const ko = {}; // piece id -> { started, rounds: [{ order, marks: { id: 'up' | 'down' } }], tags: { id: [words] }, note }
  const last = (t) => t.rounds[t.rounds.length - 1];
  const save = (id) => store.set(KEY.ko(id), ko[id] ?? null);
  const shuffle = (a) => {
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [a[k], a[j]] = [a[j], a[k]];
    }
    return a;
  };
  // a test left on this device, taken up only if its first round names exactly this piece's clips
  function draftOf(p) {
    const d = store.get(KEY.ko(p.id)), ids = p.items.map((i) => i.id);
    if (!d || !Array.isArray(d.rounds) || !d.rounds.length) return null;
    const first = d.rounds[0]?.order;
    if (!Array.isArray(first) || first.length !== ids.length || !ids.every((id) => first.includes(id))) return null;
    const rounds = [];
    let pool = new Set(ids);
    for (const r of d.rounds) {
      if (!Array.isArray(r?.order) || !r.order.every((id) => pool.has(id))) break;
      const marks = {};
      for (const id of r.order) if (r.marks?.[id] === 'up' || r.marks?.[id] === 'down') marks[id] = r.marks[id];
      rounds.push({ order: [...r.order], marks });
      pool = new Set(r.order.filter((id) => marks[id] === 'up'));
    }
    const tags = {};
    for (const id of ids) {
      const w = Array.isArray(d.tags?.[id]) ? [...new Set(d.tags[id].filter((x) => TAG.has(x)))] : [];
      if (w.length) tags[id] = w;
    }
    return { rounds, tags, note: typeof d.note === 'string' ? d.note.slice(0, 1000) : '', started: typeof d.started === 'string' ? d.started : new Date().toISOString() };
  }
  const touched = (t) => t && (t.rounds.some((r) => Object.keys(r.marks).length) || Object.keys(t.tags).length || t.note.trim());
  const secOf = (id) => document.getElementById(`cmp-${id}`);
  function order(sec, ids) {
    const rows = sec.querySelector('.rows'), rec = rows.querySelector('.crow.rec');
    for (const id of ids) rows.insertBefore(rows.querySelector(`.crow[data-id="${CSS.escape(id)}"]`), rec);
  }
  function setBlind(sec, on) {
    sec.classList.toggle('blind', on);
    const b = sec.querySelector('.koB');
    b.textContent = on ? 'Leave the test' : 'Blind test: thumbs up or down';
    b.classList.toggle('primary', !on);
  }
  function paint(sec) {
    const p = pieceOf(sec.dataset.piece), t = ko[p.id];
    if (!t) return;
    const r = last(t), n = r.order.length;
    const rated = r.order.filter((id) => r.marks[id]).length, ups = r.order.filter((id) => r.marks[id] === 'up').length;
    for (const row of sec.querySelectorAll('.crow[data-id]')) {
      const id = row.dataset.id, k = r.order.indexOf(id), tags = t.tags[id] ?? [];
      row.classList.toggle('gone', k < 0);
      if (k < 0) continue;
      row.querySelector('.letter').textContent = letter(k);
      row.querySelector('.play').setAttribute('aria-label', `Play ${letter(k)}`);
      row.querySelector('.thumb.up').setAttribute('aria-pressed', String(r.marks[id] === 'up'));
      row.querySelector('.thumb.down').setAttribute('aria-pressed', String(r.marks[id] === 'down'));
      row.querySelector('.whyb').textContent = tags.length ? `Why (${tags.length})` : 'Why';
      for (const c of row.querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(tags.includes(c.dataset.tag)));
    }
    sec.querySelector('.rl').textContent = `Round ${t.rounds.length}: ${plural(n, 'clip')}`;
    sec.querySelector('.steps').innerHTML = t.rounds.map((x, k) => `<i class="${k < t.rounds.length - 1 ? 'done' : ''}"></i>`).join('');
    sec.querySelector('.cnt').textContent = `${rated} of ${n} rated, ${ups} up`;
    const next = sec.querySelector('.next'), hint = sec.querySelector('.hint');
    next.disabled = true;
    if (rated < n) {
      next.textContent = 'Next round';
      hint.textContent = `Give every clip a thumb: ${plural(n - rated, 'clip')} to go.`;
    } else if (!ups) {
      next.textContent = 'Next round';
      hint.textContent = 'Keep at least one: give your favourite a thumbs up.';
    } else if (ups === n) {
      next.textContent = 'Next round';
      hint.textContent = `You kept all ${n}. Turn some down to narrow it, or press I'm done.`;
    } else {
      next.disabled = false;
      next.textContent = ups === 1 ? 'Finish: one left' : `Next round: ${ups} left`;
      hint.textContent = ups === 1 ? 'One clip is left standing: finish to see what it is.' : `${plural(n - ups, 'clip')} out, ${ups} into round ${t.rounds.length + 1}.`;
    }
    sec.querySelector('.done').disabled = !touched(t);
  }
  function startKo(sec, fresh = false) {
    const p = pieceOf(sec.dataset.piece), kept = fresh ? null : (ko[p.id] ?? draftOf(p));
    const t = kept ?? { started: new Date().toISOString(), rounds: [{ order: shuffle(p.items.map((i) => i.id)), marks: {} }], tags: {}, note: '' };
    ko[p.id] = t;
    save(p.id);
    stopClip();
    order(sec, last(t).order);
    for (const row of sec.querySelectorAll('.crow[data-id]')) {
      row.querySelector('.name').textContent = p.items.find((i) => i.id === row.dataset.id).name;
      row.querySelector('.verdict').textContent = '';
      row.querySelector('.why').hidden = true;
      row.querySelector('.whyb').setAttribute('aria-expanded', 'false');
    }
    setBlind(sec, true);
    sec.querySelector('.after').hidden = true;
    const note = sec.querySelector('.resumed');
    note.hidden = !touched(kept);
    if (touched(kept)) note.textContent = `Picked up your test from ${when(t.started)}, at round ${t.rounds.length}. Start over clears it.`;
    sec.querySelector('.note-in').value = t.note;
    paint(sec);
  }
  // out of the test without finishing: the rows go back in the model's order, names showing; the test stays to come back to
  function leaveKo(sec) {
    const p = pieceOf(sec.dataset.piece);
    stopClip();
    setBlind(sec, false);
    for (const row of sec.querySelectorAll('.crow')) row.classList.remove('gone');
    order(sec, [...ranked(p), ...p.items.filter((i) => !i.audiobox)].map((i) => i.id));
    for (const row of sec.querySelectorAll('.crow[data-id]')) row.querySelector('.play').setAttribute('aria-label', `Play ${p.items.find((i) => i.id === row.dataset.id).name}`);
  }
  function thumb(sec, id, dir) {
    const t = ko[sec.dataset.piece], r = last(t);
    if (!r.order.includes(id)) return;
    if (r.marks[id] === dir) delete r.marks[id];
    else r.marks[id] = dir;
    save(sec.dataset.piece);
    paint(sec);
  }
  // on with the first clip of a round: the button that began it is off now, and the one beside it ends the test
  const toFirst = (sec) => sec.querySelector('.crow:not(.gone) .play')?.focus({ preventScroll: true });
  function nextRound(sec) {
    const t = ko[sec.dataset.piece], r = last(t), ups = r.order.filter((id) => r.marks[id] === 'up');
    if (!ups.length || ups.length === r.order.length) return;
    if (ups.length === 1) return finish(sec);
    stopClip();
    t.rounds.push({ order: shuffle([...ups]), marks: {} });
    save(sec.dataset.piece);
    order(sec, last(t).order);
    paint(sec);
    toFirst(sec);
    sec.querySelector('.round').scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  // how far each clip got: the rounds it was kept in. The one left standing is the pick; with I'm done, the clips
  // still standing tie. As marks (the report's points): the pick, and any clip kept twice or more, Better, ranked by
  // how far it got; kept once, Good; out in the first round, not good. A clip not rated in the first round was not heard.
  function outcome(t) {
    const first = t.rounds[0], depth = {};
    for (const id of first.order) {
      let d = 0;
      for (const r of t.rounds) {
        if (!r.order.includes(id) || r.marks[id] !== 'up') break;
        d++;
      }
      depth[id] = d;
    }
    const lastR = last(t), standing = lastR.order.filter((id) => lastR.marks[id] !== 'down');
    const pick = standing.length === 1 && t.rounds.length > 1 || (standing.length === 1 && lastR.marks[standing[0]] === 'up') ? standing[0] : null;
    const rated = first.order.filter((id) => first.marks[id]);
    const better = rated.filter((id) => depth[id] >= 2 || id === pick);
    const rankOf = (id) => 1 + better.filter((x) => depth[x] > depth[id] || (x === pick && id !== pick)).length;
    return {
      pick, depth, standing,
      marks: first.order.map((id, k) => ({ id, k })).filter(({ id }) => first.marks[id]).map(({ id, k }) => {
        const mark = better.includes(id) ? 'better' : depth[id] >= 1 ? 'good' : '';
        return { id, letter: letter(k), mark, rank: mark === 'better' ? rankOf(id) : 0, depth: depth[id], standing: standing.includes(id), tags: t.tags[id] ?? [] };
      }),
    };
  }
  demo.compare = { ko, outcome, start: (id) => startKo(secOf(id)), thumb: (id, clipId, dir) => thumb(secOf(id), clipId, dir), next: (id) => nextRound(secOf(id)), done: (id) => finish(secOf(id)) };
  const listener = (sec) => ({ who: sec.querySelector('.who').value.trim().slice(0, 40), on: ON.has(sec.querySelector('.device').value) ? sec.querySelector('.device').value : '' });
  function verdict(m, places, total) {
    const you = m.standing ? (m.rank === 1 && m.mark === 'better' ? 'your pick' : 'still standing, tied') : m.depth >= 1 ? `kept ${m.depth === 1 ? 'once' : m.depth === 2 ? 'twice' : `${m.depth} times`}, out in round ${m.depth + 1}` : 'out in round 1';
    const w = (m.tags ?? []).map((x) => TAG.get(x)).join(', ');
    return `You: ${you}${w ? ` (${w})` : ''}. The model: ${places[m.id] ? `#${places[m.id]} of ${total}` : 'not scored'}.`;
  }
  // the names come back beside how far each clip got, the furthest first
  function reveal(sec, round) {
    const p = pieceOf(sec.dataset.piece), places = placesOf(p), total = Object.keys(places).length;
    const marks = [...round.marks].sort((a, b) => b.standing - a.standing || b.depth - a.depth || (a.rank || 99) - (b.rank || 99) || (places[a.id] ?? 99) - (places[b.id] ?? 99));
    const unheard = p.items.map((i) => i.id).filter((id) => !marks.some((m) => m.id === id));
    setBlind(sec, false);
    for (const row of sec.querySelectorAll('.crow')) row.classList.remove('gone');
    order(sec, [...marks.map((m) => m.id), ...unheard]);
    for (const row of sec.querySelectorAll('.crow[data-id]')) {
      const id = row.dataset.id, m = marks.find((x) => x.id === id), i = p.items.find((x) => x.id === id);
      row.querySelector('.name').textContent = m ? `${m.letter}: ${i.name}` : i.name;
      row.querySelector('.play').setAttribute('aria-label', `Play ${i.name}`);
      row.querySelector('.verdict').textContent = m ? verdict(m, places, total) : 'Not rated.';
    }
  }
  const after = (sec) => sec.querySelector('.after');
  const roundOf = new WeakMap(); // the .after panel -> the round it speaks of
  function say(sec, round, msg, buttons) {
    const a = after(sec);
    roundOf.set(a, round);
    a.hidden = false;
    a.querySelector('.msg').textContent = msg;
    for (const k of ['undo', 'retry', 'copy', 'drop']) a.querySelector(`.${k}`).hidden = !buttons.includes(k);
    a.querySelector('.copied').hidden = true;
  }
  function unsent(round, add) {
    const list = (Array.isArray(store.get(KEY.unsent)) ? store.get(KEY.unsent) : []).filter((r) => r?.id !== round.id);
    if (add) list.push(round);
    store.set(KEY.unsent, list.slice(-10));
  }
  async function finish(sec) {
    const p = pieceOf(sec.dataset.piece), t = ko[p.id];
    if (!t) return;
    stopClip();
    const who = listener(sec), o = outcome(t);
    const round = { piece: p.id, listener: who.who, on: who.on, at: new Date().toISOString(), started: t.started, engine: C.engine, measured: C.date, from: 'knockout', note: t.note.trim(), rounds: t.rounds.length, marks: o.marks };
    reveal(sec, round);
    delete ko[p.id];
    save(p.id);
    if (!o.marks.length) {
      say(sec, round, 'Nothing was rated, so nothing was saved.', []);
      return after(sec).scrollIntoView({ block: 'nearest' });
    }
    round.id = `${p.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    unsent(round, true);
    store.set(KEY.briefed, true);
    const pickName = o.pick ? p.items.find((i) => i.id === o.pick)?.name : null;
    const sending = send(sec, round, pickName ? `Your pick: ${pickName}. ` : o.standing.length > 1 ? `${plural(o.standing.length, 'clip')} still standing, tied. ` : '');
    after(sec).scrollIntoView({ block: 'nearest' });
    await sending;
  }

  // --- saving, with the page's db where this view has one -----------------------------------------------------------
  const use = async (name) => {
    try {
      return (await window.claude?.use?.(name)) ?? null;
    } catch {
      return null;
    }
  };
  let db = null, canWrite = null;
  const dbReady = use('db');
  const FINAL = new Set(['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error']);
  async function send(sec, round, lead = '') {
    if (canWrite === false) return say(sec, round, `${lead}Saving here needs Contributor access to this page: copy your picks and send them to whoever runs the test.`, ['copy']);
    say(sec, round, `${lead}Saving…`, []);
    const d = db ?? (await Promise.race([dbReady, new Promise((r) => setTimeout(() => r(null), 10000))]));
    if (!d) return say(sec, round, `${lead}This view can't save to the page: copy your picks and send them to whoever runs the test.`, ['copy']);
    const { id, ...body } = round;
    for (let tries = 0; ; tries++) {
      try {
        await d.collection('audits').doc(id).set(body);
        unsent(round, false);
        return say(sec, round, `${lead}Saved${round.listener ? ` for ${round.listener}` : ''}, ${when(round.at)}. Thank you.`, ['undo']);
      } catch (e) {
        const code = e?.code;
        if (tries === 0 && !FINAL.has(code)) {
          await new Promise((r) => setTimeout(r, 600 + Math.random() * 1200));
          continue;
        }
        if (code === 'quota_exceeded') return say(sec, round, `${lead}The page's store is full, so the test was not saved: copy your picks and send them on.`, ['copy']);
        if (FINAL.has(code)) return say(sec, round, `${lead}This page did not take the test (saving needs Contributor access): copy your picks and send them on.`, ['copy']);
        return say(sec, round, `${lead}The test could not be saved just now. Try again, or copy your picks.`, ['retry', 'copy']);
      }
    }
  }
  async function undo(sec) {
    const round = roundOf.get(after(sec));
    say(sec, round, 'Removing…', []);
    try {
      await (db ?? (await dbReady)).collection('audits').doc(round.id).delete();
      say(sec, round, 'Removed: this test is not saved.', ['retry', 'copy']);
    } catch {
      say(sec, round, 'It could not be removed just now.', ['undo']);
    }
  }
  function copy(sec) {
    const a = after(sec), text = JSON.stringify(roundOf.get(a));
    const showIt = () => {
      const ta = a.querySelector('.copied');
      ta.hidden = false;
      ta.value = text;
      ta.focus();
      ta.select();
    };
    try {
      navigator.clipboard.writeText(text).then(() => { a.querySelector('.msg').textContent = 'Copied: paste it into a message to whoever runs the test.'; }, showIt);
    } catch {
      showIt();
    }
  }
  function restart(b) {
    const sec = b.closest('section.piece');
    if (touched(ko[sec.dataset.piece]) && !b.dataset.armed) {
      b.dataset.armed = '1';
      b.textContent = 'Tap again to clear it';
      setTimeout(() => { delete b.dataset.armed; b.textContent = 'Start over'; }, 4000);
      return;
    }
    delete b.dataset.armed;
    b.textContent = 'Start over';
    delete ko[sec.dataset.piece];
    save(sec.dataset.piece);
    startKo(sec, true);
    toFirst(sec);
    sec.querySelector('.round').scrollIntoView({ block: 'start' });
  }

  // --- what listeners picked, and progress by version --------------------------------------------------------------
  // a round made on an earlier engine version heard that version: its my-game-audio rows are that version's
  const earlier = (C.history?.versions ?? []).filter((v) => v.engine !== C.engine).map((v) => `mga@${v.engine}`);
  function clean(x, id) {
    const p = pieceOf(x?.piece);
    if (!p || !Array.isArray(x.marks)) return null;
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''), made = str(x.engine, 20);
    const ids = new Set([...p.items.map((i) => i.id), ...earlier]), seen = new Set();
    const idOf = (v) => (typeof v === 'string' && isMga(v) && !v.includes('@') && made && made !== C.engine ? `${v}@${made}` : v);
    const marks = x.marks.map((m) => ({ ...m, id: idOf(m?.id) })).filter((m) => ids.has(m.id) && !seen.has(m.id) && seen.add(m.id)).map((m) => {
      const mark = m.mark === 'better' || m.mark === 'good' ? m.mark : '';
      return { id: m.id, mark, rank: mark === 'better' && Number.isInteger(m.rank) && m.rank > 0 ? m.rank : 0, tags: Array.isArray(m.tags) ? [...new Set(m.tags.filter((w) => TAG.has(w)))] : [] };
    });
    return { id, piece: p.id, listener: str(x.listener, 40), on: ON.has(x.on) ? x.on : '', at: str(x.at, 40), note: str(x.note, 1000), from: ['paper', 'knockout'].includes(x.from) ? x.from : 'page', engine: made, marks };
  }
  function paintHeard(sec) {
    const p = pieceOf(sec.dataset.piece), rs = heard.filter((r) => r.piece === p.id), body = sec.querySelector('.heard-body');
    if (!rs.length) {
      body.innerHTML = '';
      return;
    }
    const open = body.querySelector('details')?.open ?? false, places = placesOf(p);
    const rows = p.items.map((i) => {
      const s = { i, n: 0, pts: 0, better: 0, ranks: 0, good: 0, none: 0, picks: 0, words: new Map() };
      for (const r of rs) {
        const m = r.marks.find((x) => x.id === i.id);
        if (!m) continue;
        s.n++;
        if (m.mark === 'better') {
          s.better++;
          s.ranks += m.rank;
          s.pts += 2;
          if (m.rank === 1) s.picks++;
        } else if (m.mark === 'good') {
          s.good++;
          s.pts += 1;
        } else s.none++;
        for (const w of m.tags) s.words.set(w, (s.words.get(w) ?? 0) + 1);
      }
      return { ...s, avg: s.n ? s.pts / s.n : 0, rank: s.better ? s.ranks / s.better : Infinity };
    }).filter((s) => s.n).sort((a, b) => b.avg - a.avg || b.picks - a.picks || b.better - a.better || (a.rank === b.rank ? 0 : a.rank < b.rank ? -1 : 1) || (places[a.i.id] ?? 99) - (places[b.i.id] ?? 99));
    const placeOf = (s) => 1 + rows.filter((x) => x.avg > s.avg).length;
    const people = new Set(rs.map((r) => r.listener.trim().toLowerCase())).size;
    const top = (list) => list.slice(0, 3).map((i) => i.name).join(', ');
    const mga = rows.find((s) => s.i.id === 'mga');
    const lead = `${plural(rs.length, 'round')} by ${plural(people, 'listener')}. Points a round: Better (a pick, or kept twice or more) 2, Good (kept once) 1, not good 0. Listeners' top three: ${top(rows.map((s) => s.i))}. The model's: ${top(ranked(p))}.${mga ? ` my-game-audio: #${placeOf(mga)} for listeners, #${places.mga} for the model.` : ''}`;
    const notes = rs.filter((r) => r.note).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 5);
    const marksOf = (s) => [[s.picks, 'pick'], [s.better - s.picks, 'better'], [s.good, 'good'], [s.none, 'not good']].filter(([k]) => k).map(([k, w]) => `${k} ${w}${w === 'pick' && k > 1 ? 's' : ''}`).join(', ');
    const wordsOf = (s) => [...s.words].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, k]) => `${TAG.get(w)}${k > 1 ? ` ×${k}` : ''}`).join(', ');
    body.innerHTML = `<details${open ? ' open' : ''}><summary>What listeners picked: ${plural(rs.length, 'round')}</summary><p class="note">${esc(lead)}</p>
      <div class="scroll"><table><thead><tr><th>Renderer</th><th class="n">Points</th><th>Marks</th><th class="n">Model</th><th>Words</th></tr></thead><tbody>
      ${rows.map((s) => `<tr${s.i.id === 'mga' ? ' class="mine"' : ''}><td>${esc(s.i.name)}</td><td class="n">${s.avg.toFixed(2)}</td><td>${esc(marksOf(s))}</td><td class="n">${places[s.i.id] ? `#${places[s.i.id]}, ${f2(s.i.audiobox.CE)}` : '-'}</td><td>${esc(wordsOf(s))}</td></tr>`).join('')}
      </tbody></table></div>${notes.map((r) => `<p class="note">“${esc(r.note)}” (${esc(r.listener || 'no name')}${r.on ? `, ${esc(ON.get(r.on).toLowerCase())}` : ''}, ${esc(when(r.at))})</p>`).join('')}</details>`;
  }
  // my-game-audio at each engine version the comparison measured: the model's score and place, and what listeners said
  function paintProgress() {
    const versions = [...(C.history?.versions ?? [])].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const ps = pieces.filter((p) => versions.some((v) => v.pieces?.[p.id]));
    // listeners' points for my-game-audio from the MusicXML at that version, over every round that heard it
    const listeners = (engine) => {
      const id = engine === C.engine ? 'mga' : `mga@${engine}`;
      const pts = heard.flatMap((r) => r.marks.filter((m) => m.id === id).map((m) => (m.mark === 'better' ? 2 : m.mark === 'good' ? 1 : 0)));
      return pts.length ? `${(pts.reduce((a, b) => a + b, 0) / pts.length).toFixed(2)} points, ${plural(pts.length, 'round')}` : 'no rounds yet';
    };
    $('#progress').innerHTML = `<thead><tr><th>Engine</th><th>Measured</th>${ps.map((p) => `<th class="n">${esc(p.short ?? p.title.split(',')[0])}</th>`).join('')}<th>Listeners</th></tr></thead><tbody>${versions.map((v) => `<tr${v.engine === C.engine ? ' class="now"' : ''}><td>${esc(v.engine)}</td><td>${esc(when(v.date))}</td>${ps.map((p) => {
      const x = v.pieces?.[p.id], m = x?.rows?.mga;
      return `<td class="n">${m?.CE != null ? `<b>${f2(m.CE)}</b>, #${m.place} of ${x.of}${x.best ? `<br><span class="note">best other: ${esc(x.best.name ?? x.best.id)}, ${f2(x.best.CE)}</span>` : ''}` : '-'}</td>`;
    }).join('')}<td>${esc(listeners(v.engine))}</td></tr>`).join('')}</tbody>`;
    const how = 'Each cell is my-game-audio from the MusicXML: its enjoyment (Audiobox CE, 1 to 10) and its place among the other renderers, which do not change between versions. Listeners: its points in the blind test, Better 2, Good 1, not good 0, a mean over the rounds that heard it.';
    $('#progress-note').textContent = versions.length > 1
      ? `${plural(versions.length, 'engine version')} measured on the same excerpts, newest first. ${how} Clips of the last two versions before this one stay in the comparison, so the blind test sets my-game-audio against its earlier self.`
      : `One engine version measured so far: ${versions[0]?.engine ?? C.engine}, on ${when(versions[0]?.date ?? C.date)}. ${how} Each time the engine changes, npm run compare measures it again and adds a row; the older version's clips stay in the comparison, so the blind test can set my-game-audio against its earlier self.`;
  }
  const heardNote = (msg) => $$('.heard-note').forEach((el) => { el.textContent = msg; });
  paintProgress();
  dbReady.then((d) => {
    db = d;
    if (!d) return;
    const timer = setTimeout(() => heardNote('The saved rounds cannot be reached yet; they show here when they can.'), 10000);
    d.collection('audits').onSnapshot((snap) => {
      if (!snap.metadata.fromCache) {
        clearTimeout(timer);
        heardNote('');
      }
      heard = snap.docs.map((s) => clean(s.data(), s.id)).filter(Boolean);
      $$('section.piece[data-piece]').forEach(paintHeard);
      paintProgress();
    }, () => {
      clearTimeout(timer);
      heardNote('The saved rounds cannot be read here.');
    });
  });
  use('user').then(async (u) => {
    canWrite = u ? await u.can('data.write') : null;
    if (canWrite !== false) return;
    $$('.privacy').forEach((el) => { el.textContent = 'This view cannot save tests: finishing shows your picks beside the names, and you can copy them to send on.'; });
  });
  for (const r of Array.isArray(store.get(KEY.unsent)) ? store.get(KEY.unsent) : []) {
    if (typeof r?.id !== 'string' || !/^[a-z0-9-]{1,80}$/.test(r.id) || !pieceOf(r.piece) || !Array.isArray(r.marks)) continue;
    say(secOf(r.piece), r, `Your test from ${when(r.at)} is not saved yet.`, ['retry', 'copy', 'drop']);
  }
  const me = store.get(KEY.me) ?? {};
  for (const el of $$('.who')) el.value = typeof me.who === 'string' ? me.who.slice(0, 40) : '';
  for (const el of $$('.device')) el.value = ON.has(me.on) ? me.on : '';

  $('#view-compare').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const sec = b.closest('section.piece');
    if (!sec) return;
    if (b.classList.contains('play')) playClip(b);
    else if (b.classList.contains('koB')) (sec.classList.contains('blind') ? leaveKo(sec) : startKo(sec));
    else if (b.classList.contains('leave')) leaveKo(sec);
    else if (b.classList.contains('thumb')) thumb(sec, b.closest('.crow').dataset.id, b.classList.contains('up') ? 'up' : 'down');
    else if (b.classList.contains('whyb')) {
      const w = b.closest('.crow').querySelector('.why');
      w.hidden = !w.hidden;
      b.setAttribute('aria-expanded', String(!w.hidden));
    } else if (b.classList.contains('chip')) {
      const t = ko[sec.dataset.piece], id = b.closest('.crow').dataset.id, w = b.dataset.tag, list = t.tags[id] ?? [];
      t.tags[id] = list.includes(w) ? list.filter((x) => x !== w) : [...list, w];
      if (!t.tags[id].length) delete t.tags[id];
      save(sec.dataset.piece);
      paint(sec);
    } else if (b.classList.contains('next')) nextRound(sec);
    else if (b.classList.contains('done')) finish(sec);
    else if (b.classList.contains('restart')) restart(b);
    else if (b.classList.contains('undo')) undo(sec);
    else if (b.classList.contains('retry')) send(sec, roundOf.get(after(sec)));
    else if (b.classList.contains('copy')) copy(sec);
    else if (b.classList.contains('drop')) {
      unsent(roundOf.get(after(sec)), false);
      after(sec).hidden = true;
    }
  });
  $('#view-compare').addEventListener('input', (e) => {
    const el = e.target;
    if (el.matches('.who, .device')) {
      for (const x of $$(el.matches('.who') ? '.who' : '.device')) if (x !== el) x.value = el.value;
      store.set(KEY.me, listener(el.closest('section.piece')));
    } else if (el.matches('.note-in')) {
      const t = ko[el.closest('section.piece').dataset.piece];
      if (!t) return;
      t.note = el.value.slice(0, 1000);
      save(el.closest('section.piece').dataset.piece);
    }
  });
}

// the view to open: the one in the address, else the one used last on this device
show(location.hash.slice(1) || store.get('mga-studio:view') || 'listen');
