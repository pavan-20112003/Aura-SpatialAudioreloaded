import React from 'react';
import { Anchor, ArrowLeftRight, ArrowRight, ArrowLeft, Compass, RotateCcw } from 'lucide-react';
import type { MotionDirection, SpatialProfileId } from '../types/processing';
import { getSpatialProfile, SPATIAL_PROFILES } from '../services/spatialProfiles';

interface ProfileSelectorProps {
  profileId: SpatialProfileId;
  intensity: number;
  stationaryMode: boolean;
  motionDirection: MotionDirection;
  onSelectProfile: (id: SpatialProfileId) => void;
  onIntensityChange: (val: number) => void;
  onToggleStationary: (stationary: boolean) => void;
  onMotionDirectionChange: (dir: MotionDirection) => void;
  onReset: () => void;
}

export const ProfileSelector: React.FC<ProfileSelectorProps> = ({
  profileId,
  intensity,
  stationaryMode,
  motionDirection,
  onSelectProfile,
  onIntensityChange,
  onToggleStationary,
  onMotionDirectionChange,
  onReset,
}) => {
  const activeProfile = getSpatialProfile(profileId);

  return (
    <section aria-labelledby="spatial-profiles-heading" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 id="spatial-profiles-heading" className="text-base font-semibold text-slate-900 dark:text-white">
            Spatial Audio Profiles
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Creative mastering profiles combining controlled mid-side width, early reflections, and gain compensation.
          </p>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap min-h-[36px]"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset Profile
        </button>
      </div>

      {/* Original Reference + 12 Balanced Spatial Enhancement Profiles */}
      <div className="space-y-2.5" role="radiogroup" aria-label="Spatial enhancement profiles">
        {(() => {
          const orig = SPATIAL_PROFILES[0];
          const isOrig = orig.id === profileId;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={isOrig}
              onClick={() => onSelectProfile(orig.id)}
              className={`w-full px-3.5 py-2.5 rounded-xl text-left transition-colors border flex items-center justify-between gap-3 ${
                isOrig
                  ? 'bg-blue-600/15 border-blue-500 text-slate-900 dark:text-white'
                  : 'bg-slate-50 dark:bg-[#080b14] border-slate-200 dark:border-slate-800/80 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xs font-semibold">{orig.name}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
                  · {orig.tagline}
                </span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                Dry 100%
              </span>
            </button>
          );
        })()}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {SPATIAL_PROFILES.slice(1).map((profile) => {
            const isSelected = profile.id === profileId;
            return (
              <button
                key={profile.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelectProfile(profile.id)}
                className={`px-3 py-2.5 rounded-xl text-left transition-colors border min-h-[54px] flex flex-col justify-center ${
                  isSelected
                    ? 'bg-blue-600/15 border-blue-500 text-slate-900 dark:text-white'
                    : 'bg-slate-50 dark:bg-[#080b14] border-slate-200 dark:border-slate-800/80 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className="text-xs font-semibold whitespace-nowrap">{profile.name}</span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  {profile.params.stereoWidth}% W
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Profile Summary + Stationary Mode + Custom Intensity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
        <div className="lg:col-span-5 rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              {activeProfile.name}
            </span>
            <span className="text-xs font-mono text-blue-600 dark:text-blue-400">
              {activeProfile.tagline}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {activeProfile.description}
          </p>
        </div>

        <div className="lg:col-span-4 rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="intensity-slider" className="text-sm font-medium text-slate-900 dark:text-white">
              Spatial Intensity
            </label>
            <span className="text-sm font-mono tabular-nums font-semibold text-blue-600 dark:text-blue-400">
              {intensity}%
            </span>
          </div>
          <input
            id="intensity-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={intensity}
            disabled={profileId === 'original'}
            onChange={(e) => onIntensityChange(Number(e.target.value))}
            className="studio-slider w-full mt-3 disabled:opacity-40"
          />
          <div className="mt-2 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>0% Dry</span>
            <span>50% Balanced</span>
            <span>100% Full</span>
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {stationaryMode ? (
                <Anchor className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
              ) : (
                <Compass className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
              )}
              <span className="text-sm font-medium text-slate-900 dark:text-white">
                {stationaryMode ? 'Stationary Field' : '8D / 16D Motion'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={!stationaryMode}
              aria-label="Toggle optional spatial movement mode"
              onClick={() => onToggleStationary(!stationaryMode)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                !stationaryMode ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  !stationaryMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {!stationaryMode ? (
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
                Audio Travel Direction
              </span>
              <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Audio travel direction">
                {(
                  [
                    { id: 'left_to_right', label: 'L → R', title: 'Left to Right', Icon: ArrowRight },
                    { id: 'right_to_left', label: 'R → L', title: 'Right to Left', Icon: ArrowLeft },
                    { id: 'ping_pong', label: 'L ↔ R', title: '8D Auto-Sweep', Icon: ArrowLeftRight },
                  ] as const
                ).map(({ id, label, title, Icon }) => {
                  const active = motionDirection === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={title}
                      onClick={() => onMotionDirectionChange(id)}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] font-medium border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-violet-600 text-white border-violet-500'
                          : 'bg-white dark:bg-[#0d101b] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-violet-400'
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              Default: instruments stay anchored. Toggle on for L→R, R→L, or 8D sweep.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
