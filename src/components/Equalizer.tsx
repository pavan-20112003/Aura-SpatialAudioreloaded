import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type { EqBandCount, EqConfig, EqPresetId } from '../types/processing';
import { buildEqualizerFrequencies } from '../services/dspMath';
import { formatFrequency } from '../utils/formatters';

interface EqualizerProps {
  eqConfig: EqConfig;
  onUpdateEq: (updater: (prev: EqConfig) => EqConfig) => void;
  onChangeBandCount: (count: EqBandCount) => void;
  onApplyPreset: (preset: EqPresetId) => void;
  onResetEq?: () => void;
}

const EQ_PRESETS: { id: EqPresetId; label: string }[] = [
  { id: 'flat', label: 'Flat' },
  { id: 'bass_boost', label: 'Bass Boost' },
  { id: 'treble', label: 'Treble' },
  { id: 'u_shaped', label: 'U-Shaped' },
  { id: 'v_shaped', label: 'V-Shaped' },
  { id: 'warm', label: 'Warm' },
  { id: 'vocal_clarity', label: 'Vocal Clarity' },
  { id: 'instrument_clarity', label: 'Instrument Clarity' },
  { id: 'custom', label: 'Custom' },
];

export const Equalizer: React.FC<EqualizerProps> = ({
  eqConfig,
  onUpdateEq,
  onChangeBandCount,
  onApplyPreset,
  onResetEq,
}) => {
  const [expanded, setExpanded] = useState(false);
  const frequencies = useMemo(
    () => buildEqualizerFrequencies(eqConfig.bandCount),
    [eqConfig.bandCount],
  );

  const midrangeDb = eqConfig.midrangeDb ?? 0;
  const vocalReduction = eqConfig.vocalReduction ?? 0;
  const balance = eqConfig.balance ?? 0;

  const formatBalanceLabel = (bal: number): string => {
    if (bal === 0) return 'Center';
    return bal < 0 ? `L ${Math.abs(bal)}%` : `R ${bal}%`;
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between gap-4">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="flex-1 flex items-center gap-3 text-left min-h-[40px]"
        >
          <SlidersHorizontal className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Parametric Equaliser ({eqConfig.bandCount}-Band)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {eqConfig.enabled
                ? `Active · ${EQ_PRESETS.find((p) => p.id === eqConfig.presetId)?.label ?? 'Custom'} curve${
                    vocalReduction > 0 ? ` · Vocal Cut ${vocalReduction}%` : ''
                  }${balance !== 0 ? ` · Bal ${formatBalanceLabel(balance)}` : ''}`
                : 'Bypassed · Expand for 10/20-band EQ, Bass, Midrange, Treble, Vocal Reduction & Balance'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={eqConfig.enabled}
            aria-label="Enable equaliser"
            onClick={() => onUpdateEq((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              eqConfig.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                eqConfig.enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse equaliser' : 'Expand equaliser'}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-5 pb-6 pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-5">
          {/* Top toolbar: Band resolution + Preset selector + Limiter + Reset */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 self-start">
              {([5, 10, 20] as EqBandCount[]).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChangeBandCount(count)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    eqConfig.bandCount === count
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {count}-Band
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="eq-preset-select" className="text-xs text-slate-500 dark:text-slate-400">
                Preset
              </label>
              <select
                id="eq-preset-select"
                value={eqConfig.presetId}
                onChange={(e) => onApplyPreset(e.target.value as EqPresetId)}
                className="rounded-lg bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-white min-h-[36px]"
              >
                {EQ_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eqConfig.limiterEnabled}
                  onChange={(e) =>
                    onUpdateEq((prev) => ({ ...prev, limiterEnabled: e.target.checked }))
                  }
                  className="rounded border-slate-400 text-blue-600"
                />
                EQ Limiter
              </label>

              <button
                type="button"
                onClick={() => {
                  if (onResetEq) {
                    onResetEq();
                  } else {
                    onApplyPreset('flat');
                    onUpdateEq((prev) => ({
                      ...prev,
                      preampDb: 0,
                      bassDb: 0,
                      midrangeDb: 0,
                      trebleDb: 0,
                      vocalReduction: 0,
                      balance: 0,
                    }));
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white min-h-[36px]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset EQ
              </button>
            </div>
          </div>

          {/* Preamp, Bass, Midrange, Treble macro controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { id: 'preampDb' as const, label: 'Preamp', val: eqConfig.preampDb },
              { id: 'bassDb' as const, label: 'Bass Shelf (110 Hz)', val: eqConfig.bassDb },
              { id: 'midrangeDb' as const, label: 'Midrange (1 kHz)', val: midrangeDb },
              { id: 'trebleDb' as const, label: 'Treble Shelf (8.5 kHz)', val: eqConfig.trebleDb },
            ].map((macro) => (
              <div
                key={macro.id}
                className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`eq-${macro.id}`} className="font-medium text-slate-700 dark:text-slate-200">
                    {macro.label}
                  </label>
                  <span className="font-mono tabular-nums text-blue-500">
                    {macro.val > 0 ? `+${macro.val.toFixed(1)}` : macro.val.toFixed(1)} dB
                  </span>
                </div>
                <input
                  id={`eq-${macro.id}`}
                  type="range"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={macro.val}
                  onChange={(e) =>
                    onUpdateEq((prev) => ({
                      ...prev,
                      enabled: true,
                      [macro.id]: Number(e.target.value),
                    }))
                  }
                  className="studio-slider w-full mt-2"
                />
              </div>
            ))}
          </div>

          {/* Vocal Reduction & L/R Balance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="eq-vocal-reduction" className="font-medium text-slate-700 dark:text-slate-200">
                  Vocal Reduction (Center Mid Attenuation)
                </label>
                <span className="font-mono tabular-nums text-blue-500">
                  {vocalReduction}%
                </span>
              </div>
              <input
                id="eq-vocal-reduction"
                type="range"
                min={0}
                max={100}
                step={5}
                value={vocalReduction}
                onChange={(e) =>
                  onUpdateEq((prev) => ({
                    ...prev,
                    enabled: true,
                    vocalReduction: Number(e.target.value),
                  }))
                }
                className="studio-slider w-full mt-2"
              />
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-3">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="eq-lr-balance" className="font-medium text-slate-700 dark:text-slate-200">
                  L / R Stereo Balance
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums text-blue-500">
                    {formatBalanceLabel(balance)}
                  </span>
                  {balance !== 0 && (
                    <button
                      type="button"
                      onClick={() => onUpdateEq((prev) => ({ ...prev, balance: 0 }))}
                      className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white underline"
                    >
                      Center
                    </button>
                  )}
                </div>
              </div>
              <input
                id="eq-lr-balance"
                type="range"
                min={-100}
                max={100}
                step={5}
                value={balance}
                onChange={(e) =>
                  onUpdateEq((prev) => ({
                    ...prev,
                    balance: Number(e.target.value),
                  }))
                }
                className="studio-slider w-full mt-2"
              />
            </div>
          </div>

          {/* Multi-band frequency sliders */}
          <div className="overflow-x-auto pb-1">
            <div
              className="grid gap-2 min-w-[460px]"
              style={{ gridTemplateColumns: `repeat(${frequencies.length}, minmax(0, 1fr))` }}
            >
              {frequencies.map((freq, idx) => {
                const gain = eqConfig.gains[idx] ?? 0;
                return (
                  <div
                    key={freq}
                    className="flex flex-col items-center rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/70 py-3 px-1"
                  >
                    <span className="text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {gain > 0 ? `+${gain.toFixed(1)}` : gain.toFixed(1)}
                    </span>
                    <div className="h-28 flex items-center justify-center my-1">
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={gain}
                        aria-label={`${formatFrequency(freq)} Hz band gain`}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          onUpdateEq((prev) => {
                            const nextGains = [...prev.gains];
                            nextGains[idx] = nextVal;
                            return {
                              ...prev,
                              enabled: true,
                              presetId: 'custom',
                              gains: nextGains,
                            };
                          });
                        }}
                        className="studio-slider w-24 -rotate-90"
                      />
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatFrequency(freq)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
