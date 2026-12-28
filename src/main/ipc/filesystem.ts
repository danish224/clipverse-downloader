import { dialog, ipcMain, shell } from 'electron';
import fs from 'fs';
import path from 'path';

export function registerFilesystemIpc(): void {
  ipcMain.handle('fs:browse-folder', async (_event, defaultPath?: unknown) => {
    const startDir =
      typeof defaultPath === 'string' && fs.existsSync(defaultPath)
        ? defaultPath
        : undefined;

    const result = await dialog.showOpenDialog({
      title: 'Select Download Folder',
      defaultPath: startDir,
      properties: ['openDirectory', 'createDirectory'],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('fs:open-folder', async (_event, folderPath: unknown) => {
    if (typeof folderPath !== 'string' || !folderPath.trim()) {
      return { ok: false, error: 'Invalid folder path.' };
    }
    const target = folderPath.trim();
    if (!fs.existsSync(target)) {
      fs.mkdirSync(target, { recursive: true });
    }
    const err = await shell.openPath(target);
    return err ? { ok: false, error: err } : { ok: true };
  });

  ipcMain.handle('fs:open-file', async (_event, filePath: unknown) => {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return { ok: false, error: 'Invalid file path.' };
    }
    const target = filePath.trim();
    if (!fs.existsSync(target)) {
      return { ok: false, error: 'File no longer exists on disk.' };
    }
    const err = await shell.openPath(target);
    return err ? { ok: false, error: err } : { ok: true };
  });

  ipcMain.handle('fs:reveal-file', (_event, filePath: unknown) => {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return { ok: false, error: 'Invalid file path.' };
    }
    const target = filePath.trim();
    if (fs.existsSync(target)) {
      shell.showItemInFolder(target);
      return { ok: true };
    }
    const parent = path.dirname(target);
    if (fs.existsSync(parent)) {
      void shell.openPath(parent);
      return { ok: true };
    }
    return { ok: false, error: 'Folder does not exist.' };
  });

  ipcMain.handle('fs:delete-file', (_event, filePath: unknown) => {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return { ok: false, error: 'Invalid file path.' };
    }
    const target = filePath.trim();
    if (!fs.existsSync(target)) {
      return { ok: false, error: 'File does not exist.' };
    }
    const stat = fs.statSync(target);
    if (!stat.isFile()) {
      return { ok: false, error: 'Target is not a file.' };
    }
    fs.unlinkSync(target);
    return { ok: true };
  });
}
