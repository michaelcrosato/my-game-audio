// Words: how English is spelled into sounds (engine/spelling.mjs), and the vocal tract that says them (engine/speech.mjs).
// How well people follow it was measured with a speech recogniser, outside the tests (docs/HANDOFF.md); here is what must hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsOf, soundsOf } from '../engine/spelling.mjs';
import { utter, PHONES, SPEAKERS } from '../engine/speech.mjs';
import { speak, VOICES, EMOTIONS } from '../engine/voice.mjs';
import { SR } from '../engine/dsp.mjs';

const said = (line, names) => wordsOf(line, names).map((w) => w.word).join(' ');
const phones = (word) => soundsOf(word).join(' ');

test('a line of dialogue as words: numbers, ordinals, times, percent, letters, titles', () => {
  assert.equal(said('Lap 3 of 12!'), 'lap three of twelve');
  assert.equal(said('You came 2nd, 21st and 30th.'), 'you came second twenty first and thirtieth');
  assert.equal(said('1,250 coins, 40% off, x2'), 'one thousand two hundred fifty coins forty percent off times two');
  assert.equal(said('Dr. Vale vs. Mr Reed'), 'doctor vale versus mister reed');
  // HP is spelled out, and a word in capitals is still a word
  assert.deepEqual(wordsOf('HP LOW')[0].phones.map(([n]) => n), ['EY', 'CH', 'P', 'IY']);
  assert.equal(wordsOf('HP LOW')[1].word, 'low');
  assert.deepEqual(wordsOf('... !?'), []);
});

test('figures as people say them: distances, times, scores, money and ranges, each unit with its own letters', () => {
  for (const [line, words] of Object.entries({
    '100m to go': 'one hundred meters to go', '1 m, 30 s left': 'one meter thirty seconds left', '200mph': 'two hundred miles an hour', '180 km/h': 'one hundred eighty kilometers an hour',
    '1,000m': 'one thousand meters', '3, 2, 1, go!': 'three two one go', '3,2,1, go!': 'three two one go', '3.5 seconds': 'three point five seconds', 'Lap 1:05.3': 'lap one oh five point three',
    '0:45 left': 'forty five seconds left', 'at 12:00': "at twelve o'clock", '1ST PLACE, 2nd, 4TH': 'first place second fourth', '$5 or $3.50': 'five dollars or three dollars fifty', '#1, 9/10': 'number one nine out of ten',
    '3-5 players': 'three to five players', '-5, +10': 'minus five plus ten', '4x4, 2x, x2': 'four by four two times times two', 'since 1984': 'since nineteen eighty four', '1984 gold': 'one thousand nine hundred eighty four gold',
    '20°C': 'twenty degrees', '007': 'oh oh seven', '1.': 'one', ['9'.repeat(23)]: Array(23).fill('nine').join(' '),
  })) assert.equal(said(line), words, line);
  assert.deepEqual(wordsOf('3, 2, 1, go!').map((w) => w.end), [',', ',', ',', '!'], 'a countdown counts');
  const w = wordsOf('Only 100m left');
  assert.deepEqual(w.map((x) => [x.word, x.text]), [['only', 'Only'], ['one', '100'], ['hundred', '100'], ['meters', 'm'], ['left', 'left']]);
});

test('letters, initials, short forms, and words drawn out in a shout', () => {
  const how = (line) => wordsOf(line).map((x) => (x.word === '{}' ? x.phones.map(([n]) => n).join('-') : x.word)).join(' ');
  assert.equal(how('Press X'), 'press EH-K-S');
  assert.equal(how('Press A to jump. A dragon! Plan B!'), 'press EY to jump a dragon plan B-IY');
  assert.equal(how('AI WINS, KO! THIS IS A TEST'), 'EY-AY wins K-EY-OW this is a test');
  assert.equal(how('NPCs and 10 XP'), 'EH-N-P-IY-S-IY-Z and ten EH-K-S-P-IY');
  assert.deepEqual(wordsOf('Meet Mr. Reed. Hello!').map((x) => x.word + x.end), ['meet', 'mister', 'reed.', 'hello!']);
  assert.equal(how("rock 'n' roll & U.S.A."), 'rock and roll and YU-EH-S-EY');
  const long = (line) => wordsOf(line).map((x) => [x.word, (x.stretch ?? 1) > 1.3]);
  assert.deepEqual(long('Nooooo! Goooal! Hmmmm... Zoooom! Yes!'), [['no', true], ['goal', true], ['hm', true], ['zoom', true], ['yes', false]]);
  const secs = (line) => speak(line, 'announcer').syllables[0].dur;
  assert.ok(secs('Nooooo!') > 1.5 * secs('No!') && secs('Shhhhh!') > 1.5 * secs('Shh!'));
});

