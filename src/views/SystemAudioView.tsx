import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Headphones,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
  Sliders,
  Smartphone,
  Speaker,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { DeviceProfile, DeviceProfileId } from '../types/processing';
import type { AudioProject } from '../types/audio';
import {
  BUILT_IN_DEVICE_PROFILES,
  type CapacitorAuraWindow,
  type DetectedOutputDevice,
} from '../services/deviceProfiles';
import type {
  CapabilitySupportStatus,
  SystemAudioCompatibilityReport,
} from '../services/systemAudioCompatibility';
import { InstallAndroidModal } from '../components/InstallAndroidModal';

interface SystemAudioViewProps {
  detectedOutputDevice: DetectedOutputDevice | null;
  compatibility: SystemAudioCompatibilityReport | null;
  isInspecting: boolean;
  activeDeviceProfileId: DeviceProfileId;
  activeDeviceProfile: DeviceProfile;
  customDeviceProfile: DeviceProfile;
  activeProject: AudioProject | null;
  auraPlayerDspEnabled: boolean;
  onRefreshCompatibility: () => Promise<void>;
  onSelectDeviceProfile: (id: DeviceProfileId) => Promise<void>;
  onUpdateCustomDeviceProfile: (
    partial: Partial<Pick<DeviceProfile, 'bassTrimDb' | 'midTrimDb' | 'trebleTrimDb' | 'widthScale'>>,
  ) => Promise<void>;
  onToggleAuraPlayerDsp: (enabled: boolean) => void;
  onOpenStudio: () => void;
  onLoadSample: () => Promise<void>;
  onNotify: (message: string) => void;
}

function renderStatusLabel(status: CapabilitySupportStatus) {
  if (status === 'supported') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        Supported
      </span>
    );
  }
  if (status === 'unsupported') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0">
        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
        Unsupported
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      Unverified
    </span>
  );
}

