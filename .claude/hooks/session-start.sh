#!/bin/bash
# What a Claude Code cloud session needs to run every check of this repository (CLAUDE.md, "Commands"), installed as the
# session starts. It also runs when a session is resumed or its conversation compacted, perhaps with a test under way, so
# it leaves what is in place alone and is then done in a moment. On a computer of one's own it does nothing.
set -euo pipefail

[ "${CLAUDE_CODE_REMOTE:-}" = true ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}"
script=.claude/hooks/session-start.sh

# The dev tools (esbuild, parse5, Playwright; Chromium itself is on the machine), when what decides them has changed. npm
# install, not npm ci, which deletes the packages first. The hashes are kept with the packages, so they go when those do.
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  npm install --no-audit --no-fund
  sha256sum "$script" package.json package-lock.json >"$hashes"
fi

# What the Python tools and their tests use (MGA_PYTHON=1), as in CI's importers job. The engine and most of the tests do
# without, so a failure here is said and tried again at the next start.
site=$(python3 -I -c 'import sysconfig; print(sysconfig.get_path("purelib"))')
hashes="$site/.my-game-audio.sha256"
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  if python3 -m pip install --quiet --break-system-packages --root-user-action=ignore \
    music21==10.5.2 numpy scipy pyloudnorm matplotlib; then
    sha256sum "$script" >"$hashes"
  else
    echo "The Python packages did not install: the tests that need MGA_PYTHON=1 cannot run here yet." >&2
  fi
fi

# npm run music:test plays each page in Chromium with its sandbox on, which root needs this for.
[ -z "${CLAUDE_ENV_FILE:-}" ] || echo 'export CHROMIUM_CONFINE=full' >>"$CLAUDE_ENV_FILE"
