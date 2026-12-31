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

const read = (file) => readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
const plain = (s) => s.replace(/\s+/g, ' ').trim();
const cells = (s) => s.slice(1, -1).split('|').map((x) => x.trim());
const decimal = /^(?:\d+(?:\.\d+)?|\.\d+)$/;
const fail = (reason) => { throw Error(reason); };

// Only a warning elsewhere in the brief. Free text is not a policy engine.
function conflict(s) {
  // "Write the high score" and "create a music toggle" are gameplay tasks.
  const directive = /\b(?:compose|arrange|write|create|generate|adapt|remix|transcribe|retime|re-?orchestrate|invent|make)\b/i;
  const material = /\b(?:songs?|songbooks?|music(?:al)?|melod(?:y|ies)|jingles?|tunes?|stingers?|soundtracks?|arrangements?|variations?|abc|themes?)\b/i;
  return s.split(/[.!?\n]/).some((clause) => {
    if (/\b(?:never|avoid|do not|must not|don't|no)\b/i.test(clause)) return false;
    if (/\b(?:new|custom)\s+(?:score|music|tune|arrangement|melody|soundtrack|jingle)\b/i.test(clause)) return true;
    if (/\boriginal (?:composition|soundtrack|theme|arrangement)\b/i.test(clause)) return true;
    const text = clause.replace(/\bmusic[ -](?:toggle|slider|volume|button|setting|control|mute|menu)\b/gi, '');
    const verb = directive.exec(text);
    if (!verb) return false;
    const object = text.slice(verb.index + verb[0].length, verb.index + verb[0].length + 65);
    return material.test(object) || (/^compose$/i.test(verb[0]) && /\bscore\b/i.test(object));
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
  const review = parts.some((p) => p !== section && conflict(p)) ? ['Possible conflicting music instruction elsewhere. Review the prose before building.'] : [];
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
  const pending = [doc], found = new Set(), ids = new Set();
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
    } else if (attrs.type === 'application/json') {
      let other;
      try { other = JSON.parse(data); } catch { /* unrelated data */ }
      if (other?.credit?.id && other.parts) fail('Unlabelled score block. Recopy only the planned IDs.');
    }
  }
  if (!engine) fail('Missing pinned engine. Paste engine.html.txt exactly once.');
  if (!notice) fail('Missing licence notice. Paste the complete engine.html.txt block.');
  for (const id of plan.ids) if (!found.has(id)) fail(`Missing planned score ${id}. Paste scores/${id}.html.txt.`);
}

export async function check({ source, pack, games = [], play = false }, list = trustedList()) {
  checkPack(pack, list);
  const plan = checkPlan(source, list);
  if (plan.review.length) return { status: 'review', review: plan.review };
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
      try { evidence.push({ file, ...await observe(html, plan, list) }); }
      catch (error) { fail(`${file}: ${error.message}`); }
    }
  }
  const review = evidence.flatMap((page) => page.review ?? []);
  return { status: review.length ? 'review' : play ? 'played' : pages.length ? 'static only' : 'plan checked',
    revision: list.revision, ids: plan.ids, pages: games, evidence, review };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const { positionals, values } = parseArgs({ allowPositionals: true, options: {
      pack: { type: 'string' }, game: { type: 'string' }, translated: { type: 'string' }, play: { type: 'boolean' },
    } });
    if (positionals.length !== 1 || !values.pack || (values.translated && !values.game)) {
      fail('Usage: node tools/check-music.mjs PLAN.md --pack DIR [--game game.html [--translated translated.html] [--play]]');
    }
    const result = await check({ source: read(positionals[0]), pack: values.pack, games: [values.game, values.translated].filter(Boolean), play: values.play });
    console.log(JSON.stringify(result, null, 2));
    if (result.status === 'review') process.exitCode = 2;
  } catch (err) {
    console.error('Music check failed:', err.message);
    process.exitCode = 1;
  }
}
