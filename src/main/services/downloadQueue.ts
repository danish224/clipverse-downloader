import { ChildProcess } from 'child_process';
import { BrowserWindow } from 'electron';
import fs from 'fs';
import path from 'path';
import {
  ClipProgress,
  DownloadJob,
  DownloadJobRequest,
  FileConflictDecision,
  FileConflictPrompt,
  HistoryEntry,
} from '../../shared/types';
import {
  buildClipBaseFilename,
  sanitizeWindowsFilename,
  validateClipRange,
} from '../../shared/validators';
import { HistoryService } from './history';
import { SettingsService } from './settings';
import { killProcessTree, runYtDlpDownload } from './ytdlp';

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function getExpectedExtension(req: DownloadJobRequest): string {
  if (req.quality === 'audio') {
    return req.audioFormat;
  }
  return 'mp4';
}

function findUniqueBaseName(dir: string, baseName: string, ext: string): string {
  let candidate = baseName;
  let counter = 1;
  while (fs.existsSync(path.join(dir, `${candidate}.${ext}`))) {
    candidate = `${baseName}_${counter}`;
    counter += 1;
  }
  return candidate;
}

export class DownloadQueueService {
  private jobs: DownloadJob[] = [];
  private activeProcs = new Map<string, ChildProcess>();
  private cancelledJobs = new Set<string>();
  private pausedJobs = new Set<string>();
  private runningCount = 0;
  private conflictWaiters = new Map<string, (decision: FileConflictDecision) => void>();

  constructor(
    private settingsService: SettingsService,
    private historyService: HistoryService,
    private getMainWindow: () => BrowserWindow | null
  ) {}

  getJobs(): DownloadJob[] {
    return this.jobs.map((j) => ({
      ...j,
      clipsProgress: j.clipsProgress.map((c) => ({ ...c })),
      outputPaths: [...j.outputPaths],
    }));
  }

