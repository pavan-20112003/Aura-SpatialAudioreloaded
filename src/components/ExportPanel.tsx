import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileAudio,
  FolderPlus,
  Loader2,
  Sliders,
  XCircle,
} from 'lucide-react';
import type { AudioProject } from '../types/audio';
import type { SpatialProfileId } from '../types/processing';
import type {
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ExportResult,
  ExportSampleRate,
  FlacCompression,
  Mp3Bitrate,
  OggQuality,
  WavBitDepth,
} from '../types/export';
import { estimateExportSizeBytes } from '../services/audioEncoder';
import { getSpatialProfile } from '../services/spatialProfiles';
import { formatBytes, formatSampleRate, sanitizeFileName } from '../utils/formatters';

interface ExportPanelProps {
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

export const ExportPanel: React.FC<ExportPanelProps> = ({
  project,
  profileId,
  defaultFormat,
  defaultSampleRate,
  progress,
  lastResult,
  onStartExport,
  onCancelExport,
  onGoToStudio,
  onResetProgress,
}) => {
  const [format, setFormat] = useState<ExportFormat>(defaultFormat);
  const [wavBitDepth, setWavBitDepth] = useState<WavBitDepth>(24);
  const [mp3Bitrate, setMp3Bitrate] = useState<Mp3Bitrate>(320);
  const [flacCompression, setFlacCompression] = useState<FlacCompression>(5);
  const [oggQuality, setOggQuality] = useState<OggQuality>(8);
  const [sampleRate, setSampleRate] = useState<ExportSampleRate>(defaultSampleRate);
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [fileName, setFileName] = useState('');

  const profile = getSpatialProfile(profileId);

  useEffect(() => {
    if (!project) return;
    const suffix = profileId === 'original' ? 'original' : profileId;
    const qSuffix = format === 'mp3' ? `_${mp3Bitrate}kbps` : '';
    setFileName(`${sanitizeFileName(project.title)}_${suffix}${qSuffix}`);
  }, [project, profileId, format, mp3Bitrate]);

  const effectiveSampleRate = useMemo(() => {
    if (!project) return 44100;
    return sampleRate === 'original' ? project.sampleRate : sampleRate;
  }, [project, sampleRate]);

  const estimatedBytes = useMemo(() => {
    if (!project) return 0;
    return estimateExportSizeBytes(project.duration, effectiveSampleRate, project.channels, {
      format,
      wavBitDepth,
      mp3Bitrate,
      flacCompression,
      oggQuality,
    });
  }, [project, effectiveSampleRate, format, wavBitDepth, mp3Bitrate, flacCompression, oggQuality]);

  if (!project) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800 p-8 text-center">
        <FileAudio className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
          No active track selected
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Upload or open an audio project in Processing Studio to render and export it.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500"
        >
          Open Studio
        </button>
      </div>
    );
  }

  const isBusy = progress.stage === 'rendering' || progress.stage === 'resampling' || progress.stage === 'encoding';

  const triggerDownload = (result: ExportResult) => {
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Track & Active Chain Summary */}
      <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {project.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            Source: {project.format} · {formatSampleRate(project.sampleRate)} · {project.channels}ch · Profile: {profile.name}
          </p>
        </div>
        <div className="text-left sm:text-right">
          <span className="text-xs text-slate-500 dark:text-slate-400 block">Estimated Output Size</span>
          <span className="text-lg font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
            ~{formatBytes(estimatedBytes)}
          </span>
        </div>
      </div>

      {/* Honest Lossy-to-Lossless Notice */}
      {project.isLossySource && (format === 'wav' || format === 'flac') && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 flex items-start gap-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Source audio is {project.format} (lossy). Exporting to {format.toUpperCase()} preserves your spatial DSP processing without adding a second lossy compression pass, though it cannot restore audio detail discarded by the original encoder.
          </p>
        </div>
      )}

      {/* Format Selection */}
      <div className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Output Format
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="radiogroup" aria-label="Export audio format">
            {(
              [
                { id: 'wav', title: 'WAV', desc: 'Uncompressed RIFF PCM' },
                { id: 'mp3', title: 'MP3', desc: 'LAME WASM MPEG-1' },
                { id: 'flac', title: 'FLAC', desc: 'Lossless libFLAC WASM' },
                { id: 'ogg', title: 'OGG Vorbis', desc: 'Xiph Vorbis WASM' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={format === item.id}
                onClick={() => setFormat(item.id)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  format === item.id
                    ? 'border-blue-500 bg-blue-600/15 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className="text-sm font-semibold block">{item.title}</span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                  {item.desc}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Format-specific quality & sample rate */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {format === 'wav' && (
            <div>
              <label htmlFor="wav-depth" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                PCM Bit Depth
              </label>
              <select
                id="wav-depth"
                value={wavBitDepth}
                onChange={(e) => setWavBitDepth(Number(e.target.value) as WavBitDepth)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value={16}>16-bit PCM (CD Standard)</option>
                <option value={24}>24-bit PCM (Studio Mastering)</option>
                <option value={32}>32-bit IEEE Float (Max Headroom)</option>
              </select>
            </div>
          )}

          {format === 'mp3' && (
            <div>
              <label htmlFor="mp3-bitrate" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                MP3 Bitrate
              </label>
              <select
                id="mp3-bitrate"
                value={mp3Bitrate}
                onChange={(e) => setMp3Bitrate(Number(e.target.value) as Mp3Bitrate)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps (Insane / Max)</option>
              </select>
            </div>
          )}

          {format === 'flac' && (
            <div>
              <label htmlFor="flac-comp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                FLAC Compression Level
              </label>
              <select
                id="flac-comp"
                value={flacCompression}
                onChange={(e) => setFlacCompression(Number(e.target.value) as FlacCompression)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value={0}>Level 0 (Fastest)</option>
                <option value={2}>Level 2 (Balanced)</option>
                <option value={5}>Level 5 (Standard)</option>
                <option value={8}>Level 8 (Smallest File)</option>
              </select>
            </div>
          )}

          {format === 'ogg' && (
            <div>
              <label htmlFor="ogg-qual" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Vorbis Quality
              </label>
              <select
                id="ogg-qual"
                value={oggQuality}
                onChange={(e) => setOggQuality(Number(e.target.value) as OggQuality)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                <option value={2}>Q2 (~96 kbps)</option>
                <option value={4}>Q4 (~128 kbps)</option>
                <option value={6}>Q6 (~192 kbps)</option>
                <option value={8}>Q8 (~256 kbps)</option>
                <option value={10}>Q10 (~500 kbps)</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="export-sr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Sample Rate
            </label>
            <select
              id="export-sr"
              value={sampleRate}
              onChange={(e) => {
                const v = e.target.value;
                setSampleRate(v === 'original' ? 'original' : (Number(v) as 44100 | 48000));
              }}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              <option value="original">Original ({formatSampleRate(project.sampleRate)})</option>
              <option value={44100}>44100 Hz (44.1 kHz)</option>
              <option value={48000}>48000 Hz (48 kHz)</option>
            </select>
          </div>

          <div>
            <label htmlFor="export-filename" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Output Filename
            </label>
            <div className="flex items-center rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 overflow-hidden">
              <input
                id="export-filename"
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                className="flex-1 bg-transparent px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none min-w-0"
              />
              <span className="px-3 text-xs font-mono text-slate-500 dark:text-slate-400">
                .{format}
              </span>
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={saveToLibrary}
            onChange={(e) => setSaveToLibrary(e.target.checked)}
            className="rounded border-slate-400 text-blue-600"
          />
          Save rendered version to local library alongside original track
        </label>

        {/* Action & Progress Area */}
        <div className="pt-2 space-y-4">
          {isBusy && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
                  {progress.message}
                </span>
                <span className="font-mono tabular-nums text-blue-500">
                  {progress.progress}%
                  {progress.estimatedSecondsRemaining !== undefined &&
                    ` · ~${progress.estimatedSecondsRemaining}s`}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-150"
                  style={{ width: `${progress.progress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={onCancelExport}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-500 hover:text-rose-400"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancel Processing
              </button>
            </div>
          )}

          {progress.stage === 'complete' && lastResult && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Render Complete · {lastResult.fileName}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                {formatBytes(lastResult.sizeBytes)} · {formatSampleRate(lastResult.sampleRate)} · {lastResult.format.toUpperCase()}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => triggerDownload(lastResult)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white transition-colors min-h-[40px]"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download {lastResult.format.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={onResetProgress}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Export Another Format
                </button>
                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Process Another Profile
                </button>
              </div>
            </div>
          )}

          {!isBusy && progress.stage !== 'complete' && (
            <button
              type="button"
              onClick={async () => {
                const res = await onStartExport(
                  {
                    format,
                    wavBitDepth,
                    mp3Bitrate,
                    flacCompression,
                    oggQuality,
                    sampleRate,
                    fileName,
                  },
                  saveToLibrary,
                );
                if (res) {
                  triggerDownload(res);
                }
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 px-6 py-3.5 text-sm font-semibold text-white transition-colors min-h-[48px]"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Render & Download {format.toUpperCase()}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
