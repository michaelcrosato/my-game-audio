// tools/compare-web.mjs: the renderers of `npm run compare` that run in a browser (compare/README.md, "The
// renderers"): the Web Audio API by hand, Tone.js (a PolySynth, and its Sampler on recorded samples), abcjs, MML
// through sakuramml (its MIDI) and PicoAudio.js, and alphaTab on the MusicXML. Each is written the way its
// documentation shows, with what a careful agent adds: the sustain pedal (abcjs has none), a reverb, and voices freed
// as notes end. tools/compare.mjs opens this page in headless Chromium, where Tone, Midi (@tonejs/midi), ABCJS and
// PicoAudio are globals (alphaTab and sakuramml are imported as modules), and calls window.renderPiece(renderer, job)
// (a WAV file, base64) and window.compileMml(text) (a MIDI file, base64).
/* global Tone, Midi, ABCJS, PicoAudio */

const SR = 44100;

async function fetchBytes(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.arrayBuffer();
}

/**
 * Every note of a MIDI file as { time, end, midi, velocity, program, drum, track }, in time order. A note let go
 * while its channel's sustain pedal is down sounds on until the pedal lifts; a key struck again ends the one before.
 */
function notesOf(midi) {
  const pedals = new Map();
  for (const t of midi.tracks) {
    const list = pedals.get(t.channel) ?? [];
    let down = null;
    for (const c of [...(t.controlChanges[64] ?? [])].sort((a, b) => a.time - b.time)) {
      if (c.value >= 0.5 && down === null) down = c.time;
      else if (c.value < 0.5 && down !== null) {
        list.push([down, c.time]);
        down = null;
      }
    }
    if (down !== null) list.push([down, Infinity]);
    pedals.set(t.channel, list);
  }
  const out = [];
  midi.tracks.forEach((t, track) => {
    const held = pedals.get(t.channel) ?? [];
    for (const n of t.notes) {
      let end = n.time + n.duration;
      for (const [a, b] of held) if (end > a && end < b) end = Math.min(b, end + 15);
      out.push({ time: n.time, end, midi: n.midi, velocity: n.velocity, program: t.instrument.number, drum: t.instrument.percussion, track, channel: t.channel });
    }
  });
  out.sort((a, b) => a.time - b.time);
  const last = new Map();
  for (const n of out) {
    const k = `${n.channel}:${n.midi}`, p = last.get(k);
    if (p && p.end > n.time) p.end = Math.max(p.time + 0.02, n.time);
    last.set(k, n);
  }
  return out;
}

/** Tracks spread across the stage, low instruments to the right as an orchestra sits; a solo piano in the middle. */
function pans(midi) {
  const used = midi.tracks.map((t, i) => (t.notes.length ? i : -1)).filter((i) => i >= 0);
  const pan = new Array(midi.tracks.length).fill(0);
  if (used.length > 2) used.forEach((ti, k) => (pan[ti] = -0.6 + (1.2 * k) / (used.length - 1)));
  return pan;
}

// --- the Web Audio API by hand: oscillators, envelopes and filters per family of instruments ----------------------
function impulse(ctx, seconds) {
  const n = Math.round(seconds * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
  let seed = 7;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1;
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp += 0.35 * (rand() - lp);
      d[i] = lp * Math.exp((-6.9 * i) / n);
    }
  }
  return b;
}

function family(program, drum) {
  if (drum) return 'drum';
  if (program <= 7) return 'piano';
  if (program === 47) return 'timpani';
  if (program >= 40 && program <= 51) return 'strings';
  if (program >= 56 && program <= 63) return 'brass';
  if (program >= 72 && program <= 79) return 'flute';
  if (program >= 64 && program <= 71) return 'reed';
  return 'other';
}

