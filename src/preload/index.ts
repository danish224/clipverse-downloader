import { contextBridge, ipcRenderer } from 'electron';
import {
  AppSettings,
  BinaryStatus,
  DownloadJob,
  DownloadJobRequest,
  FileConflictDecision,
  FileConflictPrompt,
  HistoryEntry,
  Platform,
  VideoMetadata,
} from '../shared/types';

export interface ClipverseAPI {
  fetchMetadata: (url: string) => Promise<VideoMetadata>;
  enqueueDownload: (req: DownloadJobRequest) => Promise<DownloadJob>;
  getQueue: () => Promise<DownloadJob[]>;
  cancelJob: (jobId: string) => Promise<void>;
  pauseJob: (jobId: string) => Promise<void>;
  resumeJob: (jobId: string) => Promise<void>;
  retryJob: (jobId: string) => Promise<DownloadJob | null>;
  removeJob: (jobId: string) => Promise<void>;
  clearCompletedQueue: () => Promise<void>;
  resolveConflict: (promptId: string, decision: FileConflictDecision) => Promise<void>;
  onQueueUpdated: (cb: (jobs: DownloadJob[]) => void) => () => void;
  onQueueLog: (cb: (payload: { jobId: string; line: string }) => void) => () => void;
  onFileConflict: (cb: (prompt: FileConflictPrompt & { promptId: string }) => void) => () => void;

  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  resetSettings: () => Promise<AppSettings>;
  verifyBinaries: (customPaths?: { ytDlpPath?: string; ffmpegPath?: string }) => Promise<BinaryStatus>;
  updateYtDlp: () => Promise<{ ok: boolean; output: string }>;
  browseExecutable: (title: string) => Promise<string | null>;
  browseCookiesFile: () => Promise<string | null>;

  browseFolder: (defaultPath?: string) => Promise<string | null>;
  openFolder: (folderPath: string) => Promise<{ ok: boolean; error?: string }>;
  openFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  revealFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  deleteFile: (filePath: string) => Promise<{ ok: boolean; error?: string }>;

  historyPlatforms: () => Promise<string[]>;
  listHistory: (filter?: { search?: string; platform?: Platform | 'all' }) => Promise<HistoryEntry[]>;
  deleteHistoryEntry: (id: string) => Promise<void>;
  clearHistory: () => Promise<void>;
  retryHistoryEntry: (requestJson: string) => Promise<DownloadJob>;
  onHistoryUpdated: (cb: () => void) => () => void;
}

const api: ClipverseAPI = {
  fetchMetadata: (url) => ipcRenderer.invoke('downloader:fetch-metadata', url),
  enqueueDownload: (req) => ipcRenderer.invoke('downloader:enqueue', req),
  getQueue: () => ipcRenderer.invoke('queue:list'),
  cancelJob: (jobId) => ipcRenderer.invoke('queue:cancel', jobId),
  pauseJob: (jobId) => ipcRenderer.invoke('queue:pause', jobId),
  resumeJob: (jobId) => ipcRenderer.invoke('queue:resume', jobId),
  retryJob: (jobId) => ipcRenderer.invoke('queue:retry', jobId),
  removeJob: (jobId) => ipcRenderer.invoke('queue:remove', jobId),
  clearCompletedQueue: () => ipcRenderer.invoke('queue:clear-completed'),
  resolveConflict: (promptId, decision) =>
    ipcRenderer.invoke('queue:resolve-conflict', { promptId, decision }),
  onQueueUpdated: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, jobs: DownloadJob[]) => cb(jobs);
    ipcRenderer.on('queue:updated', handler);
    return () => ipcRenderer.removeListener('queue:updated', handler);
  },
  onQueueLog: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: { jobId: string; line: string }) =>
      cb(payload);
    ipcRenderer.on('queue:log', handler);
    return () => ipcRenderer.removeListener('queue:log', handler);
  },
  onFileConflict: (cb) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      prompt: FileConflictPrompt & { promptId: string }
    ) => cb(prompt);
    ipcRenderer.on('queue:conflict', handler);
    return () => ipcRenderer.removeListener('queue:conflict', handler);
  },

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  verifyBinaries: (customPaths) => ipcRenderer.invoke('settings:verify-binaries', customPaths),
  updateYtDlp: () => ipcRenderer.invoke('settings:update-ytdlp'),
  browseExecutable: (title) => ipcRenderer.invoke('settings:browse-executable', title),
  browseCookiesFile: () => ipcRenderer.invoke('settings:browse-cookies-file'),

  browseFolder: (defaultPath) => ipcRenderer.invoke('fs:browse-folder', defaultPath),
  openFolder: (folderPath) => ipcRenderer.invoke('fs:open-folder', folderPath),
  openFile: (filePath) => ipcRenderer.invoke('fs:open-file', filePath),
  revealFile: (filePath) => ipcRenderer.invoke('fs:reveal-file', filePath),
  deleteFile: (filePath) => ipcRenderer.invoke('fs:delete-file', filePath),

  historyPlatforms: () => ipcRenderer.invoke('history:platforms'),
  listHistory: (filter) => ipcRenderer.invoke('history:list', filter),
  deleteHistoryEntry: (id) => ipcRenderer.invoke('history:delete', id),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  retryHistoryEntry: (requestJson) => ipcRenderer.invoke('history:retry', requestJson),
  onHistoryUpdated: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('history:updated', handler);
    return () => ipcRenderer.removeListener('history:updated', handler);
  },
};

contextBridge.exposeInMainWorld('clipverse', api);
