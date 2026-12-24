// A browser's extra core: renders stretches of the piece as it is asked for them.
import { perform } from './perform.mjs';
import { stretch } from './play.mjs';
const show = perform();
onmessage = ({ data: [from, to] }) => {
  const s = stretch(show, from, to);
  postMessage(s, s.ears.map((x) => x.buffer));
};
