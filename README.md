# Clipverse Downloader

Clipverse is a Windows desktop video and clip downloader powered by **yt-dlp** and **FFmpeg**. Paste a video URL to download the full recording, save just the audio, or export several named highlights from one source. Site support comes from your installed version of yt-dlp and covers 1,000+ sites.

## Install on Windows

If you have the Windows x64 installer, run `Clipverse-Downloader-Setup-1.0.0-x64.exe` and open **Clipverse Downloader**. If you have the source code, follow [Run from source](#run-from-source). Both versions use the same external tools.

1. Download the Windows standalone executable, `yt-dlp.exe`, and save it in a folder you plan to keep. [yt-dlp releases](https://github.com/yt-dlp/yt-dlp/releases)
2. Download a Windows FFmpeg build and extract the archive. Locate the folder containing `ffmpeg.exe` and `ffprobe.exe`. Keep those two files together. [FFmpeg builds for Windows](https://www.gyan.dev/ffmpeg/builds/)
3. In Clipverse, open **Settings**. Under **Downloader Binaries**, use **Browse** to select `yt-dlp.exe` and `ffmpeg.exe`, then click **Detect / Verify**. Clipverse checks ffprobe alongside FFmpeg and can also find it on PATH.
4. If you prefer automatic detection, add the folders containing the executables to your user **Path** environment variable and restart Clipverse. On first setup, Clipverse searches the app's resources `bin` subdirectory, the resources directory itself, then PATH. Saved paths take precedence.

The configured installer target is **Windows x64 (NSIS)**. The repository provides no macOS or Linux packaging script.

## Run from source

Install Git, Node.js 22.12 or newer, and npm. Install the media tools above for metadata and downloads. In PowerShell, run the following and paste the repository's HTTPS clone URL from GitHub's **Code** menu when prompted. If you already have the source, open a terminal in the folder containing `package.json` and start at `npm ci`.

```powershell
git clone [(Read-Host "Paste the repository HTTPS clone URL") clipverse-downloader](https://github.com/danish224/clipverse-downloader.git)
cd clipverse-downloader
npm run dev
```

Development mode starts Vite, waits for `http://localhost:5173`, compiles the Electron main process, and opens the desktop window.

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Checks the renderer and main-process TypeScript projects. |
| `npm run build:main` | Compiles the Electron main process, preload script, and shared code to `dist/main/`. |
| `npm run build:renderer` | Builds the React interface in `dist/renderer/`. |
| `npm run build` | Builds both parts of the application. |
| `npm start` | Builds the app and launches Electron. |
| `npm run package:win` | Builds the app and creates the Windows x64 installer in `release/`. |

## Download your first video or clip

1. **Choose where files go.** In **Settings**, set **Default Download Directory**, or keep your system Downloads folder. You can also set **Default Quality**, **Default Audio Format**, and **Existing File Behavior**. Filename options include timestamps, source-video subfolders for clips, and Windows filename cleanup.
2. **Paste the URL.** Open **Downloader** and paste an HTTP or HTTPS link. Popular sites such as YouTube, Twitch, Kick, TikTok, Instagram, and X/Twitter get instant badges. Other valid links show **Auto-Detect (yt-dlp)** and are ready to fetch.
3. **Click Fetch Video Info.** Review the title, creator, thumbnail, duration, and available resolutions. After extraction, the URL bar and preview card show yt-dlp's extractor name. A duration of **Unknown** means the source supplied no duration.
4. **Choose what to save.** Select **Full Video** for the entire recording. For **Timestamp Clips**, name the first clip and enter its start and end as `HH:MM:SS`. For example, `00:01:10` to `00:01:40` exports 30 seconds. Use **Add Clip** for additional ranges. Each range produces its own file.
5. **Choose quality and start.** Select a resolution cap, **Best Available**, or **Audio Only** for MP3 or M4A. When heights are missing, Clipverse offers **Best Available** for video. Confirmed audio-only sources select **Audio Only** automatically. Check **Download Location**, then click **Download All Clips** or **Download Full Video**.
6. **Follow the job.** Open **Download Queue** for progress, speed, ETA, and per-clip status. Full downloads support pause and resume. For clip jobs, use cancel and retry. **Settings** lets you run one to four jobs concurrently.
7. **Find the result.** In **Download History**, search by title, URL, or output path, or filter by platform. You can open a downloaded file, reveal its folder, or retry a failed job. Removing a history entry and deleting its file from disk are separate actions.

## How it works

The React interface validates HTTP and HTTPS links and uses hostname hints for the initial badge. Through Electron's preload bridge, it asks the main process to run `yt-dlp --dump-single-json --no-playlist --skip-download --no-warnings` on the URL. Clipverse reads `extractor_key`, falls back to `extractor`, and uses the reported formats to populate the preview.

For full downloads, yt-dlp selects the requested streams and uses FFmpeg to merge or remux video to MP4 or convert audio. For clips, it first requests each range with `--download-sections` and `--force-keyframes-at-cuts`. If a recorded source reports a recognized seeking error, Clipverse can download the full source into a temporary folder, trim it locally with FFmpeg, then clean up. This fallback needs space for the recording and applies to recorded media only.

The queue runs in memory. Settings and history persist between launches as `settings.json` and `clipverse.db` in Electron's per-user application data directory.

### Project layout

| Location | Responsibility |
| --- | --- |
| `src/renderer/` | React, TypeScript, Tailwind CSS, and Lucide icons. `pages/` contains Downloader (`Dashboard.tsx`), Queue, History, Settings, and About. `components/` contains the clip editor, preview, badges, and progress UI. |
| `src/preload/index.ts` | Exposes the desktop API to the isolated renderer. |
| `src/main/index.ts` and `src/main/ipc/` | Start Electron and handle downloader, filesystem, history, and settings requests. |
| `src/main/services/` | Metadata extraction, yt-dlp and FFmpeg integration, queue execution, settings, history, and error messages. |
| `src/main/database/sqlite.ts` | Initializes and persists the SQLite history database using sql.js. |
| `src/shared/types.ts` and `src/shared/validators.ts` | Shared data types, URL hints, timestamp validation, and filename helpers. |
| `scripts/` | Binary, metadata, and download checks plus a UI screenshot script. |
| `package.json`, `vite.config.ts`, `electron-builder.yml` | npm commands, renderer build settings, and Windows installer configuration. |

## Troubleshooting and FAQ

| Symptom | What to check |
| --- | --- |
| A binary is missing or works in a terminal but fails in Clipverse | Restart the app after changing PATH. Check the saved paths under **Downloader Binaries** and run **Detect / Verify**. To check PATH from a fresh terminal, run `yt-dlp --version`, `ffmpeg -version`, and `ffprobe -version`. |
| A valid URL fails during **Fetch Video Info** | Open the individual media page in a browser and confirm it is available. An HTTP or HTTPS link can be valid even if the site has no downloadable media. If a previously working site changed, try **Update yt-dlp** in Settings. |
| A site requires login or age verification | Use **Settings** under **Account & Cookies (Age-Restricted / Authorized Videos)** to select your signed-in browser or an exported `cookies.txt` file. Retry the fetch. Use an account authorized to view the content. If the browser cookie database is locked, close the browser fully or use a supported alternative such as Firefox. |
| A requested resolution is unavailable | Check the resolutions on the preview card. Select the suggested lower quality or **Best Available**. |
| FFmpeg fails to merge or trim | Verify the FFmpeg path, check that the output folder is writable and has free space, and try **Best Available**. For clips, confirm the end is after the start and within the duration when known. A local trim may need space for the entire source. |
| A live stream cannot seek to a timestamp | Try the archived recording when available. Live jobs do not use the full-source local-trim fallback. |

## Contributing

Describe the issue or change and how to reproduce it. For a code change, run `npm run typecheck` and `npm run build`, then exercise the affected workflow in the desktop app. Keep credentials, cookies, local history, and downloaded media out of reports and commits.

## License and responsible use

The package declares the **MIT** license in [package.json](package.json). This source tree does not include a standalone license file.

Download only content you own or have permission to save. Respect creators' rights and each platform's terms of service.
