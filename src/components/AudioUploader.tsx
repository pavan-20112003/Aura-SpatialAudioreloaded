import React, { useMemo, useRef, useState } from 'react';
import { AudioWaveform, Loader2, Music2, Upload } from 'lucide-react';
import {
  getMaxRecommendedFileSizeBytes,
  getSupportedInputFormats,
} from '../services/audioDecoder';
import { formatBytes } from '../utils/formatters';

interface AudioUploaderProps {
  isDecoding: boolean;
  onFileSelected: (file: File) => Promise<void>;
  onLoadSample: () => Promise<void>;
}

export const AudioUploader: React.FC<AudioUploaderProps> = ({
  isDecoding,
  onFileSelected,
  onLoadSample,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const formats = useMemo(() => getSupportedInputFormats(), []);
  const supportedFormats = useMemo(() => formats.filter((f) => f.supported), [formats]);
  const { maxBytes, deviceMemoryGb } = useMemo(() => getMaxRecommendedFileSizeBytes(), []);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || isDecoding) return;
    void onFileSelected(files[0]);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`relative rounded-2xl border transition-colors p-6 sm:p-8 md:p-10 ${
        isDragging
          ? 'border-blue-500 bg-blue-500/10'
          : 'border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0d101b]'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.webm"
        className="sr-only"
        aria-label="Upload audio file"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="max-w-xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400 mb-3">
            <AudioWaveform className="w-4 h-4" aria-hidden="true" />
            <span>100% Client-Side Spatial Mastering Engine</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white text-balance">
            Upload audio to expand depth and width without moving instruments out of place
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Drag and drop a track here or browse your device. Original files remain untouched in local browser storage for A/B comparison and multi-format export.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">Decoded natively:</span>
            {supportedFormats.map((f, idx) => (
              <React.Fragment key={f.ext}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>{f.label}</span>
              </React.Fragment>
            ))}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Max recommended {formatBytes(maxBytes)} ({deviceMemoryGb} GB RAM profile)
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
          <button
            type="button"
            disabled={isDecoding}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 px-6 py-3.5 text-sm font-semibold text-white transition-colors min-h-[48px] whitespace-nowrap"
          >
            {isDecoding ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Decoding Audio...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" aria-hidden="true" />
                Upload Audio
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isDecoding}
            onClick={() => void onLoadSample()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800/80 disabled:opacity-60 px-5 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors min-h-[44px] whitespace-nowrap"
          >
            <Music2 className="w-4 h-4 text-violet-500" aria-hidden="true" />
            Load Sample Studio Track
          </button>
        </div>
      </div>
    </div>
  );
};
