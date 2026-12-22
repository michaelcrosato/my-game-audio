// A concert grand worked out from its physics. Nothing here is recorded, and nothing comes from the engine.
//
//   hammer      a felt hammer is thrown at the string and the collision is solved step by step, so a soft blow
//               stays on the string longer and comes out rounder, as felt does
//   strings     two or three a key, a hair out of tune, all pulling on one bridge: together they die fast, against
//               each other they ring on. That is the piano's double decay, and its slow beating
//   soundboard  one spruce plate. Its modes decide how fast each partial drains, how loud it is and what each
//               microphone hears of it, so every partial has a place of its own between the speakers
//   dampers     felt that takes the high partials first; with the pedal down the other strings answer (room.mjs)
//
// String and hammer data: a Steinway D as published by Chabassier, Chaigne and Joly (J. Acoust. Soc. Am. 134, 2013).
// Coupled strings: G. Weinreich (J. Acoust. Soc. Am. 62, 1977). Fitted by measurement: the losses, the board's
// overall slope and the size of the irregularities.
export const RATE = 44100;
const TAU = 2 * Math.PI;

export function random(seed) { // a small seeded generator (mulberry32): the same take every time
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const gaussian = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(TAU * r());

// ---- strings and hammers ------------------------------------------------------------------------------------------
//              key  length  core    tension  hammer   stiffness  felt      strike
//                   m       mm      N        g                   exponent  share of the length
const STEINWAY = [
  [27, 1.945, 1.48, 1781, 12.0, 4.0e8, 2.27, 0.1285],
  [36, 1.600, 0.95, 865, 10.2, 2.0e9, 2.40, 0.1250],
  [53, 0.961, 1.05, 774, 9.0, 1.0e9, 2.40, 0.1200],
  [73, 0.326, 0.92, 684, 7.9, 2.8e10, 2.60, 0.1200],
  [91, 0.124, 0.794, 587, 6.77, 1.8e11, 3.00, 0.1210],
];
function between(key, column) {
  let i = 0;
  while (i < STEINWAY.length - 2 && key > STEINWAY[i + 1][0]) i++;
  const [a, b] = [STEINWAY[i], STEINWAY[i + 1]], x = (key - a[0]) / (b[0] - a[0]);
  return a[column] * (b[column] / a[column]) ** x;
}
// ---- the soundboard -----------------------------------------------------------------------------------------------
export const BOARD = { long: 2.0, wide: 0.85, mass: 9.5, loss: 0.026, bridge: 0.006, first: 14.7, pull: 0.3, ribs: 2200, lowest: 60, even: 0.45 };
export const MICS = { x: 0.68, apart: 0.8, y: 0.93, up: 1.05 }; // metres from the board's treble corner, above it: a pair 80 cm apart
let plate = null;
function board() {
  if (plate) return plate;
  const r = random(1802), modes = [];
  for (let i = 1; i <= 60; i++) {
    for (let j = 1; j <= 40; j++) {
      const f = BOARD.first * (((i + 0.5) / BOARD.long) ** 2 + ((j + 0.5) / BOARD.wide) ** 2) * (1 + 0.05 * (r() - 0.5));
      if (f < 9000) modes.push({ i, j, w: TAU * f, loss: BOARD.loss * (0.7 + 0.6 * r()) });
    }
  }
  modes.sort((a, b) => a.w - b.w);
  // what each microphone hears of a mode: the sum over the plate, each patch at its own distance
  const nx = 84, ny = 36;
  for (const m of modes) {
    m.ear = [-0.5, 0.5].map((side) => {
      const mx = MICS.x + side * MICS.apart, my = MICS.y - 0.1 * side, mz = MICS.up;
      let re = 0, im = 0;
      const k = m.w / 343;
      for (let a = 0; a < nx; a++) {
        const x = ((a + 0.5) / nx) * BOARD.long, sx = Math.sin((m.i * Math.PI * x) / BOARD.long);
        for (let b = 0; b < ny; b++) {
          const y = ((b + 0.5) / ny) * BOARD.wide;
          const d = Math.hypot(x - mx, y - my, mz), s = (sx * Math.sin((m.j * Math.PI * y) / BOARD.wide)) / d;
          re += s * Math.cos(k * d);
          im -= s * Math.sin(k * d);
        }
      }
      const area = (BOARD.long * BOARD.wide) / (nx * ny);
      return [re * area, im * area];
    });
  }
  // the two channels set to equal strength, as anyone would at the desk
  const power = [0, 1].map((c) => Math.sqrt(modes.reduce((a, m) => a + (m.w < TAU * 1500 ? m.ear[c][0] ** 2 + m.ear[c][1] ** 2 : 0), 0)));
  for (const m of modes) m.ear = m.ear.map((e, c) => e.map((x) => x / power[c]));
  return (plate = modes);
}
// where a key's strings cross the bridge: the long bridge runs from the treble corner back, the bass bridge behind it
function bridgeAt(key) {
  const t = (key - 41) / 67;
  return key >= 41 ? [0.13 + 1.42 * (1 - t) ** 1.2, 0.13 + 0.47 * (1 - t) ** 0.8] : [1.56 + 0.26 * ((41 - key) / 20), 0.38 + 0.3 * ((41 - key) / 20)];
}
const shape = (m, [x, y]) => Math.sin((m.i * Math.PI * x) / BOARD.long) * Math.sin((m.j * Math.PI * y) / BOARD.wide);

/** At one frequency, for a string at `at`: the bridge's give (admittance) and what the two microphones hear per newton. */
function soundboard(at, f) {
  const w = TAU * f, M = BOARD.mass / 4;
  let yr = 0, yi = 0;
  const ear = [0, 0, 0, 0];
  for (const m of board()) {
    const s = shape(m, at), a = m.w * m.w - w * w, b = m.loss * m.w * w, d = 1 / (M * (a * a + b * b));
    const re = a * d, im = -b * d; // displacement of this mode per newton
    yr -= w * im * s * s;
    yi += w * re * s * s;
    const ar = -w * w * re * s, ai = -w * w * im * s; // acceleration
    for (let c = 0; c < 2; c++) {
      const [er, ei] = m.ear[c];
      ear[2 * c] += ar * er - ai * ei;
      ear[2 * c + 1] += ar * ei + ai * er;
    }
  }
  // the bridge's own mass stands between the string and the board
  const zr = 1 - w * BOARD.bridge * yi, zi = w * BOARD.bridge * yr, z = zr * zr + zi * zi;
  const give = [(yr * zr + yi * zi) / z, (yi * zr - yr * zi) / z];
  for (let c = 0; c < 2; c++) {
    const a = ear[2 * c], b = ear[2 * c + 1];
    ear[2 * c] = (a * zr + b * zi) / z;
    ear[2 * c + 1] = (b * zr - a * zi) / z;
  }
  return { give, ear };
}
// A plain plate has deeper holes and higher peaks than a real board with its ribs, curved bridge and lid: from key to
// key its partials vary by twice what recorded pianos show. So each is drawn half way to the board's average.
let usual = null;
function evened(f, ear) {
  if (!usual) {
    const places = [32, 38, 44, 50, 56, 62, 68, 74, 80, 86].map(bridgeAt);
    usual = Array.from({ length: 50 }, (_, i) => {
      const tone = 40 * 2 ** (i / 6);
      return places.reduce((sum, at) => sum + Math.log(soundboard(at, tone).ear.reduce((a, x) => a + x * x, 0)), 0) / places.length;
    });
    usual = usual.map((x, i) => (x * 2 + (usual[i - 1] ?? x) + (usual[i + 1] ?? x)) / 4);
  }
  const i = Math.min(48, Math.max(0, 6 * Math.log2(f / 40))), a = Math.min(48, Math.floor(i));
  const level = usual[a] + (usual[a + 1] - usual[a]) * (i - a), own = Math.log(ear.reduce((sum, x) => sum + x * x, 0));
  const g = Math.exp((BOARD.even * (level - own)) / 2);
  return ear.map((x) => x * g);
}

// ---- one key ------------------------------------------------------------------------------------------------------
const keys = new Map();
/** Everything about a key that no blow changes: its partials, how each drains into the board and what is heard of it. */
export function keyOf(key) {
  if (keys.has(key)) return keys.get(key);
  const r = random(7000 + key);
  const length = between(key, 1), core = between(key, 2) / 1000, tension = between(key, 3);
  const away = key - 69, cents = away > 0 ? 0.007 * away * away : -0.002 * away * away; // stretched octaves
  const f0 = 440 * 2 ** (away / 12 + cents / 1200);
  const stiff = (Math.PI ** 3 * 2.02e11 * core ** 4) / (64 * tension * length * length);
  const impedance = tension / (2 * length * f0);
  const strings = key < 29 ? 1 : key < 34 ? 2 : 3;
  const at = bridgeAt(key);
  // unisons: a tuner leaves them a few tenths of a cent apart, and no hammer meets all three alike
  const detune = [...Array(strings)].map((_, i) => (strings === 1 ? 0 : ((i - (strings - 1) / 2) * TUNING.spread + 0.35 * TUNING.spread * gaussian(r)) / 1731));
  const touch = [...Array(strings)].map(() => 1 + TUNING.uneven * gaussian(r));
  const partials = [];
  for (let n = 1; n <= 90; n++) {
    const f = n * f0 * Math.sqrt((1 + stiff * n * n) / (1 + stiff));
    if (f > 11000) break;
    const { give, ear } = soundboard(at, f);
    const own = LOSS.floor + LOSS.per * (f / 1000) ** LOSS.power; // the string's own friction, 1/s
    const drain = 2 * f0 * impedance * BOARD.pull * (1 + f / 2500);
    const pull = [drain * give[0], drain * give[1]];
    const low = (f / BOARD.lowest) ** 3, body = low / (1 + low) / Math.sqrt(1 + (f / BOARD.ribs) ** 3) / (1 + (f / 4800) ** 4); // an open-backed plate short-circuits its lowest notes; past the ribs' spacing it radiates less and less
    partials.push({ n, f, w: TAU * f, ear: evened(f, ear).map((x) => x * body), modes: coupled(detune.map((d) => TAU * f * d), pull, own, touch) });
  }
  const info = { key, f0, length, tension, impedance, strings, stiff, partials, at, gain: 1 };
  // the technician's last pass: over its first half second, a middling blow on any key is as strong as its neighbours'
  const { amps } = blow(info, VOICE.speed);
  let power = 0;
  partials.forEach((q, i) => {
    const heard = q.ear.reduce((sum, x) => sum + x * x, 0) * (amps[i][0] ** 2 + amps[i][1] ** 2);
    for (let t = 0.04; t < 0.6; t += 0.08) {
      let re = 0, im = 0;
      for (const m of q.modes) {
        const e = Math.exp(-m.decay * t), c = Math.cos(m.bend * t), d = Math.sin(m.bend * t);
        re += e * (m.re * c - m.im * d);
        im += e * (m.re * d + m.im * c);
      }
      power += (heard * (re * re + im * im)) / 8;
    }
  });
  info.gain = 10 ** ((VOICE.bass + VOICE.slope * (key - 36) - VOICE.top * Math.max(0, key - 78)) / 20) / Math.sqrt(power);
  keys.set(key, info);
  return info;
}
export const VOICE = { speed: 1.15, bass: -24, slope: -0.05, top: 1.2 };
export const TUNING = { spread: 0.5, uneven: 0.12 };
export const LOSS = { floor: 0.14, per: 0.24, power: 0.75 };

// Strings on one bridge: each is pulled by the sum of all, so the motion splits into as many modes as strings, each
// with its own decay and a pitch a hair away (Weinreich). Returns [weight, decay, pitch offset] of each at the bridge.
function coupled(offset, pull, own, touch) {
  const N = offset.length, sum = touch.reduce((a, b) => a + b, 0);
  if (N === 1) return [{ re: 1, im: 0, decay: own + pull[0], bend: -pull[1] }];
  // the roots of 1 = -pull * sum 1 / (i offset - x), by Durand and Kerner
  const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const value = (x) => {
    const gaps = offset.map((o) => [x[0], x[1] - o]);
    let all = [1, 0], rest = [0, 0];
    gaps.forEach((g) => (all = mul(all, g)));
    gaps.forEach((_, i) => {
      let p = [1, 0];
      gaps.forEach((g, j) => j !== i && (p = mul(p, g)));
      rest = [rest[0] + p[0], rest[1] + p[1]];
    });
    const q = mul(pull, rest);
    return [all[0] + q[0], all[1] + q[1]];
  };
  const scale = Math.hypot(...pull) * N + Math.max(...offset.map(Math.abs)) + 1e-6;
  let roots = offset.map((_, i) => [scale * 0.7 * Math.cos(2.1 * i + 0.4), scale * 0.7 * Math.sin(2.1 * i + 0.4)]);
  for (let k = 0; k < 80; k++) {
    roots = roots.map((x, i) => {
      let den = [1, 0];
      roots.forEach((y, j) => j !== i && (den = mul(den, [x[0] - y[0], x[1] - y[1]])));
      const s = div(value(x), den);
      return [x[0] - s[0], x[1] - s[1]];
    });
  }
  return roots.map((x) => {
    const v = offset.map((o) => div([1, 0], [x[0], x[1] - o]));
    const total = v.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
    const struck = v.reduce((a, b, i) => [a[0] + b[0] * touch[i], a[1] + b[1] * touch[i]], [0, 0]);
    const norm = v.reduce((a, b) => { const s = mul(b, b); return [a[0] + s[0], a[1] + s[1]]; }, [0, 0]);
    const w = div(mul(total, struck), norm);
    return { re: w[0] / sum, im: w[1] / sum, decay: own - x[0], bend: x[1] };
  });
}

// ---- the blow -----------------------------------------------------------------------------------------------------
/**
 * A hammer meets a string at `speed` (m/s): their collision, step by step. Returns each partial's force on the bridge
 * (newtons, all strings) and how the blow fed it in over the time of contact.
 */
export function blow(k, speed) {
  const h = 1 / (RATE * 8), N = k.partials.length;
  const mass = between(k.key, 4) / 1000 / k.strings, spring = (FELT.hard * 2 ** (-Math.max(0, k.key - 62) / 11) * between(k.key, 5)) / k.strings, p = between(k.key, 6), spot = between(k.key, 7);
  const line = k.tension / (2 * k.length * k.f0) ** 2; // kilograms a metre
  const re = new Float64Array(N), im = new Float64Array(N), cr = new Float64Array(N), ci = new Float64Array(N), sh = new Float64Array(N);
  k.partials.forEach((q, i) => {
    const d = Math.exp(-3 * h);
    cr[i] = d * Math.cos(q.w * h);
    ci[i] = d * Math.sin(q.w * h);
    sh[i] = Math.sin(q.n * Math.PI * spot);
  });
  const gain = (2 / (line * k.length)) * h;
  let y = 0, v = speed, last = 0, free = 0, push = 0, t = 0;
  const feed = [];
  for (; t < 0.014; t += h) {
    let s = 0;
    for (let i = 0; i < N; i++) s += (sh[i] * im[i]) / k.partials[i].w;
    const squeeze = Math.max(0, y - s), f0 = spring * squeeze ** p;
    const force = squeeze > 0 ? Math.max(0, f0 + (FELT.drag * (f0 - last)) / h) : 0; // felt pushes back less as it lets go
    last = f0;
    push += force * h;
    feed.push(push);
    v -= (force / mass) * h;
    y += v * h;
    for (let i = 0; i < N; i++) {
      const a = re[i] + gain * sh[i] * force, b = im[i];
      re[i] = a * cr[i] - b * ci[i];
      im[i] = a * ci[i] + b * cr[i];
    }
    if (force > 0) free = 0;
    else if ((free += h) > 0.0016 && push > 0 && v < 0) break;
  }
  // turn each partial back to the moment of the blow, so the note can be played from there
  const amps = k.partials.map((q, i) => {
    const c = Math.cos(q.w * t), s = -Math.sin(q.w * t), z = k.gain * k.impedance * k.strings * (q.n % 2 ? 1 : -1);
    return [z * (re[i] * c - im[i] * s), z * (re[i] * s + im[i] * c)];
  });
  return { amps, feed: feed.map((x) => x / push), step: h, contact: t, push: push * k.strings };
}
export const FELT = { drag: 1.6e-4, hard: 6 }; // hammers worn in: six times the new felt's stiffness up to middle C, less above

// ---- a sounding note ----------------------------------------------------------------------------------------------
export const SPLIT = 4600, LOW = RATE / 4; // partials below SPLIT are drawn at a quarter of the rate, then upsampled
/** Tracks a pianist's notes are drawn into: low and high for each ear, and what the bridge passes to other strings. */
export const tracks = (seconds) => ({
  low: [new Float32Array(Math.ceil(seconds * LOW)), new Float32Array(Math.ceil(seconds * LOW))],
  bridge: new Float32Array(Math.ceil(seconds * LOW)),
  high: [new Float32Array(Math.ceil(seconds * RATE)), new Float32Array(Math.ceil(seconds * RATE))],
});

/** Draw one note. `at` and `damped` are seconds; `speed` is the hammer's, in metres a second. */
export function strike(out, key, speed, at, damped = Infinity, again = Infinity) {
  const k = keyOf(key), b = blow(k, speed);
  const quiet = 1.5e-5 * Math.max(...b.amps.map(([x, y]) => Math.hypot(x, y)));
  k.partials.forEach((q, i) => {
    const [x, y] = b.amps[i], low = q.f < SPLIT;
    if (Math.hypot(x, y) < quiet) return;
    draw(low ? out.low : out.high, low ? out.bridge : null, low ? LOW : RATE, at, q, y, -x, b, damped, again, quiet, key);
  });
  knock(out, k, b, at);
}

// One partial: a few slowly fading arrows turning at nearly the same speed, summed, then weighed for each ear.
const BLOCK = 128, X = new Float64Array(BLOCK), Y = new Float64Array(BLOCK);
function draw([L, R], bridge, rate, at, q, re, im, b, damped, again, quiet, key) {
  const first = Math.ceil(at * rate), dt = 1 / rate, lag = first * dt - at, total = L.length;
  if (first >= total) return;
  const [lr, li, rr, ri] = q.ear;
  let arrows = q.modes.map((m) => {
    const w = q.w + m.bend, a = Math.exp(-m.decay * lag), c = a * Math.cos(w * lag), s = a * Math.sin(w * lag);
    const x = re * m.re - im * m.im, y = re * m.im + im * m.re, turn = Math.exp(-m.decay * dt);
    return [x * c - y * s, x * s + y * c, turn * Math.cos(w * dt), turn * Math.sin(w * dt)];
  });
  const landing = damped * rate, settled = landing + 0.02 * rate, hit = again * rate;
  // the board cannot answer at once: near a frequency f it fills up in about 1 / (pi f loss) seconds
  const fill = q.f < 400 ? 0 : Math.min(0.007, 0.8 / (Math.PI * q.f * BOARD.loss)), rise = first + Math.ceil(Math.max(b.contact, 6 * fill) * rate);
  // felt on a string: a few hundredths of a second in the treble, much longer for the heavy bass; highs go first
  const felt = Math.exp((-6.9 * dt) / (DAMPER.seconds * 2 ** ((60 - key) / 18) * (1 + 1.2 / (1 + (q.f / 180) ** 2)) / (1 + q.f / 5000)));
  const stopped = Math.exp(-30 * dt); // the same key again: the hammer itself stops most of what still rings
  for (let i = first; i < total && arrows.length; i += BLOCK) {
    const n = Math.min(BLOCK, total - i), slow = (i > settled ? felt : i > landing ? Math.sqrt(felt) : 1) * (i > hit ? stopped : 1);
    X.fill(0);
    Y.fill(0);
    let live = 0;
    for (const a of arrows) {
      let x = a[0], y = a[1];
      const c = a[2] * slow, s = a[3] * slow;
      for (let j = 0; j < n; j++) {
        X[j] += x;
        Y[j] += y;
        const u = x * c - y * s;
        y = x * s + y * c;
        x = u;
      }
      a[0] = x;
      a[1] = y;
      if (x * x + y * y > quiet * quiet) arrows[live++] = a;
    }
    arrows.length = live;
    if (i < rise) { // while the hammer is still on the string, and the board is filling up
      for (let j = 0; j < n && i + j < rise; j++) {
        const t = (i + j) * dt - at, g = b.feed[Math.min(b.feed.length - 1, Math.round(t / b.step))] * (fill ? 1 - Math.exp(-t / fill) : 1);
        X[j] *= g;
        Y[j] *= g;
      }
    }
    for (let j = 0; j < n; j++) {
      L[i + j] += X[j] * lr - Y[j] * li;
      R[i + j] += X[j] * rr - Y[j] * ri;
    }
    if (bridge) for (let j = 0; j < n; j++) bridge[i + j] += X[j];
  }
}
export const DAMPER = { seconds: 0.2 };

// The board itself, set moving by the blow: a string's force arrives all at once, and until the board has caught up
// its own modes ring. That is the knock at the front of every note.
function knock(out, k, b, at) {
  const [L, R] = out.low, dt = 1 / LOW, first = Math.ceil(at * LOW);
  const step = Math.max(1, Math.round(1 / (RATE * b.step)));
  for (const m of board()) {
    if (m.w > TAU * 1800) break;
    const s = shape(m, k.at), alpha = (m.loss * m.w) / 2;
    let x0 = 0, v0 = 0;
    k.partials.forEach((q, i) => {
      const [x, y] = b.amps[i], re = y, im = -x; // force = Re((re + i im) e^(iwt))
      const a = m.w * m.w - q.w * q.w, c = m.loss * m.w * q.w, d = a * a + c * c;
      const dr = (re * a + im * c) / d, di = (im * a - re * c) / d;
      x0 += dr;
      v0 -= q.w * di;
    });
    // how much of the blow is quick enough to reach this mode
    let fr = 0, fi = 0, was = 0;
    for (let j = 0; j < b.feed.length; j += step) {
      const f = b.feed[j] - was;
      was = b.feed[j];
      fr += f * Math.cos(m.w * j * b.step);
      fi -= f * Math.sin(m.w * j * b.step);
    }
    const g = (KNOCK.level * s * m.w * m.w * Math.hypot(fr, fi) * 4) / BOARD.mass;
    // x_free = e^(-alpha t) (-x0 cos wt - (v0 + alpha x0)/w sin wt), heard as acceleration
    let x = g * x0, y = (g * (v0 + alpha * x0)) / m.w; // Re((x - i y) e^(iwt)) = x cos + y sin
    y = -y;
    const c = Math.exp(-alpha * dt) * Math.cos(m.w * dt), sn = Math.exp(-alpha * dt) * Math.sin(m.w * dt);
    const low = (m.w / TAU / 90) ** 3, body = low / (1 + low);
    const [[lr, li], [rr, ri]] = m.ear;
    const n = Math.min(L.length - first, Math.ceil((7 / alpha) * LOW)), up = 0.0015 * LOW;
    for (let j = 0; j < n; j++) {
      const e = j < up ? j / up : 1;
      L[first + j] += e * body * (x * lr - y * li);
      R[first + j] += e * body * (x * rr - y * ri);
      const u = x * c - y * sn;
      y = x * sn + y * c;
      x = u;
    }
  }
}
export const KNOCK = { level: 1 };

/** Four times the rate, by a windowed sinc: the low tracks brought up to 44.1 kHz and added to `into`. */
export function upsample(x, into) {
  const half = 20, taps = [];
  for (let p = 0; p < 4; p++) {
    const row = new Float64Array(2 * half);
    for (let i = 0; i < 2 * half; i++) {
      const d = i - half + 1 - p / 4, w = 0.5 + 0.5 * Math.cos((Math.PI * d) / half);
      row[i] = (d === 0 ? 1 : Math.sin(Math.PI * d * 0.96) / (Math.PI * d * 0.96)) * w * 0.96;
    }
    taps.push(row);
  }
  for (let i = 0; i < into.length; i++) {
    const at = i >> 2, row = taps[i & 3];
    let y = 0;
    for (let j = Math.max(0, half - 1 - at), n = Math.min(2 * half, x.length - at + half - 1); j < n; j++) y += x[at + j - half + 1] * row[j];
    into[i] += y;
  }
  return into;
}