test('each word knows its letters, its stress and what ends it', () => {
  const line = "Final lap — don't stop, Renée! Ready?", w = wordsOf(line);
  for (const x of w) assert.equal(line.slice(x.from, x.to), x.text);
  assert.deepEqual(w.map((x) => x.end), ['', ',', '', ',', '!', '?'], 'a dash is a pause too');
  for (const x of w) assert.ok(x.phones.some(([, s]) => s === 1) || x.small, `${x.text} has a stress`);
  // small words lean on the next; a phrase of nothing else leans on its last
  assert.ok(wordsOf('Get to the car.').filter((x) => x.small).map((x) => x.word).join(' ') === 'to the');
  assert.equal(wordsOf('Come with us. You and me?').at(-1).small, false);
  // "the" before a vowel
  assert.deepEqual(wordsOf('the enemy')[0].phones, [['DH', null], ['IY', 0]]);
});

test('spelling: common words from the list, any other by rule, endings added, names as told', () => {
  assert.equal(phones('sword'), 'S AO1 R D');
  assert.equal(phones('castle').replace(/A[XH]0/, 'AX0'), 'K AE1 S AX0 L');
  assert.equal(phones('swords'), 'S AO1 R D Z');
  assert.equal(phones('captured').split(' ').at(-1), 'D');
  // a word nobody has seen: every letter gets a sound the tract knows
  for (const word of ['zorblax', 'quenth', 'mirrowick', 'tharsis', 'glimdrop', 'vexxed']) {
    const w = wordsOf(word);
    assert.ok(w[0].phones.length >= 4 && w[0].phones.every(([n]) => PHONES[n]), `${word}: ${JSON.stringify(w[0].phones)}`);
  }
  assert.deepEqual(wordsOf('Zhan wins', { Zhan: 'ZH AA1 N' })[0].phones, [['ZH', null], ['AA', 1], ['N', null]]);
  assert.deepEqual(wordsOf('{ZH AA1 N} wins')[0].phones, [['ZH', null], ['AA', 1], ['N', null]]);
  assert.throws(() => wordsOf('Zhan', { Zhan: 'zh a n' }), /not a sound/);
  // sounds no speaker has are caught here, not in the middle of a render; other spellings of the same are taken
  for (const bad of ['Press {X} now', 'Meet {ZH AA1 NN}', '{SIL}', '{constructor}']) assert.throws(() => wordsOf(bad), /is not a sound/, bad);
  assert.deepEqual(wordsOf('{M AH1 DH AXR}')[0].phones.at(-1), ['ER', 0]);
  // told once, a name is known in every form a line has it, with the stress it was given
  const names = { Zhan: 'ZH AA1 N', "O'Brien": 'OW0 B R AY1 AX0 N', Will: 'W IH1 L', Renée: 'R AX0 N EY1' };
  assert.deepEqual(wordsOf("Zhan's turn", names)[0].phones, [['ZH', null], ['AA', 1], ['N', null], ['Z', null]]);
  assert.deepEqual(wordsOf('O’Brien wins', names)[0].phones, wordsOf("O'Brien wins", names)[0].phones);
  assert.deepEqual([wordsOf('Will wins', names)[0].small, wordsOf('Renee', names)[0].phones[3]], [false, ['EY', 1]]);
  assert.deepEqual(wordsOf('Will you?', null).map((w) => w.small), [true, false]);
});

test('everyday words that the letters mislead about, and a word said two ways by its neighbours', () => {
  const sounds = (line) => wordsOf(line).map((w) => w.phones.map(([n]) => n).join(' '));
  for (const [word, want] of Object.entries({
    constructor: 'K AX N S T R AH K T ER', losing: 'L UW Z IX NG', dies: 'D AY Z', tied: 'T AY D', sees: 'S IY Z', gas: 'G AE S', sting: 'S T IH NG', cheer: 'CH IHR', passes: 'P AE S AX Z', touches: 'T AH CH IX Z',
    happened: 'HH AE P AX N D', woman: 'W UH M AX N', judge: 'JH AH JH', wow: 'W AW', business: 'B IH Z N AX S', "he's": 'HH IY Z', invalid: 'IX N V AE L IX D', stormcaller: 'S T AOR M K AO L ER', ironclad: 'AY ER N K L AE D',
  })) assert.equal(sounds(word)[0].replace(/IX/g, 'AX'), want.replace(/IX/g, 'AX'), word); // one light vowel is as good as the other
  const at = (line, i) => sounds(line)[i];
  assert.deepEqual([at("You're in the lead!", 3), at('Three lives left', 1), at('He lives here', 1), at('Long live the king', 1), at('Live fire', 0)], ['L IY D', 'L AY V Z', 'L IH V Z', 'L IH V', 'L AY V']);
  assert.deepEqual([at('Use the key', 0), at('No use', 1), at('Close the door', 0), at('Too close!', 1), at('Bow before me', 0), at('My bow!', 1)], ['YU Z', 'YU S', 'K L OW Z', 'K L OW S', 'B AW', 'B OW']);
  assert.deepEqual([sounds('the user')[0], sounds('the enemy')[0]], ['DH AX', 'DH IY']);
  // a very long word costs no more than its length
  const t0 = performance.now();
  wordsOf('y'.repeat(4000));
  assert.ok(performance.now() - t0 < 1500);
});

