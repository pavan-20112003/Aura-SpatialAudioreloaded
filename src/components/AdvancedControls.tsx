import React, { useState } from 'react';
import { BookmarkPlus, ChevronDown, ChevronUp, RotateCcw, Sliders, Trash2 } from 'lucide-react';
import type { CustomPreset, DspParams } from '../types/processing';

interface AdvancedControlsProps {
  params: DspParams;
  customPresets: CustomPreset[];
  onChangeParam: <K extends keyof DspParams>(key: K, value: DspParams[K]) => void;
  onResetToPreset: () => void;
  onSavePreset: (name: string) => Promise<void>;
  onLoadPreset: (preset: CustomPreset) => void;
  onDeletePreset: (id: string) => Promise<void>;
}

interface SliderSpec {
  key: keyof DspParams;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint: string;
}

const SLIDERS: SliderSpec[] = [
  { key: 'stereoWidth', label: 'Stereo Width', min: 0, max: 200, step: 1, unit: '%', hint: 'Side-channel stereo expansion' },
  { key: 'midSideBalance', label: 'Mid-Side Balance', min: -12, max: 12, step: 0.5, unit: 'dB', hint: 'Center anchor vs ambient sides' },
  { key: 'depth', label: 'Spatial Depth', min: 0, max: 100, step: 1, unit: '%', hint: 'Front-to-back acoustic stage' },
  { key: 'earlyReflections', label: 'Early Reflections', min: 0, max: 100, step: 1, unit: '%', hint: 'Discrete studio room cues' },
  { key: 'reverb', label: 'Ambience / Reverb', min: 0, max: 100, step: 1, unit: '%', hint: 'High-damped diffuse spatial tail' },
  { key: 'bassPreservation', label: 'Bass Preservation', min: 0, max: 100, step: 1, unit: '%', hint: 'Mono-locks sub-bass (<145 Hz)' },
  { key: 'trebleClarity', label: 'Treble Clarity', min: -6, max: 6, step: 0.2, unit: 'dB', hint: '9 kHz air shelf contour' },
  { key: 'vocalPreservation', label: 'Vocal Preservation', min: 0, max: 100, step: 1, unit: '%', hint: 'Center 2.1 kHz vocal focus' },
  { key: 'instrumentSeparation', label: 'Instrument Separation', min: 0, max: 100, step: 1, unit: '%', hint: 'Upper-mid harmonic stereo lift' },
  { key: 'outputGain', label: 'Output Gain Comp.', min: -12, max: 6, step: 0.2, unit: 'dB', hint: 'Level matching for A/B fairness' },
  { key: 'wetDryMix', label: 'Wet / Dry Mix', min: 0, max: 100, step: 1, unit: '%', hint: 'Blend processed spatial stage' },
];

export const AdvancedControls: React.FC<AdvancedControlsProps> = ({
  params,
  customPresets,
  onChangeParam,
  onResetToPreset,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [presetName, setPresetName] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    await onSavePreset(presetName);
    setPresetName('');
  };

  return (
    <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 overflow-hidden">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors min-h-[56px]"
      >
        <div className="flex items-center gap-3">
          <Sliders className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Advanced Mastering Controls
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              11 precision DSP parameters · Width {params.stereoWidth}% · Bass Lock {params.bassPreservation}% · Wet {params.wetDryMix}%
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-5 pb-6 pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.limiterEnabled}
                  onChange={(e) => onChangeParam('limiterEnabled', e.target.checked)}
                  className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                />
                Safety Peak Limiter (-1.0 dBFS)
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.monoCheck}
                  onChange={(e) => onChangeParam('monoCheck', e.target.checked)}
                  className="rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                />
                Mono Compatibility Fold-Down Check
              </label>
            </div>

            <button
              type="button"
              onClick={onResetToPreset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset to Preset
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {SLIDERS.map((spec) => {
              const val = Number(params[spec.key]);
              return (
                <div
                  key={spec.key}
                  className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`dsp-${spec.key}`}
                      className="text-xs font-medium text-slate-800 dark:text-slate-200"
                    >
                      {spec.label}
                    </label>
                    <span className="text-xs font-mono tabular-nums text-blue-600 dark:text-blue-400 font-semibold">
                      {val > 0 && spec.unit === 'dB' ? `+${val}` : val}
                      {spec.unit === '%' ? '%' : ` ${spec.unit}`}
                    </span>
                  </div>
                  <input
                    id={`dsp-${spec.key}`}
                    type="range"
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={val}
                    onChange={(e) =>
                      onChangeParam(spec.key, Number(e.target.value) as DspParams[typeof spec.key])
                    }
                    className="studio-slider w-full mt-2.5"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {spec.hint}
                  </p>
                </div>
              );
            })}
          </div>

          {params.motionEnabled && (
            <div className="rounded-xl bg-violet-500/10 border border-violet-500/30 p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="dsp-motionDirection" className="block text-xs font-medium text-slate-800 dark:text-slate-200 mb-1.5">
                  Audio Travel Direction
                </label>
                <select
                  id="dsp-motionDirection"
                  value={params.motionDirection}
                  onChange={(e) => onChangeParam('motionDirection', e.target.value as DspParams['motionDirection'])}
                  className="w-full rounded-lg bg-white dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="left_to_right">Left → Right (8D Travel)</option>
                  <option value="right_to_left">Right → Left (8D Travel)</option>
                  <option value="ping_pong">8D Ping-Pong (Left ↔ Right)</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
                  <label htmlFor="dsp-motionRate">Motion Sweep Rate</label>
                  <span className="font-mono tabular-nums">{params.motionRate.toFixed(2)} Hz</span>
                </div>
                <input
                  id="dsp-motionRate"
                  type="range"
                  min={0.05}
                  max={0.35}
                  step={0.01}
                  value={params.motionRate}
                  onChange={(e) => onChangeParam('motionRate', Number(e.target.value))}
                  className="studio-slider w-full mt-2"
                />
              </div>
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
                  <label htmlFor="dsp-motionDepth">Motion Sweep Depth</label>
                  <span className="font-mono tabular-nums">{params.motionDepth}%</span>
                </div>
                <input
                  id="dsp-motionDepth"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={params.motionDepth}
                  onChange={(e) => onChangeParam('motionDepth', Number(e.target.value))}
                  className="studio-slider w-full mt-2"
                />
              </div>
            </div>
          )}

          {/* Custom Preset Saving & Recall */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
            <form onSubmit={(e) => void handleSave(e)} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Name custom preset (e.g. Warm Acoustic Wide)..."
                aria-label="Custom preset name"
                className="flex-1 rounded-lg bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 min-h-[40px]"
              />
              <button
                type="submit"
                disabled={!presetName.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-40 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap min-h-[40px]"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                Save Custom Preset
              </button>
            </form>

            {customPresets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {customPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onLoadPreset(preset)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="px-2 py-1.5 text-slate-400 hover:text-rose-500 border-l border-slate-200 dark:border-slate-800"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
