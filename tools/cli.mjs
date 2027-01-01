// What the tools have in common at the command line: an option nobody knows, a number that is none or a name that is
// misspelt ends with a sentence that says so, never with a guess or a stack.
import { parseArgs } from 'node:util';

/** The name in `names` nearest to a misspelt one, by the letters to change, or null. */
export function nearest(name, names) {
  const far = (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      row = next;
    }
    return row[b.length];
  };
  const [best] = names.map((n) => [far(name, n), n]).sort((x, y) => x[0] - y[0]);
  return best && best[0] <= Math.max(2, name.length / 3) ? best[1] : null;
}
/** Say what is wrong and how the tool is called, and stop. */
export function stop(message, usage = '') {
  console.error([message, usage].filter(Boolean).join('\n'));
  process.exit(2);
}
/**
 * The files and options of a command line. `options` maps each name to Boolean, String, Number (above 0) or a pattern its
 * value has to match.
 */
export function commandLine(usage, options = {}, args = process.argv.slice(2)) {
  if (args.includes('--help')) {
    console.log(usage);
    process.exit(0);
  }
  let r;
  try {
    r = parseArgs({ args, allowPositionals: true, options: Object.fromEntries(Object.entries(options).map(([k, kind]) => [k, { type: kind === Boolean ? 'boolean' : 'string' }])) });
  } catch (e) {
    const name = /'--([\w-]+)/.exec(e.message)?.[1], near = name && !options[name] && nearest(name, Object.keys(options));
    return stop(near ? `no option --${name}: did you mean --${near}?` : e.message.split('. ')[0], usage);
  }
  const opt = { ...r.values };
  for (const [k, kind] of Object.entries(options)) {
    const v = opt[k];
    if (v === undefined || kind === Boolean || kind === String) continue;
    if (kind === Number) {
      if (!(v.trim() && Number(v) > 0 && Number.isFinite(Number(v)))) stop(`--${k} takes a number above 0, not "${v}"`, usage);
      opt[k] = Number(v);
    } else if (!kind.test(v)) stop(`--${k}: can't read "${v}"`, usage);
  }
  return { files: r.positionals, opt };
}
/** Run a tool: what goes wrong in it ends with its message alone (DEBUG=1: and where it happened). */
export const run = (main) => main().catch((e) => {
  console.error(process.env.DEBUG ? e : e.message);
  process.exitCode = 1;
});
