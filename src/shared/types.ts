export type Platform = string;

export type DownloadMode = 'clips' | 'full';

export type QualityOption =
  | 'best'
  | '2160p'
  | '1440p'
  | '1080p'
  | '720p'
  | '480p'
  | '360p'
  | 'audio';

export type AudioFormat = 'mp3' | 'm4a';

export type ExistingFileBehavior = 'rename' | 'skip' | 'ask';

export type ThemeMode = 'dark' | 'light' | 'system';

export type CookiesSource = 'none' | 'browser' | 'file';

export type CookiesBrowser = 'chrome' | 'edge' | 'firefox' | 'brave' | 'opera' | 'vivaldi';

export type JobStatus =
  | 'waiting'
  | 'fetching'
  | 'downloading'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'paused';

export interface VideoFormatInfo {
  formatId: string;
  ext: string;
  resolution: string;
  width: number | null;
  height: number | null;
  fps: number | null;
  vcodec: string;
  acodec: string;
  filesize: number | null;
  tbr: number | null;
  hasVideo: boolean;
  hasAudio: boolean;
}

export interface VideoMetadata {
  url: string;
  platform: Platform;
  id: string;
  title: string;
  uploader: string;
  channelUrl: string | null;
  duration: number; // in seconds; 0 if unknown/live
  durationString: string;
  thumbnail: string | null;
  isLive: boolean;
  audioOnly: boolean;
  isShortClip: boolean;
  clipNote: string | null;
  availableHeights: number[];
  formats: VideoFormatInfo[];
  extractor: string;
}

export interface ClipRange {
  id: string;
  name: string;
  startTime: string; // HH:MM:SS
  endTime: string;   // HH:MM:SS
}

export interface ClipProgress {
  clipId: string;
  clipName: string;
  startTime: string;
  endTime: string;
  status: JobStatus;
  percent: number;
  speed: string;
  eta: string;
  outputPath: string | null;
  error: string | null;
}

export interface DownloadJobRequest {
  url: string;
  platform: Platform;
  title: string;
  mode: DownloadMode;
  quality: QualityOption;
  audioFormat: AudioFormat;
  outputDir: string;
  createSubfolder: boolean;
  includeTimestamps: boolean;
  sanitizeFilenames: boolean;
  existingFileBehavior: ExistingFileBehavior;
  isLive?: boolean;
  durationSeconds: number;
  availableHeights: number[];
  clips: ClipRange[];
}

export interface DownloadJob {
  id: string;
  request: DownloadJobRequest;
  status: JobStatus;
  overallPercent: number;
  speed: string;
  eta: string;
  currentFile: string | null;
  processingStatus: string | null;
  outputPaths: string[];
  finalOutputDir: string;
  error: string | null;
  createdAt: string;
  completedAt: string | null;
  clipsProgress: ClipProgress[];
  pauseSupported: boolean;
  pauseNote: string | null;
}

export interface BinaryStatus {
  ytDlp: {
    path: string;
    exists: boolean;
    executable: boolean;
    version: string | null;
    error: string | null;
  };
  ffmpeg: {
    path: string;
    exists: boolean;
    executable: boolean;
    version: string | null;
    error: string | null;
  };
  ffprobe: {
    path: string;
    exists: boolean;
    executable: boolean;
    version: string | null;
    error: string | null;
  };
}

export interface AppSettings {
  ytDlpPath: string;
  ffmpegPath: string;
  defaultOutputDir: string;
  defaultQuality: QualityOption;
  defaultAudioFormat: AudioFormat;
  includeTimestampsInFilename: boolean;
  sanitizeFilenames: boolean;
  createSubfolderPerVideo: boolean;
  existingFileBehavior: ExistingFileBehavior;
  theme: ThemeMode;
  networkRetries: number;
  fragmentRetries: number;
  concurrentDownloads: number;
  proxyUrl: string;
  verboseLogging: boolean;
  cookiesSource: CookiesSource;
  cookiesBrowser: CookiesBrowser;
  cookiesFilePath: string;
}

export interface HistoryEntry {
  id: string;
  title: string;
  url: string;
  platform: Platform;
  mode: DownloadMode;
  quality: string;
  timestamps: string | null; // JSON or readable summary
  outputPath: string;
  createdAt: string;
  status: 'completed' | 'failed' | 'cancelled';
  error: string | null;
  requestJson: string | null;
}

export interface FileConflictPrompt {
  jobId: string;
  targetPath: string;
  fileName: string;
}

export type FileConflictDecision = 'overwrite' | 'rename' | 'skip';
