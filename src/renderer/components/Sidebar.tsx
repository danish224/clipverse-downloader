import React from 'react';
import {
  Download,
  History,
  Info,
  ListOrdered,
  Scissors,
  Settings,
} from 'lucide-react';

export type NavTab = 'downloader' | 'queue' | 'history' | 'settings' | 'about';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeQueueCount: number;
  binariesOk: boolean;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'downloader', label: 'Downloader', icon: Download },
  { id: 'queue', label: 'Download Queue', icon: ListOrdered },
  { id: 'history', label: 'Download History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About', icon: Info },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  activeQueueCount,
  binariesOk,
}) => {
  return (
    <aside className="w-60 shrink-0 bg-cv-sidebar border-r border-cv-border flex flex-col justify-between select-none">
      <div>
        <div className="px-5 py-5 flex items-center gap-3 border-b border-cv-border">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cv-primary to-cv-purple flex items-center justify-center shadow-lg shadow-cv-primary/20">
            <Scissors className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-cv-text leading-tight">
              Clipverse
            </h1>
            <p className="text-[11px] text-cv-muted">Downloader</p>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-cv-primary/15 text-cv-primary border border-cv-primary/30'
                    : 'text-cv-muted hover:text-cv-text hover:bg-cv-card-hover border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>

                {item.id === 'queue' && activeQueueCount > 0 && (
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-cv-primary text-white">
                    {activeQueueCount}
                  </span>
                )}

                {item.id === 'settings' && !binariesOk && (
                  <span
                    className="w-2 h-2 rounded-full bg-amber-400"
                    title="Binary configuration needed"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-cv-border text-xs text-cv-muted">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              binariesOk ? 'bg-cv-teal' : 'bg-amber-400'
            }`}
          />
          <span>{binariesOk ? 'yt-dlp & FFmpeg ready' : 'Check binaries in Settings'}</span>
        </div>
      </div>
    </aside>
  );
};
