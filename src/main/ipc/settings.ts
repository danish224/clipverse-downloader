import { dialog, ipcMain } from 'electron';
import { AppSettings, BinaryStatus } from '../../shared/types';
import { verifyFfmpeg } from '../services/ffmpeg';
import { SettingsService } from '../services/settings';
import { updateYtDlp, verifyYtDlp } from '../services/ytdlp';

export function registerSettingsIpc(settingsService: SettingsService): void {
  ipcMain.handle('settings:get', () => {
    return settingsService.get();
  });

  ipcMain.handle('settings:update', (_event, patch: unknown) => {
    if (!patch || typeof patch !== 'object') {
      throw new Error('Invalid settings payload.');
    }
    return settingsService.update(patch as Partial<AppSettings>);
  });

  ipcMain.handle('settings:reset', () => {
    return settingsService.reset();
  });

  ipcMain.handle('settings:verify-binaries', async (_event, customPaths?: unknown): Promise<BinaryStatus> => {
    const current = settingsService.get();
    let ytDlpPath = current.ytDlpPath;
    let ffmpegPath = current.ffmpegPath;

    if (customPaths && typeof customPaths === 'object') {
      const p = customPaths as { ytDlpPath?: unknown; ffmpegPath?: unknown };
      if (typeof p.ytDlpPath === 'string') ytDlpPath = p.ytDlpPath;
      if (typeof p.ffmpegPath === 'string') ffmpegPath = p.ffmpegPath;
    }

    const [ytDlp, ff] = await Promise.all([
      verifyYtDlp(ytDlpPath),
      verifyFfmpeg(ffmpegPath),
    ]);

    return {
      ytDlp,
      ffmpeg: ff.ffmpeg,
      ffprobe: ff.ffprobe,
    };
  });

  ipcMain.handle('settings:update-ytdlp', async () => {
    const current = settingsService.get();
    return updateYtDlp(current.ytDlpPath);
  });

  ipcMain.handle('settings:browse-executable', async (_event, title: unknown) => {
    const result = await dialog.showOpenDialog({
      title: typeof title === 'string' ? title : 'Select Executable',
      properties: ['openFile'],
      filters: [
        { name: 'Executables', extensions: ['exe'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('settings:browse-cookies-file', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Select cookies.txt File',
      properties: ['openFile'],
      filters: [
        { name: 'Cookies File', extensions: ['txt'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });
}