function playByHand(ctx, n, out) {
  const t0 = n.time, f = 440 * 2 ** ((n.midi - 69) / 12), v = 0.15 + 0.85 * n.velocity * n.velocity;
  const fam = family(n.program, n.drum);
  const amp = ctx.createGain();
  amp.gain.value = 0;
  amp.connect(out);
  const oscs = [];
  const osc = (type, freq, gain, dest = amp) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g).connect(dest);
    oscs.push(o);
    return o;
  };
  let end = Math.max(n.end, t0 + 0.05), stop;
  if (fam === 'piano' || fam === 'timpani' || fam === 'drum') {
    // struck: a fast attack, then a decay that is longer for low notes; let go, the damper stops it
    const tau = fam === 'piano' ? 1.6 * 2 ** ((60 - n.midi) / 24) : 0.7;
    osc('triangle', f, 0.8);
    osc('sine', f * 2, 0.25);
    if (fam === 'piano') osc('sine', f * 3, 0.08);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(v, t0 + 0.004);
    amp.gain.setTargetAtTime(0, t0 + 0.004, tau);
    if (fam !== 'piano') end = t0 + 4 * tau;
    amp.gain.setTargetAtTime(0, end, 0.06);
    stop = end + 0.4;
  } else {
    // sustained: shaped by a lowpass filter, with a slow attack and a vibrato for strings and winds
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.connect(amp);
    const attack = fam === 'strings' ? 0.07 : fam === 'brass' ? 0.04 : 0.03;
    if (fam === 'strings') {
      osc('sawtooth', f, 0.5, lp);
      osc('sawtooth', f * 1.004, 0.5, lp);
      lp.frequency.value = Math.min(9000, 1800 + 3 * f);
    } else if (fam === 'brass') {
      osc('sawtooth', f, 0.9, lp);
      lp.frequency.setValueAtTime(300, t0);
      lp.frequency.linearRampToValueAtTime(Math.min(8000, 1200 + 4 * f), t0 + 0.08);
    } else if (fam === 'reed') {
      osc('square', f, 0.6, lp);
      lp.frequency.value = Math.min(7000, 1400 + 2 * f);
    } else {
      osc('sine', f, 0.8, lp);
      osc('triangle', f, 0.3, lp);
      lp.frequency.value = 6000;
    }
    if (fam !== 'other') {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = 5.3;
      depth.gain.value = f * 0.004;
      lfo.connect(depth);
      for (const o of oscs) depth.connect(o.frequency);
      oscs.push(lfo);
    }
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(v, t0 + attack);
    amp.gain.setTargetAtTime(v * 0.8, t0 + attack, 0.15);
    amp.gain.setTargetAtTime(0, end, fam === 'strings' ? 0.08 : 0.05);
    stop = end + 0.5;
  }
  for (const o of oscs) {
    o.start(t0);
    o.stop(stop);
  }
}

async function renderByHand(midi, seconds) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * SR), SR);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 3;
  comp.connect(ctx.destination);
  const verb = ctx.createConvolver(), wet = ctx.createGain(), bus = ctx.createGain();
  verb.buffer = impulse(ctx, 2.4);
  wet.gain.value = 0.3;
  verb.connect(wet).connect(comp);
  const used = midi.tracks.filter((t) => t.notes.length).length;
  bus.gain.value = 0.3 / Math.sqrt(used);
  bus.connect(comp);
  bus.connect(verb);
  const pan = pans(midi);
  const outs = midi.tracks.map((_, i) => {
    const p = ctx.createStereoPanner();
    p.pan.value = pan[i];
    p.connect(bus);
    return p;
  });
  for (const n of notesOf(midi)) if (n.time < seconds) playByHand(ctx, n, outs[n.track]);
  return ctx.startRendering();
}

// --- Tone.js ---------------------------------------------------------------------------------------------------
// The PolySynth as @tonejs/midi's README plays a file (one per track, its envelope), scheduled through a Part so
// voices free up as notes end (all at once, notes past 32 voices are dropped).
async function renderToneSynth(midi, seconds) {
  const notes = notesOf(midi).filter((n) => n.time < seconds);
  const buf = await Tone.Offline(async ({ transport }) => {
    const reverb = new Tone.Reverb({ decay: 2.5, wet: 0.3 }).toDestination();
    await reverb.ready;
    const pan = pans(midi);
    const synths = midi.tracks.map((_, i) => new Tone.PolySynth(Tone.Synth, {
      maxPolyphony: 64, volume: -14,
      envelope: { attack: 0.02, decay: 0.1, sustain: 0.3, release: 1 },
    }).connect(new Tone.Panner(pan[i]).connect(reverb)));
    new Tone.Part((time, n) => synths[n.track].triggerAttackRelease(Tone.Frequency(n.midi, 'midi').toFrequency(), Math.max(0.03, n.end - n.time), time, n.velocity), notes.map((n) => [n.time, n])).start(0);
    transport.start(0);
  }, seconds, 2, SR);
  return buf.get();
}

