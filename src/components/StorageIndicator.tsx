import React from 'react';
import { HardDrive } from 'lucide-react';
import type { StorageEstimateInfo } from '../types/audio';
import { formatBytes } from '../utils/formatters';

interface StorageIndicatorProps {
  storageInfo: StorageEstimateInfo;
  compact?: boolean;
}

export const StorageIndicator: React.FC<StorageIndicatorProps> = ({ storageInfo, compact = false }) => {
  const pct =
    storageInfo.supported && storageInfo.quotaBytes > 0
      ? Math.min(100, Math.round((storageInfo.usedBytes / storageInfo.quotaBytes) * 100))
      : 0;

  if (compact) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
        <HardDrive className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
        {storageInfo.supported ? (
          <span>
            {formatBytes(storageInfo.usedBytes)} / {formatBytes(storageInfo.quotaBytes)}
          </span>
        ) : (
          <span>Local IndexedDB</span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-slate-100/80 dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/80 p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <HardDrive className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
          <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Browser Local Storage
          </span>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
          {storageInfo.supported
            ? `${formatBytes(storageInfo.usedBytes)} used · ${formatBytes(storageInfo.quotaBytes)} est. quota`
            : 'Quota details unavailable'}
        </span>
      </div>
      {storageInfo.supported && (
        <div className="mt-3 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-300"
            style={{ width: `${Math.max(pct, storageInfo.usedBytes > 0 ? 2 : 0)}%` }}
          />
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {storageInfo.persisted
          ? 'Persistent storage granted — your audio projects will not be evicted automatically.'
          : 'Audio stays inside this browser on your device and is never uploaded.'}
      </p>
    </div>
  );
};
