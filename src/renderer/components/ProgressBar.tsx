import React from 'react';
import { JobStatus } from '../../shared/types';

interface ProgressBarProps {
  percent: number;
  status: JobStatus;
  height?: 'sm' | 'md';
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  percent,
  status,
  height = 'md',
}) => {
  const clamped = Math.min(100, Math.max(0, percent));

  const barColor =
    status === 'completed'
      ? 'bg-cv-teal'
      : status === 'failed'
      ? 'bg-red-500'
      : status === 'cancelled'
      ? 'bg-slate-500'
      : status === 'processing'
      ? 'bg-cv-purple animate-pulse'
      : status === 'paused'
      ? 'bg-amber-400'
      : 'bg-gradient-to-r from-cv-primary to-cv-purple';

  return (
    <div
      className={`w-full bg-slate-800/70 rounded-full overflow-hidden ${
        height === 'sm' ? 'h-1.5' : 'h-2.5'
      }`}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
