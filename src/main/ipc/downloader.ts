import { ipcMain } from 'electron';
import { DownloadJobRequest, FileConflictDecision } from '../../shared/types';
import { isValidHttpUrl } from '../../shared/validators';
import { DownloadQueueService } from '../services/downloadQueue';
import { fetchVideoMetadata } from '../services/metadata';
import { SettingsService } from '../services/settings';

export function registerDownloaderIpc(
  settingsService: SettingsService,
  queueService: DownloadQueueService
): void {
  ipcMain.handle('downloader:fetch-metadata', async (_event, rawUrl: unknown) => {
    if (typeof rawUrl !== 'string' || !isValidHttpUrl(rawUrl)) {
      throw new Error('Invalid URL provided.');
    }
    return fetchVideoMetadata(rawUrl, settingsService.get());
  });

  ipcMain.handle('downloader:enqueue', async (_event, req: unknown) => {
    if (!req || typeof req !== 'object') {
      throw new Error('Invalid download request.');
    }
    const typed = req as DownloadJobRequest;
    if (typeof typed.url !== 'string' || !isValidHttpUrl(typed.url)) {
      throw new Error('Invalid video URL in download request.');
    }
    if (typed.mode !== 'clips' && typed.mode !== 'full') {
      throw new Error('Invalid download mode.');
    }
    if (typeof typed.outputDir !== 'string' || !typed.outputDir.trim()) {
      throw new Error('Output directory is required.');
    }
    return queueService.enqueue(typed);
  });

  ipcMain.handle('queue:list', () => {
    return queueService.getJobs();
  });

  ipcMain.handle('queue:cancel', (_event, jobId: unknown) => {
    if (typeof jobId !== 'string' || !jobId) return;
    queueService.cancelJob(jobId);
  });

  ipcMain.handle('queue:pause', (_event, jobId: unknown) => {
    if (typeof jobId !== 'string' || !jobId) return;
    queueService.pauseJob(jobId);
  });

  ipcMain.handle('queue:resume', (_event, jobId: unknown) => {
    if (typeof jobId !== 'string' || !jobId) return;
    queueService.resumeJob(jobId);
  });

  ipcMain.handle('queue:retry', (_event, jobId: unknown) => {
    if (typeof jobId !== 'string' || !jobId) return null;
    return queueService.retryJob(jobId);
  });

  ipcMain.handle('queue:remove', (_event, jobId: unknown) => {
    if (typeof jobId !== 'string' || !jobId) return;
    queueService.removeJob(jobId);
  });

  ipcMain.handle('queue:clear-completed', () => {
    queueService.clearCompleted();
  });

  ipcMain.handle(
    'queue:resolve-conflict',
    (_event, payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const { promptId, decision } = payload as {
        promptId?: unknown;
        decision?: unknown;
      };
      if (
        typeof promptId === 'string' &&
        (decision === 'overwrite' || decision === 'rename' || decision === 'skip')
      ) {
        queueService.resolveConflict(promptId, decision as FileConflictDecision);
      }
    }
  );
}
