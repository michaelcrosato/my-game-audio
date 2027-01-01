// The studio with a controller in hand (a PS5's DualSense, or another) or a TV's remote, and nothing else. It follows
// web/studio.js and web/compare.js in the same block and works the page through its own controls, so what a mouse can do here
// these can; web/steer.mjs has the plain functions.
//
//   D-pad, left stick    to the nearest control that way                                the arrows
//   Cross                press it; take hold of a slider, open a list, write in a field    OK
//   Circle               let go, close, to where the view begins, to the view before    Back
//   Square               pause, and go on                                               play/pause
//   Triangle             tune the song in focus
//   L1, R1               the view before, the view after                                rewind, fast forward
//   L2, R2               a page up, a page down                                         channel up, channel down
//   right stick          scroll
//   Create               search
//
// 52in1, where the studio is a tool in a frame, moves the same way on its own pages (its README: With a controller, On a TV).
// PS, and Create with Options, open its bar over the page and do nothing here. In page.html, data-pad-start marks where a
// controller begins in a view, data-pad-group a row that it enters as one, data-pad-skip a control that it passes by.
{
  const html = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const CONTROLS = 'a[href]:not([target=_blank]),button,input,select,textarea,summary', TEXT = 'textarea:not([readonly]),input[type=text],input[type=search]';
  html.classList.toggle('is-tv', tv); // no mouse, touch screen or keyboard: the arrows and OK are a remote's there, and the browser's elsewhere
  const layers = []; // what lies over the page: a list, the keyboard
  let using = false, by = tv ? 'remote' : 'pad', family = 'ps';
  let strange = -1e9; // when a button was last down on a controller that the browser has no table for
  let grip = null; // the slider held
  let spot = null; // where the control in focus is, for when it goes: { view, y, box, row }
  let deaf = 0; // until when a press is not taken, as it was meant for a control that has gone
  let tap = 0; // until when nothing may move under a finger
  let aim = null; // where the page is scrolling to: { top, by }
  const trail = []; // the views gone through to this one, each with the control that was left there
  let here = { view: demo.view, el: null };
  let state = null, raf = 0, last = 0, asleep = 0, hop = false;

  // --- what there is to go to ----------------------------------------------------------------------------------------
  const seen = (el) => !el.disabled && !el.closest('[data-pad-skip]')
    && (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true }) : el.getClientRects().length > 0);
  const scope = () => layers.at(-1)?.box ?? document.body;
  const controls = () => $$(CONTROLS, scope()).filter(seen).map((el) => ({ el, box: el.getBoundingClientRect() })).filter(({ box }) => box.width > 0 && box.height > 0);
  const focused = () => {
    const el = document.activeElement;
    return el && el.matches(CONTROLS) && scope().contains(el) && seen(el) ? el : null;
  };
  const high = () => innerHeight - (layers.length ? 0 : $('#foot').offsetHeight); // the screen above the page's foot
  // A press that comes while the page still glides counts from where that ends: how far it has to go, and where a box will be then
  function ahead() {
    if (aim && (Math.abs(aim.top - scrollY) < 2 || performance.now() > aim.by)) aim = null;
    return aim && !layers.length ? aim.top - scrollY : 0;
  }
  const inSight = ({ top, bottom }) => bottom - ahead() > 0 && top - ahead() < high();
  const whole = ({ box: { top, bottom } }) => top - ahead() >= 0 && bottom - ahead() <= high();
  function glide(top, quick) {
    const at = document.scrollingElement;
    aim = { top: Math.max(0, Math.min(at.scrollHeight - innerHeight, top)), by: performance.now() + 1200 };
    at.scrollTo({ top: aim.top, behavior: quick || calm.matches ? 'auto' : 'smooth' });
  }
  const nearest = (box, items) => items.reduce((best, x) => {
    const far = Math.hypot(x.box.left + x.box.right - box.left - box.right, x.box.top + x.box.bottom - box.top - box.bottom);
    return !best || far < best.far ? { ...x, far } : best;
  }, null)?.el;
  // where a view begins: its last mark that shows (in Tune the song's Play, once a song is open)
  const start = () => $$('[data-pad-start]', $(`#view-${demo.view}`)).map((m) => (m.matches(CONTROLS) ? [m] : $$(CONTROLS, m)).find(seen)).filter(Boolean).at(-1)
    ?? controls()[0]?.el;
  // which control of a group was the last in focus
  const left = new WeakMap();
  addEventListener('focusin', ({ target }) => {
    const group = target.closest?.('[data-pad-group]');
    if (group) left.set(group, target);
  });
  const rowOf = (el) => el.closest('.it,.crow'), inLine = (el) => rowOf(el) && !el.closest('.do,.why'); // (a row may have a second line)
  function next(at, from, way, items = controls()) {
    // a group is one stop from outside, and from above or below a row of buttons is too
    const side = way === 'left' || way === 'right', setOf = (el) => el.closest(side ? '[data-pad-group]' : '[data-pad-group],.row');
    const all = items.filter((x) => x.el !== at), own = setOf(at);
    const inside = own && towards(from, all.filter((x) => own.contains(x.el)), way);
    if (inside) return inside.el;
    const stops = new Map();
    for (const x of all) {
      const set = setOf(x.el);
      if (!set) stops.set(x.el, x);
      else if (stops.has(set)) stops.get(set).items.push(x);
      else if (set !== own) stops.set(set, { set, box: set.getBoundingClientRect(), items: [x] });
    }
    const stop = towards(from, [...stops.values()], way);
    if (stop?.set) {
      // a group is entered on the one picked there (the view shown, the scene chosen), or where it was left
      const on = stop.set.matches('[data-pad-group]')
        && (stop.items.find((x) => x.el.matches('[aria-current=page],[aria-pressed=true]')) ?? stop.items.find((x) => x.el === left.get(stop.set)));
      return (on || towards(from, stop.items, way) || stop.items[0]).el;
    }
    const to = stop?.el;
    // into a row of a list from above or below: to its play button, but for a press that comes down a column of buttons in it
    if (side || !to || !inLine(to) || (inLine(at) && rowOf(at).parentElement === rowOf(to).parentElement)) return to ?? null;
    return all.find((x) => rowOf(to).contains(x.el)).el;
  }

  // --- going there -----------------------------------------------------------------------------------------------------
  function use(on = true) {
    if (on === using) return;
    using = on;
    html.classList.toggle('is-pad', on);
    // the system's own keyboard stays down, as the one on the screen does its work
    for (const el of $$(TEXT)) if (on) el.setAttribute('inputmode', 'none'); else el.removeAttribute('inputmode');
    if (!on) letGo();
    hints();
  }
  function reveal(el, quick) {
    if (layers.length) return el.scrollIntoView({ block: 'nearest' });
    // (a row that scrolls sideways: the tabs on a phone, the scenes on a TV)
    const line = el.closest('nav,.filters');
    if (line && line.scrollWidth > line.clientWidth) line.scrollLeft += el.getBoundingClientRect().left - line.getBoundingClientRect().left - (line.clientWidth - el.offsetWidth) / 2;
    const box = (el.closest('.it,.grp,.crow') ?? el).getBoundingClientRect(), H = high(), tall = box.height > 0.7 * H, top = box.top - ahead();
    // up and down keep the focus near the middle of the screen, as a TV's rows do
    if (tall ? top >= 0 && top < 0.3 * H : top >= 0.12 * H && top + box.height <= 0.88 * H) return;
    glide(scrollY + (tall ? box.top - 0.1 * H : (box.top + box.bottom - H) / 2), quick);
  }
  function land(el, quick = false) {
    el.focus({ preventScroll: true });
    reveal(el, quick);
    keep();
    hints();
  }
  const begin = () => {
    const el = start();
    if (el) land(el);
  };
  // the first whole control in sight, from the side that a press comes from
  const first = (way) => controls().filter(whole).reduce((a, b) => (!a || (way === 'up' ? b.box.bottom > a.box.bottom : b.box.top < a.box.top) ? b : a), null)?.el;
  // With no control in focus yet, a press only shows where it begins: at the view's start, or in what is on the screen where the page
  // was scrolled before
  function enter(way, again) {
    if (layers.length) return land(controls()[0].el);
    const el = start();
    if (scrollY + ahead() < 40 || (el && whole({ box: el.getBoundingClientRect() }))) return begin();
    const to = first(way);
    if (to) land(to, again);
    else if (way === 'up' || way === 'down') scrollOn(way, again);
  }
  // half a screen on, where there is more of the page: what lies between two controls is there to be read
  function scrollOn(way, quick) {
    if (layers.length) return false;
    const was = scrollY + ahead();
    glide(was + (way === 'down' ? 0.5 : -0.5) * high(), quick);
    return Math.abs(aim.top - was) >= 2;
  }
  // the end of a row: the press was felt, and there is nothing that way
  function nudge(el, way) {
    if (calm.matches) return;
    const by = { left: '-6px, 0', right: '6px, 0', up: '0, -4px', down: '0, 4px' }[way];
    el.animate?.([{ transform: 'none' }, { transform: `translate(${by})` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
  }
  function move(way, again = false) {
    const side = way === 'left' || way === 'right';
    deaf = 0;
    if (grip && side) return slide(way);
    letGo();
    const at = focused(), from = at?.getBoundingClientRect();
    if (!at) return enter(way, again);
    if (!inSight(from)) {
      // the page was scrolled away from it: on from what is in sight
      const to = first(way);
      return to ? land(to, again) : void (side || scrollOn(way, again));
    }
    const to = next(at, from, way);
    if (!to) {
      if (side && at.type === 'range') return hold(at), slide(way); // nothing beside it: the slider moves
      if (layers.at(-1)?.wrap) return wrap(at, from, way);
      return side || !scrollOn(way, again) ? nudge(at, way) : undefined;
    }
    const box = to.getBoundingClientRect(), between = way === 'down' ? box.top - from.bottom : way === 'up' ? from.top - box.bottom : 0;
    if (between > 0.9 * high() && scrollOn(way, again)) return;
    land(to, again);
  }
  // round to the other end of the keyboard's row or column
  function wrap(at, from, way) {
    const side = way === 'left' || way === 'right', back = { left: 'right', right: 'left', up: 'down', down: 'up' }[way];
    const all = controls(), edge = { ...from.toJSON(), ...(side ? { left: way === 'left' ? 1e5 : -1e5, right: way === 'left' ? 1e5 : -1e5 } : { top: way === 'up' ? 1e5 : -1e5, bottom: way === 'up' ? 1e5 : -1e5 }) };
    const to = towards(edge, all.filter((x) => x.el !== at), way) ?? towards(edge, all, back);
    if (to) land(to.el, true);
  }
  function page(sign) {
    letGo();
    const at = layers.length ? scope() : document.scrollingElement, from = focused()?.getBoundingClientRect();
    if (layers.length) at.scrollBy({ top: sign * 0.85 * at.clientHeight });
    else glide(scrollY + ahead() + sign * 0.85 * high(), true);
    // the focus stays where it was on the screen
    const el = from && nearest(from, controls().filter(whole));
    if (el) el.focus({ preventScroll: true });
    keep();
    hints();
  }

  // --- pressing ----------------------------------------------------------------------------------------------------------
  const changed = (el) => ['input', 'change'].forEach((type) => el.dispatchEvent(new Event(type, { bubbles: true })));
  function hold(el) {
    grip = el;
    el.classList.add('held');
    hints();
  }
  function letGo() {
    if (!grip) return false;
    grip.classList.remove('held');
    grip = null;
    hints();
    return true;
  }
  function slide(way) {
    const el = grip, was = el.value, by = slideStep(+el.min, +el.max, +el.step);
    el.value = +was + (way === 'right' ? by : -by);
    if (el.value === was) nudge(el, way);
    else changed(el);
  }
  function press(again = false) {
    const at = focused();
    if ((again && !at?.dataset.again) || performance.now() < deaf) return;
    if (!at || !inSight(at.getBoundingClientRect())) return move('down');
    if (grip) return letGo();
    if (at.matches('select')) choose(at);
    else if (at.type === 'range') hold(at);
    else if (at.matches(TEXT)) write(at);
    else if (at.dataset.view) turnTo(at.dataset.view);
    else at.click();
    settle();
  }
  function back() {
    if (layers.length) return layers.at(-1).close(), true;
    if (letGo()) return true;
    if (!using) return false;
    if (focused() !== start()) return begin(), true;
    if (!trail.length) return false;
    hop = true;
    turnTo(trail.at(-1).view);
    return true;
  }
  const nameOf = (el) => el.getAttribute('aria-label') ?? [...(el.closest('label')?.childNodes ?? [])].find((n) => n.nodeType === 3 && n.data.trim())?.data.trim() ?? '';
  // over the page until it is closed: the focus stays within it, and goes back to where it was
  function open(kind, name, kids, more = {}) {
    letGo();
    const from = document.activeElement, box = h('div', { class: `over ${kind}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': name }, kids);
    from?.classList.add('under');
    const outside = (e) => box.contains(e.target) || layer.close(null);
    const layer = { ...more, box, close(to = from) {
      layers.splice(layers.indexOf(layer), 1);
      removeEventListener('pointerdown', outside, true);
      from?.classList.remove('under');
      html.classList.remove('is-writing');
      box.remove();
      spend();
      if (to?.isConnected) land(to);
      else hints();
    } };
    addEventListener('pointerdown', outside, true);
    document.body.append(box);
    layers.push(layer);
    spend();
    return layer;
  }
  // what is down as a layer opens or closes has done its work, and has to come up before it counts again
  const spend = () => state?.down.forEach((x) => { x.last = Infinity; });
  // a select's own list takes no controller: this one does
  function choose(select) {
    const item = (o) => h('button', { type: 'button', 'aria-current': o.selected ? 'true' : undefined, onclick: () => {
      layer.close();
      if (o.selected) return;
      select.selectedIndex = o.index;
      changed(select);
      settle();
    } }, o.label);
    const kids = [...select.children].flatMap((x) => (x.matches('optgroup') ? [h('h4', { text: x.label }), ...[...x.children].map(item)] : [item(x)]));
    const layer = open('pick', nameOf(select), [h('h4', { text: nameOf(select) }), ...kids]);
    const on = $('[aria-current]', layer.box) ?? $('button', layer.box);
    land(on);
    on.scrollIntoView({ block: 'center' });
  }

  // --- a keyboard on the screen: for a search, a line to speak, a tune --------------------------------------------------
  const LETTERS = ['1234567890', 'qwertyuiop', "asdfghjkl'", 'zxcvbnm,./'];
  const SIGNS = ['1234567890', '|:[](){}<>', '^_=~"!?;@&', '+-*#%$\\`,.']; // (the marks that ABC is written with come first)
  // what each search looks through: how many it found, and the first of them
  const FOUND = {
    'loop-q': { first: '#loops .play', count: () => plural($$('#loops .it').length, 'loop') },
    'lib-q': { first: '#library .play', count: () => plural(libRows.filter((r) => !r.row.hidden).length, 'piece') },
    'sfx-q': { first: '#board button', count: () => plural(sfxButtons.filter((x) => !x.b.hidden).length, 'sound') },
  };
  function write(field) {
    const many = field.matches('textarea'), found = FOUND[field.id], count = h('span'), line = h('div', { class: 'line', 'aria-hidden': 'true' });
    // (a field that nobody has been in has its caret before the first letter: this goes on behind the last)
    let at = field.selectionStart || field.value.length, big = 0, signs = false; // (big: 1 for the next letter, 2 until it is turned off)
    // a real keyboard at work, whose Enter is its own; a TV has a remote, with digits at most
    let typing = !tv;
    // one step of the caret: two for a sign that is written with two
    const step = (by) => (by < 0 ? (/[\uDC00-\uDFFF]/.test(field.value[at - 1]) ? -2 : -1) : /[\uD800-\uDBFF]/.test(field.value[at]) ? 2 : 1);
    const edit = (text, gone = 0) => {
      const was = field.value, from = Math.max(0, at + (gone ? step(-1) : 0));
      if (field.maxLength > 0 && text && was.length + text.length > field.maxLength) return;
      field.value = was.slice(0, from) + text + was.slice(at);
      at = from + text.length;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      paint();
    };
    const turn = (by) => {
      at = Math.max(0, Math.min(field.value.length, at + by));
      paint();
    };
    // a line up or down, in the same column
    const rise = (by) => {
      const lines = field.value.split('\n'), before = field.value.slice(0, at).split('\n'), k = before.length - 1, to = k + by;
      if (to < 0 || to >= lines.length) return turn(by < 0 ? -1e9 : 1e9);
      at = lines.slice(0, to).join('\n').length + (to ? 1 : 0) + Math.min(before[k].length, lines[to].length);
      paint();
    };
    const enter = () => (many ? edit('\n') : done());
    // on to the first that a search found
    const done = () => layer.close((found && $$(found.first).find(seen)) || field);
    const keys = LETTERS.map((row) => [...row].map(() => h('button', { type: 'button', onclick: (e) => {
      edit(e.currentTarget.textContent);
      if (big === 1) shift(0);
    } })));
    const fill = () => {
      (signs ? SIGNS : LETTERS).forEach((row, r) => [...row].forEach((c, k) => { keys[r][k].textContent = big && !signs ? c.toUpperCase() : c; }));
      shiftKey.textContent = big === 2 ? 'Caps' : 'Shift';
      shiftKey.setAttribute('aria-pressed', String(big > 0));
      signKey.textContent = signs ? 'abc' : '#+=';
    };
    const shift = (to) => {
      big = to;
      fill();
    };
    const swap = () => {
      signs = !signs;
      fill();
    };
    const key = (label, span, onclick, more) => h('button', { type: 'button', class: 'wide', style: `grid-column:span ${span}`, onclick, ...more }, label);
    const shiftKey = key('Shift', 1, () => shift((big + 1) % 3)), signKey = key('#+=', 1, swap, { 'aria-label': 'Letters or symbols' });
    const again = { 'data-again': 'true' };
    const rows = [...keys, [shiftKey, signKey, key('◀', 1, () => turn(step(-1)), { 'aria-label': 'Back a letter', ...again }), key('▶', 1, () => turn(step(1)), { 'aria-label': 'On a letter', ...again }),
      key('Space', 3, () => edit(' ')), key('Delete', 1, () => edit('', 1), again), key('Done', 2, done)]];
    if (many) rows.push([key('▲', 1, () => rise(-1), { 'aria-label': 'A line up', ...again }), key('▼', 1, () => rise(1), { 'aria-label': 'A line down', ...again }), key('New line', 2, () => edit('\n'))]);
    const layer = open('keys', nameOf(field), [h('h4', {}, nameOf(field), count), line, ...rows.map((row) => h('div', { class: 'row' }, row))], {
      wrap: true, repeats: new Set(['up', 'down', 'left', 'right', 'pause', 'before', 'after']),
      asks: { pause: () => edit('', 1), tune: () => edit(' '), before: () => turn(step(-1)), after: () => turn(step(1)), pageUp: swap, pageDown: done },
      // a real keyboard, or the digits of a remote, write too
      key: (e) => {
        if (e.key === 'Backspace') edit('', 1);
        else if (e.key.length === 1) edit(e.key);
        else if (e.key === 'Enter' && typing) enter();
        else if (e.key.startsWith('Arrow')) return (typing = false);
        else return false;
        typing ||= /^\D$/.test(e.key);
        return true;
      },
    });
    // the line that is being written, and for a longer text its neighbours, as far along as the caret is
    function paint() {
      const lines = field.value.split('\n'), k = field.value.slice(0, at).split('\n').length - 1, x = at - (k ? lines.slice(0, k).join('\n').length + 1 : 0), from = Math.max(0, x - 200);
      const show = (t) => h('div', {}, t.slice(from, from + 400)), caret = h('i');
      line.replaceChildren(...(many ? [show(lines[k - 1] ?? '')] : []), h('div', {}, lines[k].slice(from, x), caret, lines[k].slice(x, from + 400)), ...(many ? [show(lines[k + 1] ?? '')] : []));
      line.scrollLeft = 0;
      line.scrollLeft = caret.getBoundingClientRect().left - line.getBoundingClientRect().left - 0.8 * line.clientWidth;
      count.textContent = found?.count() ?? '';
      field.setSelectionRange(at, at);
      if (many) field.scrollTop = (field.scrollHeight * (k + 0.5)) / lines.length - field.clientHeight / 2; // (near enough: long lines wrap)
    }
    html.classList.add('is-writing');
    fill();
    paint();
    // the field goes to the top, so that what it finds shows above the keys
    glide(scrollY + field.getBoundingClientRect().top - 12, true);
    keys[1][0].focus({ preventScroll: true });
    hints();
  }

  // --- the other buttons --------------------------------------------------------------------------------------------------
  // (these have a way back of their own, so the browser's history stays as it is)
  function turnTo(view) {
    const was = steps.add;
    steps.add = false;
    go(view);
    steps.add = was;
  }
  function view(by) {
    hop = true;
    turnTo(VIEWS[(VIEWS.indexOf(demo.view) + by + VIEWS.length) % VIEWS.length]);
  }
  // A view came up. A press on its tab stays there; any other way in goes on to where it begins, or to what was left in it
  demo.shown = () => {
    while (layers.length) layers.at(-1).close(null);
    letGo();
    const k = trail.findIndex((x) => x.view === demo.view), { el } = trail[k] ?? {};
    if (demo.view !== here.view) {
      if (k < 0) trail.push(here);
      else trail.length = k;
      here = { view: demo.view, el: null };
    }
    if (using && (hop || !document.activeElement?.closest('nav.tabs'))) el?.isConnected && seen(el) ? land(el) : begin();
    hop = false;
  };
  const acts = {
    up: (again) => move('up', again), down: (again) => move('down', again), left: (again) => move('left', again), right: (again) => move('right', again),
    press, back, pageUp: () => page(-1), pageDown: () => page(1), before: () => view(-1), after: () => view(1),
    pause: () => pause(), hold: () => pause(true), resume: () => pause(false), stop: stopAll,
    tune: () => {
      const button = demo.view === 'write' ? $('#w-tune') : focused()?.closest('.it,.card')?.querySelector('.tune-it');
      if (button && !button.disabled) button.click();
    },
    search: () => {
      const id = demo.view === 'sounds' ? 'sfx-q' : demo.view === 'listen' && (focused()?.closest('#library,#lib-filters') ? 'lib-q' : 'loop-q');
      if (!id) return;
      land($(`#${id}`), true);
      write($(`#${id}`));
    },
  };
  // A TV may hand a controller's press to the page twice, as the controller's and as a key of the remote's: it counts once
  const heard = { pad: {}, remote: {} };
  function twice(what, from) {
    const other = heard[from === 'pad' ? 'remote' : 'pad'], now = performance.now();
    if (other.what === what && now - other.at < 150) return true;
    heard[from] = { what, at: now };
    return false;
  }
  // what a slider in hand stays in hand for
  const HELD = new Set(['left', 'right', 'press', 'back', 'pause', 'hold', 'resume', 'stop']);
  function ask(what, again = false) {
    const layer = layers.at(-1);
    settle();
    if (!HELD.has(what)) letGo();
    if (layer?.asks?.[what] && by === 'pad') layer.asks[what](again);
    else if (!layer || !['before', 'after', 'tune', 'search'].includes(what)) acts[what](again);
  }

  // --- what the buttons do, along the page's foot -----------------------------------------------------------------------
  const SIGN = { ps: { press: '✕', back: '○', pause: '□', tune: '△', views: 'L1', views2: 'R1', l2: 'L2', r2: 'R2' }, xbox: { press: 'A', back: 'B', pause: 'X', tune: 'Y', views: 'LB', views2: 'RB', l2: 'LT', r2: 'RT' }, remote: { press: 'OK', back: 'Back' } };
  let said = '';
  function hints() {
    if (!using && performance.now() < tap) return;
    const box = $('#hints'), at = using && focused(), pad = by === 'pad', layer = layers.at(-1), list = [];
    if (using && layer?.wrap) list.push([['press'], 'Type'], ...(pad ? [[['pause'], 'Delete'], [['tune'], 'Space'], [['views', 'views2'], 'Move'], [['l2'], 'Symbols'], [['r2'], 'Done']] : [[['back'], 'Close']]));
    else if (using && layer) list.push([['press'], 'Choose'], [['back'], 'Close']);
    else if (using && grip) list.push([['◀', '▶'], 'Change'], [['press'], 'Done']);
    else if (using) {
      const range = at?.type === 'range', text = at?.matches?.(TEXT);
      if (pad || range || text) list.push([['press'], range ? 'Adjust' : text ? 'Write' : 'Select']);
      if (pad) {
        list.push([['back'], 'Back']);
        if (!$('#pause-all').disabled) list.push([['pause'], paused ? 'Resume' : 'Pause']);
        if (at && at.closest('.it,.card')?.querySelector('.tune-it')) list.push([['tune'], 'Tune']);
        list.push([['views', 'views2'], 'Views']);
      }
    }
    // Safari starts no sound for a controller's button, nor did Firefox before 155: it takes a key or a tap once
    const locked = player.ctx?.state === 'suspended' && !paused;
    if (!locked) asleep = 0;
    else asleep ||= performance.now();
    const note = performance.now() - strange < 6000 && !using ? 'This browser can\'t tell this controller\'s buttons apart. A newer one can.'
      : using && locked && performance.now() - asleep > 800 ? 'This browser keeps the sound off until a key, a click or a tap. Press one, once.' : '';
    const key = JSON.stringify([list, note, by, family]);
    if (key === said) return;
    said = key;
    const signs = SIGN[pad ? family : 'remote'];
    box.replaceChildren(...(note ? [h('span', {}, note)] : []), ...list.map(([buttons, what]) => h('span', {}, buttons.map((b) => h('b', { 'data-b': b, class: pad ? family : undefined }, signs[b] ?? b)), what)));
    box.hidden = !list.length && !note;
  }

  // where the focus is, for when its control goes
  function keep() {
    const at = focused();
    if (!at) return false;
    if ($('main').contains(at)) here.el = at;
    spot = { view: demo.view, y: scrollY, box: at.getBoundingClientRect(), row: rowOf(at) };
    return true;
  }
  // A press can take its own control away: Stop has nothing more to stop, an ending hides its button. The focus goes to the play button
  // of the same row, else to the nearest, where a press already on its way does nothing
  function settle() {
    if (!using) return;
    if (grip && !seen(grip)) letGo();
    if (keep() || !spot || spot.view !== demo.view || layers.length) return;
    const by = spot.y - scrollY, { left: l, right: r, top, bottom } = spot.box, all = controls();
    const el = all.find((x) => spot.row?.contains(x.el))?.el ?? nearest({ left: l, right: r, top: top + by, bottom: bottom + by }, all);
    spot = null;
    deaf = performance.now() + 600;
    if (el) land(el);
  }
  setInterval(() => {
    settle();
    hints();
  }, 150);

  // --- the controller: no events come from its buttons, so it is read at every frame while there is one ------------------
  const pads = () => {
    try {
      return [...(navigator.getGamepads?.() ?? [])].filter(Boolean);
    } catch {
      return []; // the page around this one does not allow it
    }
  };
  function poll(now) {
    const list = pads().filter((p) => readable(p, navigator.userAgent));
    raf = list.length ? requestAnimationFrame(poll) : 0;
    state = padStep(list.length ? state : null, list, now, layers.at(-1)?.repeats);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // a page of its own that is in sight but not in use leaves the controller to whatever is; a frame's host says whose it is
    if (!list.length || (window.top === window.self && !document.hasFocus())) return;
    if (state.asks.length || state.scroll) {
      [by, family] = ['pad', padFamily((list.find((p) => p.buttons.some((b) => b.pressed)) ?? list[0]).id)];
      use();
    }
    if (state.scroll) {
      letGo();
      aim = null;
      (layers.length ? scope() : document.scrollingElement).scrollBy({ top: state.scroll * 1600 * dt });
    }
    for (const { what, again } of state.asks) if (!twice(what, 'pad')) ask(what, again);
  }
  const look = () => {
    const list = pads();
    if (list.some((p) => readable(p, navigator.userAgent))) return void (raf || poll(performance.now()));
    if (list.some((p) => p.buttons.some((b) => b.pressed))) strange = performance.now();
  };
  addEventListener('gamepadconnected', look);
  setInterval(look, 300); // (some browsers show a controller to a frame only once the frame has the focus, and say nothing)

  // --- the remote, whose keys come as a keyboard's ------------------------------------------------------------------------
  // Its Back is the browser's: a step back in the history, and no key. So one step of the page's own lies there for it to take. Back
  // then closes what is open, or goes to where the view begins, and the step is laid again; with nothing to close, it goes on back
  let laid = history.state?.mga === 'back'; // (so it is where the page was loaded again)
  steps.add = !tv;
  function lay() {
    if (!tv || laid) return;
    laid = true;
    history.scrollRestoration = 'manual'; // (the page stays where it is)
    history.pushState({ ...history.state, mga: 'back' }, '');
  }
  addEventListener('popstate', () => {
    if (!laid || history.state?.mga) return;
    laid = false;
    history.replaceState(history.state, '', `#${demo.view}`); // (the view stays the one that shows)
    by = 'remote';
    use();
    if (twice('back', 'remote') || back()) lay();
    else history.back();
  });
  let backed = false; // whether the last Back was the page's
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const what = remoteAsks(e), layer = layers.at(-1), taken = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (layer?.key?.(e)) return taken();
    // (one press of these is one, however long it is held)
    if (['pause', 'hold', 'resume', 'stop'].includes(what)) return taken(), e.repeat || twice(what, 'remote') || acts[what]();
    if (what === 'back') {
      if (e.repeat ? backed : (backed = twice(what, 'remote') || back())) taken();
      return;
    }
    // the arrows and OK are a remote's on a TV, and in a list or on the keyboard that a controller opened
    if (!what || (!tv && !layer)) return what || e.key === 'Tab' ? use(false) : undefined;
    // (a field that a pointer went into, as LG's remote has one, is being written in)
    if (!using && document.activeElement?.matches(TEXT) && !layer && what !== 'up' && what !== 'down') return;
    taken();
    if (twice(what, 'remote')) return;
    by = 'remote';
    use();
    lay();
    ask(what, e.repeat);
  }, true);
  // the mouse or a finger takes over
  addEventListener('pointerdown', () => {
    tap = Infinity; // (what the buttons do stays at the page's foot until the tap is over: all that stands on it would sink away under it)
    use(false);
  }, true);
  for (const kind of ['pointerup', 'pointercancel']) addEventListener(kind, () => { tap = performance.now() + 150; }, true);
  addEventListener('pointermove', (e) => {
    if (!e.buttons && tap === Infinity) tap = 0; // (a press whose end never came: a right click's menu takes it)
    if (e.movementX || e.movementY) use(false);
  }, { passive: true });
  for (const kind of ['wheel', 'scrollend']) addEventListener(kind, () => { aim = null; }, { passive: true });

  demo.pad = { ask, controls, trail, next: (el, way, items) => next(el, el.getBoundingClientRect(), way, items), start, tv, layers, get at() { return focused(); }, get using() { return using; }, get held() { return grip; } };
}
