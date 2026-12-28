import React from 'react';
import {
  FolderOpen,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { DownloadJob } from '../../shared/types';
import { PlatformBadge } from '../components/PlatformBadge';
import { ProgressBar } from '../components/ProgressBar';

interface QueueProps {
  jobs: DownloadJob[];
}

export const Queue: React.FC<QueueProps> = ({ jobs }) => {
  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold text-cv-text">Download Queue</h2>
          <p className="text-xs text-cv-muted mt-0.5">
            Track active, waiting, and completed download jobs.
          </p>
        </div>

        {jobs.length > 0 && (
          <button
            onClick={() => window.clipverse.clearCompletedQueue()}
            className="px-3 py-1.5 rounded-lg bg-cv-card border border-cv-border text-xs font-medium text-cv-muted hover:text-cv-text transition"
          >
            Clear Finished
          </button>
        )}
      </div>

      {jobs.length === 0 ? (
        <div className="bg-cv-card border border-cv-border rounded-xl p-12 text-center text-sm text-cv-muted">
          Your download queue is empty. Start a download from the Downloader tab.
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const isActive =
              job.status === 'waiting' ||
              job.status === 'fetching' ||
              job.status === 'downloading' ||
              job.status === 'processing';

            return (
              <div
                key={job.id}
                className="bg-cv-card border border-cv-border rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <PlatformBadge platform={job.request.platform} />
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-cv-bg border border-cv-border text-cv-text capitalize">
                        {job.request.mode === 'clips'
                          ? `Timestamp Clips (${job.request.clips.length})`
                          : 'Full Video'}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-cv-bg border border-cv-border text-cv-muted">
                        {job.request.quality === 'audio'
                          ? `Audio (${job.request.audioFormat.toUpperCase()})`
                          : job.request.quality}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-cv-primary/15 text-cv-primary capitalize">
                        {job.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-cv-text truncate">
                      {job.request.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {job.pauseSupported && (job.status === 'downloading' || job.status === 'waiting') && (
                      <button
                        onClick={() => window.clipverse.pauseJob(job.id)}
                        title="Pause download"
                        className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-muted hover:text-amber-400 transition"
                      >
                        <Pause className="w-4 h-4" />
                      </button>
                    )}

                    {job.status === 'paused' && (
                      <button
                        onClick={() => window.clipverse.resumeJob(job.id)}
                        title="Resume download"
                        className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-teal hover:bg-cv-card-hover transition"
                      >
                        <Play className="w-4 h-4" />
                      </button>
                    )}

                    {isActive && (
                      <button
                        onClick={() => window.clipverse.cancelJob(job.id)}
                        title="Cancel download"
                        className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-muted hover:text-red-400 transition"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}

                    {(job.status === 'failed' || job.status === 'cancelled') && (
                      <button
                        onClick={() => window.clipverse.retryJob(job.id)}
                        title="Retry download"
                        className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-primary hover:bg-cv-card-hover transition"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}

                    {job.status === 'completed' && (
                      <button
                        onClick={() => window.clipverse.openFolder(job.finalOutputDir)}
                        title="Open output folder"
                        className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-teal hover:bg-cv-card-hover transition"
                      >
                        <FolderOpen className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      onClick={() => window.clipverse.removeJob(job.id)}
                      title="Remove from queue"
                      className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-muted hover:text-red-400 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <ProgressBar percent={job.overallPercent} status={job.status} />

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cv-muted">
                  <span>
                    {job.overallPercent.toFixed(1)}%
                    {job.speed ? ` • ${job.speed}` : ''}
                    {job.eta ? ` • ETA ${job.eta}` : ''}
                  </span>
                  {job.processingStatus && (
                    <span className="text-cv-purple">{job.processingStatus}</span>
                  )}
                </div>

                {!job.pauseSupported && isActive && job.pauseNote && (
                  <p className="text-[11px] text-cv-muted/80">{job.pauseNote}</p>
                )}

                {job.error && (
                  <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                    {job.error}
                  </div>
                )}

                {/* Individual Clip Progress Rows */}
                {job.clipsProgress.length > 0 && (
                  <div className="pt-2 border-t border-cv-border space-y-2">
                    {job.clipsProgress.map((clip) => (
                      <div
                        key={clip.clipId}
                        className="p-2.5 rounded-lg bg-cv-bg border border-cv-border space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-cv-text truncate">
                            {clip.clipName}{' '}
                            <span className="font-mono text-cv-muted">
                              ({clip.startTime} - {clip.endTime})
                            </span>
                          </span>
                          <span className="text-cv-muted capitalize shrink-0 ml-2">
                            {clip.status} • {clip.percent.toFixed(0)}%
                          </span>
                        </div>
                        <ProgressBar percent={clip.percent} status={clip.status} height="sm" />
                        {clip.error && (
                          <p className="text-[11px] text-red-400">{clip.error}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
