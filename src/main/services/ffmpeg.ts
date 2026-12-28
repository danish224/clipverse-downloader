import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

export interface BinaryCheckResult {
  path: string;
  exists: boolean;
  executable: boolean;
  version: string | null;
  error: string | null;
}

export function resolveFfprobePath(ffmpegPath: string): string {
  const exe = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
  const sibling = path.join(path.dirname(ffmpegPath), exe);
  return fs.existsSync(sibling) ? sibling : exe;
}

export function checkExecutable(
  binPath: string,
  versionArgs: string[],
  parseVersion: (stdout: string) => string | null
): Promise<BinaryCheckResult> {
  return new Promise((resolve) => {
    const trimmed = binPath.trim();
    if (!trimmed) {
      resolve({
        path: trimmed,
        exists: false,
        executable: false,
        version: null,
        error: 'Path is not configured.',
      });
      return;
    }

    const exists = fs.existsSync(trimmed);
    if (!exists && path.basename(trimmed) !== trimmed) {
      resolve({
        path: trimmed,
        exists: false,
        executable: false,
        version: null,
        error: `File not found at "${trimmed}".`,
      });
      return;
    }

    let stdout = '';
    let stderr = '';
    let settled = false;

    const proc = spawn(trimmed, versionArgs, {
      shell: false,
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          proc.kill();
        } catch {
          // ignore
        }
        resolve({
          path: trimmed,
          exists: true,
          executable: false,
          version: null,
          error: 'Executable timed out while checking version.',
        });
      }
    }, 8000);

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
      resolve({
        path: trimmed,
        exists: (err as NodeJS.ErrnoException).code !== 'ENOENT',
        executable: false,
        version: null,
        error: `Failed to execute: ${err.message}`,
      });
    });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        const ver = parseVersion(stdout || stderr);
        resolve({
          path: trimmed,
          exists: true,
          executable: true,
          version: ver,
          error: null,
        });
      } else {
        resolve({
          path: trimmed,
          exists: true,
          executable: false,
          version: null,
          error: stderr.trim() || `Exited with code ${code}.`,
        });
      }
    });
  });
}

export async function verifyFfmpeg(ffmpegPath: string): Promise<{
  ffmpeg: BinaryCheckResult;
  ffprobe: BinaryCheckResult;
}> {
  const ffmpeg = await checkExecutable(ffmpegPath, ['-version'], (out) => {
    const firstLine = out.split(/\r?\n/)[0] ?? '';
    const match = /ffmpeg version\s+([^\s]+)/i.exec(firstLine);
    return match ? match[1] : firstLine.trim() || 'Unknown';
  });

  const ffprobePath = resolveFfprobePath(ffmpegPath);
  const ffprobe = await checkExecutable(ffprobePath, ['-version'], (out) => {
    const firstLine = out.split(/\r?\n/)[0] ?? '';
    const match = /ffprobe version\s+([^\s]+)/i.exec(firstLine);
    return match ? match[1] : firstLine.trim() || 'Unknown';
  });

  return { ffmpeg, ffprobe };
}
