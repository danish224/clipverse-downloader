import { ChildProcess, spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { AppSettings, AudioFormat, Platform, QualityOption } from '../../shared/types';
import { parseTimestampToSeconds } from '../../shared/validators';
import { mapDownloadError } from './errors';
import { BinaryCheckResult, checkExecutable } from './ffmpeg';

export async function verifyYtDlp(ytDlpPath: string): Promise<BinaryCheckResult> {
  return checkExecutable(ytDlpPath, ['--version'], (out) => {
    const line = out.trim().split(/\r?\n/)[0];
    return line || null;
  });
}

export function updateYtDlp(ytDlpPath: string): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const proc = spawn(ytDlpPath, ['-U'], {
      shell: false,
      windowsHide: true,
    });

    let combined = '';
    proc.stdout.on('data', (d: Buffer) => {
      combined += d.toString('utf-8');
    });
    proc.stderr.on('data', (d: Buffer) => {
      combined += d.toString('utf-8');
    });
    proc.on('error', (err) => {
      resolve({ ok: false, output: `Failed to run yt-dlp -U: ${err.message}` });
    });
    proc.on('close', (code) => {
      resolve({
        ok: code === 0,
        output: combined.trim() || (code === 0 ? 'yt-dlp is up to date.' : `Exited with code ${code}`),
      });
    });
  });
}

export function appendAuthArgs(args: string[], settings: AppSettings): void {
  if (settings.cookiesSource === 'browser' && settings.cookiesBrowser) {
    args.push('--cookies-from-browser', settings.cookiesBrowser);
  } else if (settings.cookiesSource === 'file' && settings.cookiesFilePath) {
    args.push('--cookies', settings.cookiesFilePath);
  }
}

export function buildFormatSelector(quality: QualityOption): string {
  if (quality === 'audio') return 'bestaudio/best';
  const cap = quality === 'best' ? '' : `[height<=${parseInt(quality, 10)}]`;
  return [
    `bestvideo${cap}[vcodec^=avc1][ext=mp4]+bestaudio[ext=m4a]`,
    `bestvideo${cap}[ext=mp4]+bestaudio[ext=m4a]`,
    `bestvideo${cap}+bestaudio`,
    `best${cap}`,
    `bestvideo${cap}`,
    ...(quality === 'best' ? ['bestaudio'] : []),
  ].join('/');
}

export interface YtDlpProgressInfo {
  percent?: number;
  speed?: string;
  eta?: string;
  statusText?: string;
  destinationPath?: string;
  isProcessing?: boolean;
}

const PROGRESS_REGEX =
  /\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?\s*[\d.]+\S+(?:\s+at\s+(\S+))?(?:\s+ETA\s+(\S+))?/i;
const DOWNLOAD_COMPLETE_REGEX = /\[download\]\s+100%\s+of/i;
const DESTINATION_REGEX = /\[download\]\s+Destination:\s+(.+)$/i;
const MERGER_REGEX = /\[Merger\]\s+Merging formats into\s+"?([^"]+)"?$/i;
const EXTRACT_AUDIO_REGEX = /\[ExtractAudio\]\s+Destination:\s+(.+)$/i;
const ALREADY_DOWNLOADED_REGEX = /\[download\]\s+(.+?)\s+has already been downloaded/i;
const FFMPEG_TIME_REGEX = /time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/;
const FFMPEG_SPEED_REGEX = /speed=\s*([\d.]+x)/i;