const SALAMANDER = 'https://tonejs.github.io/audio/salamander/';
const SALAMANDER_NOTES = ['A0', 'C1', 'D#1', 'F#1', 'A1', 'C2', 'D#2', 'F#2', 'A2', 'C3', 'D#3', 'F#3', 'A3', 'C4', 'D#4', 'F#4', 'A4', 'C5', 'D#5', 'F#5', 'A5', 'C6', 'D#6', 'F#6', 'A6', 'C7', 'D#7', 'F#7', 'A7', 'C8'];
const TONEJS_INSTRUMENTS = 'https://nbrosowsky.github.io/tonejs-instruments/samples/';
// the General MIDI programs an orchestral score uses, and the nearest instrument in tonejs-instruments (it has no
// oboe, viola or timpani: an oboe plays on the clarinet, a viola on the violin, timpani on Tone's MembraneSynth)
const SAMPLED = { 40: 'violin', 41: 'violin', 42: 'cello', 43: 'contrabass', 44: 'violin', 45: 'violin', 48: 'violin', 49: 'violin', 56: 'trumpet', 57: 'trombone', 58: 'tuba', 60: 'french-horn', 61: 'french-horn', 68: 'clarinet', 69: 'clarinet', 70: 'bassoon', 71: 'clarinet', 72: 'flute', 73: 'flute', 74: 'flute', 46: 'harp' };

async function renderToneSampler(midi, seconds, job) {
  const notes = notesOf(midi).filter((n) => n.time < seconds);
  const lists = job.samples; // { instrument: { note: file } } for tonejs-instruments
  const buf = await Tone.Offline(async ({ transport }) => {
    const reverb = new Tone.Reverb({ decay: 2.5, wet: 0.3 }).toDestination();
    const pan = pans(midi);
    const players = midi.tracks.map((t, i) => {
      const out = new Tone.Panner(pan[i]).connect(reverb);
      const prog = t.instrument.number;
      if (!t.notes.length) return null;
      if (prog <= 7) {
        return new Tone.Sampler({ urls: Object.fromEntries(SALAMANDER_NOTES.map((n) => [n, `${n.replace('#', 's')}.mp3`])), release: 1, baseUrl: SALAMANDER, volume: -8 }).connect(out);
      }
      if (prog === 47) return new Tone.MembraneSynth({ pitchDecay: 0.02, octaves: 1.5, volume: -10, envelope: { attack: 0.002, decay: 0.8, sustain: 0, release: 0.6 } }).connect(out);
      const name = SAMPLED[prog] ?? 'violin', files = lists[name];
      return new Tone.Sampler({ urls: Object.fromEntries(Object.entries(files).map(([n, f]) => [n, f.replace('[mp3|ogg]', 'mp3')])), release: 0.6, baseUrl: `${TONEJS_INSTRUMENTS}${name}/`, volume: -10 }).connect(out);
    });
    await Tone.loaded();
    await reverb.ready;
    new Tone.Part((time, n) => {
      const p = players[n.track];
      if (!p) return;
      const f = Tone.Frequency(n.midi, 'midi').toFrequency();
      p.triggerAttackRelease(f, Math.max(0.03, n.end - n.time), time, n.velocity);
    }, notes.map((n) => [n.time, n])).start(0);
    transport.start(0);
  }, seconds, 2, SR);
  return buf.get();
}

// --- abcjs: the ABC tune parsed without drawing ('*'), then its synth with its default soundfont ---------------------
async function renderAbcjs(abc) {
  const ctx = new AudioContext({ sampleRate: SR });
  const visualObj = ABCJS.renderAbc('*', abc)[0];
  const synth = new ABCJS.synth.CreateSynth();
  await synth.init({ audioContext: ctx, visualObj, options: {} });
  await synth.prime();
  return synth.getAudioBuffer();
}

// --- MML: sakuramml (WebAssembly) compiles it to a MIDI file; PicoAudio.js plays that file on plain waveforms ------
let sakura = null;
async function compileMml(mml) {
  if (!sakura) {
    sakura = await import('/lib/sakuramml/sakuramml.js');
    await sakura.default();
  }
  const c = sakura.SakuraCompiler.new();
  c.set_language('en');
  const midi = c.compile(mml), log = c.get_log();
  c.free();
  return { midi, log };
}
const base64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
window.compileMml = async (mml) => {
  const { midi, log } = await compileMml(mml);
  return { midi: base64(midi), log };
};

// PicoAudio plays in real time, scheduling each note shortly before it sounds; here every note is scheduled at once,
// with the same call its player makes for it (createNote, createPercussionNote), into an OfflineAudioContext
async function renderPicoAudio(midiBytes, seconds) {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * SR), SR);
  const pico = new PicoAudio({ audioContext: ctx });
  pico.init({ audioContext: ctx });
  pico.setData(pico.parseSMF(midiBytes));
  let notes = 0;
  pico.playData.channels.forEach((channel, ch) => {
    for (const note of channel.notes) {
      if (note.startTime >= seconds) continue;
      if (ch === 9) pico.createPercussionNote(note);
      else pico.createNote(note);
      notes++;
    }
  });
  return { buffer: await ctx.startRendering(), notes };
}

