const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const { initDatabase, closeDatabase } = require('../dist/main/main/database/sqlite.js');
const { registerDownloaderIpc } = require('../dist/main/main/ipc/downloader.js');
const { registerFilesystemIpc } = require('../dist/main/main/ipc/filesystem.js');
const { registerHistoryIpc } = require('../dist/main/main/ipc/history.js');
const { registerSettingsIpc } = require('../dist/main/main/ipc/settings.js');
const { DownloadQueueService } = require('../dist/main/main/services/downloadQueue.js');
const { HistoryService } = require('../dist/main/main/services/history.js');
const { SettingsService } = require('../dist/main/main/services/settings.js');

const OUT_DIR = path.join(__dirname, '..', 'screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

app.whenReady().then(async () => {
  await initDatabase();
  const settingsService = new SettingsService();
  const historyService = new HistoryService();
  let win = null;
  const queueService = new DownloadQueueService(settingsService, historyService, () => win);

  registerSettingsIpc(settingsService);
  registerFilesystemIpc();
  registerDownloaderIpc(settingsService, queueService);
  registerHistoryIpc(historyService, queueService);

  win = new BrowserWindow({
    width: 1280,
    height: 840,
    show: false,
    backgroundColor: '#0B1020',
    webPreferences: {
      preload: path.join(__dirname, '..', 'dist', 'main', 'preload', 'index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  await win.loadFile(path.join(__dirname, '..', 'dist', 'renderer', 'index.html'));
  await sleep(1200);

  const tabs = [
    { label: 'Downloader', file: 'ui-downloader.png' },
    { label: 'Download Queue', file: 'ui-queue.png' },
    { label: 'Download History', file: 'ui-history.png' },
    { label: 'Settings', file: 'ui-settings.png' },
  ];

  for (const tab of tabs) {
    await win.webContents.executeJavaScript(`
      Array.from(document.querySelectorAll('aside nav button')).find(b => b.textContent.includes('${tab.label}'))?.click();
    `);
    await sleep(600);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(OUT_DIR, tab.file), img.toPNG());
    console.log('Saved screenshot:', tab.file);
  }

  closeDatabase();
  app.quit();
});
