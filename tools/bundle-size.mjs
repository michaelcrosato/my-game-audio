// The whole engine as one script is the download we track. Size is advisory. A stale
// dist/ remains a build error, independently of this measurement.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const SCRIPT = 'dist/my-game-audio.js';
export const GAME = 'dist/my-game-audio.game.js'; // what a game embeds: the same engine without the readers of score files
export const BUDGET_GZIP = 200 * 1024;
const root = fileURLToPath(new URL('../', import.meta.url));

export function sizes(source) {
  return { bytes: Buffer.byteLength(source), gzip: gzipSync(source, { level: 9 }).length };
}

export function sizeLine(file, { bytes, gzip }) {
  const size = (n) => (n / 1024).toFixed(1) + ' KiB';
  const budget = file === SCRIPT ? ` (soft budget ${BUDGET_GZIP / 1024} KiB, ${gzip} bytes)` : '';
  return `${file.padEnd(27)} ${size(bytes)}, ${size(gzip)} gzipped${budget}`;
}

export function warning(gzip) {
  if (gzip < BUDGET_GZIP) return '';
  return `${SCRIPT} reached the ${BUDGET_GZIP / 1024} KiB soft budget (${gzip} bytes gzipped). Run npm run benchmark to compare with v0.28.0. Size does not block the build.`;
}

// Compare stored bundles, not arbitrary code checked out from the base. A shallow
// checkout or a newly created branch must never hide a possible crossing.
function previousSize(sha) {
  if (!/^[a-f0-9]{40}$/.test(sha ?? '') || /^0+$/.test(sha)) return null;
  try {
    return sizes(execFileSync('git', ['show', `${sha}:${SCRIPT}`], {
      cwd: root, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'],
    })).gzip;
  } catch {
    return null;
  }
}

export function shouldBenchmark(gzip, previous) {
  return gzip >= BUDGET_GZIP && (previous == null || previous < BUDGET_GZIP);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const current = sizes(readFileSync(resolve(root, SCRIPT)));
  const message = warning(current.gzip);
  const run = shouldBenchmark(current.gzip, message ? previousSize(process.env.BASE_SHA) : null);
  const line = sizeLine(SCRIPT, current);
  console.log(line);
  if (message) console.warn(`::warning file=${SCRIPT},title=Browser bundle size::${message}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `benchmark=${run}\n`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const note = message ? `\n**Size advisory**  ${message}\n` : '';
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Browser bundle\n\n${line}\n${note}`);
  }
}