test('every sound can be said, alone and in a row, by every speaker', () => {
  const all = Object.keys(PHONES).filter((n) => n !== 'SIL'), vowels = all.filter((n) => PHONES[n].k === 'v'), rest = all.filter((n) => PHONES[n].k !== 'v');
  const words = rest.map((c, i) => ({ phones: [[c, null], [vowels[i % vowels.length], 1], [c === 'HH' ? 'S' : c, null]], small: false, end: i % 5 === 4 ? '.' : '' }));
  words.at(-1).end = '.';
  for (const who of Object.keys(SPEAKERS)) {
    const { y, words: spans } = utter(words, who);
    let peak = 0;
    for (const x of y) {
      assert.ok(Number.isFinite(x));
      peak = Math.max(peak, Math.abs(x));
    }
    assert.ok(peak > 0.01, who);
    assert.ok(spans.every((s, i) => s.dur > 0.05 && (!i || s.t >= spans[i - 1].t + spans[i - 1].dur - 1e-9)), who);
  }
});

const power = (x, a, b) => x.subarray(Math.round(a * SR), Math.round(b * SR)).reduce((s, v) => s + v * v, 0) / Math.max(1, Math.round((b - a) * SR));
/** The share of a stretch's power above `hz`, by a one-pole split. */
function above(x, a, b, hz) {
  const k = 1 - Math.exp((-2 * Math.PI * hz) / SR);
  let low = 0, hi = 0, all = 0;
  for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) {
    low += (x[i] - low) * k;
    hi += (x[i] - low) ** 2;
    all += x[i] ** 2;
  }
  return hi / (all + 1e-20);
}

test('what comes out is speech: a hiss is high, a vowel low, a stop is silent, a pause is quiet', () => {
  const v = speak('See. Hot pie.', 'announcer'), [see, hot, pie] = v.syllables;
  const s = above(v.L, see.t + 0.02, see.t + 0.09, 3000), ee = above(v.L, see.t + 0.6 * see.dur, see.t + 0.85 * see.dur, 3000);
  assert.ok(s > 0.4 && s > 10 * ee, `above 3 kHz: ${s.toFixed(2)} of the s of "see", ${ee.toFixed(2)} of its vowel`);
  assert.ok(power(v.L, see.t + see.dur + 0.12, hot.t - 0.05) < 1e-3 * power(v.L, see.t + 0.6 * see.dur, see.t + 0.9 * see.dur), 'the pause after it');
  const closure = pie.t + 0.03;
  assert.ok(power(v.L, closure, closure + 0.03) < 0.02 * power(v.L, pie.t + 0.5 * pie.dur, pie.t + 0.8 * pie.dur), 'the lips shut for the p');
});

test('words from every character and in every emotion: finite, at the voice level, the same every time, one entry a word', () => {
  const line = 'The enemy has 3 lives left, captain!';
  for (const who of Object.keys(VOICES)) {
    const r = speak(line, who, { words: true });
    assert.deepEqual(r.syllables.map((s) => s.text), ['The', 'enemy', 'has', '3', 'lives', 'left', 'captain'], who);
    for (const s of r.syllables) assert.equal(line.slice(s.from, s.to), s.text);
    let peak = 0;
    for (const x of r.L) peak = Math.max(peak, Math.abs(x));
    assert.ok(Number.isFinite(peak) && peak > 0.05 && peak < 0.9, `${who}: peak ${peak}`);
    assert.ok(r.seconds > 1.5 && r.seconds < 6, `${who}: ${r.seconds} s`);
  }
  for (const emotion of Object.keys(EMOTIONS)) assert.ok(speak(line, 'hero', { words: true, emotion }).L.every(Number.isFinite), emotion);
  assert.deepEqual(speak(line, 'announcer').L, speak(line, 'announcer').L);
  // the announcer says words unless told not to, and the others speak gibberish unless told to say them
  assert.equal(speak('Final lap!', 'announcer').syllables.length, 2);
  assert.equal(speak('Final lap!', 'announcer', { words: false }).syllables.length, 3);
  assert.equal(speak('Final lap!', 'hero').syllables.length, 3);
  assert.deepEqual(speak('...', 'announcer').syllables, []);
  assert.equal(speak(3, 'announcer').syllables.length, 1);
});

test('hisses keep their place beside the vowels, also in a line whose vowels are all light', () => {
  // the s of "zee" against its vowel, with and without a stress
  const beside = (said) => { const v = speak('zee', 'announcer', { said: { zee: said } }), [{ t, dur }] = v.syllables; return 10 * Math.log10(power(v.L, t, t + 0.3 * dur) / power(v.L, t + 0.6 * dur, t + 0.9 * dur)); };
  assert.ok(Math.abs(beside('S IY') - beside('S IY1')) < 6, `${beside('S IY').toFixed(1)} and ${beside('S IY1').toFixed(1)} dB`);
});
