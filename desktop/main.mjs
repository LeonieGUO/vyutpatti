import { app, BrowserWindow, dialog, shell } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let serverProc = null;
let mainWindow = null;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 3188;
      srv.close(() => resolve(port));
    });
  });
}

function resolveAppRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'app');
  }
  return path.resolve(__dirname, '..');
}

async function waitForHealth(port, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (res.ok) return;
    } catch {
      // retry until server binds
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Vyutpatti local server did not respond on 127.0.0.1:${port} within ${timeoutMs}ms.`);
}

async function startEmbeddedServer() {
  const appRoot = resolveAppRoot();
  const serverEntry = path.join(appRoot, 'server', 'dist', 'index.js');
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Missing built server entry: ${serverEntry}. Run \`npm run build\` first.`);
  }
  const port = await findFreePort();
  const dataDir = path.join(app.getPath('userData'), 'Vyutpatti-Library');
  fs.mkdirSync(dataDir, { recursive: true });

  // Run embedded Express server inside Electron's Node runtime (`ELECTRON_RUN_AS_NODE=1`)
  serverProc = spawn(process.execPath, [serverEntry], {
    cwd: path.join(appRoot, 'server'),
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(port),
      HOST: '127.0.0.1',
      VYUTPATTI_DATA_DIR: process.env.VYUTPATTI_DATA_DIR || dataDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stderr?.on('data', (chunk) => {
    process.stderr.write(`[vyutpatti-server] ${chunk}`);
  });

  await waitForHealth(port);
  return port;
}

function stopEmbeddedServer() {
  if (serverProc && !serverProc.killed) {
    try {
      serverProc.kill('SIGTERM');
    } catch {
      // ignore
    }
    serverProc = null;
  }
}

async function createMainWindow() {
  const port = await startEmbeddedServer();
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 920,
    minWidth: 1024,
    minHeight: 680,
    title: 'Vyutpatti — Digital Philology Workbench',
    backgroundColor: '#090a0d',
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createMainWindow().catch((err) => {
    dialog.showErrorBox('Vyutpatti Startup Error', err instanceof Error ? err.message : String(err));
    app.quit();
  });
});

app.on('window-all-closed', () => {
  stopEmbeddedServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  stopEmbeddedServer();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createMainWindow();
  }
});
