import React, { useEffect, useRef, useState } from 'react';
import type { RealtimeAudioEngine } from '../services/audioProcessor';

interface SpectrumVisualizerProps {
  engine: RealtimeAudioEngine;
  isPlaying: boolean;
  monitorMode: 'A' | 'B';
}

export const SpectrumVisualizer: React.FC<SpectrumVisualizerProps> = ({
  engine,
  isPlaying,
  monitorMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [correlation, setCorrelation] = useState<number>(1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;

    const drawFrame = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
          canvas.width = Math.floor(rect.width * dpr);
          canvas.height = Math.floor(rect.height * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = rect.width;
        const h = rect.height;
        ctx.clearRect(0, 0, w, h);

        const meters = engine.getLiveMeters();
        const barCount = 48;
        const gap = 3;
        const barW = Math.max(2, (w - gap * (barCount - 1)) / barCount);

        if (meters && isPlaying) {
          setCorrelation(Number(meters.correlation.toFixed(2)));
          const bins = meters.frequencyBins;
          for (let i = 0; i < barCount; i++) {
            // Logarithmic frequency bin mapping so bass/mids/highs are balanced visually
            const binIdx = Math.min(
              bins.length - 1,
              Math.floor(Math.pow(i / barCount, 1.45) * (bins.length * 0.72)),
            );
            const norm = bins[binIdx] / 255;
            const barH = Math.max(2, norm * (h - 6));
            const x = i * (barW + gap);
            const grad = ctx.createLinearGradient(0, h - barH, 0, h);
            if (monitorMode === 'B') {
              grad.addColorStop(0, '#a78bfa');
              grad.addColorStop(1, '#3b82f6');
            } else {
              grad.addColorStop(0, '#cbd5e1');
              grad.addColorStop(1, '#64748b');
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, h - barH, barW, barH, 1.5);
            ctx.fill();
          }
        } else {
          // Flat idle baseline (never fake random bars)
          ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
          for (let i = 0; i < barCount; i++) {
            const x = i * (barW + gap);
            ctx.fillRect(x, h - 3, barW, 2);
          }
        }
      }

      if (isPlaying) {
        raf = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [engine, isPlaying, monitorMode]);

  const corrColor =
    correlation >= 0.35
      ? 'text-emerald-500'
      : correlation >= 0
      ? 'text-amber-500'
      : 'text-rose-500';

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500 dark:text-slate-400 font-medium">
          Real-Time FFT Spectrum
        </span>
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span className="text-slate-500 dark:text-slate-400">Phase Correlation</span>
          <span className={corrColor}>
            {isPlaying ? `${correlation >= 0 ? '+' : ''}${correlation.toFixed(2)}` : 'Idle'}
          </span>
        </div>
      </div>

      <div className="h-20 w-full rounded-xl bg-slate-100 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 px-3 py-2">
        <canvas
          ref={canvasRef}
          data-testid="spectrum-canvas"
          className="w-full h-full block"
        />
      </div>
    </div>
  );
};
