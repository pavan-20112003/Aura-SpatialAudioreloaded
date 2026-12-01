import React, { useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  FileAudio,
  Layers,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { AudioProject, ProcessedVersion } from '../types/audio';
import type {
  CustomPreset,
  DspParams,
  EqBandCount,
  EqConfig,
  EqPresetId,
  SpatialProfileId,
} from '../types/processing';
import type { RealtimeAudioEngine } from '../services/audioProcessor';
import { Waveform } from '../components/Waveform';
import { SpectrumVisualizer } from '../components/SpectrumVisualizer';
import { ProfileSelector } from '../components/ProfileSelector';
import { AdvancedControls } from '../components/AdvancedControls';
import { Equalizer } from '../components/Equalizer';
import { PresetManagerSection } from '../components/PresetManagerSection';
import { formatBytes, formatSampleRate, formatTime } from '../utils/formatters';

interface StudioViewProps {
  project: AudioProject | null;
  projectVersions: ProcessedVersion[];
  activeVersion: ProcessedVersion | null;
  profileId: SpatialProfileId;
  intensity: number;
  stationaryMode: boolean;
  dspParams: DspParams;
  eqConfig: EqConfig;
  customPresets: CustomPreset[];
  audioPresetsLibrary: CustomPreset[];
  engine: RealtimeAudioEngine;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  monitorMode: 'A' | 'B';
  onSeek: (sec: number) => void;
  onSelectProfile: (id: SpatialProfileId) => void;
  onIntensityChange: (val: number) => void;
  onToggleStationary: (stationary: boolean) => void;
  onResetProfile: () => void;
  onChangeParam: <K extends keyof DspParams>(key: K, val: DspParams[K]) => void;
  onUpdateEq: (updater: (prev: EqConfig) => EqConfig) => void;
  onResetEq: () => void;
  onChangeEqBandCount: (count: EqBandCount) => void;
  onApplyEqPreset: (preset: EqPresetId) => void;
  onSavePreset: (name: string) => Promise<void>;
  onLoadPreset: (preset: CustomPreset) => void;
  onRenamePreset: (preset: CustomPreset, newName: string) => Promise<void>;
  onUpdatePresetFromCurrent: (preset: CustomPreset) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
  onSaveVersion: (name?: string, overwriteId?: string) => Promise<ProcessedVersion | null>;
  onLoadVersion: (ver: ProcessedVersion) => Promise<void>;
  onRenameVersion: (ver: ProcessedVersion, name: string) => Promise<void>;
  onDeleteVersion: (ver: ProcessedVersion) => Promise<void>;
  onGoToExport: () => void;
  onGoHome: () => void;
  onLoadSample: () => Promise<void>;
}

export const StudioView: React.FC<StudioViewProps> = ({
  project,
  projectVersions,
  activeVersion,
  profileId,
  intensity,
  stationaryMode,
  dspParams,
  eqConfig,
  customPresets,
  audioPresetsLibrary,
  engine,
  isPlaying,
  currentTime,
  duration,
  monitorMode,
  onSeek,
  onSelectProfile,
  onIntensityChange,
  onToggleStationary,
  onResetProfile,
  onChangeParam,
  onUpdateEq,
  onResetEq,
  onChangeEqBandCount,
  onApplyEqPreset,
  onSavePreset,
  onLoadPreset,
  onRenamePreset,
  onUpdatePresetFromCurrent,
  onDeletePreset,
  onSaveVersion,
  onLoadVersion,
  onRenameVersion,
  onDeleteVersion,
  onGoToExport,
  onGoHome,
  onLoadSample,
}) => {
  const [newVersionName, setNewVersionName] = useState('');
  const [overwritePending, setOverwritePending] = useState(false);
  const [editingVersionId, setEditingVersionId] = useState<string | null>(null);
  const [draftVerName, setDraftVerName] = useState('');

  if (!project) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800 p-8 sm:p-12 text-center space-y-4">
        <FileAudio className="w-10 h-10 text-blue-500 mx-auto" />
        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
          Processing Studio is Ready
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Upload an audio file or load our multi-instrument studio reference track to sculpt width, depth, and multi-band EQ in real time.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onGoHome}
            className="rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
          >
            Go to Upload
          </button>
          <button
            type="button"
            onClick={() => void onLoadSample()}
            className="rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
          >
            Load Sample Track
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* A. Audio Information Header */}
      <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {/* Generated Waveform Thumbnail Emblem */}
          <div className="h-14 w-14 rounded-xl bg-gradient-to-br from-blue-600/20 to-violet-600/20 border border-blue-500/30 flex items-end justify-center gap-1 p-2.5 shrink-0" aria-hidden="true">
            {project.waveformPeaks.slice(0, 8).map((p, i) => (
              <span
                key={i}
                className="w-1 rounded-full bg-blue-500"
                style={{ height: `${Math.max(20, Math.round(p * 100))}%` }}
              />
            ))}
          </div>

          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white truncate">
              {project.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{formatTime(project.duration)}</span>
              <span aria-hidden="true">·</span>
              <span>{project.format}</span>
              <span aria-hidden="true">·</span>
              <span>{formatSampleRate(project.sampleRate)}</span>
              <span aria-hidden="true">·</span>
              <span>{project.channels === 2 ? 'Stereo (2ch)' : `${project.channels}ch`}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(project.fileSize)}</span>
              <span aria-hidden="true">·</span>
              <span>Peak {project.peakDb} dBFS</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onGoToExport}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Export Master
        </button>
      </div>

      {/* B. Interactive Waveform & Real-Time FFT Spectrum */}
      <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-5">
        <Waveform
          peaks={project.waveformPeaks}
          currentTime={currentTime}
          duration={duration}
          isProcessedPreview={monitorMode === 'B'}
          onSeek={onSeek}
        />
        <SpectrumVisualizer
          engine={engine}
          isPlaying={isPlaying}
          monitorMode={monitorMode}
        />
      </div>

      {/* C/D/E. Spatial Profiles, Stationary Mode & Custom Intensity */}
      <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5">
        <ProfileSelector
          profileId={profileId}
          intensity={intensity}
          stationaryMode={stationaryMode}
          motionDirection={dspParams.motionDirection}
          onSelectProfile={onSelectProfile}
          onIntensityChange={onIntensityChange}
          onToggleStationary={onToggleStationary}
          onMotionDirectionChange={(dir) => onChangeParam('motionDirection', dir)}
          onReset={onResetProfile}
        />
      </div>

      {/* Multiple Version Management */}
      <section
        aria-labelledby="versions-heading"
        className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Layers className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="versions-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                Processed Versions ({projectVersions.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Save multiple spatial mixes for side-by-side comparison without altering the original file.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newVersionName}
              onChange={(e) => setNewVersionName(e.target.value)}
              placeholder="Optional version name..."
              aria-label="New processed version name"
              className="rounded-lg bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 min-h-[36px]"
            />
            <button
              type="button"
              onClick={async () => {
                await onSaveVersion(newVersionName);
                setNewVersionName('');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              Save as New Version
            </button>

            {activeVersion && !overwritePending && (
              <button
                type="button"
                onClick={() => setOverwritePending(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
              >
                <Save className="w-3.5 h-3.5" />
                Update Selected
              </button>
            )}

            {activeVersion && overwritePending && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveVersion(activeVersion.name, activeVersion.id);
                    setOverwritePending(false);
                  }}
                  className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-2 text-xs font-semibold text-white min-h-[36px]"
                >
                  Confirm Overwrite "{activeVersion.name}"
                </button>
                <button
                  type="button"
                  onClick={() => setOverwritePending(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-500 min-h-[36px]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {projectVersions.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {projectVersions.map((ver) => {
              const isActive = ver.id === activeVersion?.id;
              const isEditing = editingVersionId === ver.id;

              return (
                <div
                  key={ver.id}
                  className={`rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 ${
                    isActive
                      ? 'border-blue-500 bg-blue-600/10'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14]'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void onRenameVersion(ver, draftVerName);
                        setEditingVersionId(null);
                      }}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={draftVerName}
                        onChange={(e) => setDraftVerName(e.target.value)}
                        aria-label={`Rename version ${ver.name}`}
                        autoFocus
                        className="flex-1 min-w-0 rounded border border-blue-500 bg-white dark:bg-[#0d101b] px-2 py-1 text-xs text-slate-900 dark:text-white"
                      />
                      <button type="submit" aria-label="Save version name" className="p-1 text-blue-500">
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingVersionId(null)}
                        aria-label="Cancel version rename"
                        className="p-1 text-slate-400"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void onLoadVersion(ver)}
                        className="text-left min-w-0 flex-1"
                      >
                        <span className="text-xs font-semibold text-slate-900 dark:text-white block truncate">
                          {ver.name}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {ver.params.stereoWidth}% W · {ver.stationaryMode ? 'Stationary' : 'Motion'} · Mono {ver.monoCompatibilityScore}%
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVersionId(ver.id);
                            setDraftVerName(ver.name);
                          }}
                          aria-label={`Rename version ${ver.name}`}
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteVersion(ver)}
                          aria-label={`Delete version ${ver.name}`}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Collapsible Advanced Mastering Controls */}
      <AdvancedControls
        params={dspParams}
        customPresets={customPresets}
        onChangeParam={onChangeParam}
        onResetToPreset={onResetProfile}
        onSavePreset={onSavePreset}
        onLoadPreset={onLoadPreset}
        onDeletePreset={onDeletePreset}
      />

      {/* Collapsible Multi-Band Equaliser */}
      <Equalizer
        eqConfig={eqConfig}
        onUpdateEq={onUpdateEq}
        onChangeBandCount={onChangeEqBandCount}
        onApplyPreset={onApplyEqPreset}
        onResetEq={onResetEq}
      />

      {/* My Audio Presets Library (10 Built-In + Custom CRUD) */}
      <PresetManagerSection
        presets={audioPresetsLibrary}
        onApplyPreset={onLoadPreset}
        onCreatePreset={onSavePreset}
        onRenamePreset={onRenamePreset}
        onUpdatePresetFromCurrent={onUpdatePresetFromCurrent}
        onDeletePreset={onDeletePreset}
      />
    </div>
  );
};
