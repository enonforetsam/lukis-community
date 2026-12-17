// A personal connector for the trusted https://lukis.io editor. Local use only.
'use strict';
const { existsSync } = require('node:fs');
const { join } = require('node:path');
const { homedir } = require('node:os');
const { spawnSync } = require('node:child_process');
function start() {
  if (Number(process.versions.node.split('.')[0]) < 22) throw Error('Please use Node.js 22 or newer.');
  try {
    require.resolve('playwright');
  } catch {
    throw Error('Install Playwright in this folder with npm install --ignore-scripts before starting.');
  }
  if (!process.env.PLAYWRIGHT_CHROME) {
    const installed = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      join(homedir(), 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
    ];
    process.env.PLAYWRIGHT_CHROME =
      installed.find(existsSync) || require('playwright').chromium.executablePath();
  }
  if (!existsSync(process.env.PLAYWRIGHT_CHROME))
    throw Error('Install Google Chrome or run npx playwright install chromium in the connector folder.');
  const has = (name) => spawnSync(name, ['--version'], { stdio: 'ignore', timeout: 8000 }).status === 0;
  const codex = has('codex'),
    claude = has('claude');
  if (!codex && !claude) throw Error('Install and sign in to Codex CLI or Claude Code first.');
  if (!codex) console.log('Using Claude Code with the built-in Lukis renderer.');
  const server = require('./tools/serve-director.cjs').serveDirector({
    port: 18945,
    available: { codex, claude },
  });
  server.on('error', (e) => {
    console.error(
      e.code === 'EADDRINUSE'
        ? 'Port 18945 is busy. Check whether Lukis Connect is already running.'
        : 'Could not start the local connector.',
    );
    process.exitCode = 1;
  });
}
try {
  start();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
