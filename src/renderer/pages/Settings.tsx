import React, { useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  AppSettings,
  AudioFormat,
  BinaryStatus,
  CookiesBrowser,
  CookiesSource,
  ExistingFileBehavior,
  QualityOption,
  ThemeMode,
} from '../../shared/types';

interface SettingsProps {
  settings: AppSettings;
  binaryStatus: BinaryStatus | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onVerifyBinaries: (customPaths?: { ytDlpPath?: string; ffmpegPath?: string }) => Promise<void>;
}

export const Settings: React.FC<SettingsProps> = ({
  settings,
  binaryStatus,
  onUpdateSettings,
  onVerifyBinaries,
}) => {
  const [verifying, setVerifying] = useState(false);
  const [updatingYtDlp, setUpdatingYtDlp] = useState(false);
  const [ytDlpUpdateMsg, setYtDlpUpdateMsg] = useState<string | null>(null);

  const handleVerify = async () => {
    setVerifying(true);
    try {
      await onVerifyBinaries({
        ytDlpPath: settings.ytDlpPath,
        ffmpegPath: settings.ffmpegPath,
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleUpdateYtDlp = async () => {
    setUpdatingYtDlp(true);
    setYtDlpUpdateMsg(null);
    try {
      const res = await window.clipverse.updateYtDlp();
      setYtDlpUpdateMsg(res.output);
      await handleVerify();
    } finally {
      setUpdatingYtDlp(false);
    }
  };

  const handleBrowseExe = async (field: 'ytDlpPath' | 'ffmpegPath', title: string) => {
    const picked = await window.clipverse.browseExecutable(title);
    if (picked) {
      await onUpdateSettings({ [field]: picked });
      await onVerifyBinaries({
        ytDlpPath: field === 'ytDlpPath' ? picked : settings.ytDlpPath,
        ffmpegPath: field === 'ffmpegPath' ? picked : settings.ffmpegPath,
      });
    }
  };

  const handleBrowseDefaultDir = async () => {
    const picked = await window.clipverse.browseFolder(settings.defaultOutputDir);
    if (picked) {
      await onUpdateSettings({ defaultOutputDir: picked });
    }
  };

  const handleBrowseCookies = async () => {
    const picked = await window.clipverse.browseCookiesFile();
    if (picked) {
      await onUpdateSettings({ cookiesFilePath: picked, cookiesSource: 'file' });
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-10">
      <div>
        <h2 className="text-xl font-semibold text-cv-text">Settings</h2>
        <p className="text-xs text-cv-muted mt-0.5">
          Configure yt-dlp, FFmpeg, default download preferences, appearance, and advanced options.
        </p>
      </div>

      {/* Downloader Binaries */}
      <section className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-cv-text">Downloader Binaries</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleVerify}
              disabled={verifying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cv-primary text-white text-xs font-medium hover:bg-cv-primary/90 disabled:opacity-50 transition"
            >
              {verifying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              Detect / Verify
            </button>
            <button
              onClick={handleUpdateYtDlp}
              disabled={updatingYtDlp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cv-bg border border-cv-border text-cv-text text-xs font-medium hover:bg-cv-card-hover disabled:opacity-50 transition"
            >
              {updatingYtDlp ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Update yt-dlp
            </button>
          </div>
        </div>

        {/* yt-dlp path */}
        <div className="space-y-1.5">
          <label className="block text-xs text-cv-muted">yt-dlp.exe Path</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={settings.ytDlpPath}
              onChange={(e) => onUpdateSettings({ ytDlpPath: e.target.value })}
              className="flex-1 px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-mono text-cv-text focus:outline-none focus:border-cv-primary"
            />
            <button
              onClick={() => handleBrowseExe('ytDlpPath', 'Select yt-dlp.exe')}
              className="px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text hover:bg-cv-card-hover transition"
            >
              Browse
            </button>
          </div>
          {binaryStatus && (
            <div className="flex items-center gap-2 text-xs">
              {binaryStatus.ytDlp.executable ? (
                <span className="inline-flex items-center gap-1.5 text-cv-teal">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified • Version {binaryStatus.ytDlp.version}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-red-400">
                  <XCircle className="w-3.5 h-3.5" />
                  {binaryStatus.ytDlp.error ?? 'Missing or invalid yt-dlp executable'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* ffmpeg path */}
        <div className="space-y-1.5">
          <label className="block text-xs text-cv-muted">ffmpeg.exe Path</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={settings.ffmpegPath}
              onChange={(e) => onUpdateSettings({ ffmpegPath: e.target.value })}
              className="flex-1 px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-mono text-cv-text focus:outline-none focus:border-cv-primary"
            />
            <button
              onClick={() => handleBrowseExe('ffmpegPath', 'Select ffmpeg.exe')}
              className="px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text hover:bg-cv-card-hover transition"
            >
              Browse
            </button>
          </div>
          {binaryStatus && (
            <div className="space-y-1 text-xs">
              {binaryStatus.ffmpeg.executable ? (
                <div className="inline-flex items-center gap-1.5 text-cv-teal">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  FFmpeg Verified • Version {binaryStatus.ffmpeg.version}
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-red-400">
                  <XCircle className="w-3.5 h-3.5" />
                  {binaryStatus.ffmpeg.error ?? 'Missing or invalid ffmpeg executable'}
                </div>
              )}
              {binaryStatus.ffprobe.executable && (
                <div className="text-[11px] text-cv-muted">
                  ffprobe detected alongside FFmpeg ({binaryStatus.ffprobe.version})
                </div>
              )}
            </div>
          )}
        </div>

        {ytDlpUpdateMsg && (
          <pre className="p-3 rounded-lg bg-cv-bg border border-cv-border text-[11px] font-mono text-cv-muted whitespace-pre-wrap">
            {ytDlpUpdateMsg}
          </pre>
        )}

        {binaryStatus && (!binaryStatus.ytDlp.executable || !binaryStatus.ffmpeg.executable) && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
            <p className="font-semibold text-amber-300">Setup Guide</p>
            <p>
              Clipverse uses your existing yt-dlp and FFmpeg executables without downloading duplicates.
              If you do not have them yet, download <code className="font-mono">yt-dlp.exe</code> from
              github.com/yt-dlp/yt-dlp/releases and <code className="font-mono">ffmpeg.exe</code> +{' '}
              <code className="font-mono">ffprobe.exe</code> from gyan.dev/ffmpeg/builds.
              Add their folder to PATH and restart Clipverse, or browse to each executable and click{' '}
              <strong>Detect / Verify</strong>.
            </p>
          </div>
        )}
      </section>

      {/* Download Settings */}
      <section className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-cv-text">Download Settings</h3>

        <div className="space-y-1.5">
          <label className="block text-xs text-cv-muted">Default Download Directory</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={settings.defaultOutputDir}
              onChange={(e) => onUpdateSettings({ defaultOutputDir: e.target.value })}
              className="flex-1 px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-mono text-cv-text focus:outline-none focus:border-cv-primary"
            />
            <button
              onClick={handleBrowseDefaultDir}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text hover:bg-cv-card-hover transition"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Browse
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-cv-muted mb-1">Default Quality</label>
            <select
              value={settings.defaultQuality}
              onChange={(e) => onUpdateSettings({ defaultQuality: e.target.value as QualityOption })}
              className="w-full px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text focus:outline-none focus:border-cv-primary"
            >
              <option value="best">Best Available</option>
              <option value="2160p">4K (2160p)</option>
              <option value="1440p">1440p</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="360p">360p</option>
              <option value="audio">Audio Only</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-cv-muted mb-1">Default Audio Format</label>
            <select
              value={settings.defaultAudioFormat}
              onChange={(e) => onUpdateSettings({ defaultAudioFormat: e.target.value as AudioFormat })}
              className="w-full px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text focus:outline-none focus:border-cv-primary"
            >
              <option value="mp3">MP3</option>
              <option value="m4a">M4A</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-cv-muted mb-1">Existing File Behavior</label>
            <select
              value={settings.existingFileBehavior}
              onChange={(e) =>
                onUpdateSettings({ existingFileBehavior: e.target.value as ExistingFileBehavior })
              }
              className="w-full px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text focus:outline-none focus:border-cv-primary"
            >
              <option value="rename">Rename automatically</option>
              <option value="skip">Skip existing file</option>
              <option value="ask">Ask before overwrite</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-cv-muted pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.includeTimestampsInFilename}
              onChange={(e) => onUpdateSettings({ includeTimestampsInFilename: e.target.checked })}
              className="accent-cv-primary"
            />
            <span>Include timestamps in filenames</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.createSubfolderPerVideo}
              onChange={(e) => onUpdateSettings({ createSubfolderPerVideo: e.target.checked })}
              className="accent-cv-primary"
            />
            <span>Automatically create source-video subfolders</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.sanitizeFilenames}
              onChange={(e) => onUpdateSettings({ sanitizeFilenames: e.target.checked })}
              className="accent-cv-primary"
            />
            <span>Sanitize filenames for Windows</span>
          </label>
        </div>
      </section>

      {/* Appearance */}
      <section className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-3">
        <h3 className="text-sm font-semibold text-cv-text">Appearance</h3>
        <div className="grid grid-cols-3 gap-2 max-w-sm">
          {(['dark', 'light', 'system'] as ThemeMode[]).map((t) => (
            <button
              key={t}
              onClick={() => onUpdateSettings({ theme: t })}
              className={`py-2 px-3 rounded-lg text-xs font-medium capitalize border transition ${
                settings.theme === t
                  ? 'bg-cv-primary text-white border-cv-primary'
                  : 'bg-cv-bg text-cv-muted border-cv-border hover:text-cv-text'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </section>

      {/* Advanced */}
      <section className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-cv-text">Advanced</h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-cv-muted mb-1">Network Retries</label>
            <input
              type="number"
              min={0}
              max={20}
              value={settings.networkRetries}
              onChange={(e) =>
                onUpdateSettings({ networkRetries: Number.parseInt(e.target.value, 10) || 0 })
              }
              className="w-full px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text focus:outline-none focus:border-cv-primary"
            />
          </div>

          <div>
            <label className="block text-xs text-cv-muted mb-1">Fragment Retries</label>
            <input
              type="number"
              min={0}
              max={20}
              value={settings.fragmentRetries}
              onChange={(e) =>
                onUpdateSettings({ fragmentRetries: Number.parseInt(e.target.value, 10) || 0 })
              }
              className="w-full px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text focus:outline-none focus:border-cv-primary"
            />
          </div>

          <div>
            <label className="block text-xs text-cv-muted mb-1">Concurrent Downloads</label>
            <input
              type="number"
              min={1}
              max={4}
              value={settings.concurrentDownloads}
              onChange={(e) =>
                onUpdateSettings({ concurrentDownloads: Number.parseInt(e.target.value, 10) || 1 })
              }
              className="w-full px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text focus:outline-none focus:border-cv-primary"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-cv-muted mb-1">Proxy URL (Optional)</label>
          <input
            type="text"
            value={settings.proxyUrl}
            onChange={(e) => onUpdateSettings({ proxyUrl: e.target.value })}
            placeholder="http://127.0.0.1:8080 or socks5://127.0.0.1:1080"
            className="w-full px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-mono text-cv-text focus:outline-none focus:border-cv-primary"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-cv-muted cursor-pointer">
          <input
            type="checkbox"
            checked={settings.verboseLogging}
            onChange={(e) => onUpdateSettings({ verboseLogging: e.target.checked })}
            className="accent-cv-primary"
          />
          <span>Enable verbose yt-dlp logging</span>
        </label>
      </section>

      {/* Account & Cookies (for age-restricted / authorized content) */}
      <section className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-cv-text">
            Account & Cookies (Age-Restricted / Authorized Videos)
          </h3>
          <p className="text-xs text-cv-muted mt-0.5">
            Provide your own signed-in browser session or exported <code className="font-mono">cookies.txt</code> file to download age-restricted or member-authorized videos you have permission to view.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              { value: 'none', label: 'None (Public Only)' },
              { value: 'browser', label: 'Browser Session' },
              { value: 'file', label: 'cookies.txt File' },
            ] as { value: CookiesSource; label: string }[]
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onUpdateSettings({ cookiesSource: opt.value })}
              className={`py-2 px-3 rounded-lg text-xs font-medium border transition ${
                settings.cookiesSource === opt.value
                  ? 'bg-cv-primary text-white border-cv-primary'
                  : 'bg-cv-bg text-cv-muted border-cv-border hover:text-cv-text'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {settings.cookiesSource === 'browser' && (
          <div className="space-y-2">
            <label className="block text-xs text-cv-muted">Browser</label>
            <select
              value={settings.cookiesBrowser}
              onChange={(e) =>
                onUpdateSettings({ cookiesBrowser: e.target.value as CookiesBrowser })
              }
              className="w-full sm:w-64 px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text focus:outline-none focus:border-cv-primary"
            >
              <option value="chrome">Google Chrome</option>
              <option value="edge">Microsoft Edge</option>
              <option value="firefox">Mozilla Firefox (Recommended)</option>
              <option value="brave">Brave</option>
              <option value="opera">Opera</option>
              <option value="vivaldi">Vivaldi</option>
            </select>
            <p className="text-[11px] text-amber-300/90">
              Note on Windows: Chrome, Edge, and Brave lock their cookie database while open. If you see a cookie database error, either close that browser completely, use Firefox, or export a <code className="font-mono">cookies.txt</code> file instead.
            </p>
          </div>
        )}

        {settings.cookiesSource === 'file' && (
          <div className="space-y-1.5">
            <label className="block text-xs text-cv-muted">cookies.txt File Path</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={settings.cookiesFilePath}
                onChange={(e) => onUpdateSettings({ cookiesFilePath: e.target.value })}
                placeholder="Path to cookies.txt"
                className="flex-1 px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs font-mono text-cv-text focus:outline-none focus:border-cv-primary"
              />
              <button
                type="button"
                onClick={handleBrowseCookies}
                className="px-3 py-2 rounded-lg bg-cv-bg border border-cv-border text-xs text-cv-text hover:bg-cv-card-hover transition"
              >
                Browse
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
