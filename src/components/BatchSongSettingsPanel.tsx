import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { BatchCommonSettings, CloudTrackItem, SongOverrideSettings } from '../types/batch';
import type {
  EqPresetId,
  MotionDirection,
  SpatialProfileId,
} from '../types/processing';
import type {
  ExportFormat,
  ExportSampleRate,
  FlacCompression,
  Mp3Bitrate,
  OggQuality,
  WavBitDepth,
} from '../types/export';
import { SPATIAL_PROFILES } from '../services/spatialProfiles';
import { resolveSongBatchSettings } from '../services/cloudLinkParser';

interface BatchSongSettingsPanelProps {
  track: CloudTrackItem;
  commonSettings: BatchCommonSettings;
  onUpdateOverride: (trackId: string, nextOverride: SongOverrideSettings | undefined) => void;
  onClose: () => void;
}

const EQ_PRESET_LABELS: Array<{ id: EqPresetId; label: string }> = [
  { id: 'flat', label: 'Flat (Bypass)' },
  { id: 'bass_boost', label: 'Bass Boost' },
  { id: 'treble', label: 'Treble Air' },
  { id: 'u_shaped', label: 'U-Shaped' },
  { id: 'v_shaped', label: 'V-Shaped' },
  { id: 'warm', label: 'Warm Studio' },
  { id: 'vocal_clarity', label: 'Vocal Clarity' },
  { id: 'instrument_clarity', label: 'Instrument Clarity' },
];

