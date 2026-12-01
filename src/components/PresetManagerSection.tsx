import React, { useState } from 'react';
import { Bookmark, Check, Edit3, Plus, Save, Trash2, X } from 'lucide-react';
import type { CustomPreset } from '../types/processing';
import { BUILT_IN_AUDIO_PRESETS } from '../services/presetLibrary';

interface PresetManagerSectionProps {
  presets: CustomPreset[];
  onApplyPreset: (preset: CustomPreset) => void;
  onCreatePreset: (name: string) => Promise<void>;
  onRenamePreset: (preset: CustomPreset, newName: string) => Promise<void>;
  onUpdatePresetFromCurrent: (preset: CustomPreset) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
}

export const PresetManagerSection: React.FC<PresetManagerSectionProps> = ({
  presets,
  onApplyPreset,
  onCreatePreset,
  onRenamePreset,
  onUpdatePresetFromCurrent,
  onDeletePreset,
}) => {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const builtInDescriptionMap = new Map(
    BUILT_IN_AUDIO_PRESETS.map((p) => [p.id, p.description]),
  );

  return (
    <section
      aria-labelledby="audio-presets-heading"
      className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Bookmark className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
          <div>
            <h2 id="audio-presets-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
              My Audio Presets ({presets.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              One-tap mastered EQ + spatial curves. Save, rename, edit with your active chain, or delete custom presets.
            </p>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            await onCreatePreset(newName);
            setNewName('');
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New audio preset name..."
            aria-label="New audio preset name"
            className="rounded-lg bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 min-h-[36px]"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-45 px-3.5 py-2 text-xs font-semibold text-white transition-colors min-h-[36px] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Save Preset
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {presets.map((preset) => {
          const isEditing = editingId === preset.id;
          const desc = builtInDescriptionMap.get(preset.id);

          return (
            <div
              key={preset.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] p-3 flex flex-col justify-between gap-2.5"
            >
              {isEditing ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await onRenamePreset(preset, draftName);
                    setEditingId(null);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    aria-label={`Rename preset ${preset.name}`}
                    autoFocus
                    className="flex-1 min-w-0 rounded border border-blue-500 bg-white dark:bg-[#0d101b] px-2 py-1 text-xs text-slate-900 dark:text-white"
                  />
                  <button type="submit" aria-label="Save preset name" className="p-1 text-blue-500">
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    aria-label="Cancel preset rename"
                    className="p-1 text-slate-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className="text-left space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {preset.name}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {preset.params.stereoWidth}% W
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                      {desc ??
                        `Custom curve · ${preset.eqConfig.bandCount}-band EQ · ${
                          preset.params.motionEnabled ? 'Motion' : 'Stationary'
                        }`}
                    </p>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Apply Preset
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void onUpdatePresetFromCurrent(preset)}
                        title="Update this preset using active DSP and EQ settings"
                        aria-label={`Update ${preset.name} with active settings`}
                        className="p-1 text-slate-400 hover:text-blue-500"
                      >
                        <Save className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(preset.id);
                          setDraftName(preset.name);
                        }}
                        aria-label={`Rename ${preset.name}`}
                        className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {!preset.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => void onDeletePreset(preset.id)}
                          aria-label={`Delete ${preset.name}`}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
