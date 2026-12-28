import { ipcMain } from 'electron';
import { DownloadJobRequest } from '../../shared/types';
import { DownloadQueueService } from '../services/downloadQueue';
import { HistoryService } from '../services/history';

export function registerHistoryIpc(
  historyService: HistoryService,
  queueService: DownloadQueueService
): void {
  ipcMain.handle('history:platforms', () => historyService.platforms());
  ipcMain.handle('history:list', (_event, filter?: unknown) => {
    if (!filter || typeof filter !== 'object') {
      return historyService.list();
    }
    const f = filter as { search?: unknown; platform?: unknown };
    return historyService.list({
      search: typeof f.search === 'string' ? f.search : undefined,
      platform: typeof f.platform === 'string' ? f.platform : undefined,
    });
  });

  ipcMain.handle('history:delete', (_event, id: unknown) => {
    if (typeof id !== 'string' || !id) return;
    historyService.deleteEntry(id);
  });

  ipcMain.handle('history:clear', () => {
    historyService.clearAll();
  });

  ipcMain.handle('history:retry', (_event, requestJson: unknown) => {
    if (typeof requestJson !== 'string' || !requestJson) {
      throw new Error('Original request details are unavailable for this history entry.');
    }
    const req = JSON.parse(requestJson) as DownloadJobRequest;
    return queueService.enqueue(req);
  });
}
