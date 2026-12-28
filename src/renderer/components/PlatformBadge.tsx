import React from 'react';
import { Platform } from '../../shared/types';

interface PlatformBadgeProps {
  platform: Platform;
}

const STYLES = new Map([
  ['youtube', 'bg-red-500/15 text-red-400 border-red-500/30'],
  ['twitch', 'bg-purple-500/15 text-purple-400 border-purple-500/30'],
  ['kick', 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'],
]);

export const PlatformBadge: React.FC<PlatformBadgeProps> = ({ platform }) => {
  const classes = STYLES.get(platform.toLowerCase()) ?? 'bg-slate-500/15 text-cv-muted border-slate-500/30';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium border ${classes}`}
    >
      {platform}
    </span>
  );
};