export function parseYtDlpLine(
  line: string,
  sectionDurationSec = 0
): YtDlpProgressInfo | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  const prog = PROGRESS_REGEX.exec(trimmed);
  if (prog) {
    return {
      percent: Math.min(100, Math.max(0, Number.parseFloat(prog[1]))),
      speed: prog[2] && prog[2] !== 'Unknown' ? prog[2] : undefined,
      eta: prog[3] && prog[3] !== 'Unknown' ? prog[3] : undefined,
    };
  }

  // Parse FFmpeg progress lines emitted during --download-sections
  if (sectionDurationSec > 0) {
    const ffTime = FFMPEG_TIME_REGEX.exec(trimmed);
    if (ffTime) {
      const h = Number.parseInt(ffTime[1], 10);
      const m = Number.parseInt(ffTime[2], 10);
      const s = Number.parseFloat(ffTime[3]);
      const elapsedSec = h * 3600 + m * 60 + s;
      const pct = Math.min(99, Math.max(0, Math.round((elapsedSec / sectionDurationSec) * 1000) / 10));
      const ffSpeed = FFMPEG_SPEED_REGEX.exec(trimmed);
      return {
        percent: pct,
        speed: ffSpeed ? ffSpeed[1] : undefined,
        isProcessing: true,
        statusText: `Cutting & encoding clip (${Math.floor(elapsedSec)}s / ${Math.floor(sectionDurationSec)}s)...`,
      };
    }
  }

  if (trimmed.includes('Downloading 1 time ranges') || trimmed.startsWith('Input #0')) {
    return {
      statusText: 'Connecting to stream & seeking to timestamp...',
    };
  }

  if (DOWNLOAD_COMPLETE_REGEX.test(trimmed)) {
    return { percent: 100, speed: '', eta: '00:00' };
  }

  const dest = DESTINATION_REGEX.exec(trimmed);
  if (dest) {
    return { destinationPath: dest[1].trim() };
  }

  const already = ALREADY_DOWNLOADED_REGEX.exec(trimmed);
  if (already) {
    return { percent: 100, destinationPath: already[1].trim() };
  }

  const merger = MERGER_REGEX.exec(trimmed);
  if (merger) {
    return {
      isProcessing: true,
      statusText: 'Merging video and audio with FFmpeg...',
      destinationPath: merger[1].trim(),
    };
  }

  const extractAudio = EXTRACT_AUDIO_REGEX.exec(trimmed);
  if (extractAudio) {
    return {
      isProcessing: true,
      statusText: 'Converting audio with FFmpeg...',
      destinationPath: extractAudio[1].trim(),
    };
  }

  if (trimmed.startsWith('[ffmpeg]') || trimmed.startsWith('[Fixup') || trimmed.startsWith('[ModifyChapters]')) {
    return {
      isProcessing: true,
      statusText: 'Post-processing with FFmpeg...',
    };
  }

  return null;
}

export function killProcessTree(proc: ChildProcess | null): void {
  if (!proc || !proc.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], {
        shell: false,
        windowsHide: true,
      });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // ignore
  }
}

export interface RunDownloadOptions {
  settings: AppSettings;
  url: string;
  platform: Platform;
  outputDir: string;
  outputTemplate: string; // e.g. "Clip_Name.%(ext)s"
  quality: QualityOption;
  audioFormat: AudioFormat;
  section?: { startTime: string; endTime: string } | null;
  overwriteExisting?: boolean;
  isLive?: boolean;
  isCancelled?: () => boolean;
  onProgress: (info: YtDlpProgressInfo) => void;
  onLog?: (line: string) => void;
  onSpawn: (proc: ChildProcess) => void;
}

interface DownloadResult {
  exitCode: number | null;
  lastDestination: string | null;
  errorMessage: string | null;
  seekFailed?: boolean;
}