export const SystemAudioView: React.FC<SystemAudioViewProps> = ({
  detectedOutputDevice,
  compatibility,
  isInspecting,
  activeDeviceProfileId,
  activeDeviceProfile,
  customDeviceProfile,
  activeProject,
  auraPlayerDspEnabled,
  onRefreshCompatibility,
  onSelectDeviceProfile,
  onUpdateCustomDeviceProfile,
  onToggleAuraPlayerDsp,
  onOpenStudio,
  onLoadSample,
  onNotify,
}) => {
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [showTestChecklist, setShowTestChecklist] = useState(true);

  const handleOpenDeviceSoundSettings = async () => {
    const cap = (window as CapacitorAuraWindow).Capacitor;
    if (cap?.Plugins?.AuraSystemAudio?.openDeviceSoundSettings) {
      try {
        const res = await cap.Plugins.AuraSystemAudio.openDeviceSoundSettings();
        if (res.opened) {
          onNotify('Opened Android Dolby Atmos / device sound enhancements panel.');
          return;
        }
      } catch {
        // Fall through to guidance
      }
    }
    onNotify(
      'On Motorola Edge 60 Pro: open Settings → Sound & vibration → Dolby Atmos (or run the native /android app to launch it directly).',
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            System Audio &amp; Android Compatibility
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Verify Android AudioEffect, Spatializer, Motorola Dolby Atmos, and external Apple Music / Spotify limits honestly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void onRefreshCompatibility()}
            disabled={isInspecting}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors min-h-[38px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isInspecting ? 'animate-spin' : ''}`} aria-hidden="true" />
            Re-check Audio Hardware
          </button>

          <button
            type="button"
            onClick={() => setInstallModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition-colors min-h-[38px]"
          >
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
            Install Android App
          </button>
        </div>
      </div>

      {/* Honest Fallback Notice */}
      {compatibility?.unsupportedFallbackMessage && (
        <div
          role="status"
          className="rounded-2xl bg-amber-500/10 border border-amber-500/35 p-4 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
              {compatibility.unsupportedFallbackMessage}
            </p>
            <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
              Android isolates DRM streams in Apple Music, Spotify, and Amazon Music. AURA does not use root, hidden APIs, or capture-replay echo loops; use AURA Player Mode below for guaranteed 13-profile spatial DSP.
            </p>
          </div>
        </div>
      )}

      {/* System Audio Compatibility Matrix (5-Point Supported / Unsupported / Unverified Matrix) */}
      <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Volume2 className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                System Audio Compatibility Matrix
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Runtime: {compatibility?.deviceModelLabel ?? 'Detecting...'} · {compatibility?.androidVersionLabel ?? ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleOpenDeviceSoundSettings()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 self-start sm:self-auto"
          >
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            Open Motorola Dolby Atmos / Sound Settings
          </button>
        </div>

        {/* Summary Hardware Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Current Output Route
            </span>
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {detectedOutputDevice?.deviceName ?? 'Inspecting output route...'}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              {detectedOutputDevice?.deviceType ?? 'Unknown'}
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Global Session 0 EQ
            </span>
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {compatibility?.environment === 'android_native'
                ? compatibility.systemWideEqSupported
                  ? 'Supported (Accepted on Session 0)'
                  : 'Unsupported (Blocked by Android)'
                : 'Unverified (Browser Sandbox)'}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Custom 3rd-party DSP: Unavailable globally
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Apple Music Session
            </span>
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {compatibility?.appleMusicSessionDetected
                ? `Active (#${compatibility.activeExternalSessionId ?? 0})`
                : 'Unverified / No Broadcast'}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Pkg: com.apple.android.music
            </span>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Active AURA Mode
            </span>
            <p className="text-xs font-semibold text-blue-600 dark:text-blue-400">
              {compatibility?.activeAuraMode ?? 'AURA Player Mode'}
            </p>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              Device Profile: {activeDeviceProfile.name}
            </span>
          </div>
        </div>

        {/* 5-Point Capability Probe List */}
        {compatibility && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Official Android &amp; Motorola Edge 60 Pro Investigation Matrix
            </h3>
            <div className="space-y-2.5">
              {compatibility.capabilityProbes.map((probe) => (
                <div
                  key={probe.id}
                  data-testid={`capability-probe-${probe.id}`}
                  className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {probe.title}
                    </span>
                    {renderStatusLabel(probe.status)}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 break-words">{probe.summary}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed break-words">
                    {probe.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Genuine Enhancement Control (AURA Player Mode ONLY — guaranteed full spatial path) */}
      <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              AURA Player Mode Spatial &amp; EQ Chain (Fully Supported)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Applies real-time Mid-Side widening, 10/20-band EQ, Midrange, Vocal Reduction, L/R Balance, and Device Profile calibration to audio played inside AURA. Does not modify external streaming apps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={auraPlayerDspEnabled}
            aria-label="Toggle AURA Player Mode audio enhancement"
            onClick={() => onToggleAuraPlayerDsp(!auraPlayerDspEnabled)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              auraPlayerDspEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                auraPlayerDspEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
          <span className="text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-200">
            {auraPlayerDspEnabled ? 'ON (Processed)' : 'OFF (Original Bypass)'}
          </span>

          {activeProject ? (
            <button
              type="button"
              onClick={onOpenStudio}
              className="rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-medium text-white"
            >
              Open Studio Controls
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onLoadSample()}
              className="rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-2 text-xs font-semibold text-white"
            >
              Load Sample Track
            </button>
          )}
        </div>
      </section>

      {/* Real-Device Motorola Edge 60 Pro + Apple Music Verification Checklist */}
      <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Real-Device Test Guide · Motorola Edge 60 Pro &amp; Apple Music
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hardware AudioEffect and Apple Music session broadcast behavior can only be verified on the physical phone.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={showTestChecklist}
            onClick={() => setShowTestChecklist((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            {showTestChecklist ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                Hide Steps
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                Show Steps
              </>
            )}
          </button>
        </div>

        {showTestChecklist && (
          <ol className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(compatibility?.motorolaTestChecklist ?? []).map((step) => (
              <li
                key={step.stepNumber}
                className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-semibold text-blue-500">
                    0{step.stepNumber}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {step.title}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-700 dark:text-slate-300 break-words">
                  {step.commandOrAction}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {step.expectedOutcome}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Audio Device Profiles */}
      <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Headphones className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Audio Device Profiles
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Calibrate output tonal balance and stereo width scale for your current headphones or speakers.
              </p>
            </div>
          </div>

          {detectedOutputDevice && (
            <button
              type="button"
              onClick={() => void onSelectDeviceProfile(detectedOutputDevice.recommendedProfileId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 self-start sm:self-auto"
            >
              <Speaker className="w-3.5 h-3.5" aria-hidden="true" />
              Auto-Match Detected Route
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {BUILT_IN_DEVICE_PROFILES.map((profile) => {
            const selected = activeDeviceProfileId === profile.id;
            const activeTarget = profile.id === 'custom_device' ? customDeviceProfile : profile;
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => void onSelectDeviceProfile(profile.id)}
                className={`rounded-xl border p-3.5 text-left transition-colors space-y-1.5 ${
                  selected
                    ? 'border-blue-500 bg-blue-600/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {profile.name}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-blue-600 dark:text-blue-400">
                    {Math.round(activeTarget.widthScale * 100)}% Width
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {profile.description}
                </p>
                <p className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Bass {activeTarget.bassTrimDb > 0 ? `+${activeTarget.bassTrimDb}` : activeTarget.bassTrimDb} dB · Mid {activeTarget.midTrimDb > 0 ? `+${activeTarget.midTrimDb}` : activeTarget.midTrimDb} dB · Treble {activeTarget.trebleTrimDb > 0 ? `+${activeTarget.trebleTrimDb}` : activeTarget.trebleTrimDb} dB
                </p>
              </button>
            );
          })}
        </div>

        {activeDeviceProfileId === 'custom_device' && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                id: 'bassTrimDb' as const,
                label: 'Custom Bass Trim',
                min: -6,
                max: 6,
                step: 0.5,
                value: customDeviceProfile.bassTrimDb,
                unit: 'dB',
              },
              {
                id: 'midTrimDb' as const,
                label: 'Custom Mid Trim',
                min: -6,
                max: 6,
                step: 0.5,
                value: customDeviceProfile.midTrimDb,
                unit: 'dB',
              },
              {
                id: 'trebleTrimDb' as const,
                label: 'Custom Treble Trim',
                min: -6,
                max: 6,
                step: 0.5,
                value: customDeviceProfile.trebleTrimDb,
                unit: 'dB',
              },
              {
                id: 'widthScale' as const,
                label: 'Custom Width Scale',
                min: 0.6,
                max: 1.25,
                step: 0.05,
                value: customDeviceProfile.widthScale,
                unit: 'x',
              },
            ].map((ctrl) => (
              <div key={ctrl.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor={`dev-${ctrl.id}`} className="font-medium text-slate-700 dark:text-slate-200">
                    {ctrl.label}
                  </label>
                  <span className="font-mono tabular-nums text-blue-500">
                    {ctrl.value.toFixed(ctrl.unit === 'x' ? 2 : 1)} {ctrl.unit}
                  </span>
                </div>
                <input
                  id={`dev-${ctrl.id}`}
                  type="range"
                  min={ctrl.min}
                  max={ctrl.max}
                  step={ctrl.step}
                  value={ctrl.value}
                  onChange={(e) =>
                    void onUpdateCustomDeviceProfile({ [ctrl.id]: Number(e.target.value) })
                  }
                  className="studio-slider w-full"
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* External App Limitations & Experimental Playback Capture Safeguard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            External Music Apps Compatibility Matrix
          </h2>
          <div className="space-y-3">
            {(compatibility?.externalAppLimitations ?? []).map((app) => (
              <div
                key={app.appName}
                className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {app.appName}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {app.packageHint}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-800 dark:text-slate-200">Policy:</strong> {app.capturePolicyNote}
                </p>
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  <strong>Works:</strong> {app.whatWorks}
                </p>
                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                  <strong>Android Restriction:</strong> {app.whatDoesNotWork}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Experimental Playback Capture &amp; Permissions
            </h2>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-white block">
              AudioPlaybackCapture Output Loop Safeguard: Disabled
            </span>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {compatibility?.experimentalCaptureNote}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Permission &amp; Consent Status
            </h3>
            {(compatibility?.permissions ?? []).map((perm) => (
              <div
                key={perm.key}
                className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-3 space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-900 dark:text-white">
                    {perm.label}
                  </span>
                  <span
                    className={`text-[11px] font-mono ${
                      perm.status === 'granted'
                        ? 'text-emerald-500'
                        : perm.status === 'unavailable_in_web'
                        ? 'text-slate-400'
                        : 'text-amber-500'
                    }`}
                  >
                    {perm.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{perm.detail}</p>
              </div>
            ))}
          </div>
        </section>
      </div>

      <InstallAndroidModal open={installModalOpen} onClose={() => setInstallModalOpen(false)} />
    </div>
  );
};
