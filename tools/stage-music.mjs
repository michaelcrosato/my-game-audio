// Host-side proposal. The setup command runs in a disposable game workspace.
// No Matrix checkout, network, package installation or activation required.
import { cpSync, existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { checkPack, checkPlan } from './check-music.mjs';
import { trustedList } from './game-list.mjs';
import { audioPrompt, packPath } from './music-pack.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
export const variant = (list) => ({ id: 'aud-code-v8', text: audioPrompt(list), setup: `mga-stage ${list.revision}` });

export function stage(revision, { dir = process.cwd(), requirePlan = false } = {}) {
  const list = trustedList();
  if (revision !== list.revision) throw Error('Stale music revision. Restore the matching pack and host tools.');
  const source = join(root, packPath(list)), dest = join(dir, 'pack');
  checkPack(source, list);
  if (!existsSync(dest)) cpSync(source, dest, { recursive: true, errorOnExist: true, force: false });
  checkPack(dest, list);
  const plans = readdirSync(dir).filter((f) => /^PLAN(?:-.+)?\.md$/i.test(f));
  if (plans.length > 1 || (requirePlan && !plans.length)) throw Error('Expected a single parent PLAN[-run].md before build.');
  if (!plans.length) return { status: 'staged' }; // planner or one-shot brief
  const path = join(dir, plans[0]);
  if (!lstatSync(path).isFile()) throw Error('Expected a regular plan file.');
  const { review, ids } = checkPlan(readFileSync(path, 'utf8'), list);
  return review.length ? { status: 'review', review } : { status: 'plan checked', ids };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [arg, mode] = process.argv.slice(2);
    if (!arg || process.argv.length > 4 || (mode && mode !== '--require-plan')) throw Error('Use --variant or REVISION [--require-plan].');
    const result = arg === '--variant' ? variant(trustedList()) : stage(arg, { requirePlan: !!mode });
    console.log(JSON.stringify(result, null, 2));
    if (result.status === 'review') process.exitCode = 2;
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
