import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { FileConflictDecision, FileConflictPrompt } from '../../shared/types';

interface ConflictModalProps {
  conflict: (FileConflictPrompt & { promptId: string }) | null;
  onResolve: (promptId: string, decision: FileConflictDecision) => void;
}

export const ConflictModal: React.FC<ConflictModalProps> = ({ conflict, onResolve }) => {
  if (!conflict) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md bg-cv-card border border-cv-border rounded-2xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-cv-text">File Already Exists</h3>
            <p className="text-xs text-cv-muted mt-1 break-all">
              <span className="font-medium text-cv-text">{conflict.fileName}</span> already exists at:
              <br />
              <code className="text-[11px]">{conflict.targetPath}</code>
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-2">
          <button
            onClick={() => onResolve(conflict.promptId, 'rename')}
            className="flex-1 px-3 py-2 rounded-lg text-xs font-medium bg-cv-primary text-white hover:bg-cv-primary/90 transition"
          >
            Auto-Rename
          </button>
          <button
            onClick={() => onResolve(conflict.promptId, 'skip')}
            className="flex-1 px-3 py-2 rounded-lg text-xs font-medium bg-cv-bg border border-cv-border text-cv-text hover:bg-cv-card-hover transition"
          >
            Skip File
          </button>
          <button
            onClick={() => onResolve(conflict.promptId, 'overwrite')}
            className="flex-1 px-3 py-2 rounded-lg text-xs font-medium bg-red-500/15 border border-red-500/30 text-red-400 hover:bg-red-500/25 transition"
          >
            Overwrite
          </button>
        </div>
      </div>
    </div>
  );
};
