import React, { useEffect, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { formatTime } from '../utils/formatters';

interface WaveformProps {
  peaks: number[];
  currentTime: number;
  duration: number;
  isProcessedPreview: boolean;
  onSeek: (seconds: number) => void;
}

export const Waveform: React.FC<WaveformProps> = ({
  peaks,
  currentTime,
  duration,
  isProcessedPreview,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<1 | 2 | 4>(1);
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const midY = h / 2;

    ctx.clearRect(0, 0, w, h);

    // Subtle center baseline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Windowed slice when zoomed
    const totalBins = peaks.length || 1;
    const visibleFraction = 1 / zoom;
    let startFrac = 0;
    if (zoom > 1) {
      startFrac = Math.max(0, Math.min(1 - visibleFraction, progressRatio - visibleFraction / 2));
    }
    const endFrac = startFrac + visibleFraction;

    const startIdx = Math.floor(startFrac * totalBins);
    const endIdx = Math.min(totalBins, Math.ceil(endFrac * totalBins));
    const slice = peaks.slice(startIdx, Math.max(startIdx + 1, endIdx));

    const barStep = w / slice.length;
    const barWidth = Math.max(1.5, Math.min(4.5, barStep * 0.65));

    const activeColor = isProcessedPreview ? '#60a5fa' : '#cbd5e1';
    const inactiveColor = isProcessedPreview ? 'rgba(96, 165, 250, 0.28)' : 'rgba(148, 163, 184, 0.28)';

    slice.forEach((amp, i) => {
      const globalFrac = startFrac + ((i + 0.5) / slice.length) * visibleFraction;
      const x = i * barStep + (barStep - barWidth) / 2;
      const barH = Math.max(3, amp * (h * 0.84));
      ctx.fillStyle = globalFrac <= progressRatio ? activeColor : inactiveColor;
      ctx.beginPath();
      ctx.roundRect(x, midY - barH / 2, barWidth, barH, 1.5);
      ctx.fill();
    });

    // Playhead indicator inside visible window
    if (progressRatio >= startFrac && progressRatio <= endFrac) {
      const playX = ((progressRatio - startFrac) / visibleFraction) * w;
      ctx.strokeStyle = isProcessedPreview ? '#a78bfa' : '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(playX, 4);
      ctx.lineTo(playX, h - 4);
      ctx.stroke();
    }
  }, [peaks, progressRatio, zoom, isProcessedPreview]);

  const computeTimeFromPointer = (clientX: number): number => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || duration <= 0) return 0;
    const relX = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const visibleFraction = 1 / zoom;
    const startFrac =
      zoom > 1 ? Math.max(0, Math.min(1 - visibleFraction, progressRatio - visibleFraction / 2)) : 0;
    const targetFrac = Math.min(1, Math.max(0, startFrac + relX * visibleFraction));
    return targetFrac * duration;
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-200">
            {isProcessedPreview ? 'Processed Preview Active' : 'Original Reference Active'}
          </span>
          {hoverTime !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-blue-500">
                Seek {formatTime(hoverTime)}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => (z === 4 ? 2 : 1))}
            disabled={zoom === 1}
            aria-label="Zoom out waveform"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[32px] min-w-[32px] flex items-center justify-center"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {zoom}x
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => (z === 1 ? 2 : 4))}
            disabled={zoom === 4}
            aria-label="Zoom in waveform"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 min-h-[32px] min-w-[32px] flex items-center justify-center"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label="Audio waveform seek bar"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        onClick={(e) => onSeek(computeTimeFromPointer(e.clientX))}
        onMouseMove={(e) => setHoverTime(computeTimeFromPointer(e.clientX))}
        onMouseLeave={() => setHoverTime(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onSeek(Math.min(duration, currentTime + 5));
          if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 5));
        }}
        className="relative h-28 sm:h-32 w-full rounded-xl bg-slate-100 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 cursor-pointer overflow-hidden focus-visible:outline-2 focus-visible:outline-blue-500"
      >
        <canvas
          ref={canvasRef}
          data-testid="waveform-canvas"
          className="w-full h-full block"
        />
      </div>
    </div>
  );
};
