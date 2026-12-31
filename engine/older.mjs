// older.mjs: songs saved before 0.31.0. Their strings, brass, woodwinds and choirs were saws and pulses through a filter, with
// an EQ on each part for the body. Such a song plays on today's instruments (tone.mjs) at the level it was written for.
import PRESETS from './orchestra-presets.json' with { type: 'json' };

// what each preset's gain was (dB): a part keeps the difference its author gave it
const GAIN = {
  violins: -3.2, violas: -8.3, cellos: -4.1, basses: -3, violin_solo: -8.8, viola_solo: -11.9, cello_solo: -8.4, contrabass_solo: -7.6,
  flute: -12.5, piccolo: -11.8, recorder: -12.8, oboe: -11.3, english_horn: -10.9, clarinet: -14.2, bass_clarinet: -13.3, bassoon: -6.3,
  contrabassoon: -8.8, soprano_sax: -8.5, alto_sax: -7.7, tenor_sax: -7.1, baritone_sax: -6.4, horn: -4.4, trumpet: -5.2, cornet: -5.5,
  trombone: -8.4, bass_trombone: -3.7, tuba: -4.3, euphonium: -4.5, muted_trumpet: -8.2,
  soprano_choir: 1.5, alto_choir: -0.8, tenor_choir: 2.4, bass_choir: 5.2, soprano_voice: 0, alto_voice: -2.2, tenor_voice: 1.3, bass_voice: 3.1,
};
const LIKE = { violin: 'violins', viola: 'violas', cello: 'cellos', bass: 'basses' };
const BY_TYPE = { strings: 'violins', brass: 'horn', wind: 'flute' };
const KEPT = ['players', 'detune', 'vib', 'attack', 'release', 'spread', 'timing', 'gain', 'range'];

/** The preset an instrument of an old type plays on, or null for any other instrument. */
function presetFor(spec) {
  if (spec?.type === 'choir' && spec.tilt != null) return `${spec.voice ?? 'alto'}_${spec.players === 1 ? 'voice' : 'choir'}`; // `tilt`: the filter singers had
  if (!BY_TYPE[spec?.type]) return null;
  if (GAIN[spec.rangeName] != null) return spec.rangeName;
  return LIKE[spec.rangeName] ?? (spec.type === 'wind' ? { saw: 'oboe', square: 'clarinet' }[spec.source] ?? 'flute' : BY_TYPE[spec.type]);
}
/** An instrument of an old type as one of today's. Any other comes back as it is. */
export function renewedSpec(spec) {
  const name = presetFor(spec);
  if (!name) return spec;
  const own = spec.rangeName === name ? ['shortBows', 'vowel'] : spec.type === 'choir' ? ['players', 'vowel', 'range'] : KEPT; // a preset's settings were the preset's own
  return { ...PRESETS.instruments[name].spec, rangeName: spec.rangeName ?? name, ...Object.fromEntries(own.filter((k) => spec[k] != null).map((k) => [k, spec[k]])) };
}
/** Whether any instrument of a song is of an old type. */
export const isOlder = (song) => Object.values(song.instruments ?? {}).some((s) => presetFor(s));
/** A song on today's instruments: its parts lose the EQ that stood in for a body, and keep their balance. */
export function renewed(song) {
  const names = Object.fromEntries(Object.entries(song.instruments).map(([k, s]) => [k, presetFor(s)]).filter(([, n]) => n));
  return {
    ...song,
    instruments: Object.fromEntries(Object.entries(song.instruments).map(([k, s]) => [k, renewedSpec(s)])),
    parts: Object.fromEntries(Object.entries(song.parts ?? {}).map(([k, p]) => {
      const name = names[p.inst];
      if (!name) return [k, p];
      const { fx, ...rest } = p, others = (fx ?? []).filter(([type]) => type !== 'eq' && type !== 'dynlp');
      return [k, { ...rest, gain: Math.round(((p.gain ?? 0) + PRESETS.instruments[name].gain - GAIN[name]) * 10) / 10, ...(others.length ? { fx: others } : {}) }];
    })),
  };
}
