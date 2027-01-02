// wake.mjs: a browser holds a page's sound back until the player has done something. A tap and a key come as events. A
// controller's button does not, and it counts only once the page has read it: so a game that listened for taps and keys stayed
// silent for whoever had a controller in hand.

/**
 * Call FN at each tap, key and controller button, until the function this returns is called. A button counts as it goes down,
 * and where the browser takes it for the player's doing (Chromium does, and Firefox from 155; Safari waits for a tap or a key).
 */
export function onInput(fn, page = globalThis) {
  if (!page.document || !page.addEventListener) return () => {};
  const kinds = ['pointerup', 'touchend', 'click', 'keydown'], nav = page.navigator;
  const pads = () => {
    try {
      return [...(nav?.getGamepads?.() ?? [])].filter(Boolean);
    } catch {
      return []; // the page around this one keeps controllers from it
    }
  };
  let frame = 0, down = 0;
  // a controller is read at each frame for as long as there is one, and this waits
  const look = () => {
    const list = pads(), n = list.reduce((sum, pad) => sum + pad.buttons.filter((b) => b.pressed).length, 0);
    frame = list.length ? page.requestAnimationFrame(look) : 0;
    if (n > down && (nav.userActivation?.hasBeenActive ?? true)) fn();
    down = n;
  };
  const start = () => {
    if (!frame) look();
  };
  for (const kind of kinds) page.addEventListener(kind, fn, true);
  page.addEventListener('gamepadconnected', start);
  start();
  return () => {
    for (const kind of kinds) page.removeEventListener(kind, fn, true);
    page.removeEventListener('gamepadconnected', start);
    if (frame) page.cancelAnimationFrame(frame);
    frame = 0;
  };
}
