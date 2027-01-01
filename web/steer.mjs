// What a press of a controller or of a TV's remote asks for, and where it lands. Plain functions, so that Node tests them
// (test/steer.test.mjs). web/pad.js works the studio with them, and web/build.mjs puts both in the page.

// The buttons by the numbers of the Gamepad API's standard mapping. On a DualSense 0 is Cross, 1 Circle, 2 Square and
// 3 Triangle; an Xbox pad's A, B, X and Y sit in the same places. Button 16, PS, is the host's: 52in1 opens its bar with it
const BUTTONS = { press: 0, back: 1, pause: 2, tune: 3, before: 4, after: 5, pageUp: 6, pageDown: 7, create: 8, options: 9, up: 12, down: 13, left: 14, right: 15 };
const WAYS = ['up', 'down', 'left', 'right'];
/** What comes again while it is held down. */
export const AGAIN = new Set([...WAYS, 'pageUp', 'pageDown']);

/**
 * Whether the page can read this controller: its buttons and sticks are where the standard mapping has them. A wheel or a
 * flight stick is none, and often rests with an axis at its end, which would hold a direction down. Android's browsers put
 * every controller's buttons in the standard places, and leave out only the word for one they have no table for.
 */
export const readable = (pad, agent = '') => !!pad && pad.connected !== false && (pad.mapping === 'standard'
  || (/\bAndroid\b.*\bChrome\//.test(agent) && pad.buttons.length > 16 && pad.axes.length > 3));

/** Whether its buttons are PlayStation's shapes (Sony's vendor id is 054c) or Xbox's letters. */
export const padFamily = (id) => (/\b054c\b|dualsense|dualshock|playstation/i.test(String(id)) ? 'ps' : 'xbox');

// What is down on one pad. The left stick counts as the D-pad, on its stronger axis, from half way; it lets go a little
// nearer the middle, so that a stick resting near the line does not chatter. WAS is what was down before
function downOn(pad, was) {
  const down = new Set();
  for (const [what, i] of Object.entries(BUTTONS)) {
    const b = pad.buttons[i];
    // (a trigger counts past half way, and not at a touch)
    if (b && (b.value > 0.5 || (b.pressed && i !== 6 && i !== 7))) down.add(what);
  }
  const [x = 0, y = 0] = pad.axes, side = Math.abs(x) > Math.abs(y), lean = side ? x : y;
  const way = WAYS[(side ? 2 : 0) + (lean > 0 ? 1 : 0)];
  if (Math.abs(lean) > (was.has(way) ? 0.35 : 0.5)) down.add(way);
  return down;
}

/**
 * What the PADS ask for at NOW (ms): { asks: [{ what, again }], scroll }, and the state to hand in at the next frame (null at
 * the first). A button asks once, as it goes down; those in REPEATS ask again while they are held. Create asks for the search as
 * it comes up, and for nothing when Options was down with it: the two held together are the host's, as PS is.
 */
export function padStep(state, pads, now, repeats = AGAIN) {
  const was = state?.down ?? new Map(), down = new Map(), asks = [];
  for (const pad of pads) for (const what of downOn(pad, was)) down.set(what, was.get(what));
  const both = (down.has('create') && down.has('options')) || (!!state?.both && (down.has('create') || down.has('options')));
  for (const [what, held] of down) {
    if (!held) {
      down.set(what, { since: now, last: now });
      if (what !== 'create' && what !== 'options') asks.push({ what, again: false });
    } else if (repeats.has(what) && now - held.last >= (held.last === held.since ? 380 : 110)) {
      held.last = now;
      asks.push({ what, again: true });
    }
  }
  if (was.has('create') && !down.has('create') && !both && !state.both) asks.push({ what: 'search', again: false });
  // the right stick scrolls, by how far it leans past a fifth: -1 to 1
  const lean = pads.map((p) => p.axes[3] ?? 0).sort((a, b) => Math.abs(b) - Math.abs(a))[0] ?? 0;
  return { down, both, asks, scroll: Math.abs(lean) < 0.2 ? 0 : (lean - Math.sign(lean) * 0.2) / 0.8 };
}

// A remote's keys come as a keyboard's. TVs agree on the arrows and OK. For the rest each maker has numbers of its own, and
// some browsers give a key no name: Samsung (Back 10009, play/pause 10252, tracks 10232 and 10233, channels 427 and 428), LG (Back
// 461), Fire TV (Back 4, play/pause 179, rewind and fast forward 227 and 228), both of the first two 412 to 417 and 19
const KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'press', PageUp: 'pageUp', PageDown: 'pageDown',
  Escape: 'back', GoBack: 'back', BrowserBack: 'back', ChannelUp: 'pageUp', ChannelDown: 'pageDown',
  MediaPlayPause: 'pause', MediaPlay: 'resume', MediaPause: 'hold', Pause: 'hold', MediaStop: 'stop',
  MediaRewind: 'before', MediaTrackPrevious: 'before', MediaFastForward: 'after', MediaTrackNext: 'after',
};
const CODES = {
  13: 'press', 37: 'left', 38: 'up', 39: 'right', 40: 'down', 33: 'pageUp', 34: 'pageDown', 427: 'pageUp', 428: 'pageDown',
  4: 'back', 27: 'back', 461: 'back', 10009: 'back', 179: 'pause', 10252: 'pause', 415: 'resume', 19: 'hold', 178: 'stop', 413: 'stop',
  177: 'before', 227: 'before', 412: 'before', 10232: 'before', 176: 'after', 228: 'after', 417: 'after', 10233: 'after',
};
/** What a key (a keydown event) asks for, or null for one that no remote has or that has another meaning here. */
export const remoteAsks = ({ key, keyCode }) => (Object.prototype.hasOwnProperty.call(KEYS, key) ? KEYS[key] : CODES[keyCode]) ?? null;

/**
 * Whether the browser is a TV's: it says so (52in1's app there, Samsung, LG, Fire TV, Google's and the rest), or it is an Android's
 * that is BARE, with nothing to point with. A computer without a mouse is no TV: it has a keyboard, whose keys are its own.
 */
export const isTv = (agent, bare = false) => (bare && /\bAndroid\b/.test(agent)) || /\b(52in1TV\/|Smart-?TV\b|Tizen\b.*\bTV\b|Web0S|webOS\.?TV|NetCast|HbbTV|Google ?TV|Android ?TV|CrKey|BRAVIA|VIDAA|Roku)/i.test(agent) || /\bAFT[A-Z]/.test(agent);

/**
 * The one of ITEMS ({ box }) that a press goes to from the box FROM, or null at an edge. Sideways, only what shares the row
 * counts, so the end of a row is an end. Up and down take what lies a row away: how near counts once and how far to the side
 * twice, so a press keeps to its column, and crosses over where the column ends. Of two alike, the one straight ahead.
 */
export function towards(from, items, way) {
  const side = way === 'left' || way === 'right', on = way === 'right' || way === 'down';
  // [a, b] is the axis the press goes along, [c, d] the one across it
  const [a, b, c, d] = side ? ['left', 'right', 'top', 'bottom'] : ['top', 'bottom', 'left', 'right'];
  const mid = (from[c] + from[d]) / 2;
  let best = null, least = Infinity;
  for (const item of items) {
    const to = item.box, gap = on ? to[a] - from[b] : from[a] - to[b];
    // (two in one row may be of unequal height: they overlap by more than half of the smaller one)
    if (gap < -Math.min(from[b] - from[a], to[b] - to[a]) / 2) continue;
    const off = Math.max(to[c] - from[d], from[c] - to[d]);
    if (side && off >= 0) continue;
    const drift = Math.max(0, to[c] - mid, mid - to[d]);
    const cost = Math.max(0, gap) + 2 * Math.max(0, off) + drift / 10;
    if (cost < least) [best, least] = [item, cost];
  }
  return best;
}

/** How far one press moves a slider: a step of its own where it has up to forty, else a twentieth of the way. */
export function slideStep(min, max, step) {
  const own = step > 0 ? step : 1, all = max - min;
  return all / own <= 40 ? own : Math.max(1, Math.round(all / 20 / own)) * own;
}
