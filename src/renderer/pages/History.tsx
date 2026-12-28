import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  FolderOpen,
  RotateCcw,
  Search,
  Trash2,
  FileX,
} from 'lucide-react';
import { HistoryEntry, Platform } from '../../shared/types';
import { PlatformBadge } from '../components/PlatformBadge';

interface HistoryProps {
  onRetried: () => void;
}

export const History: React.FC<HistoryProps> = ({ onRetried }) => {
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<Platform | 'all'>('all');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadHistory = async () => {
    const list = await window.clipverse.listHistory({
      search,
      platform: platformFilter,
    });
    setEntries(list);
    setPlatforms(await window.clipverse.historyPlatforms());
  };

  useEffect(() => {
    void loadHistory();
  }, [search, platformFilter]);

  useEffect(() => {
    const unsub = window.clipverse.onHistoryUpdated(() => {
      void loadHistory();
    });
    return unsub;
  }, [search, platformFilter]);

  const handleOpenFile = async (outputPath: string) => {
    const res = await window.clipverse.openFile(outputPath);
    if (!res.ok && res.error) {
      setStatusMessage(res.error);
    }
  };

  const handleRevealFolder = async (outputPath: string) => {
    const res = await window.clipverse.revealFile(outputPath);
    if (!res.ok && res.error) {
      setStatusMessage(res.error);
    }
  };

  const handleRetry = async (entry: HistoryEntry) => {
    if (!entry.requestJson) {
      setStatusMessage('Cannot retry this entry because original job parameters were not saved.');
      return;
    }
    await window.clipverse.retryHistoryEntry(entry.requestJson);
    onRetried();
  };

  const handleDeleteEntry = async (id: string) => {
    await window.clipverse.deleteHistoryEntry(id);
    await loadHistory();
  };

  const handleDeleteFileFromDisk = async (entry: HistoryEntry) => {
    const confirmed = window.confirm(
      `Permanently delete the downloaded file from disk?\n\n${entry.outputPath}\n\nThis cannot be undone.`
    );
    if (!confirmed) return;

    const res = await window.clipverse.deleteFile(entry.outputPath);
    if (res.ok) {
      setStatusMessage('File deleted from disk.');
    } else {
      setStatusMessage(res.error ?? 'Could not delete file.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-cv-text">Download History</h2>
          <p className="text-xs text-cv-muted mt-0.5">
            Stored locally in SQLite. Deleting history entries never deletes your downloaded files.
          </p>
        </div>

        {entries.length > 0 && (
          <button
            onClick={async () => {
              if (window.confirm('Clear all download history entries? (Downloaded files on disk will NOT be deleted.)')) {
                await window.clipverse.clearHistory();
                await loadHistory();
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-cv-card border border-cv-border text-xs font-medium text-cv-muted hover:text-red-400 transition self-start"
          >
            Clear History
          </button>
        )}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-cv-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by video title, URL, or output path..."
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-cv-card border border-cv-border text-sm text-cv-text focus:outline-none focus:border-cv-primary"
          />
        </div>

        <select
          value={platformFilter}
          onChange={(e) => setPlatformFilter(e.target.value as Platform | 'all')}
          className="px-3 py-2 rounded-lg bg-cv-card border border-cv-border text-sm text-cv-text focus:outline-none focus:border-cv-primary"
        >
          <option value="all">All Platforms</option>
          {platforms.map(platform => <option key={platform} value={platform}>{platform}</option>)}
        </select>
      </div>

      {statusMessage && (
        <div className="p-3 rounded-lg bg-cv-card border border-cv-border text-xs text-cv-muted flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-cv-primary hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {entries.length === 0 ? (
        <div className="bg-cv-card border border-cv-border rounded-xl p-12 text-center text-sm text-cv-muted">
          No download history found.
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="bg-cv-card border border-cv-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <PlatformBadge platform={entry.platform} />
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-cv-bg border border-cv-border text-cv-text capitalize">
                    {entry.mode === 'clips' ? 'Timestamp Clips' : 'Full Video'}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[11px] bg-cv-bg border border-cv-border text-cv-muted">
                    {entry.quality}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold capitalize ${
                      entry.status === 'completed'
                        ? 'bg-cv-teal/15 text-cv-teal'
                        : entry.status === 'failed'
                        ? 'bg-red-500/15 text-red-400'
                        : 'bg-slate-500/15 text-cv-muted'
                    }`}
                  >
                    {entry.status}
                  </span>
                  <span className="text-[11px] text-cv-muted">
                    {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </div>

                <h4 className="text-sm font-semibold text-cv-text truncate">{entry.title}</h4>

                {entry.timestamps && (
                  <p className="text-xs text-cv-muted truncate">
                    Clips: <span className="font-mono">{entry.timestamps}</span>
                  </p>
                )}

                <p className="text-xs text-cv-muted font-mono truncate">{entry.outputPath}</p>

                {entry.error && (
                  <p className="text-xs text-red-400">{entry.error}</p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {entry.status === 'completed' && (
                  <button
                    onClick={() => handleOpenFile(entry.outputPath)}
                    title="Open downloaded file"
                    className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-text hover:text-cv-primary transition"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={() => handleRevealFolder(entry.outputPath)}
                  title="Open containing folder"
                  className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-teal hover:bg-cv-card-hover transition"
                >
                  <FolderOpen className="w-4 h-4" />
                </button>

                {entry.status === 'failed' && entry.requestJson && (
                  <button
                    onClick={() => handleRetry(entry)}
                    title="Retry failed job"
                    className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-primary hover:bg-cv-card-hover transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}

                {entry.status === 'completed' && (
                  <button
                    onClick={() => handleDeleteFileFromDisk(entry)}
                    title="Delete downloaded file from disk"
                    className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-muted hover:text-amber-400 transition"
                  >
                    <FileX className="w-4 h-4" />
                  </button>
                )}

                <button
                  onClick={() => handleDeleteEntry(entry.id)}
                  title="Delete history entry"
                  className="p-2 rounded-lg bg-cv-bg border border-cv-border text-cv-muted hover:text-red-400 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
