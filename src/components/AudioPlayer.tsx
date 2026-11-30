import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Repeat,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime } from '../utils/formatters';

interface AudioPlayerProps {
  title: string;
  versionLabel: string;
  hasAudio: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  loop: boolean;
  monitorMode: 'A' | 'B';
  hasMultipleVersions: boolean;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onPlaybackRateChange: (rate: number) => void;
  onToggleLoop: () => void;
  onMonitorChange: (mode: 'A' | 'B') => void;
  onPrevVersion: () => void;
  onNextVersion: () => void;
}

export const AudioPlayer: React.FC<AudioPlayerProps> = ({
  title,
  versionLabel,
  hasAudio,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  playbackRate,
  loop,
  monitorMode,
  hasMultipleVersions,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onPlaybackRateChange,
  onToggleLoop,
  onMonitorChange,
  onPrevVersion,
  onNextVersion,
}) => {
  if (!hasAudio) return null;

  const remaining = Math.max(0, duration - currentTime);

  return (
    <div
      aria-label="Audio playback transport"
      className="rounded-2xl md:rounded-none bg-white dark:bg-[#0d101b] md:bg-transparent md:dark:bg-transparent border border-slate-200 dark:border-slate-800/90 md:border-0 p-3.5 md:px-6 md:py-3"
    >
      <div className="flex flex-col gap-3">
        {/* Seek bar row */}
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-10 text-right shrink-0">
            {formatTime(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(0.1, duration)}
            step={0.05}
            value={currentTime}
            aria-label="Playback position"
            onChange={(e) => onSeek(Number(e.target.value))}
            className="studio-slider flex-1"
          />
          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 w-12 shrink-0">
            -{formatTime(remaining)}
          </span>
        </div>

        {/* Transport & A/B comparison controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 hidden sm:block">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{title}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{versionLabel}</p>
          </div>

          {/* Core play/version controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onPrevVersion}
              disabled={!hasMultipleVersions}
              aria-label="Previous processed version"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
              className="h-11 w-11 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center transition-colors shadow-sm"
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={onNextVersion}
              disabled={!hasMultipleVersions}
              aria-label="Next processed version"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* A/B Comparison Toggle */}
          <div
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label="A/B audio comparison"
          >
            <button
              type="button"
              onClick={() => onMonitorChange('A')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                monitorMode === 'A'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              A · Original
            </button>
            <button
              type="button"
              onClick={() => onMonitorChange('B')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                monitorMode === 'B'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              B · Processed
            </button>
          </div>

          {/* Loop, Speed, Volume */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLoop}
              aria-label="Toggle loop playback"
              aria-pressed={loop}
              className={`p-2 rounded-lg transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center ${
                loop
                  ? 'bg-blue-600/15 text-blue-500'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Repeat className="w-4 h-4" />
            </button>

            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(e) => onPlaybackRateChange(Number(e.target.value))}
              className="rounded-lg bg-slate-100 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 min-h-[36px]"
            >
              <option value={0.75}>0.75x</option>
              <option value={1}>1.0x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
            </select>

            <div className="hidden md:flex items-center gap-1.5 w-28">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                aria-label="Output volume"
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="studio-slider flex-1"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
