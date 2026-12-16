// Performance directions for library scores. The importer owns the notes,
// pedal and repeats. These editions change how the musicians play them.
const line = (cells) => '| ' + cells.join(' | ') + ' |';

export function concertPiano(song) {
  let found = false;
  for (const instrument of Object.values(song.instruments)) {
    if (instrument.type !== 'piano') continue;
    instrument.tone = 'concert';
    found = true;
  }
  if (!found) throw new Error('This score has no acoustic piano part');
  return song;
}

// Moonlight Sonata, I, Op. 27 No. 2. The CC0 MIDI import has a flat 45 BPM.
// This performance lingers at phrase ends. Each row follows a four-bar
// section, then the closing chord. Preserve the quieter written return.
const phrases = [
  [43.6, 44.9, 46, 42.7], [44, 45.2, 45.7, 43.2], [44.7, 44.8, 45.4, 42.7],
  [44, 45.2, 46, 43], [44, 45, 45.5, 44], [44.5, 45, 46, 43.3],
  [45.2, 46, 45.4, 43.6], [44, 45, 46.2, 45], [45.1, 46, 46.8, 45.8],
  [44.5, 45.5, 44.2, 41.8], [43.6, 44, 45.2, 43.2], [44.7, 45.3, 45.6, 43.1],
  [44.5, 45.8, 46.6, 45.4], [44.6, 45.2, 45.7, 43.2], [44.4, 45.3, 44.7, 43],
  [44.4, 45.1, 44.7, 43.7], [43.5, 43, 41.5, 38], [36],
];

export function moonlight(song) {
  concertPiano(song);
  song.title = 'Moonlight Sonata, I · Concert piano';
  // When the melody enters in bar 5 the triplets move to a second
  // lane. Keep them behind the melody without burying the left hand.
  song.parts.pno1b.gain -= 2.7;
  song.parts.pno2.gain -= 1.2;
  for (const [id, part] of Object.entries(song.parts)) {
    part.velVar = 0.075;
    part.sends.hall = id === 'pno2' ? -12 : -8;
  }
  song.buses.hall.lowCut = 170;
  song.master.eq.push(['peak', 366, 0.72, -2.7]);
  for (const [i, name] of song.form.entries()) song.sections[name].tempo = line(phrases[i]);
  return song;
}

// Vivaldi's Summer, III, RV 315. This edition keeps the written tempo
// and separates quick changes of bow without shortening the held notes.
export function summer(song) {
  song.title = 'Summer, III · Short bows';
  for (const spec of Object.values(song.instruments)) {
    if (spec.type === 'strings') Object.assign(spec, { shortBows: true, detune: 4.6, timing: 0.012, drift: 1.4 });
  }
  for (const p of Object.values(song.parts)) {
    p.velVar = 0.084;
    p.humanize = 0.0034;
  }
  return song;
}
