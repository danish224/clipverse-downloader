import { Platform } from '../../shared/types';

export function mapDownloadError(rawStderr: string, platform: Platform = 'unknown'): string {
  const lower = rawStderr.toLowerCase();

  if (lower.includes('ffmpeg') && (lower.includes('not found') || lower.includes('not installed') || lower.includes('enoent'))) {
    return 'FFmpeg is missing or could not be executed. Please configure a valid ffmpeg.exe path in Settings.';
  }

  if (
    lower.includes('unsupported url') ||
    lower.includes('no video formats found')
  ) {
    return 'Unsupported URL or no downloadable media found by yt-dlp.';
  }

  if (lower.includes('private video') || lower.includes('this video is private')) {
    return 'This video is private and cannot be accessed without authorization.';
  }

  if (
    lower.includes('could not copy chrome cookie database') ||
    lower.includes('failed to decrypt') ||
    lower.includes('dpapi') ||
    (lower.includes('cookie') && lower.includes('permission denied'))
  ) {
    return 'Could not read cookies from your browser (Chrome/Edge locks cookies while running). Close the browser completely, switch to Firefox, or use an exported cookies.txt file in Settings.';
  }

  if (lower.includes('sign in to confirm your age') || lower.includes('age-restricted') || lower.includes('age gate')) {
    return 'This video is age-restricted and requires an age-verified account. Configure your browser cookies or cookies.txt in Settings to access authorized content.';
  }

  if (lower.includes('sign in') || lower.includes('login required') || lower.includes('cookies') || lower.includes('authentication')) {
    return 'Login is required to access this video. Clipverse does not bypass authentication walls.';
  }

  if (lower.includes('not available in your country') || lower.includes('geo-restricted') || lower.includes('blocked it in your country')) {
    return 'This video is geographically restricted in your region.';
  }

  if (lower.includes('video unavailable') || lower.includes('this video is unavailable') || lower.includes('has been removed')) {
    return 'This video is unavailable or has been removed by the uploader.';
  }

  if (platform.toLowerCase().startsWith('twitch') && (lower.includes('404') || lower.includes('expired') || lower.includes('vod') && lower.includes('not found'))) {
    return 'This Twitch VOD has expired or is no longer available (Twitch deletes past broadcasts after their retention period).';
  }

  if (platform.toLowerCase().startsWith('kick') && (lower.includes('403') || lower.includes('cloudflare') || lower.includes('kick') || lower.includes('unable to extract'))) {
    return 'Kick extraction failed. Kick may have updated its API or rate-limited the request. Try updating yt-dlp in Settings.';
  }

  if (platform.toLowerCase().startsWith('youtube') && (lower.includes('unable to extract') || lower.includes('signature') || lower.includes('nsig'))) {
    return 'YouTube extraction failed. YouTube frequently updates its player; try clicking "Update yt-dlp" in Settings.';
  }

  if (lower.includes('requested format is not available') || lower.includes('format is not available')) {
    return 'The requested video quality/format is not available for this video. Please select an available resolution.';
  }

  if (lower.includes('no space left') || lower.includes('enospc') || lower.includes('not enough space')) {
    return 'Insufficient disk space in the selected output directory.';
  }

  if (
    lower.includes('timed out') ||
    lower.includes('connection reset') ||
    lower.includes('network is unreachable') ||
    lower.includes('name or service not known') ||
    lower.includes('getaddrinfo') ||
    lower.includes('ssl') ||
    lower.includes('http error 5')
  ) {
    return 'Network interruption occurred while downloading. Check your internet connection and retry.';
  }

  if (lower.includes('enoent') && lower.includes('yt-dlp')) {
    return 'yt-dlp executable was not found. Please verify its path in Settings.';
  }

  // Return a concise cleaned-up error line from stderr
  const errorLines = rawStderr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('ERROR:') || l.length > 0);

  const lastError = errorLines.reverse().find((l) => l.startsWith('ERROR:')) ?? errorLines[0];
  return lastError ? lastError.replace(/^ERROR:\s*/i, '') : 'An unexpected error occurred during download.';
}