export async function runYtDlpDownload(opts: RunDownloadOptions): Promise<DownloadResult> {
  const section = opts.section;
  if (!section) return runDownload(opts);
  const failure = (message: string): DownloadResult => ({
    exitCode: -1, lastDestination: null, errorMessage: message,
  });
  let workDir: string | undefined;
  try {
    workDir = fs.mkdtempSync(path.join(opts.outputDir, '.clipverse-'));
    const temporary = { ...opts, outputDir: workDir, outputTemplate: 'clip.%(ext)s' };
    const result = await runDownload(temporary);
    let clipPath = result.lastDestination;
    if (result.exitCode !== 0) {
      if (!result.seekFailed || opts.isLive || opts.isCancelled?.()) return result;
      opts.onProgress({ statusText: 'Section seeking failed. Downloading the source for a local trim...' });
      const source = await runDownload({ ...temporary, section: null, outputTemplate: 'source.%(ext)s' });
      const inputPath = source.lastDestination;
      if (source.exitCode !== 0 || !inputPath || opts.isCancelled?.()) {
        return failure(source.errorMessage || 'Local trim was interrupted.');
      }
      const ext = opts.quality === 'audio' ? opts.audioFormat : 'mp4';
      const trimmedPath = path.join(workDir, 'trimmed.' + ext);
      clipPath = trimmedPath;
      const duration = parseTimestampToSeconds(section.endTime)! - parseTimestampToSeconds(section.startTime)!;
      opts.onProgress({ isProcessing: true, statusText: 'Trimming the downloaded source with FFmpeg...' });
      await new Promise<void>((resolve, reject) => {
        const proc = spawn(opts.settings.ffmpegPath, [
          '-nostdin', '-v', 'error', '-ss', section.startTime, '-i', inputPath,
          '-t', String(duration), '-map', '0:v:0?', '-map', '0:a:0?', trimmedPath,
        ], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
        opts.onSpawn(proc);
        let error = '';
        proc.stderr.on('data', chunk => { error = (error + chunk).slice(-2000); });
        proc.once('error', reject);
        proc.once('close', code => code === 0 ? resolve() : reject(new Error(error || 'FFmpeg trim failed.')));
      });
    }
    if (!clipPath || !fs.statSync(clipPath).size || opts.isCancelled?.()) return failure('No clip was produced.');
    const ext = path.extname(clipPath).slice(1);
    const target = path.join(opts.outputDir, opts.outputTemplate.replace('%(ext)s', ext));
    if (opts.overwriteExisting) fs.renameSync(clipPath, target);
    else fs.copyFileSync(clipPath, target, fs.constants.COPYFILE_EXCL);
    return { exitCode: 0, lastDestination: target, errorMessage: null };
  } catch (error) {
    return failure((error as Error).message);
  } finally {
    if (workDir) await fs.promises.rm(workDir, { recursive: true, force: true, maxRetries: 3 })
      .catch(error => opts.onLog?.(String(error)));
  }
}

function runDownload(opts: RunDownloadOptions): Promise<DownloadResult> {
  return new Promise((resolve) => {
    const args: string[] = [
      '--no-playlist',
      '--newline',
      '--print', 'after_move:clipverse-path:%(filepath)s',
      '--no-quiet',
      '--progress',
      '--retries',
      String(opts.settings.networkRetries),
      '--fragment-retries',
      String(opts.settings.fragmentRetries),
    ];

    if (path.isAbsolute(opts.settings.ffmpegPath)) {
      args.push('--ffmpeg-location', opts.settings.ffmpegPath);
    }

    if (opts.settings.proxyUrl) {
      args.push('--proxy', opts.settings.proxyUrl);
    }

    appendAuthArgs(args, opts.settings);

    if (opts.settings.verboseLogging) {
      args.push('--verbose');
    }

    if (opts.overwriteExisting) {
      args.push('--force-overwrites');
    }

    const formatSelector = buildFormatSelector(opts.quality);
    args.push('-f', formatSelector);

    if (opts.quality === 'audio') {
      args.push('-x', '--audio-format', opts.audioFormat, '--audio-quality', '0');
    } else {
      args.push('--merge-output-format', 'mp4', '--remux-video', 'mp4');
    }

    let sectionDurationSec = 0;
    if (opts.section) {
      args.push('--download-sections', `*${opts.section.startTime}-${opts.section.endTime}`);
      args.push('--force-keyframes-at-cuts');
      args.push('--downloader-args', 'ffmpeg:-nostdin -reconnect 1 -reconnect_streamed 1 -reconnect_delay_max 5');
      const startSec = parseTimestampToSeconds(opts.section.startTime) ?? 0;
      const endSec = parseTimestampToSeconds(opts.section.endTime) ?? 0;
      sectionDurationSec = Math.max(0, endSec - startSec);
    }

    args.push('-P', opts.outputDir);
    args.push('-o', opts.outputTemplate);
    args.push(opts.url);

    const proc = spawn(opts.settings.ytDlpPath, args, {
      shell: false,
      windowsHide: true,
    });

    opts.onSpawn(proc);

    let stderrBuf = '';
    let lastDestination: string | null = null;
    let stdoutRemainder = '';
    let stderrRemainder = '';

    const handleLine = (line: string, isErr: boolean) => {
      if (opts.onLog) opts.onLog(line);
      if (line.startsWith('clipverse-path:')) {
        lastDestination = line.slice('clipverse-path:'.length);
        return;
      }
      if (isErr) {
        stderrBuf += line + '\n';
      }
      const parsed = parseYtDlpLine(line, sectionDurationSec);
      if (parsed) {
        if (parsed.destinationPath) {
          lastDestination = parsed.destinationPath;
        }
        opts.onProgress(parsed);
      }
    };

    proc.stdout.on('data', (chunk: Buffer) => {
      stdoutRemainder += chunk.toString('utf-8');
      const lines = stdoutRemainder.split(/\r?\n|\r/);
      stdoutRemainder = lines.pop() ?? '';
      for (const l of lines) handleLine(l, false);
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderrRemainder += chunk.toString('utf-8');
      const lines = stderrRemainder.split(/\r?\n|\r/);
      stderrRemainder = lines.pop() ?? '';
      for (const l of lines) handleLine(l, true);
    });

    proc.on('error', (err) => {
      resolve({
        exitCode: -1,
        lastDestination,
        errorMessage: mapDownloadError(err.message, opts.platform),
      });
    });

    proc.on('close', (code) => {
      if (stdoutRemainder) handleLine(stdoutRemainder, false);
      if (stderrRemainder) handleLine(stderrRemainder, true);

      if (code === 0) {
        resolve({ exitCode: 0, lastDestination, errorMessage: null });
      } else {
        resolve({
          exitCode: code,
          seekFailed: /seek|time ranges?|partial download|download.sections|ffmpeg exited with code|unable to cut/i.test(stderrBuf),
          lastDestination,
          errorMessage: mapDownloadError(stderrBuf || `yt-dlp exited with code ${code}`, opts.platform),
        });
      }
    });
  });
}
