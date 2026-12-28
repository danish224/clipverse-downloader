import React from 'react';
import { AlertTriangle, Clock, Film, User } from 'lucide-react';
import { VideoMetadata } from '../../shared/types';
import { PlatformBadge } from './PlatformBadge';

interface VideoPreviewCardProps {
  metadata: VideoMetadata;
}

export const VideoPreviewCard: React.FC<VideoPreviewCardProps> = ({ metadata }) => {
  return (
    <div className="bg-cv-card border border-cv-border rounded-xl p-4 space-y-3">
      <div className="flex flex-col sm:flex-row gap-4">
        {metadata.thumbnail ? (
          <img
            src={metadata.thumbnail}
            alt={metadata.title}
            className="w-full sm:w-52 h-32 object-cover rounded-lg border border-cv-border shrink-0 bg-black/30"
          />
        ) : (
          <div className="w-full sm:w-52 h-32 rounded-lg border border-cv-border bg-black/20 flex items-center justify-center shrink-0">
            <Film className="w-8 h-8 text-cv-muted" />
          </div>
        )}

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-semibold text-cv-text line-clamp-2 leading-snug">
              {metadata.title}
            </h3>
            <PlatformBadge platform={metadata.platform} />
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-cv-muted">
            <span className="inline-flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              {metadata.uploader}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {metadata.durationString}
            </span>
            {metadata.isLive && (
              <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-400 font-medium">
                LIVE
              </span>
            )}
          </div>

          <div className="pt-1">
            <span className="text-xs text-cv-muted mr-2">Available resolutions:</span>
            {metadata.availableHeights.length > 0 ? (
              <div className="inline-flex flex-wrap gap-1.5 mt-1">
                {metadata.availableHeights.map((h) => (
                  <span
                    key={h}
                    className="px-2 py-0.5 text-[11px] font-medium rounded bg-cv-bg border border-cv-border text-cv-text"
                  >
                    {h >= 2160 ? `${h}p (4K)` : `${h}p`}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-xs text-cv-muted">{metadata.audioOnly ? 'Audio Only' : 'Best Available'}</span>
            )}
          </div>
        </div>
      </div>

      {metadata.isShortClip && metadata.clipNote && (
        <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{metadata.clipNote}</span>
        </div>
      )}
    </div>
  );
};
