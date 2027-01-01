// Trusted checkout only. Read plans, packs and pages as data. Browser execution
// is opt-in and isolated in music-playback.mjs. Review is never a pass.
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'parse5';
import { sha256 } from './library.mjs';
import { scoreHash, selection, trustedList } from './game-list.mjs';
import { binding, commonFiles, heading, licence, separator, scoreBlock } from './music-pack.mjs';
import { SOUNDS, nearestSounds } from '../engine/sounds.mjs';
import { VOICES } from '../engine/voice.mjs';

const read = (file) => readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const plain = (s) => s.replace(/\s+/g, ' ').trim();
const cells = (s) => s.slice(1, -1).split('|').map((x) => x.trim());
const decimal = /^(?:\d+(?:\.\d+)?|\.\d+)$/;
const fail = (reason) => { throw Error(reason); };

// Only a warning elsewhere in the brief. Free text is not a policy engine: "make sure the music stops" and "create a neon
// theme for the menus" are a game's own business. What it looks for is a verb that makes something and, before the
// sentence turns to anything else, music as what is made.
const MADE = String.raw`(?:song(?:s|books?)?|music|melod(?:y|ies)|jingles?|(?<![-\w])tunes?(?!-)|stingers?|soundtracks?|chiptunes?|fanfares?|(?:musical|music|boss|battle|title|victory|main) (?:theme|score|arrangement|variation)s?)`;
const TURNS = String.raw`(?:with|for|over|under|so|that|in|of|to|from|is|are|about|and|or|as|at|on|by|when|while|where|sure|each|every|no)`;
const MAKING = [
  new RegExp(String.raw`\b(?:compose|write|create|generate|invent|arrange|transcribe|remix|re-?orchestrate|retime|improvise|adapt)\b(?:\s+(?!${TURNS}\b)[\w'-]+){0,4}?\s+${MADE}\b`, 'i'),
  new RegExp(String.raw`\b(?:make|add|put|play)\b(?:\s+(?:a|an|some|your|our|its|own|new|original|custom)\b)(?:\s+(?!${TURNS}\b)[\w'-]+){0,4}?\s+${MADE}\b`, 'i'),
  /\b(?:compose|re-?orchestrate)\b(?:\s+\w+){0,3}\s+(?:themes?|scores?|arrangements?|variations?)\b/i,
  /\b(?:your|our|its|my) own (?:\w+ ){0,2}(?:music|songs?|tunes?|melod(?:y|ies)|jingles?|fanfares?|soundtracks?)\b/i,
  /\b(?:new|custom)\s+(?:score|music|tune|arrangement|melody|soundtrack|jingle|composition)\b/i,
  /\boriginal\s+(?:music|tune|song|arrangement|melody|soundtrack|jingle|composition|theme)\b/i, // (the original score is the list's)
  /\b(?:web audio|oscillators?|tone\.js|abcjs)\b.*\b(?:music|melod(?:y|ies)|chiptunes?|soundtrack|tunes?)\b/i,
];
const ALTERING = /\b(?:speed(?:ing)? up|slow(?:ing)? down|transpose|shorten|trim|re-?pitch|faster|slower|(?:change|raise|lower) (?:the|its) (?:tempo|key|pitch))\b/i;
function conflict(s, ids = []) {
  return s.split(/[.!?\n;]/).some((clause) => {
    if (/\b(?:never|avoid|do not|must not|don't|no)\b/i.test(clause)) return false;
    const text = clause.replace(/\bmusic[ -](?:toggle|slider|volume|button|setting|control|mute|menu)s?\b/gi, '');
    return MAKING.some((re) => re.test(text)) || (ALTERING.test(text) && ids.some((id) => text.includes(id)));
  });
}

/** 0.2..1 as [0.2, 1], or null. */
function between(value) {
  const [lo, hi, ...more] = (value ?? '').split('..');
  return hi && !more.length && decimal.test(lo) && decimal.test(hi) && +lo < +hi && +hi <= 1 ? [+lo, +hi] : null;
}
function parseControls(text, track, prepared, first, playing) {
  const [action, ...tokens] = text.split(/\s+/);
  const wait = action.startsWith('wait:') && decimal.test(action.slice(5)) && +action.slice(5) <= 60;
  if (!/^#[A-Za-z][\w-]*$|^key:[A-Za-z][\w]*$/.test(action) && !(wait && !first)) {
    fail(`Use a real #button-id, key:Code or subsequent wait:seconds (up to 60). Found "${action}".`);
  }
  const controls = { action, layers: {} };
  const seen = new Set();
  for (const token of tokens) {
    const [name, value, ...extra] = token.split('=');
    if (seen.has(name) || extra.length) fail(`Duplicate or malformed control ${token}`);
    seen.add(name);
    if (token === 'ready' && track?.mode === 'loop' && prepared.has(track.id)) controls.ready = true;
    else if (name === 'prepare' && value) controls.prepare = value;
    else if (name === 'fade' && decimal.test(value) && +value <= 60) controls.fade = +value;
    else if (name === 'intensity' && track?.intensity && decimal.test(value) && +value <= 1) controls.intensity = +value;
    else if (name === 'intensity' && track?.intensity && between(value)) controls.intensity = between(value); // the game moves it
    else if (token === 'finish' && !track && playing?.mode === 'loop') controls.finish = true;
    else if (name !== 'base' && track?.layers.includes(name) && decimal.test(value) && +value <= 1) controls.layers[name] = +value;
    else fail(`Unsupported ${token} for ${track?.id ?? 'off'}. Use a listed layer or intensity at 0..1 (intensity=0.2..1 for a value the game moves), fade, prepare, ready after preparation, or finish on the row that turns a loop off. Mode and start are fixed.`);
  }
  return controls;
}

export function checkPlan(text, list = trustedList()) {
  const parts = text.replace(/\r\n?/g, '\n').split(/(?=^#{1,2} )/m);
  const sections = parts.filter((s) => /^## Music\s*$/m.test(s));
  if (sections.length !== 1) fail('Copy exactly one ## Music section from pack/HANDOFF.md before build.');
  const section = sections[0];
  const listed = list.tracks.map((t) => t.id);
  const review = parts.some((p) => p !== section && conflict(p, listed)) ? ['Possible conflicting music instruction elsewhere. Review the prose before building.'] : [];
  const lines = section.split('\n').map((s) => s.trim()).filter(Boolean);
  const i = lines.findIndex((s) => s.startsWith('|') || s.startsWith('MUSIC GAP:'));
  if (i < 0 || plain(lines.slice(0, i).join(' ')) !== plain(binding(list))) {
    fail('Stale revision, missing binding or conflicting music directives. Copy the pinned section from pack/HANDOFF.md verbatim.');
  }
  if (conflict(lines.slice(i).join('\n'))) fail('Conflicting music directive. Remove composition or arrangement instructions.');
  const table = lines.slice(i);
  if (table[0].startsWith('MUSIC GAP:')) {
    const reason = table[0].slice('MUSIC GAP:'.length).trim();
    if (!reason || table.length !== 1) fail('Give a MUSIC GAP reason instead of the table for whole-game review.');
    if (/\b(?:missing|failed|broken|cannot load|not found|unavailable)\b/i.test(reason) &&
        /\b(?:pack|engine|file|render|export|download|player|playback)\b/i.test(reason)) {
      fail('Repair the missing asset or failed integration. MUSIC GAP is for unsuitable selections only.');
    }
    return { rows: [], ids: [], review: [...review, `MUSIC GAP: ${reason}`] };
  }
  if (plain(table.shift()) !== heading || table.shift()?.replaceAll(' ', '') !== separator.replaceAll(' ', '')) {
    fail('Use the exact four-column heading and divider in pack/HANDOFF.md.');
  }
  const rows = [], prepared = new Set();
  let playing = null;
  for (const line of table) {
    const fields = cells(line);
    if (!line.startsWith('|') || !line.endsWith('|') || fields.length !== 4 || fields.some((x) => !x || /^(?:tbd|todo|-|\?)$/i.test(x))) {
      fail(`Fill all four Music cells, including a scene-fit reason, and keep other text in another section. Check ${line.slice(0, 100)}`);
    }
    const [scene, value, trigger, why] = fields;
    const id = value === 'off' ? null : value;
    const track = id && selection(list, id);
    const controls = parseControls(trigger, track, prepared, !rows.length, playing);
    playing = track;
    if (controls.prepare) {
      if (selection(list, controls.prepare).mode !== 'loop' || controls.prepare === id) fail('Prepare a different, future loop only. Complete works stream once.');
      prepared.add(controls.prepare);
    }
    rows.push({ scene, id, why, ...controls });
  }
  const ids = [...new Set(rows.map((r) => r.id).filter(Boolean))];
  if (!ids.length) fail('Select at least one suitable ID or submit MUSIC GAP with a reason for review.');
  for (const [i, row] of rows.entries()) {
    if (row.prepare && !rows.slice(i + 1).some((r) => r.id === row.prepare)) fail(`${row.prepare} is prepared but never planned for playback.`);
  }
  return { rows, ids, review };
}

function checkScore(data, track) {
  let song;
  try { song = JSON.parse(data); } catch { fail(`Malformed JSON for ${track.id}. Recopy its block.`); }
  if (scoreHash(song) !== track.sha256) fail(`Changed score or credit for ${track.id}. Recopy scores/${track.id}.html.txt from the trusted pack.`);
  return song;
}

// Check the *whole* pack before dispatch, including choices a planner might make.
// The caller supplies the directory. Never follow a location specified in a plan.
export function checkPack(dir, list = trustedList()) {
  const common = commonFiles(list);
  for (const [sub, names] of [
    ['', ['catalogue', 'scores', ...Object.keys(common).filter((n) => !n.includes('/'))]],
    ['catalogue', ['README.md', 'WORKS.md', 'index.json']],
    ['scores', list.tracks.map((t) => t.id + '.html.txt')],
  ]) {
    const path = dir && join(dir, sub);
    if (!path || !lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) {
      fail('Missing pack directory. Stage the complete pinned pack before dispatch.');
    }
    for (const name of readdirSync(path)) {
      if (!names.includes(name)) fail(`Unexpected file ${name}. Restage the clean pack.`);
    }
  }
  function file(name) {
    const path = dir && join(dir, name);
    if (!path || !lstatSync(path, { throwIfNoEntry: false })?.isFile()) fail(`Missing pack/${name}. Stage the complete pinned pack before dispatch.`);
    return read(path);
  }
  for (const [name, expected] of Object.entries(common)) {
    if (file(name) !== expected) fail(`Stale pack/${name}. Restage the matching revision before dispatch.`);
  }
  for (const track of list.tracks) {
    const block = file(`scores/${track.id}.html.txt`);
    const song = checkScore(block.slice(block.indexOf('>') + 1, block.lastIndexOf('</script>')), track);
    if (scoreBlock(track, song) !== block) fail(`Restage pack/scores/${track.id}.html.txt unchanged.`);
  }
}

export function checkHTML(html, plan, list = trustedList()) {
  const errors = [];
  const doc = parse(html, { onParseError: (e) => { if (e.code === 'duplicate-attribute') errors.push(e); } });
  if (errors.length) fail(`Duplicate HTML attribute at line ${errors[0].startLine}. Remove ambiguous attributes.`);
  const pending = [doc], found = new Set(), ids = new Set(), code = [];
  let engine = false, notice = false;
  while (pending.length) {
    const node = pending.pop();
    if (node.childNodes) pending.push(...node.childNodes);
    if (node.nodeName === '#comment' && plain(node.data).includes(plain(licence))) notice = true;
    if (!node.attrs) continue;
    const attrs = Object.fromEntries(node.attrs.map((a) => [a.name, a.value]));
    const id = attrs.id ?? '';
    const score = id.startsWith('mga-score-');
    if (id === 'mga-engine' || score) {
      if (ids.has(id)) fail(`Duplicate music identifier ${id}. Embed each block once.`);
      ids.add(id);
      if (node.tagName !== 'script' || node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || 'src' in attrs || 'nomodule' in attrs) {
        fail(`Use the inline script block supplied for ${id}.`);
      }
    }
    if ((node.tagName === 'audio' || (node.tagName === 'source' && node.parentNode?.tagName === 'audio')) && attrs.src) {
      fail('Remove audio files. Use the supplied engine for music, effects and voices.');
    }
    if (node.tagName !== 'script') continue;
    const data = node.childNodes.map((n) => n.value).join('');
    if (id === 'mga-engine') {
      if (attrs.type || attrs['data-mga-revision'] !== list.revision || sha256(data) !== list.engine.sha256) {
        fail('Wrong engine or revision. Copy engine.html.txt unchanged from the pinned pack.');
      }
      engine = true;
    } else if (score) {
      const track = selection(list, id.slice(10));
      if (!plan.ids.includes(track.id)) fail(`Unplanned score ${track.id}. Ship only selected IDs.`);
      if (attrs.type !== 'application/json' || attrs['data-mode'] !== track.mode) fail(`Expected inert JSON and ${track.mode} mode for ${track.id}.`);
      checkScore(data, track);
      found.add(track.id);
    } else if (/\/\*!\s*my-game-audio\b|\.MyGameAudio\s*=(?!=)/.test(data) || /my-game-audio.*\.m?js/i.test(attrs.src ?? '')) {
      fail('Duplicate or unpackaged engine. Include engine.html.txt exactly once.');
    } else if ('src' in attrs) {
      fail('External script. Supply a single offline HTML page.');
    } else if (!attrs.type || /^(module|(text|application)\/javascript)$/i.test(attrs.type)) {
      code.push(data);
    } else if (attrs.type === 'application/json') {
      let other;
      try { other = JSON.parse(data); } catch { /* unrelated data */ }
      if (other?.credit?.id && other.parts) fail('Unlabelled score block. Recopy only the planned IDs.');
    }
  }
  if (!engine) fail('Missing pinned engine. Paste engine.html.txt exactly once.');
  if (!notice) fail('Missing licence notice. Paste the complete engine.html.txt block.');
  for (const id of plan.ids) if (!found.has(id)) fail(`Missing planned score ${id}. Paste scores/${id}.html.txt.`);
  const { sounds, speakers } = namesAsked(code.join('\n'));
  for (const name of sounds) if (!Object.hasOwn(SOUNDS, name)) fail(`No sound "${name}". Near it: ${nearestSounds(name).slice(0, 4).join(', ')}.`);
  for (const name of speakers) if (!Object.hasOwn(VOICES, name)) fail(`No character "${name}". They are ${Object.keys(VOICES).join(', ')}.`);
}

/**
 * The sounds and speakers a game's code asks its player for by name: sfx() throws on one that nobody has, and say() rejects, out of
 * the checker's hearing. A game may have functions of its own with those names, so only calls on what createPlayer() gave count, by
 * its name or taken out of it (`const { sfx } = player`).
 */
export function namesAsked(source) {
  const text = String.raw`'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\x60(?:[^\x60\\]|\\.)*\x60`;
  const js = source.replace(new RegExp(String.raw`(${text})|//[^\n]*|/\*[\s\S]*?\*/`, 'g'), (_, string) => string ?? ' '); // (without comments)
  const named = (re) => [...js.matchAll(new RegExp(re, 'g'))].map((m) => m.slice(1));
  // (gameAudio = MyGameAudio.createPlayer(...), this.audio ??= on ? createPlayer(...) : null, { audio: createPlayer() }, and a
  // second name for any of them)
  const players = new Set(named(String.raw`([\w$]+)\s*(?:(?:\?\?|\|\|)?=|:)(?![=>])[^=;{}]{0,120}?\bcreatePlayer\s*\(`).flat());
  for (let size = -1; size !== players.size;) {
    size = players.size;
    for (const [alias, of] of named(String.raw`([\w$]+)\s*=\s*(?:[\w$]+\.)*([\w$]+)\s*[;,\n]`)) if (players.has(of)) players.add(alias);
  }
  const some = [...players].map((x) => x.replaceAll('$', '\\$')).join('|') || '(?!)';
  const loose = named(String.raw`\{([^{}]*)\}\s*=\s*(?:[\w$]+\.)*(?:${some})\b`).flat().flatMap((x) => x.split(',').map((y) => y.trim()));
  const call = (method) => String.raw`(?:(?<![\w$])(?:${some})\??\.${method}${loose.includes(method) ? String.raw`|(?<![\w$.])${method}` : ''})\s*\(\s*`, name = String.raw`(['"\x60])([\w-]+)`;
  const literal = (re) => new Set(named(`${re}${name}\\1`).map((m) => m[1]));
  const own = literal(call('define')), unknown = named(`${call('define')}([^'"\x60\\s])`).length > 0; // (names it makes up as it goes)
  return {
    sounds: unknown ? [] : [...literal(call('sfx'))].filter((x) => !own.has(x)),
    speakers: [...literal(`${call('say')}(?:${text}|[\\w.$]+)\\s*,\\s*`)],
  };
}

export async function check({ source, pack, games = [], play = false, timeout }, list = trustedList()) {
  checkPack(pack, list);
  const plan = checkPlan(source, list);
  if (!plan.ids.length && plan.review.length) return { status: 'review', review: plan.review }; // a gap: there is no page to check
  if (play && !games.length) fail('Supply --game FILE for the controlled playback check.');
  const pages = games.map((file) => {
    const html = read(file);
    try { checkHTML(html, plan, list); } catch (error) { fail(`${file}: ${error.message}`); }
    return { file, html };
  });
  const evidence = [];
  for (const { file, html } of pages) {
    if (play) {
      const { observe } = await import('./music-playback.mjs');
      try { evidence.push({ file, ...await observe(html, plan, list, timeout ? { timeout: timeout * 1000 } : {}) }); }
      catch (error) { fail(`${file}: ${error.message}`); }
    }
  }
  const review = [...plan.review, ...evidence.flatMap((page) => page.review ?? [])];
  return { status: review.length ? 'review' : play ? 'played' : pages.length ? 'static only' : 'plan checked',
    revision: list.revision, ids: plan.ids, pages: games, evidence, review };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { positionals, values } = parseArgs({ allowPositionals: true, options: {
      pack: { type: 'string' }, game: { type: 'string' }, translated: { type: 'string' }, play: { type: 'boolean' }, timeout: { type: 'string' },
    } });
    if (positionals.length !== 1 || !values.pack || (values.translated && !values.game) || (values.timeout && !(Number(values.timeout) > 0))) {
      fail('Usage: node tools/check-music.mjs PLAN.md --pack DIR [--game game.html [--translated translated.html] [--play [--timeout SECONDS]]]');
    }
    const result = await check({ source: read(positionals[0]), pack: values.pack, games: [values.game, values.translated].filter(Boolean), play: values.play, timeout: Number(values.timeout) || undefined });
    console.log(JSON.stringify(result, null, 2));
    if (result.status === 'review') process.exitCode = 2;
  } catch (err) {
    console.error('Music check failed:', err.message);
    process.exitCode = 1;
  }
}
