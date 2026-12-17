#!/bin/zsh
set -eu
cd -- "$(dirname "$0")"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null; then
  echo "Install Node.js 22 or newer, then run this launcher again."
  exit 1
fi
if ! node -e 'require.resolve("playwright")' >/dev/null 2>&1; then
  echo "This connector needs Playwright to inspect public sites."
  read -q "answer?Install the pinned version inside this folder with npm? [y/N] " || exit 1
  echo
  npm install --ignore-scripts --no-fund --no-audit
fi
exec node start.cjs
