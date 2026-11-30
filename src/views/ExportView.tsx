import React from 'react';
import type { AudioProject } from '../types/audio';
import type { SpatialProfileId } from '../types/processing';
import type {
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ExportResult,
  ExportSampleRate,
} from '../types/export';
import { ExportPanel } from '../components/ExportPanel';

interface ExportViewProps {
  project: AudioProject | null;
  profileId: SpatialProfileId;
  defaultFormat: ExportFormat;
  defaultSampleRate: ExportSampleRate;
  progress: ExportProgress;
  lastResult: ExportResult | null;
  onStartExport: (options: ExportOptions, saveToLibrary: boolean) => Promise<ExportResult | null>;
  onCancelExport: () => void;
  onGoToStudio: () => void;
  onResetProgress: () => void;
}

export const ExportView: React.FC<ExportViewProps> = (props) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
          Export Centre
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Deterministic OfflineAudioContext rendering followed by native or WASM client-side encoding.
        </p>
      </div>
      <ExportPanel {...props} />
    </div>
  );
};