// --- alphaTab reads the MusicXML itself and plays it on its own synthesizer and SoundFont (Sonivox), through the
// exporter its API's exportAudio uses, set up as that method sets it up (the transposition applied by the synthesizer)
let alphaTab = null;
async function renderAlphaTab(url, seconds) {
  alphaTab ??= await import('/lib/@coderline/alphatab/dist/alphaTab.mjs');
  const settings = new alphaTab.Settings();
  const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(await fetchBytes(url)), settings);
  const midi = new alphaTab.midi.MidiFile();
  const generator = new alphaTab.midi.MidiFileGenerator(score, settings, new alphaTab.midi.AlphaSynthMidiFileHandler(midi));
  generator.applyTranspositionPitches = false;
  generator.generate();
  // the exporter renders into memory; the synthesizer's own output (the speakers) is never opened
  const none = { on() {}, off() {} };
  const output = {
    sampleRate: SR, ready: none, samplesPlayed: none, sampleRequest: none, open() {}, play() {}, pause() {}, destroy() {},
    addSamples() {}, resetSamples() {}, activate() {}, enumerateOutputDevices: async () => [], setOutputDevice: async () => {},
    getOutputDevice: async () => null,
  };
  const synth = new alphaTab.synth.AlphaSynth(output, 500);
  synth.loadSoundFont(new Uint8Array(await fetchBytes('/lib/@coderline/alphatab/dist/soundfont/sonivox.sf2')), false);
  const options = new alphaTab.synth.AudioExportOptions();
  options.sampleRate = SR;
  options.useSyncPoints = false;
  const exporter = synth.exportAudio(options, midi, generator.syncPoints, generator.transpositionPitches);
  const frames = Math.round(seconds * SR), buffer = new AudioBuffer({ length: frames, numberOfChannels: 2, sampleRate: SR });
  const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
  for (let at = 0; at < frames;) {
    const chunk = exporter.render(1000);
    if (!chunk) break;
    const x = chunk.samples; // left and right interleaved
    for (let i = 0; i + 1 < x.length && at < frames; i += 2, at++) {
      L[at] = x[i];
      R[at] = x[i + 1];
    }
  }
  return buffer;
}

// --- out: a 16-bit WAV, peak at -1 dBFS (loudness is matched afterwards, the same for every renderer) -------------
function wavBase64(buffer) {
  const L = buffer.getChannelData(0), R = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : L;
  let peak = 1e-9;
  for (let i = 0; i < L.length; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = 0.89 / peak, n = L.length, bytes = new Uint8Array(44 + n * 4), v = new DataView(bytes.buffer);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n * 4, true);
  str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 2, true);
  v.setUint32(24, buffer.sampleRate, true);
  v.setUint32(28, buffer.sampleRate * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) {
    v.setInt16(44 + i * 4, Math.max(-32768, Math.min(32767, Math.round(L[i] * g * 32767))), true);
    v.setInt16(46 + i * 4, Math.max(-32768, Math.min(32767, Math.round(R[i] * g * 32767))), true);
  }
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { wav: btoa(s), peak, sampleRate: buffer.sampleRate };
}

window.renderPiece = async (renderer, job) => {
  const t0 = performance.now();
  let buffer;
  if (renderer === 'abcjs') buffer = await renderAbcjs(await (await fetch(job.abc)).text());
  else if (renderer === 'alphatab') buffer = await renderAlphaTab(job.score, job.seconds);
  else if (renderer === 'picoaudio') {
    const { midi } = await compileMml(await (await fetch(job.mml)).text());
    const res = await renderPicoAudio(midi, job.seconds);
    return { ...wavBase64(res.buffer), midi: base64(midi), notes: res.notes, ms: Math.round(performance.now() - t0) };
  } else {
    const midi = new Midi(await fetchBytes(job.midi));
    const seconds = Math.min(job.seconds, midi.duration + 6);
    if (renderer === 'webaudio') buffer = await renderByHand(midi, seconds);
    else if (renderer === 'tone-synth') buffer = await renderToneSynth(midi, seconds);
    else if (renderer === 'tone-sampler') buffer = await renderToneSampler(midi, seconds, job);
    else throw new Error(`no renderer ${renderer}`);
  }
  return { ...wavBase64(buffer), ms: Math.round(performance.now() - t0) };
};
window.compareReady = true;
