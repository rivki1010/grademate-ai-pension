const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const cwd = path.resolve(__dirname, '..', '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const ping = (url) =>
  new Promise((resolve) => {
    const req = http.get(url, () => resolve(true));
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });

const waitForServer = async (url, retries = 120) => {
  for (let i = 0; i < retries; i++) {
    if (await ping(url)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
};

const spawnWinShell = (command, opts = {}) =>
  spawn('cmd.exe', ['/d', '/s', '/c', command], {
    cwd,
    stdio: 'inherit',
    ...opts
  });

const run = async () => {
  const vite = isWin
    ? spawnWinShell('npm run dev')
    : spawn(npmCmd, ['run', 'dev'], { cwd, stdio: 'inherit' });

  const ready = await waitForServer('http://localhost:3000');
  if (!ready) {
    vite.kill();
    throw new Error('Vite server did not start on http://localhost:3000');
  }

  let electronBinary;
  try {
    electronBinary = require('electron');
  } catch {
    vite.kill();
    throw new Error('Electron package is missing');
  }

  const electronEnv = { ...process.env, ELECTRON_DEV: '1', ELECTRON_RENDERER_URL: 'http://localhost:3000' };
  const electron = isWin
    ? spawn(electronBinary, ['desktop/electron/main.cjs'], { cwd, stdio: 'inherit', env: electronEnv })
    : spawn(electronBinary, ['desktop/electron/main.cjs'], { cwd, stdio: 'inherit', env: electronEnv });

  electron.on('exit', () => {
    if (!vite.killed) vite.kill();
    process.exit(0);
  });
};

run().catch((err) => {
  console.error(err.message || err);
  console.error('Install Electron first: npm i -D electron');
  process.exit(1);
});
