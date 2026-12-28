const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { runYtDlpDownload, killProcessTree } = require('../dist/main/main/services/ytdlp.js');
const { buildClipBaseFilename } = require('../dist/main/shared/validators.js');

const TEST_DIR = path.join(__dirname, '..', 'test-output');

const settings = {
  ytDlpPath: 'yt-dlp',
  ffmpegPath: 'ffmpeg',
  defaultOutputDir: TEST_DIR,
  defaultQuality: 'best',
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

const TEST_URL = 'https://www.youtube.com/watch?v=jNQXAC9IVRw';

function cleanTestDir() {
  if (fs.existsSync(TEST_DIR)) {
    fs.rmSync(TEST_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(TEST_DIR, { recursive: true });
}

function probeDuration(filePath) {
  const res = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf-8' }
  );
  return Number.parseFloat((res.stdout || '0').trim());
}

async function main() {
  cleanTestDir();

  // 1. Multiple timestamp clips from one video
  console.log('--- Testing Multiple Timestamp Clips ---');
  const clips = [
    { id: 'c1', name: 'Zoo Intro', startTime: '00:00:01', endTime: '00:00:05' },
    { id: 'c2', name: 'Elephants Part', startTime: '00:00:08', endTime: '00:00:13' },
  ];

  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const base = buildClipBaseFilename(clip, true, true, i);
    let lastPct = 0;
    const res = await runYtDlpDownload({
      settings,
      url: TEST_URL,
      platform: 'youtube',
      outputDir: TEST_DIR,
      outputTemplate: `${base}.%(ext)s`,
      quality: 'best',
      audioFormat: 'mp3',
      section: { startTime: clip.startTime, endTime: clip.endTime },
      onSpawn: () => {},
      onProgress: (p) => {
        if (typeof p.percent === 'number') lastPct = p.percent;
      },
    });
    assert.strictEqual(res.exitCode, 0, `Clip ${i + 1} failed: ${res.errorMessage}`);
    const outFile = path.join(TEST_DIR, `${base}.mp4`);
    assert.ok(fs.existsSync(outFile), `Expected output MP4 missing: ${outFile}`);
    const dur = probeDuration(outFile);
    console.log(`Clip ${i + 1} (${outFile}): duration=${dur.toFixed(2)}s, lastPct=${lastPct}%`);
    assert.ok(dur > 1.5 && dur < 8, `Unexpected clip duration: ${dur}`);
  }

  // 2. Full Video Download
  console.log('--- Testing Full Video Download ---');
  const fullRes = await runYtDlpDownload({
    settings,
    url: TEST_URL,
    platform: 'youtube',
    outputDir: TEST_DIR,
    outputTemplate: 'Me_at_the_zoo_full.%(ext)s',
    quality: '360p',
    audioFormat: 'mp3',
    section: null,
    onSpawn: () => {},
    onProgress: () => {},
  });
  assert.strictEqual(fullRes.exitCode, 0, `Full video failed: ${fullRes.errorMessage}`);
  const fullFile = path.join(TEST_DIR, 'Me_at_the_zoo_full.mp4');
  assert.ok(fs.existsSync(fullFile), 'Full video MP4 missing');
  console.log('Full video duration:', probeDuration(fullFile).toFixed(2) + 's');

  // 3. Audio-only Download (MP3)
  console.log('--- Testing Audio-Only (MP3) Download ---');
  const audioRes = await runYtDlpDownload({
    settings,
    url: TEST_URL,
    platform: 'youtube',
    outputDir: TEST_DIR,
    outputTemplate: 'Me_at_the_zoo_audio.%(ext)s',
    quality: 'audio',
    audioFormat: 'mp3',
    section: null,
    onSpawn: () => {},
    onProgress: () => {},
  });
  assert.strictEqual(audioRes.exitCode, 0, `Audio download failed: ${audioRes.errorMessage}`);
  const audioFile = path.join(TEST_DIR, 'Me_at_the_zoo_audio.mp3');
  assert.ok(fs.existsSync(audioFile), 'Audio MP3 missing');
  console.log('Audio MP3 size:', fs.statSync(audioFile).size, 'bytes');

  // 4. Unsupported URL Error
  console.log('--- Testing Unsupported URL Error ---');
  const badRes = await runYtDlpDownload({
    settings,
    url: 'https://example.com/not-a-video',
    platform: 'unknown',
    outputDir: TEST_DIR,
    outputTemplate: 'bad.%(ext)s',
    quality: 'best',
    audioFormat: 'mp3',
    section: null,
    onSpawn: () => {},
    onProgress: () => {},
  });
  assert.notStrictEqual(badRes.exitCode, 0);
  console.log('Unsupported URL mapped error:', badRes.errorMessage);
  assert.ok(badRes.errorMessage.includes('Unsupported URL'));

  // 5. Cancellation test
  console.log('--- Testing Download Cancellation ---');
  let spawnedProc = null;
  const cancelPromise = runYtDlpDownload({
    settings,
    url: TEST_URL,
    platform: 'youtube',
    outputDir: TEST_DIR,
    outputTemplate: 'cancelled_test.%(ext)s',
    quality: 'best',
    audioFormat: 'mp3',
    section: null,
    onSpawn: (proc) => {
      spawnedProc = proc;
      setTimeout(() => killProcessTree(spawnedProc), 300);
    },
    onProgress: () => {},
  });
  const cancelRes = await cancelPromise;
  console.log('Cancellation exit code:', cancelRes.exitCode);
  assert.notStrictEqual(cancelRes.exitCode, 0);

  // Clean up test output
  cleanTestDir();
  fs.rmdirSync(TEST_DIR);
  console.log('ALL STAGE 3-6 INTEGRATION TESTS PASSED!');
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