  private emitUpdate(): void {
    const win = this.getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('queue:updated', this.getJobs());
    }
  }

  private emitLog(jobId: string, line: string): void {
    const win = this.getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('queue:log', { jobId, line });
    }
  }

  private askConflictDecision(prompt: FileConflictPrompt): Promise<FileConflictDecision> {
    const win = this.getMainWindow();
    if (!win || win.isDestroyed()) {
      return Promise.resolve('rename');
    }

    return new Promise((resolve) => {
      const key = `${prompt.jobId}:${Date.now()}`;
      this.conflictWaiters.set(key, resolve);
      win.webContents.send('queue:conflict', { ...prompt, promptId: key });
    });
  }

  resolveConflict(promptId: string, decision: FileConflictDecision): void {
    const resolver = this.conflictWaiters.get(promptId);
    if (resolver) {
      this.conflictWaiters.delete(promptId);
      resolver(decision);
    }
  }

  enqueue(req: DownloadJobRequest): DownloadJob {
    // Validate clips if in clips mode
    if (req.mode === 'clips') {
      if (!req.clips || req.clips.length === 0) {
        throw new Error('Add at least one timestamp clip before starting.');
      }
      for (let i = 0; i < req.clips.length; i += 1) {
        const err = validateClipRange(req.clips[i], req.durationSeconds);
        if (err) {
          throw new Error(`Clip ${i + 1}: ${err}`);
        }
      }
    }

    const baseOutputDir = req.outputDir.trim() || this.settingsService.get().defaultOutputDir;
    const finalOutputDir =
      req.mode === 'clips' && req.createSubfolder
        ? path.join(
            baseOutputDir,
            req.sanitizeFilenames
              ? sanitizeWindowsFilename(req.title, 'Video_Clips')
              : req.title.trim() || 'Video_Clips'
          )
        : baseOutputDir;

    const clipsProgress: ClipProgress[] =
      req.mode === 'clips'
        ? req.clips.map((c) => ({
            clipId: c.id,
            clipName: c.name,
            startTime: c.startTime,
            endTime: c.endTime,
            status: 'waiting',
            percent: 0,
            speed: '',
            eta: '',
            outputPath: null,
            error: null,
          }))
        : [];

    const isClips = req.mode === 'clips';
    const job: DownloadJob = {
      id: makeId(),
      request: req,
      status: 'waiting',
      overallPercent: 0,
      speed: '',
      eta: '',
      currentFile: null,
      processingStatus: null,
      outputPaths: [],
      finalOutputDir,
      error: null,
      createdAt: new Date().toISOString(),
      completedAt: null,
      clipsProgress,
      pauseSupported: !isClips,
      pauseNote: isClips
        ? 'Pause/resume is not supported for FFmpeg timestamp section cuts; cancel and retry instead.'
        : 'Pauses transfer and resumes from partial (.part) file if supported by source.',
    };

    this.jobs.unshift(job);
    this.emitUpdate();
    this.pumpQueue();
    return job;
  }

  cancelJob(jobId: string): void {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) return;

    this.cancelledJobs.add(jobId);
    const proc = this.activeProcs.get(jobId);
    if (proc) {
      killProcessTree(proc);
      this.activeProcs.delete(jobId);
    }

    if (job.status === 'waiting' || job.status === 'paused') {
      job.status = 'cancelled';
      job.completedAt = new Date().toISOString();
      this.recordHistory(job, 'cancelled');
      this.emitUpdate();
    }
  }

  pauseJob(jobId: string): void {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job || !job.pauseSupported) return;
    if (job.status !== 'downloading' && job.status !== 'waiting') return;

    this.pausedJobs.add(jobId);
    const proc = this.activeProcs.get(jobId);
    if (proc) {
      killProcessTree(proc);
      this.activeProcs.delete(jobId);
    }
    if (job.status === 'waiting') {
      job.status = 'paused';
      job.speed = '';
      this.emitUpdate();
    }
  }

  resumeJob(jobId: string): void {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job || job.status !== 'paused') return;

    this.pausedJobs.delete(jobId);
    job.status = 'waiting';
    job.error = null;
    this.emitUpdate();
    this.pumpQueue();
  }

  retryJob(jobId: string): DownloadJob | null {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) return null;
    return this.enqueue(job.request);
  }

  removeJob(jobId: string): void {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) return;
    if (job.status === 'downloading' || job.status === 'processing' || job.status === 'fetching') {
      this.cancelJob(jobId);
    }
    this.jobs = this.jobs.filter((j) => j.id !== jobId);
    this.emitUpdate();
  }

  clearCompleted(): void {
    this.jobs = this.jobs.filter(
      (j) => j.status === 'waiting' || j.status === 'downloading' || j.status === 'processing' || j.status === 'fetching' || j.status === 'paused'
    );
    this.emitUpdate();
  }

  shutdown(): void {
    for (const [jobId, proc] of this.activeProcs.entries()) {
      this.cancelledJobs.add(jobId);
      killProcessTree(proc);
    }
    this.activeProcs.clear();
  }

  private pumpQueue(): void {
    const maxConcurrent = this.settingsService.get().concurrentDownloads || 1;
    while (this.runningCount < maxConcurrent) {
      const nextJob = this.jobs.find((j) => j.status === 'waiting');
      if (!nextJob) break;
      this.runningCount += 1;
      void this.executeJob(nextJob).finally(() => {
        this.runningCount = Math.max(0, this.runningCount - 1);
        this.pumpQueue();
      });
    }
  }

  private async resolveTargetFile(
    job: DownloadJob,
    dir: string,
    baseName: string,
    ext: string
  ): Promise<{ action: 'proceed' | 'skip'; finalBaseName: string; overwrite: boolean }> {
    const candidatePath = path.join(dir, `${baseName}.${ext}`);
    if (!fs.existsSync(candidatePath)) {
      return { action: 'proceed', finalBaseName: baseName, overwrite: false };
    }

    const behavior = job.request.existingFileBehavior;
    if (behavior === 'rename') {
      return {
        action: 'proceed',
        finalBaseName: findUniqueBaseName(dir, baseName, ext),
        overwrite: false,
      };
    }

    if (behavior === 'skip') {
      return { action: 'skip', finalBaseName: baseName, overwrite: false };
    }

    // 'ask'
    const decision = await this.askConflictDecision({
      jobId: job.id,
      targetPath: candidatePath,
      fileName: `${baseName}.${ext}`,
    });

    if (decision === 'skip') {
      return { action: 'skip', finalBaseName: baseName, overwrite: false };
    }
    if (decision === 'rename') {
      return {
        action: 'proceed',
        finalBaseName: findUniqueBaseName(dir, baseName, ext),
        overwrite: false,
      };
    }
    return { action: 'proceed', finalBaseName: baseName, overwrite: true };
  }

  private async executeJob(job: DownloadJob): Promise<void> {
    const settings = this.settingsService.get();
    this.cancelledJobs.delete(job.id);
    this.pausedJobs.delete(job.id);

    try {
      fs.mkdirSync(job.finalOutputDir, { recursive: true });
    } catch (err) {
      job.status = 'failed';
      job.error = `Cannot create output folder "${job.finalOutputDir}": ${(err as Error).message}`;
      job.completedAt = new Date().toISOString();
      this.recordHistory(job, 'failed');
      this.emitUpdate();
      return;
    }

    const ext = getExpectedExtension(job.request);

    if (job.request.mode === 'full') {
      await this.executeFullVideoJob(job, settings, ext);
    } else {
      await this.executeClipsJob(job, settings, ext);
    }
  }

  private async executeFullVideoJob(
    job: DownloadJob,
    settings: ReturnType<SettingsService['get']>,
    ext: string
  ): Promise<void> {
    job.status = 'downloading';
    job.processingStatus = null;
    this.emitUpdate();

    const baseName = job.request.sanitizeFilenames
      ? sanitizeWindowsFilename(job.request.title, 'video')
      : job.request.title.trim() || 'video';

    const resolution = await this.resolveTargetFile(job, job.finalOutputDir, baseName, ext);
    if (resolution.action === 'skip') {
      const skippedPath = path.join(job.finalOutputDir, `${resolution.finalBaseName}.${ext}`);
      job.status = 'completed';
      job.overallPercent = 100;
      job.currentFile = skippedPath;
      job.outputPaths = [skippedPath];
      job.processingStatus = 'Skipped (file already exists)';
      job.completedAt = new Date().toISOString();
      this.recordHistory(job, 'completed');
      this.emitUpdate();
      return;
    }

    const expectedPath = path.join(job.finalOutputDir, `${resolution.finalBaseName}.${ext}`);
    job.currentFile = expectedPath;
    this.emitUpdate();

    const result = await runYtDlpDownload({
      settings,
      url: job.request.url,
      platform: job.request.platform,
      outputDir: job.finalOutputDir,
      outputTemplate: `${resolution.finalBaseName}.%(ext)s`,
      quality: job.request.quality,
      audioFormat: job.request.audioFormat,
      section: null,
      overwriteExisting: resolution.overwrite,
      onSpawn: (proc) => {
        this.activeProcs.set(job.id, proc);
      },
      onLog: (line) => this.emitLog(job.id, line),
      onProgress: (info) => {
        if (this.cancelledJobs.has(job.id) || this.pausedJobs.has(job.id)) return;
        if (typeof info.percent === 'number') job.overallPercent = info.percent;
        if (info.speed !== undefined) job.speed = info.speed;
        if (info.eta !== undefined) job.eta = info.eta;
        if (info.destinationPath) job.currentFile = info.destinationPath;
        if (info.isProcessing) {
          job.status = 'processing';
          job.processingStatus = info.statusText ?? 'Processing with FFmpeg...';
        }
        this.emitUpdate();
      },
    });

    this.activeProcs.delete(job.id);

    if (this.cancelledJobs.has(job.id)) {
      job.status = 'cancelled';
      job.speed = '';
      job.eta = '';
      job.completedAt = new Date().toISOString();
      this.recordHistory(job, 'cancelled');
      this.emitUpdate();
      return;
    }

    if (this.pausedJobs.has(job.id)) {
      job.status = 'paused';
      job.speed = '';
      this.emitUpdate();
      return;
    }

    if (result.exitCode === 0) {
      const finalFile = fs.existsSync(expectedPath)
        ? expectedPath
        : result.lastDestination ?? expectedPath;
      job.status = 'completed';
      job.overallPercent = 100;
      job.speed = '';
      job.eta = '';
      job.processingStatus = null;
      job.currentFile = finalFile;
      job.outputPaths = [finalFile];
      job.completedAt = new Date().toISOString();
      this.recordHistory(job, 'completed');
    } else {
      job.status = 'failed';
      job.speed = '';
      job.eta = '';
      job.processingStatus = null;
      job.error = result.errorMessage ?? 'Download failed.';
      job.completedAt = new Date().toISOString();
      this.recordHistory(job, 'failed');
    }

    this.emitUpdate();
  }

  private async executeClipsJob(
    job: DownloadJob,
    settings: ReturnType<SettingsService['get']>,
    ext: string
  ): Promise<void> {
    job.status = 'downloading';
    this.emitUpdate();

    let failedCount = 0;

    for (let i = 0; i < job.request.clips.length; i += 1) {
      if (this.cancelledJobs.has(job.id)) {
        break;
      }

      const clip = job.request.clips[i];
      const clipProg = job.clipsProgress[i];
      clipProg.status = 'downloading';
      this.emitUpdate();

      const rawBase = buildClipBaseFilename(
        clip,
        job.request.includeTimestamps,
        job.request.sanitizeFilenames,
        i
      );

      const resolution = await this.resolveTargetFile(job, job.finalOutputDir, rawBase, ext);
      if (resolution.action === 'skip') {
        const skippedPath = path.join(job.finalOutputDir, `${resolution.finalBaseName}.${ext}`);
        clipProg.status = 'completed';
        clipProg.percent = 100;
        clipProg.outputPath = skippedPath;
        job.outputPaths.push(skippedPath);
        this.recalculateOverallClipProgress(job);
        this.emitUpdate();
        continue;
      }

      const expectedPath = path.join(job.finalOutputDir, `${resolution.finalBaseName}.${ext}`);
      job.currentFile = expectedPath;
      job.status = 'downloading';
      job.processingStatus = `Clip ${i + 1} of ${job.request.clips.length}: ${clip.name}`;
      this.emitUpdate();

      const result = await runYtDlpDownload({
        settings,
        url: job.request.url,
        platform: job.request.platform,
        outputDir: job.finalOutputDir,
        outputTemplate: `${resolution.finalBaseName}.%(ext)s`,
        quality: job.request.quality,
        audioFormat: job.request.audioFormat,
        isCancelled: () => this.cancelledJobs.has(job.id),
        isLive: job.request.isLive,
        section: { startTime: clip.startTime, endTime: clip.endTime },
        overwriteExisting: resolution.overwrite,
        onSpawn: (proc) => {
          this.activeProcs.set(job.id, proc);
        },
        onLog: (line) => this.emitLog(job.id, line),
        onProgress: (info) => {
          if (this.cancelledJobs.has(job.id)) return;
          if (typeof info.percent === 'number') clipProg.percent = info.percent;
          if (info.speed !== undefined) {
            clipProg.speed = info.speed;
            job.speed = info.speed;
          }
          if (info.eta !== undefined) {
            clipProg.eta = info.eta;
            job.eta = info.eta;
          }
          if (info.statusText && !info.isProcessing) {
            job.processingStatus = info.statusText;
          }
          if (info.isProcessing) {
            clipProg.status = 'processing';
            job.status = 'processing';
            job.processingStatus = info.statusText ?? 'Cutting & merging with FFmpeg...';
          }
          this.recalculateOverallClipProgress(job);
          this.emitUpdate();
        },
      });

      this.activeProcs.delete(job.id);

      if (this.cancelledJobs.has(job.id)) {
        clipProg.status = 'cancelled';
        break;
      }

      if (result.exitCode === 0) {
        const finalFile = fs.existsSync(expectedPath)
          ? expectedPath
          : result.lastDestination ?? expectedPath;
        clipProg.status = 'completed';
        clipProg.percent = 100;
        clipProg.speed = '';
        clipProg.eta = '';
        clipProg.outputPath = finalFile;
        job.outputPaths.push(finalFile);
      } else {
        failedCount += 1;
        clipProg.status = 'failed';
        clipProg.speed = '';
        clipProg.eta = '';
        clipProg.error = result.errorMessage ?? 'Clip download failed.';
      }

      this.recalculateOverallClipProgress(job);
      this.emitUpdate();
    }

    if (this.cancelledJobs.has(job.id)) {
      job.status = 'cancelled';
      job.speed = '';
      job.eta = '';
      job.processingStatus = null;
      job.completedAt = new Date().toISOString();
      this.recordHistory(job, 'cancelled');
      this.emitUpdate();
      return;
    }

    job.speed = '';
    job.eta = '';
    job.processingStatus = null;
    job.completedAt = new Date().toISOString();

    if (failedCount === 0) {
      job.status = 'completed';
      job.overallPercent = 100;
      this.recordHistory(job, 'completed');
    } else if (failedCount === job.request.clips.length) {
      job.status = 'failed';
      job.error = job.clipsProgress.find((c) => c.error)?.error ?? 'All clips failed to download.';
      this.recordHistory(job, 'failed');
    } else {
      job.status = 'failed';
      job.error = `${failedCount} of ${job.request.clips.length} clips failed.`;
      this.recordHistory(job, 'failed');
    }

    this.emitUpdate();
  }

  private recalculateOverallClipProgress(job: DownloadJob): void {
    if (job.clipsProgress.length === 0) return;
    const sum = job.clipsProgress.reduce((acc, c) => acc + c.percent, 0);
    job.overallPercent = Math.round((sum / job.clipsProgress.length) * 10) / 10;
  }

  private recordHistory(job: DownloadJob, status: 'completed' | 'failed' | 'cancelled'): void {
    const timestampsSummary =
      job.request.mode === 'clips'
        ? job.request.clips.map((c) => `${c.name} (${c.startTime}-${c.endTime})`).join('; ')
        : null;

    const entry: HistoryEntry = {
      id: job.id,
      title: job.request.title,
      url: job.request.url,
      platform: job.request.platform,
      mode: job.request.mode,
      quality:
        job.request.quality === 'audio'
          ? `Audio (${job.request.audioFormat.toUpperCase()})`
          : job.request.quality,
      timestamps: timestampsSummary,
      outputPath: job.outputPaths[0] ?? job.finalOutputDir,
      createdAt: job.createdAt,
      status,
      error: job.error,
      requestJson: JSON.stringify(job.request),
    };

    try {
      this.historyService.add(entry);
      const win = this.getMainWindow();
      if (win && !win.isDestroyed()) {
        win.webContents.send('history:updated');
      }
    } catch {
      // Non-fatal if history write fails
    }
  }
}
