import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { AppSettings } from '../../shared/types';

function resolveDefaultBinary(name: string): string {
  const exe = process.platform === 'win32' ? name + '.exe' : name;
  const dirs = [
    path.join(process.resourcesPath, 'bin'),
    process.resourcesPath,
    ...(process.env.PATH || '').split(path.delimiter),
  ];
  for (const dir of dirs) {
    if (!path.isAbsolute(dir)) continue;
    const candidate = path.join(dir, exe);
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Continue searching the remaining directories.
    }
  }
  return exe;
}

export function getDefaultSettings(): AppSettings {
  return {
    ytDlpPath: resolveDefaultBinary('yt-dlp'),
    ffmpegPath: resolveDefaultBinary('ffmpeg'),
    defaultOutputDir: app.getPath('downloads'),
    defaultQuality: '1080p',
    defaultAudioFormat: 'mp3',
    includeTimestampsInFilename: true,
    sanitizeFilenames: true,
    createSubfolderPerVideo: true,
    existingFileBehavior: 'rename',
    theme: 'dark',
    networkRetries: 5,
    fragmentRetries: 5,
    concurrentDownloads: 1,
    proxyUrl: '',
    verboseLogging: false,
    cookiesSource: 'none',
    cookiesBrowser: 'chrome',
    cookiesFilePath: '',
  };
}

export class SettingsService {
  private filePath: string;
  private settings: AppSettings;

  constructor() {
    const userDataDir = app.getPath('userData');
    fs.mkdirSync(userDataDir, { recursive: true });
    this.filePath = path.join(userDataDir, 'settings.json');
    this.settings = this.load();
  }

  private load(): AppSettings {
    const defaults = getDefaultSettings();
    try {
      if (!fs.existsSync(this.filePath)) {
        this.saveToDisk(defaults);
        return defaults;
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return { ...defaults, ...parsed };
    } catch {
      return defaults;
    }
  }

  private saveToDisk(data: AppSettings): void {
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.filePath);
  }

  get(): AppSettings {
    return { ...this.settings };
  }

  update(patch: Partial<AppSettings>): AppSettings {
    const next: AppSettings = {
      ...this.settings,
      ...patch,
    };

    // Sanitize numeric bounds
    next.networkRetries = Math.max(0, Math.min(20, Math.floor(Number(next.networkRetries) || 0)));
    next.fragmentRetries = Math.max(0, Math.min(20, Math.floor(Number(next.fragmentRetries) || 0)));
    next.concurrentDownloads = Math.max(1, Math.min(4, Math.floor(Number(next.concurrentDownloads) || 1)));
    next.ytDlpPath = String(next.ytDlpPath || '').trim();
    next.ffmpegPath = String(next.ffmpegPath || '').trim();
    next.defaultOutputDir = String(next.defaultOutputDir || '').trim();
    next.proxyUrl = String(next.proxyUrl || '').trim();
    next.cookiesFilePath = String(next.cookiesFilePath || '').trim();

    this.settings = next;
    this.saveToDisk(next);
    return { ...this.settings };
  }

  reset(): AppSettings {
    this.settings = getDefaultSettings();
    this.saveToDisk(this.settings);
    return { ...this.settings };
  }
}