export const BatchSongSettingsPanel: React.FC<BatchSongSettingsPanelProps> = ({
  track,
  commonSettings,
  onUpdateOverride,
  onClose,
}) => {
  const effective = resolveSongBatchSettings(commonSettings, track.override);
  const hasOverride = Boolean(track.override && Object.keys(track.override).length > 0);

  const patchField = <K extends keyof BatchCommonSettings>(
    key: K,
    value: BatchCommonSettings[K],
  ) => {
    onUpdateOverride(track.id, {
      ...(track.override ?? {}),
      [key]: value,
    });
  };

  const setTravelMode = (mode: 'stationary' | MotionDirection) => {
    if (mode === 'stationary') {
      onUpdateOverride(track.id, {
        ...(track.override ?? {}),
        stationaryMode: true,
      });
    } else {
      onUpdateOverride(track.id, {
        ...(track.override ?? {}),
        stationaryMode: false,
        motionDirection: mode,
      });
    }
  };

  const activeTravelValue: 'stationary' | MotionDirection = effective.stationaryMode
    ? 'stationary'
    : effective.motionDirection;

  return (
    <div
      className="mt-3 rounded-xl bg-slate-50 dark:bg-[#080b14] border border-blue-500/40 p-4 space-y-4"
      role="region"
      aria-label={`Custom settings for ${track.title}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
            Custom Settings · {track.title}
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Changes here apply only to this song and will not override other songs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {hasOverride && (
            <button
              type="button"
              onClick={() => onUpdateOverride(track.id, undefined)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              Use Common Settings
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close custom settings for ${track.title}`}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label
            htmlFor={`song-profile-${track.id}`}
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Spatial Profile
          </label>
          <select
            id={`song-profile-${track.id}`}
            value={effective.profileId}
            onChange={(e) => patchField('profileId', e.target.value as SpatialProfileId)}
            className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
          >
            {SPATIAL_PROFILES.filter((p) => p.id !== 'custom').map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.params.stereoWidth}% W)
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
            <label htmlFor={`song-intensity-${track.id}`}>Intensity</label>
            <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {effective.intensity}%
            </span>
          </div>
          <input
            id={`song-intensity-${track.id}`}
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={effective.profileId === 'original'}
            value={effective.intensity}
            onChange={(e) => patchField('intensity', Number(e.target.value))}
            className="studio-slider w-full mt-2 disabled:opacity-40"
          />
        </div>

        <div>
          <label
            htmlFor={`song-travel-${track.id}`}
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Audio Travel (8D / 16D)
          </label>
          <select
            id={`song-travel-${track.id}`}
            value={activeTravelValue}
            onChange={(e) => setTravelMode(e.target.value as 'stationary' | MotionDirection)}
            className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="stationary">Stationary (Anchored)</option>
            <option value="left_to_right">Travel Left → Right</option>
            <option value="right_to_left">Travel Right → Left</option>
            <option value="ping_pong">8D Auto-Sweep (L ↔ R)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={`song-eq-${track.id}`}
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            EQ Preset
          </label>
          <select
            id={`song-eq-${track.id}`}
            value={effective.eqPresetId}
            onChange={(e) => patchField('eqPresetId', e.target.value as EqPresetId)}
            className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
          >
            {EQ_PRESET_LABELS.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`song-format-${track.id}`}
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Output Format
          </label>
          <select
            id={`song-format-${track.id}`}
            value={effective.format}
            onChange={(e) => patchField('format', e.target.value as ExportFormat)}
            className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="mp3">MP3 (LAME)</option>
            <option value="wav">WAV (PCM)</option>
            <option value="flac">FLAC (Lossless)</option>
            <option value="ogg">OGG Vorbis</option>
          </select>
        </div>

        {effective.format === 'mp3' && (
          <div>
            <label
              htmlFor={`song-mp3-${track.id}`}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              MP3 Bitrate
            </label>
            <select
              id={`song-mp3-${track.id}`}
              value={effective.mp3Bitrate}
              onChange={(e) => patchField('mp3Bitrate', Number(e.target.value) as Mp3Bitrate)}
              className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value={128}>128 kbps</option>
              <option value={192}>192 kbps</option>
              <option value={256}>256 kbps</option>
              <option value={320}>320 kbps</option>
            </select>
          </div>
        )}

        {effective.format === 'wav' && (
          <div>
            <label
              htmlFor={`song-wav-${track.id}`}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              WAV Bit Depth
            </label>
            <select
              id={`song-wav-${track.id}`}
              value={effective.wavBitDepth}
              onChange={(e) => patchField('wavBitDepth', Number(e.target.value) as WavBitDepth)}
              className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value={16}>16-bit PCM</option>
              <option value={24}>24-bit PCM</option>
              <option value={32}>32-bit Float</option>
            </select>
          </div>
        )}

        {effective.format === 'flac' && (
          <div>
            <label
              htmlFor={`song-flac-${track.id}`}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              FLAC Compression
            </label>
            <select
              id={`song-flac-${track.id}`}
              value={effective.flacCompression}
              onChange={(e) => patchField('flacCompression', Number(e.target.value) as FlacCompression)}
              className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value={0}>Level 0</option>
              <option value={2}>Level 2</option>
              <option value={5}>Level 5</option>
              <option value={8}>Level 8</option>
            </select>
          </div>
        )}

        {effective.format === 'ogg' && (
          <div>
            <label
              htmlFor={`song-ogg-${track.id}`}
              className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Vorbis Quality
            </label>
            <select
              id={`song-ogg-${track.id}`}
              value={effective.oggQuality}
              onChange={(e) => patchField('oggQuality', Number(e.target.value) as OggQuality)}
              className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value={2}>Q2</option>
              <option value={4}>Q4</option>
              <option value={6}>Q6</option>
              <option value={8}>Q8</option>
              <option value={10}>Q10</option>
            </select>
          </div>
        )}

        <div>
          <label
            htmlFor={`song-sr-${track.id}`}
            className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1"
          >
            Sample Rate
          </label>
          <select
            id={`song-sr-${track.id}`}
            value={effective.sampleRate}
            onChange={(e) => {
              const v = e.target.value;
              patchField('sampleRate', v === 'original' ? 'original' : (Number(v) as ExportSampleRate));
            }}
            className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
          >
            <option value="original">Original</option>
            <option value={44100}>44.1 kHz</option>
            <option value={48000}>48 kHz</option>
          </select>
        </div>

        {!effective.stationaryMode && (
          <div>
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
              <label htmlFor={`song-rate-${track.id}`}>Travel Speed</label>
              <span className="font-mono tabular-nums">{effective.motionRate.toFixed(2)} Hz</span>
            </div>
            <input
              id={`song-rate-${track.id}`}
              type="range"
              min={0.05}
              max={0.35}
              step={0.01}
              value={effective.motionRate}
              onChange={(e) => patchField('motionRate', Number(e.target.value))}
              className="studio-slider w-full mt-2"
            />
          </div>
        )}
      </div>
    </div>
  );
};
