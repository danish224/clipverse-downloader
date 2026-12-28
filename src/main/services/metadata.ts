import { spawn } from 'child_process';
import { AppSettings, VideoFormatInfo, VideoMetadata } from '../../shared/types';
import {
  detectPlatformHint,
  formatSecondsToTimestamp,
  isShortClipUrl,
  isValidHttpUrl,
} from '../../shared/validators';
import { mapDownloadError } from './errors';
import { appendAuthArgs } from './ytdlp';

interface RawYtDlpFormat {
  format_id?: string;
  ext?: string;
  resolution?: string;
  width?: number | null;
  height?: number | null;
  fps?: number | null;
  vcodec?: string;
  acodec?: string;
  filesize?: number | null;
  filesize_approx?: number | null;
  tbr?: number | null;
}

interface RawYtDlpJson extends RawYtDlpFormat {
  id?: string;
  title?: string;
  uploader?: string;
  channel?: string;
  uploader_id?: string;
  channel_url?: string;
  uploader_url?: string;
  duration?: number;
  thumbnail?: string;
  is_live?: boolean;
  extractor?: string;
  extractor_key?: string;
  formats?: RawYtDlpFormat[];
}

export function fetchVideoMetadata(
  rawUrl: string,
  settings: AppSettings
): Promise<VideoMetadata> {
  return new Promise((resolve, reject) => {
    const trimmedUrl = rawUrl.trim();
    if (!isValidHttpUrl(trimmedUrl)) {
      reject(new Error('Please enter a valid http:// or https:// video URL.'));
      return;
    }

    const platform = detectPlatformHint(trimmedUrl);
    const clipCheck = isShortClipUrl(trimmedUrl, platform.toLowerCase());

    const args: string[] = [
      '--dump-single-json',
      '--no-playlist',
      '--skip-download',
      '--no-warnings',
    ];

    if (settings.proxyUrl) {
      args.push('--proxy', settings.proxyUrl);
    }

    appendAuthArgs(args, settings);

    args.push(trimmedUrl);

    const proc = spawn(settings.ytDlpPath, args, {
      shell: false,
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          proc.kill();
        } catch {
          // ignore
        }
        reject(new Error('Metadata extraction timed out. Check your network connection or try again.'));
      }
    }, 45000);

    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });

    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(mapDownloadError(err.message, platform)));
    });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (code !== 0) {
        reject(new Error(mapDownloadError(stderr || `Metadata fetch exited with code ${code}`, platform)));
        return;
      }

      try {
        const json = JSON.parse(stdout) as RawYtDlpJson;
        const duration = typeof json.duration === 'number' && Number.isFinite(json.duration)
          ? Math.max(0, Math.floor(json.duration))
          : 0;

        const rawFormats = Array.isArray(json.formats) && json.formats.length
          ? json.formats.filter(f => f && typeof f === 'object')
          : [json];
        const audioOnly = rawFormats.length > 0 && rawFormats.every(f => f.vcodec === 'none')
          && rawFormats.some(f => f.acodec !== 'none');
        const formats: VideoFormatInfo[] = rawFormats.map((f) => {
          const vcodec = f.vcodec ?? 'none';
          const acodec = f.acodec ?? 'none';
          const hasVideo = vcodec !== 'none' || Boolean(f.height);
          const hasAudio = acodec !== 'none' && Boolean(acodec);
          const height = typeof f.height === 'number' ? f.height : null;
          const width = typeof f.width === 'number' ? f.width : null;

          return {
            formatId: f.format_id ?? '',
            ext: f.ext ?? 'unknown',
            resolution: f.resolution ?? (height ? `${height}p` : hasVideo ? 'video' : audioOnly ? 'audio only' : 'default stream'),
            width,
            height,
            fps: typeof f.fps === 'number' ? f.fps : null,
            vcodec,
            acodec,
            filesize: f.filesize ?? f.filesize_approx ?? null,
            tbr: typeof f.tbr === 'number' ? f.tbr : null,
            hasVideo,
            hasAudio,
          };
        });

        const heightSet = new Set<number>();
        for (const f of formats) {
          if (f.hasVideo && f.height && f.height > 0) {
            heightSet.add(f.height);
          }
        }
        const availableHeights = Array.from(heightSet).sort((a, b) => b - a);

        const extractor = [json.extractor_key, json.extractor].find(name => typeof name === 'string' && name.trim()) || platform;
        resolve({
          url: trimmedUrl,
          platform: extractor,
          audioOnly,
          id: json.id ?? '',
          title: json.title ?? 'Untitled Video',
          uploader: json.channel ?? json.uploader ?? json.uploader_id ?? 'Unknown Creator',
          channelUrl: json.channel_url ?? json.uploader_url ?? null,
          duration,
          durationString: duration > 0 ? formatSecondsToTimestamp(duration) : (json.is_live ? 'LIVE' : 'Unknown'),
          thumbnail: json.thumbnail ?? null,
          isLive: Boolean(json.is_live),
          isShortClip: clipCheck.isClip,
          clipNote: clipCheck.note,
          availableHeights,
          formats,
          extractor,
        });
      } catch {
        reject(new Error('Failed to parse video metadata returned by yt-dlp.'));
      }
    });
  });
}
