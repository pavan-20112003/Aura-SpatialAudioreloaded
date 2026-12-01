import React, { useState } from 'react';
import { Cpu, ShieldCheck, Trash2 } from 'lucide-react';
import type { AppSettings, AppTheme, StorageEstimateInfo } from '../types/audio';
import type { SpatialProfileId } from '../types/processing';
import type { ExportFormat, ExportSampleRate } from '../types/export';
import { SPATIAL_PROFILES } from '../services/spatialProfiles';
import { StorageIndicator } from '../components/StorageIndicator';

interface SettingsViewProps {
  settings: AppSettings;
  storageInfo: StorageEstimateInfo;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onClearCache: () => Promise<void>;
  onClearLibrary: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  storageInfo,
  onUpdateSettings,
  onClearCache,
  onClearLibrary,
}) => {
  const [confirmClearLibrary, setConfirmClearLibrary] = useState(false);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
          Studio Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Configure default spatial mastering behavior, theme, local browser storage, and privacy controls.
        </p>
      </div>

      {/* Appearance & Defaults */}
      <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Appearance & Default Chain
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="setting-theme" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Interface Theme
            </label>
            <select
              id="setting-theme"
              value={settings.theme}
              onChange={(e) => void onUpdateSettings({ theme: e.target.value as AppTheme })}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="obsidian">Obsidian Black (Default)</option>
              <option value="midnight">Midnight Studio Navy</option>
              <option value="light">Daylight Studio</option>
            </select>
          </div>

          <div>
            <label htmlFor="setting-profile" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Spatial Profile
            </label>
            <select
              id="setting-profile"
              value={settings.defaultProfileId}
              onChange={(e) =>
                void onUpdateSettings({ defaultProfileId: e.target.value as SpatialProfileId })
              }
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {SPATIAL_PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.tagline}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="setting-intensity" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Intensity ({settings.defaultIntensity}%)
            </label>
            <input
              id="setting-intensity"
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.defaultIntensity}
              onChange={(e) => void onUpdateSettings({ defaultIntensity: Number(e.target.value) })}
              className="studio-slider w-full mt-2"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 px-4 py-3">
            <div>
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 block">
                Stationary Mode by Default
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Keep instruments anchored without auto-panning
              </span>
            </div>
            <input
              type="checkbox"
              aria-label="Default stationary spatial mode"
              checked={settings.defaultStationaryMode}
              onChange={(e) =>
                void onUpdateSettings({ defaultStationaryMode: e.target.checked })
              }
              className="rounded border-slate-400 text-blue-600 h-4 w-4"
            />
          </div>

          <div>
            <label htmlFor="setting-export-fmt" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Export Format
            </label>
            <select
              id="setting-export-fmt"
              value={settings.defaultExportFormat}
              onChange={(e) =>
                void onUpdateSettings({ defaultExportFormat: e.target.value as ExportFormat })
              }
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="wav">WAV (Uncompressed PCM)</option>
              <option value="mp3">MP3 (LAME)</option>
              <option value="flac">FLAC (Lossless)</option>
              <option value="ogg">OGG Vorbis</option>
            </select>
          </div>

          <div>
            <label htmlFor="setting-export-sr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Export Sample Rate
            </label>
            <select
              id="setting-export-sr"
              value={settings.defaultSampleRate}
              onChange={(e) => {
                const v = e.target.value;
                void onUpdateSettings({
                  defaultSampleRate: v === 'original' ? 'original' : (Number(v) as ExportSampleRate),
                });
              }}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="original">Match Original Source</option>
              <option value={44100}>44100 Hz</option>
              <option value={48000}>48000 Hz</option>
            </select>
          </div>
        </div>
      </section>

      {/* Local Storage Management */}
      <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Local Storage Management
        </h2>
        <StorageIndicator storageInfo={storageInfo} />

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => void onClearCache()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Cached Exports (Keep Originals)
          </button>

          {!confirmClearLibrary ? (
            <button
              type="button"
              onClick={() => setConfirmClearLibrary(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 px-4 py-2.5 text-xs font-medium min-h-[40px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Entire Library
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearLibrary();
                  setConfirmClearLibrary(false);
                }}
                className="rounded-xl bg-rose-600 hover:bg-rose-500 px-4 py-2.5 text-xs font-semibold text-white min-h-[40px]"
              >
                Confirm Delete All Projects
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearLibrary(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300 min-h-[40px]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Architecture, Limitations & Privacy */}
      <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-500" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Privacy & Local Processing Guarantee
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          All audio decoding, real-time spatial DSP, multi-band equalisation, offline rendering, and WAV/MP3/FLAC/OGG encoding execute strictly inside your browser using Web Audio API, IndexedDB, and client-side WebAssembly encoders. No uploaded audio files or project metadata are transmitted to any external server.
        </p>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Cpu className="w-4 h-4 text-blue-500" aria-hidden="true" />
            <span>Browser DSP, Native Android Privacy & Background Execution</span>
          </div>
          <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-disc list-inside leading-relaxed">
            <li>
              Audio decoding uses the browser&apos;s native media codecs via <code className="font-mono">AudioContext.decodeAudioData</code>, expanding compressed audio locally in memory.
            </li>
            <li>
              No microphone audio, external app playback capture, or local track data is ever recorded, persisted silently, or uploaded.
            </li>
            <li>
              Native Android AURA Player Mode runs strictly inside an explicit Foreground Service (<code className="font-mono">foregroundServiceType=&quot;mediaPlayback&quot;</code>) with persistent media notification controls, pauses safely on Bluetooth disconnect (<code className="font-mono">ACTION_AUDIO_BECOMING_NOISY</code>), and releases audio focus cleanly when stopped.
            </li>
            <li>
              Final exports render deterministically through <code className="font-mono">OfflineAudioContext</code> using the exact same Mid-Side, low-end bass-lock, velvet-noise reflection, and limiter graph as live preview.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
};
