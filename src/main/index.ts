import { app, BrowserWindow, shell } from 'electron';
import path from 'path';
import { closeDatabase, initDatabase } from './database/sqlite';
import { registerDownloaderIpc } from './ipc/downloader';
import { registerFilesystemIpc } from './ipc/filesystem';
import { registerHistoryIpc } from './ipc/history';
import { registerSettingsIpc } from './ipc/settings';
import { DownloadQueueService } from './services/downloadQueue';
import { HistoryService } from './services/history';
import { SettingsService } from './services/settings';

let mainWindow: BrowserWindow | null = null;
let queueService: DownloadQueueService | null = null;

function createWindow(): void {
  const preloadPath = path.join(__dirname, '..', 'preload', 'index.js');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0B1020',
    title: 'Clipverse Downloader',
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Open external links safely in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev) {
    // Try dev server first if running via concurrently, else fall back to built dist/renderer
    const distHtml = path.join(__dirname, '..', '..', '..', 'dist', 'renderer', 'index.html');
    mainWindow.loadURL('http://localhost:5173').catch(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        void mainWindow.loadFile(distHtml);
      }
    });
  } else {
    const distHtml = path.join(__dirname, '..', '..', '..', 'dist', 'renderer', 'index.html');
    void mainWindow.loadFile(distHtml);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await initDatabase();

  const settingsService = new SettingsService();
  const historyService = new HistoryService();
  queueService = new DownloadQueueService(
    settingsService,
    historyService,
    () => mainWindow
  );

  registerSettingsIpc(settingsService);
  registerFilesystemIpc();
  registerDownloaderIpc(settingsService, queueService);
  registerHistoryIpc(historyService, queueService);

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  queueService?.shutdown();
  closeDatabase();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
