import React from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ClipRange } from '../../shared/types';
import { validateClipRange } from '../../shared/validators';

interface ClipListEditorProps {
  clips: ClipRange[];
  durationSeconds: number;
  onAddClip: () => void;
  onRemoveClip: (id: string) => void;
  onRemoveAll: () => void;
  onUpdateClip: (id: string, patch: Partial<ClipRange>) => void;
}

export const ClipListEditor: React.FC<ClipListEditorProps> = ({
  clips,
  durationSeconds,
  onAddClip,
  onRemoveClip,
  onRemoveAll,
  onUpdateClip,
}) => {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-sm font-semibold text-cv-text">
            Timestamp Clips ({clips.length})
          </h4>
          <p className="text-xs text-cv-muted">
            Use <code className="font-mono text-cv-text">HH:MM:SS</code> format. Each clip downloads as a separate MP4 file.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAddClip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cv-primary hover:bg-cv-primary/90 text-white transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Clip
          </button>
          {clips.length > 0 && (
            <button
              type="button"
              onClick={onRemoveAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cv-bg border border-cv-border text-cv-muted hover:text-red-400 hover:border-red-500/30 transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove All
            </button>
          )}
        </div>
      </div>

      {clips.length === 0 ? (
        <div className="p-6 rounded-xl border border-dashed border-cv-border text-center text-xs text-cv-muted">
          No clips added yet. Click <strong>Add Clip</strong> to define a timestamp range.
        </div>
      ) : (
        <div className="space-y-2.5">
          {clips.map((clip, idx) => {
            const validationError = validateClipRange(clip, durationSeconds);
            return (
              <div
                key={clip.id}
                className={`p-3 rounded-xl bg-cv-bg border transition ${
                  validationError ? 'border-red-500/40' : 'border-cv-border'
                }`}
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <div className="md:col-span-5">
                    <label className="block text-[11px] text-cv-muted mb-1">
                      Clip {idx + 1} Name
                    </label>
                    <input
                      type="text"
                      value={clip.name}
                      onChange={(e) => onUpdateClip(clip.id, { name: e.target.value })}
                      placeholder={`Clip ${idx + 1}`}
                      className="w-full px-3 py-1.5 rounded-lg bg-cv-card border border-cv-border text-sm text-cv-text focus:outline-none focus:border-cv-primary"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[11px] text-cv-muted mb-1">
                      Start (HH:MM:SS)
                    </label>
                    <input
                      type="text"
                      value={clip.startTime}
                      onChange={(e) => onUpdateClip(clip.id, { startTime: e.target.value })}
                      placeholder="00:12:40"
                      className="w-full px-3 py-1.5 rounded-lg bg-cv-card border border-cv-border text-sm font-mono text-cv-text focus:outline-none focus:border-cv-primary"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[11px] text-cv-muted mb-1">
                      End (HH:MM:SS)
                    </label>
                    <input
                      type="text"
                      value={clip.endTime}
                      onChange={(e) => onUpdateClip(clip.id, { endTime: e.target.value })}
                      placeholder="00:13:18"
                      className="w-full px-3 py-1.5 rounded-lg bg-cv-card border border-cv-border text-sm font-mono text-cv-text focus:outline-none focus:border-cv-primary"
                    />
                  </div>

                  <div className="md:col-span-1 flex justify-end pt-4 md:pt-5">
                    <button
                      type="button"
                      onClick={() => onRemoveClip(clip.id)}
                      title="Remove clip"
                      className="p-2 rounded-lg text-cv-muted hover:text-red-400 hover:bg-red-500/10 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {validationError && (
                  <p className="mt-2 text-xs text-red-400">{validationError}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
