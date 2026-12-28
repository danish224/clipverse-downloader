import { ClipRange, Platform, QualityOption } from './types';

const platformDomains: Record<string, string[]> = {
  YouTube: ['youtube.com', 'youtu.be'], Twitch: ['twitch.tv'], Kick: ['kick.com'],
  TikTok: ['tiktok.com'], Instagram: ['instagram.com'], 'X/Twitter': ['x.com', 'twitter.com'],
  Facebook: ['facebook.com', 'fb.watch'], Reddit: ['reddit.com', 'redd.it'],
  Vimeo: ['vimeo.com'], SoundCloud: ['soundcloud.com'], Dailymotion: ['dailymotion.com', 'dai.ly'],
  Rumble: ['rumble.com'],
};

export function detectPlatformHint(rawUrl: string): string {
  if (!rawUrl.trim()) return 'Ready to Fetch';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return 'Invalid URL';
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return 'Use HTTP or HTTPS';
  const host = parsed.hostname.toLowerCase();
  for (const [name, domains] of Object.entries(platformDomains)) {
    if (domains.some(domain => host === domain || host.endsWith(`.${domain}`))) return name;
  }
  return 'Auto-Detect (yt-dlp)';
}

export function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isShortClipUrl(rawUrl: string, platform: Platform): { isClip: boolean; note: string | null } {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (platform === 'twitch') {
      if (host.startsWith('clips.twitch.tv') || path.includes('/clip/')) {
        return {
          isClip: true,
          note: 'This is a short Twitch clip rather than a full VOD. Timestamp clipping may be unnecessary or limited to its short duration.',
        };
      }
    }

    if (platform === 'kick') {
      if (path.includes('/clips/') || parsed.searchParams.has('clip')) {
        return {
          isClip: true,
          note: 'This appears to be a short Kick clip rather than a full VOD. Timestamp clipping is best suited for full Kick VODs (/video/...).',
        };
      }
    }

    if (platform === 'youtube') {
      if (path.startsWith('/shorts/')) {
        return {
          isClip: true,
          note: 'This is a YouTube Short. Full video mode is usually best for Shorts, though timestamp ranges still work.',
        };
      }
    }
  } catch {
    // ignore
  }
  return { isClip: false, note: null };
}

const TIMESTAMP_REGEX = /^(\d{2,}):([0-5]\d):([0-5]\d)$/;

export function parseTimestampToSeconds(ts: string): number | null {
  const trimmed = ts.trim();
  const match = TIMESTAMP_REGEX.exec(trimmed);
  if (!match) return null;

  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  const seconds = Number.parseInt(match[3], 10);

  if (Number.isNaN(hours) || Number.isNaN(minutes) || Number.isNaN(seconds)) {
    return null;
  }
  if (hours < 0 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
    return null;
  }

  return hours * 3600 + minutes * 60 + seconds;
}

export function formatSecondsToTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [
    String(hours).padStart(2, '0'),
    String(minutes).padStart(2, '0'),
    String(seconds).padStart(2, '0'),
  ].join(':');
}

export function validateClipRange(
  clip: ClipRange,
  videoDurationSeconds: number
): string | null {
  if (!clip.name.trim()) {
    return 'Clip name cannot be empty.';
  }

  if (!clip.startTime.trim() || !clip.endTime.trim()) {
    return 'Start and end timestamps are required.';
  }

  if (clip.startTime.includes('-') || clip.endTime.includes('-')) {
    return 'Negative timestamps are not allowed.';
  }

  const startSec = parseTimestampToSeconds(clip.startTime);
  if (startSec === null) {
    return 'Start time must use HH:MM:SS format (e.g. 00:12:40).';
  }

  const endSec = parseTimestampToSeconds(clip.endTime);
  if (endSec === null) {
    return 'End time must use HH:MM:SS format (e.g. 00:13:18).';
  }

  if (startSec >= endSec) {
    return 'Start time must be strictly less than end time.';
  }

  if (videoDurationSeconds > 0) {
    if (startSec >= videoDurationSeconds) {
      return `Start time (${clip.startTime}) exceeds video duration (${formatSecondsToTimestamp(videoDurationSeconds)}).`;
    }
    if (endSec > videoDurationSeconds) {
      return `End time (${clip.endTime}) exceeds video duration (${formatSecondsToTimestamp(videoDurationSeconds)}).`;
    }
  }

  return null;
}

const WINDOWS_INVALID_CHARS = /[<>:"/\\|?*\x00-\x1F]/g;
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export function sanitizeWindowsFilename(name: string, fallback = 'clip'): string {
  let cleaned = name
    .trim()
    .replace(/\s+/g, '_')
    .replace(WINDOWS_INVALID_CHARS, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+|[._]+$/g, '');

  if (!cleaned || WINDOWS_RESERVED_NAMES.test(cleaned)) {
    cleaned = fallback;
  }

  // Keep filename reasonable for Windows MAX_PATH
  if (cleaned.length > 120) {
    cleaned = cleaned.slice(0, 120).replace(/[._]+$/g, '');
  }

  return cleaned || fallback;
}

export function buildClipBaseFilename(
  clip: ClipRange,
  includeTimestamps: boolean,
  sanitize: boolean,
  index: number
): string {
  const rawName = clip.name.trim() || `Clip_${index + 1}`;
  const base = sanitize ? sanitizeWindowsFilename(rawName, `Clip_${index + 1}`) : rawName;

  if (!includeTimestamps) {
    return base;
  }

  const startSlug = clip.startTime.trim().replace(/:/g, '-');
  const endSlug = clip.endTime.trim().replace(/:/g, '-');
  return `${base}_${startSlug}_to_${endSlug}`;
}

export function qualityToHeight(quality: QualityOption): number | null {
  switch (quality) {
    case '2160p':
      return 2160;
    case '1440p':
      return 1440;
    case '1080p':
      return 1080;
    case '720p':
      return 720;
    case '480p':
      return 480;
    case '360p':
      return 360;
    default:
      return null;
  }
}

export function getNextLowerAvailableQuality(
  requested: QualityOption,
  availableHeights: number[]
): QualityOption | null {
  const reqHeight = qualityToHeight(requested);
  if (!reqHeight || availableHeights.length === 0) return null;

  const heights = [2160, 1440, 1080, 720, 480, 360];
  const cap = heights.find(h => h < reqHeight && availableHeights.includes(h));
  return cap ? `${cap}p` as QualityOption : 'best';
}
