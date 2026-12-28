import React from 'react';
import { Scissors, Shield, Terminal } from 'lucide-react';
import { BinaryStatus } from '../../shared/types';

interface AboutProps {
  binaryStatus: BinaryStatus | null;
}

export const About: React.FC<AboutProps> = ({ binaryStatus }) => {
  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-10">
      <div className="bg-cv-card border border-cv-border rounded-xl p-6 flex items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cv-primary to-cv-purple flex items-center justify-center shadow-lg shadow-cv-primary/25 shrink-0">
          <Scissors className="w-6 h-6 text-white" />
        </div>
        <div>
          <h2 className="text-xl font-semibold text-cv-text">Clipverse Downloader</h2>
          <p className="text-xs text-cv-muted mt-0.5">
            Version 1.0.0 • Production Windows Desktop GUI for yt-dlp & FFmpeg
          </p>
        </div>
      </div>

      <div className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-3 text-xs text-cv-muted leading-relaxed">
        <div className="flex items-center gap-2 text-sm font-semibold text-cv-text">
          <Terminal className="w-4 h-4 text-cv-primary" />
          <h3>Detected Engines</h3>
        </div>
        <ul className="space-y-1.5 font-mono">
          <li>
            yt-dlp:{' '}
            <span className="text-cv-text">
              {binaryStatus?.ytDlp.version ?? 'Not detected'}
            </span>
          </li>
          <li>
            FFmpeg:{' '}
            <span className="text-cv-text">
              {binaryStatus?.ffmpeg.version ?? 'Not detected'}
            </span>
          </li>
          <li>
            ffprobe:{' '}
            <span className="text-cv-text">
              {binaryStatus?.ffprobe.version ?? 'Not detected'}
            </span>
          </li>
        </ul>
      </div>

      <div className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-2 text-xs text-cv-muted leading-relaxed">
        <div className="flex items-center gap-2 text-sm font-semibold text-cv-text">
          <Shield className="w-4 h-4 text-cv-teal" />
          <h3>Security & Usage Notes</h3>
        </div>
        <p>
          Clipverse executes yt-dlp and FFmpeg using safe argument arrays without shell concatenation,
          with Electron context isolation enabled and Node integration disabled in the renderer.
        </p>
        <p>
          Clipverse only supports publicly accessible or user-authorized content and does not bypass DRM,
          paywalls, or platform access controls.
        </p>
      </div>
    </div>
  );
};
