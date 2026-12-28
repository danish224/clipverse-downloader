const assert = require('assert');
const { verifyYtDlp } = require('../dist/main/main/services/ytdlp.js');
const { verifyFfmpeg } = require('../dist/main/main/services/ffmpeg.js');
const { fetchVideoMetadata } = require('../dist/main/main/services/metadata.js');
const { mapDownloadError } = require('../dist/main/main/services/errors.js');
const {
  detectPlatformHint,
  validateClipRange,
  sanitizeWindowsFilename,
  buildClipBaseFilename,
} = require('../dist/main/shared/validators.js');

async function main() {
  console.log('--- Stage 2: Binary Detection & Validators ---');
  const yt = await verifyYtDlp('yt-dlp');
  console.log('yt-dlp:', yt);
  assert.strictEqual(yt.exists, true);
  assert.strictEqual(yt.executable, true);
  assert.ok(yt.version);

  const ff = await verifyFfmpeg('ffmpeg');
  console.log('ffmpeg:', ff.ffmpeg);
  console.log('ffprobe:', ff.ffprobe);
  assert.strictEqual(ff.ffmpeg.exists, true);
  assert.strictEqual(ff.ffmpeg.executable, true);
  assert.strictEqual(ff.ffprobe.exists, true);
  assert.strictEqual(ff.ffprobe.executable, true);

  const missingFf = await verifyFfmpeg('missing-ffmpeg');
  assert.strictEqual(missingFf.ffmpeg.exists, false);
  assert.strictEqual(missingFf.ffmpeg.executable, false);
  console.log('Missing FFmpeg check passed:', missingFf.ffmpeg.error);

  assert.strictEqual(detectPlatformHint('https://www.youtube.com/watch?v=aqz-KE-bpKQ'), 'YouTube');
  assert.strictEqual(detectPlatformHint('https://youtu.be/aqz-KE-bpKQ'), 'YouTube');
  assert.strictEqual(detectPlatformHint('https://www.twitch.tv/videos/123456789'), 'Twitch');
  assert.strictEqual(detectPlatformHint('https://kick.com/streamer/videos/abc'), 'Kick');
  assert.strictEqual(detectPlatformHint('https://example.com/video'), 'Auto-Detect (yt-dlp)');

  assert.strictEqual(detectPlatformHint('bad url'), 'Invalid URL');
  assert.strictEqual(detectPlatformHint('ftp://example.org'), 'Use HTTP or HTTPS');
  assert.strictEqual(detectPlatformHint('https://m.tiktok.com/video'), 'TikTok');
  assert.strictEqual(detectPlatformHint('https://youtube.com.example.org'), 'Auto-Detect (yt-dlp)');

  // Timestamp validation tests
  assert.ok(validateClipRange({ id: '1', name: 'Bad', startTime: '00:05:00', endTime: '00:02:00' }, 600));
  assert.ok(validateClipRange({ id: '2', name: 'Bad', startTime: '-00:01:00', endTime: '00:02:00' }, 600));
  assert.ok(validateClipRange({ id: '3', name: 'Bad', startTime: '00:01:00', endTime: '00:15:00' }, 600));
  assert.strictEqual(validateClipRange({ id: '4', name: 'Good', startTime: '00:01:00', endTime: '00:01:30' }, 600), null);

  assert.strictEqual(sanitizeWindowsFilename('GTA: Funny / Moment?*'), 'GTA_Funny_Moment');
  assert.strictEqual(
    buildClipBaseFilename({ id: '1', name: 'GTA Funny Moment', startTime: '00:12:40', endTime: '00:13:18' }, true, true, 0),
    'GTA_Funny_Moment_00-12-40_to_00-13-18'
  );

  // Error mapping
  assert.ok(mapDownloadError('ERROR: Unsupported URL: https://foo.bar', 'unknown').includes('Unsupported URL'));
  assert.ok(mapDownloadError('ERROR: Video unavailable', 'youtube').includes('unavailable'));

  console.log('--- Fetching Real Metadata (Big Buck Bunny CC) ---');
  const settings = {
    ytDlpPath: 'yt-dlp',
    ffmpegPath: 'ffmpeg',
    defaultOutputDir: require('os').tmpdir(),
    defaultQuality: '1080p',
    defaultAudioFormat: 'mp3',
    includeTimestampsInFilename: true,
    sanitizeFilenames: true,
    createSubfolderPerVideo: true,
    existingFileBehavior: 'rename',
    theme: 'dark',
    networkRetries: 3,
    fragmentRetries: 3,
    concurrentDownloads: 1,
    proxyUrl: '',
    verboseLogging: false,
  };

  const meta = await fetchVideoMetadata('https://www.youtube.com/watch?v=jNQXAC9IVRw', settings);
  console.log('Title:', meta.title);
  console.log('Uploader:', meta.uploader);
  console.log('Duration:', meta.durationString, `(${meta.duration}s)`);
  console.log('Available Heights:', meta.availableHeights);
  assert.ok(meta.title.includes('Me at the zoo'));
  assert.ok(meta.duration > 10);
  assert.ok(meta.availableHeights.length > 0);

  console.log('ALL STAGE 2 CHECKS PASSED!');
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
