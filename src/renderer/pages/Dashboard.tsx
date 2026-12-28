import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FolderOpen,
  FolderPlus,
  Loader2,
  RotateCcw,
  Scissors,
  Search,
  Video,
} from 'lucide-react';
import {
  AppSettings,
  AudioFormat,
  BinaryStatus,
  ClipRange,
  DownloadJob,
  DownloadMode,
  QualityOption,
  VideoMetadata,
} from '../../shared/types';
import {
  buildClipBaseFilename,
  detectPlatformHint,
  getNextLowerAvailableQuality,
  isValidHttpUrl,
  qualityToHeight,
  sanitizeWindowsFilename,
  validateClipRange,
} from '../../shared/validators';
import { ClipListEditor } from '../components/ClipListEditor';
import { PlatformBadge } from '../components/PlatformBadge';
import { ProgressBar } from '../components/ProgressBar';
import { VideoPreviewCard } from '../components/VideoPreviewCard';

interface DashboardProps {
  settings: AppSettings;
  binaryStatus: BinaryStatus | null;
  latestJob: DownloadJob | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onGoToSettings: () => void;
  onGoToQueue: () => void;
  onJobStarted: (job: DownloadJob) => void;
}

const QUALITY_OPTIONS: { value: QualityOption; label: string }[] = [
  { value: 'best', label: 'Best Available' },
  { value: '2160p', label: '4K (2160p)' },
  { value: '1440p', label: '1440p (QHD)' },
  { value: '1080p', label: '1080p (Full HD)' },
  { value: '720p', label: '720p (HD)' },
  { value: '480p', label: '480p (SD)' },
  { value: '360p', label: '360p' },
  { value: 'audio', label: 'Audio Only' },
];

function createEmptyClip(index: number): ClipRange {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `Clip ${index}`,
    startTime: '00:00:00',
    endTime: '00:00:30',
  };
}

