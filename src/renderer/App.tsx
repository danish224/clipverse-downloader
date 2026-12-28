import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppSettings,
  BinaryStatus,
  DownloadJob,
  FileConflictDecision,
  FileConflictPrompt,
} from '../shared/types';
import { ConflictModal } from './components/ConflictModal';
import { NavTab, Sidebar } from './components/Sidebar';
import { useTheme } from './hooks/useTheme';
import { About } from './pages/About';
import { Dashboard } from './pages/Dashboard';
import { History } from './pages/History';
import { Queue } from './pages/Queue';
import { Settings } from './pages/Settings';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('downloader');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [binaryStatus, setBinaryStatus] = useState<BinaryStatus | null>(null);
  const [jobs, setJobs] = useState<DownloadJob[]>([]);
  const [latestJobId, setLatestJobId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<(FileConflictPrompt & { promptId: string }) | null>(null);

  useTheme(settings?.theme ?? 'dark');

  const refreshBinaries = useCallback(
    async (customPaths?: { ytDlpPath?: string; ffmpegPath?: string }) => {
      const status = await window.clipverse.verifyBinaries(customPaths);
      setBinaryStatus(status);
    },
    []
  );

  useEffect(() => {
    void (async () => {
      const [loadedSettings, initialQueue] = await Promise.all([
        window.clipverse.getSettings(),
        window.clipverse.getQueue(),
      ]);
      setSettings(loadedSettings);
      setJobs(initialQueue);
      await refreshBinaries({
        ytDlpPath: loadedSettings.ytDlpPath,
        ffmpegPath: loadedSettings.ffmpegPath,
      });
    })();

    const unsubQueue = window.clipverse.onQueueUpdated((updatedJobs) => {
      setJobs(updatedJobs);
    });

    const unsubConflict = window.clipverse.onFileConflict((prompt) => {
      setConflict(prompt);
    });

    return () => {
      unsubQueue();
      unsubConflict();
    };
  }, [refreshBinaries]);

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const updated = await window.clipverse.updateSettings(patch);
    setSettings(updated);
  };

  const handleResolveConflict = async (promptId: string, decision: FileConflictDecision) => {
    setConflict(null);
    await window.clipverse.resolveConflict(promptId, decision);
  };

  const activeQueueCount = useMemo(
    () =>
      jobs.filter(
        (j) =>
          j.status === 'waiting' ||
          j.status === 'fetching' ||
          j.status === 'downloading' ||
          j.status === 'processing'
      ).length,
    [jobs]
  );

  const latestJob = useMemo(() => {
    if (!latestJobId) return jobs[0] ?? null;
    return jobs.find((j) => j.id === latestJobId) ?? jobs[0] ?? null;
  }, [jobs, latestJobId]);

  const binariesOk =
    binaryStatus !== null &&
    binaryStatus.ytDlp.executable &&
    binaryStatus.ffmpeg.executable;

  if (!settings) {
    return (
      <div className="h-screen w-screen bg-cv-bg text-cv-muted flex items-center justify-center text-sm">
        Loading Clipverse Downloader...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex bg-cv-bg text-cv-text overflow-hidden">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        activeQueueCount={activeQueueCount}
        binariesOk={binariesOk}
      />

      <main className="flex-1 overflow-y-auto p-6 lg:p-8">
        {activeTab === 'downloader' && (
          <Dashboard
            settings={settings}
            binaryStatus={binaryStatus}
            latestJob={latestJob}
            onUpdateSettings={handleUpdateSettings}
            onGoToSettings={() => setActiveTab('settings')}
            onGoToQueue={() => setActiveTab('queue')}
            onJobStarted={(job) => setLatestJobId(job.id)}
          />
        )}

        {activeTab === 'queue' && <Queue jobs={jobs} />}

        {activeTab === 'history' && (
          <History onRetried={() => setActiveTab('queue')} />
        )}

        {activeTab === 'settings' && (
          <Settings
            settings={settings}
            binaryStatus={binaryStatus}
            onUpdateSettings={handleUpdateSettings}
            onVerifyBinaries={refreshBinaries}
          />
        )}

        {activeTab === 'about' && <About binaryStatus={binaryStatus} />}
      </main>

      <ConflictModal conflict={conflict} onResolve={handleResolveConflict} />
    </div>
  );
};