export const Dashboard: React.FC<DashboardProps> = ({
  settings,
  binaryStatus,
  latestJob,
  onUpdateSettings,
  onGoToSettings,
  onGoToQueue,
  onJobStarted,
}) => {
  const [url, setUrl] = useState('');
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);

  const [mode, setMode] = useState<DownloadMode>('clips');
  const [preferredQuality, setQuality] = useState<QualityOption>(settings.defaultQuality);
  const [audioFormat, setAudioFormat] = useState<AudioFormat>(settings.defaultAudioFormat);
  const [outputDir, setOutputDir] = useState<string>(settings.defaultOutputDir);
  const [createSubfolder, setCreateSubfolder] = useState<boolean>(settings.createSubfolderPerVideo);
  const [includeTimestamps, setIncludeTimestamps] = useState<boolean>(
    settings.includeTimestampsInFilename
  );
  const [sanitizeFilenames, setSanitizeFilenames] = useState<boolean>(settings.sanitizeFilenames);

  const [clips, setClips] = useState<ClipRange[]>([createEmptyClip(1)]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const quality = metadata?.audioOnly
    ? 'audio'
    : metadata && !metadata.availableHeights.length && preferredQuality !== 'audio'
      ? 'best'
      : preferredQuality;
  const detectedPlatform = useMemo(() => detectPlatformHint(url), [url]);

  const binariesMissing =
    binaryStatus !== null &&
    (!binaryStatus.ytDlp.executable || !binaryStatus.ffmpeg.executable);

  // Check if selected resolution is unavailable in fetched metadata
  const unavailableResolutionFallback = useMemo(() => {
    if (!metadata || quality === 'best' || quality === 'audio') return null;
    if (metadata.availableHeights.length === 0) return null;
    const reqHeight = qualityToHeight(quality);
    if (!reqHeight) return null;
    const maxAvail = Math.max(...metadata.availableHeights);
    if (reqHeight > maxAvail) {
      return getNextLowerAvailableQuality(quality, metadata.availableHeights);
    }
    return null;
  }, [metadata, quality]);

  const finalOutputPreview = useMemo(() => {
    const baseDir = outputDir.trim() || settings.defaultOutputDir;
    if (!metadata) return baseDir;
    if (mode === 'clips' && createSubfolder) {
      const folder = sanitizeFilenames
        ? sanitizeWindowsFilename(metadata.title, 'Video_Clips')
        : metadata.title.trim() || 'Video_Clips';
      return `${baseDir}\\${folder}`;
    }
    return baseDir;
  }, [outputDir, settings.defaultOutputDir, metadata, mode, createSubfolder, sanitizeFilenames]);

  const firstClipPreviewName = useMemo(() => {
    if (mode !== 'clips' || clips.length === 0) return null;
    const ext = quality === 'audio' ? audioFormat : 'mp4';
    return `${buildClipBaseFilename(clips[0], includeTimestamps, sanitizeFilenames, 0)}.${ext}`;
  }, [mode, clips, quality, audioFormat, includeTimestamps, sanitizeFilenames]);

  const handleFetchInfo = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isValidHttpUrl(url)) {
      setFetchError('Enter an HTTP or HTTPS video URL.');
      return;
    }

    setFetching(true);
    setFetchError(null);
    setSubmitError(null);
    try {
      const info = await window.clipverse.fetchMetadata(url.trim());
      setMetadata(info);
    } catch (err) {
      setMetadata(null);
      const raw = (err as Error).message || 'Failed to fetch video metadata.';
      setFetchError(raw.replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/i, ''));
    } finally {
      setFetching(false);
    }
  };

  const handleBrowseFolder = async () => {
    const picked = await window.clipverse.browseFolder(outputDir || settings.defaultOutputDir);
    if (picked) {
      setOutputDir(picked);
      await onUpdateSettings({ defaultOutputDir: picked });
    }
  };

  const handleOpenFolder = async () => {
    await window.clipverse.openFolder(finalOutputPreview);
  };

  const handleStartDownload = async () => {
    if (!metadata) return;
    setSubmitError(null);

    if (unavailableResolutionFallback) {
      setSubmitError(
        `Requested quality (${quality}) is not available for this video. Please select ${unavailableResolutionFallback} or an available resolution.`
      );
      return;
    }

    if (mode === 'clips') {
      if (clips.length === 0) {
        setSubmitError('Please add at least one timestamp clip.');
        return;
      }
      for (let i = 0; i < clips.length; i += 1) {
        const err = validateClipRange(clips[i], metadata.duration);
        if (err) {
          setSubmitError(`Clip ${i + 1}: ${err}`);
          return;
        }
      }
    }

    setStarting(true);
    try {
      const job = await window.clipverse.enqueueDownload({
        url: metadata.url,
        platform: metadata.platform,
        title: metadata.title,
        mode,
        quality,
        audioFormat,
        outputDir: outputDir.trim() || settings.defaultOutputDir,
        createSubfolder,
        includeTimestamps,
        sanitizeFilenames,
        existingFileBehavior: settings.existingFileBehavior,
        durationSeconds: metadata.duration,
        isLive: metadata.isLive,
        availableHeights: metadata.availableHeights,
        clips: mode === 'clips' ? clips : [],
      });
      onJobStarted(job);
    } catch (err) {
      setSubmitError((err as Error).message || 'Could not start download.');
    } finally {
      setStarting(false);
    }
  };

  const handleDownloadAnother = () => {
    setUrl('');
    setMetadata(null);
    setFetchError(null);
    setSubmitError(null);
    setClips([createEmptyClip(1)]);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-cv-text">Video & Clip Downloader</h2>
          <p className="text-xs text-cv-muted mt-0.5">
            Extract timestamp ranges or download full videos from 1,000+ sites powered by yt-dlp.
          </p>
        </div>
      </div>

      {binariesMissing && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3 text-xs text-amber-200">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <p className="font-semibold text-amber-300">
                Downloader binaries need attention
              </p>
              <p className="mt-0.5 text-amber-200/80">
                {!binaryStatus?.ytDlp.executable && 'yt-dlp.exe is missing or not executable. '}
                {!binaryStatus?.ffmpeg.executable && 'ffmpeg.exe is missing or not executable.'}
              </p>
            </div>
          </div>
          <button
            onClick={onGoToSettings}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-semibold text-xs shrink-0 hover:bg-amber-400 transition"
          >
            Configure in Settings
          </button>
        </div>
      )}

      {/* Single URL Input Card */}
      <form
        onSubmit={handleFetchInfo}
        className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-cv-muted uppercase tracking-wider">
            Video URL
          </label>
          <PlatformBadge platform={metadata?.platform ?? detectedPlatform} />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="url"
            value={url}
            readOnly={fetching}
            onChange={(e) => {
              setUrl(e.target.value);
              setMetadata(null);
              setFetchError(null);
            }}
            placeholder="Paste any supported video URL (YouTube, Twitch, TikTok, X, etc.)..."
            className="flex-1 px-4 py-2.5 rounded-lg bg-cv-bg border border-cv-border text-sm text-cv-text placeholder:text-cv-muted/60 focus:outline-none focus:border-cv-primary transition"
          />
          <button
            type="submit"
            disabled={fetching || !isValidHttpUrl(url)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-cv-primary hover:bg-cv-primary/90 disabled:opacity-60 text-white text-sm font-medium transition shrink-0"
          >
            {fetching ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Fetching...
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                Fetch Video Info
              </>
            )}
          </button>
        </div>

        {fetchError && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{fetchError}</span>
            </div>
            {(fetchError.toLowerCase().includes('age-restricted') ||
              fetchError.toLowerCase().includes('login') ||
              fetchError.toLowerCase().includes('cookies')) && (
              <button
                type="button"
                onClick={onGoToSettings}
                className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 font-medium shrink-0 transition"
              >
                Configure Cookies in Settings
              </button>
            )}
          </div>
        )}
      </form>

      {/* Metadata Preview + Configuration */}
      {metadata && (
        <div className="space-y-5">
          <VideoPreviewCard metadata={metadata} />

          {/* Mode + Quality + Output Location */}
          <div className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-5">
            {/* Mode Selector */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-cv-muted mb-2">
                  Download Mode
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-cv-bg border border-cv-border">
                  <button
                    type="button"
                    onClick={() => setMode('clips')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition ${
                      mode === 'clips'
                        ? 'bg-cv-primary text-white shadow'
                        : 'text-cv-muted hover:text-cv-text'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    Timestamp Clips
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('full')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium transition ${
                      mode === 'full'
                        ? 'bg-cv-primary text-white shadow'
                        : 'text-cv-muted hover:text-cv-text'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    Full Video
                  </button>
                </div>
              </div>

              {/* Quality Dropdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-cv-muted mb-2">
                    Quality
                  </label>
                  <select
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as QualityOption)}
                    className="w-full px-3 py-2.5 rounded-lg bg-cv-bg border border-cv-border text-sm text-cv-text focus:outline-none focus:border-cv-primary"
                  >
                    {QUALITY_OPTIONS.filter(q => q.value === 'audio' ||
                      (!metadata.audioOnly && (q.value === 'best' || metadata.availableHeights.length > 0))).map((q) => (
                      <option key={q.value} value={q.value}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </div>

                {quality === 'audio' && (
                  <div>
                    <label className="block text-xs font-medium text-cv-muted mb-2">
                      Audio Format
                    </label>
                    <select
                      value={audioFormat}
                      onChange={(e) => setAudioFormat(e.target.value as AudioFormat)}
                      className="w-full px-3 py-2.5 rounded-lg bg-cv-bg border border-cv-border text-sm text-cv-text focus:outline-none focus:border-cv-primary"
                    >
                      <option value="mp3">MP3</option>
                      <option value="m4a">M4A</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {unavailableResolutionFallback && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                <span>
                  Requested resolution <strong>{quality}</strong> is unavailable for this video (highest available:{' '}
                  <strong>{Math.max(...metadata.availableHeights)}p</strong>).
                </span>
                <button
                  type="button"
                  onClick={() => setQuality(unavailableResolutionFallback)}
                  className="px-3 py-1 rounded-md bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 transition shrink-0"
                >
                  Use {unavailableResolutionFallback}
                </button>
              </div>
            )}

            {/* Timestamp Clips Editor */}
            {mode === 'clips' && (
              <div className="pt-2 border-t border-cv-border">
                <ClipListEditor
                  clips={clips}
                  durationSeconds={metadata.duration}
                  onAddClip={() => setClips((prev) => [...prev, createEmptyClip(prev.length + 1)])}
                  onRemoveClip={(id) => setClips((prev) => prev.filter((c) => c.id !== id))}
                  onRemoveAll={() => setClips([])}
                  onUpdateClip={(id, patch) =>
                    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
                  }
                />
              </div>
            )}

            {/* Output Folder & Naming Options */}
            <div className="pt-4 border-t border-cv-border space-y-3">
              <label className="block text-xs font-medium text-cv-muted">
                Download Location
              </label>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={outputDir}
                  onChange={(e) => setOutputDir(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-mono text-cv-text focus:outline-none focus:border-cv-primary"
                />
                <button
                  type="button"
                  onClick={handleBrowseFolder}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-medium text-cv-text hover:bg-cv-card-hover transition shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Browse Folder
                </button>
                <button
                  type="button"
                  onClick={handleOpenFolder}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-medium text-cv-text hover:bg-cv-card-hover transition shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Open Folder
                </button>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-cv-muted pt-1">
                {mode === 'clips' && (
                  <>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createSubfolder}
                        onChange={(e) => setCreateSubfolder(e.target.checked)}
                        className="rounded border-cv-border accent-cv-primary"
                      />
                      <span>Create subfolder for source video</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeTimestamps}
                        onChange={(e) => setIncludeTimestamps(e.target.checked)}
                        className="rounded border-cv-border accent-cv-primary"
                      />
                      <span>Include timestamps in filenames</span>
                    </label>
                  </>
                )}
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sanitizeFilenames}
                    onChange={(e) => setSanitizeFilenames(e.target.checked)}
                    className="rounded border-cv-border accent-cv-primary"
                  />
                  <span>Sanitize filenames for Windows</span>
                </label>
              </div>

              <div className="p-3 rounded-lg bg-cv-bg border border-cv-border text-xs space-y-1">
                <div className="text-cv-muted">
                  Final output path:{' '}
                  <code className="text-cv-teal font-mono break-all">{finalOutputPreview}</code>
                </div>
                {firstClipPreviewName && (
                  <div className="text-cv-muted">
                    Example clip file:{' '}
                    <code className="text-cv-text font-mono break-all">{firstClipPreviewName}</code>
                  </div>
                )}
              </div>
            </div>

            {submitError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={handleStartDownload}
                disabled={starting || binariesMissing}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cv-primary to-cv-purple hover:opacity-95 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-cv-primary/25 transition"
              >
                {starting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Starting...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    {mode === 'clips' ? 'Download All Clips' : 'Download Full Video'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Progress Card for Most Recent Job */}
      {latestJob && (
        <div className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-cv-muted">
                  Latest Download
                </span>
                <span className="text-xs px-2 py-0.5 rounded bg-cv-bg border border-cv-border text-cv-text capitalize">
                  {latestJob.status}
                </span>
              </div>
              <h4 className="text-sm font-semibold text-cv-text truncate mt-1">
                {latestJob.request.title}
              </h4>
            </div>

            <button
              onClick={onGoToQueue}
              className="text-xs text-cv-primary hover:underline shrink-0"
            >
              View in Queue
            </button>
          </div>

          <ProgressBar percent={latestJob.overallPercent} status={latestJob.status} />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cv-muted">
            <span>
              {latestJob.overallPercent.toFixed(1)}%
              {latestJob.speed ? ` • ${latestJob.speed}` : ''}
              {latestJob.eta ? ` • ETA ${latestJob.eta}` : ''}
            </span>
            {latestJob.processingStatus && (
              <span className="text-cv-purple">{latestJob.processingStatus}</span>
            )}
          </div>

          {latestJob.status === 'completed' && (
            <div className="p-3 rounded-lg bg-cv-teal/10 border border-cv-teal/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2 text-xs text-cv-teal min-w-0">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="font-semibold">Download completed!</p>
                  <p className="text-cv-muted font-mono truncate">
                    {latestJob.outputPaths[0] ?? latestJob.finalOutputDir}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => window.clipverse.openFolder(latestJob.finalOutputDir)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cv-bg border border-cv-border text-xs font-medium text-cv-text hover:bg-cv-card-hover transition"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Open Folder
                </button>
                <button
                  disabled={fetching}
                  onClick={handleDownloadAnother}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cv-primary text-xs font-medium text-white hover:bg-cv-primary/90 transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Download Another
                </button>
              </div>
            </div>
          )}

          {latestJob.status === 'failed' && latestJob.error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {latestJob.error}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
