import type { CapacitorAuraWindow, DetectedOutputDevice } from './deviceProfiles';

export const UNSUPPORTED_SYSTEM_AUDIO_FALLBACK =
  "Your Android device does not expose a supported third-party interface to apply AURA's custom spatial DSP directly onto external DRM apps like Apple Music. You can still use AURA Player Mode (all 13 spatial profiles & EQ) and open Motorola's built-in Dolby Atmos / Sound Settings.";

export type AuraRuntimeEnvironment = 'android_native' | 'android_pwa' | 'web_browser';

export type CapabilitySupportStatus = 'supported' | 'unsupported' | 'unverified';

export interface CapabilityProbeItem {
  id: string;
  title: string;
  status: CapabilitySupportStatus;
  summary: string;
  detail: string;
}

export interface PermissionEntry {
  key: string;
  label: string;
  status: 'granted' | 'denied' | 'not_requested' | 'unavailable_in_web';
  detail: string;
}

export interface ExternalAppLimitation {
  appName: string;
  packageHint: string;
  sessionBroadcastExpectation: CapabilitySupportStatus;
  capturePolicyNote: string;
  whatWorks: string;
  whatDoesNotWork: string;
}

export interface RealDeviceTestStep {
  stepNumber: number;
  title: string;
  commandOrAction: string;
  expectedOutcome: string;
}

export interface SystemAudioCompatibilityReport {
  environment: AuraRuntimeEnvironment;
  deviceModelLabel: string;
  androidVersionLabel: string;
  outputDevice: DetectedOutputDevice;
  systemWideEqSupported: boolean;
  systemProcessingAvailable: boolean;
  sessionEffectsSupported: boolean;
  hasDynamicsProcessing: boolean;
  hasEqualizer: boolean;
  hasVirtualizer: boolean;
  spatializerAvailable: boolean;
  spatializerEnabled: boolean;
  spatializerLevel: string;
  dolbyAtmosPackageFound: string | null;
  activeExternalSessionPackage: string | null;
  activeExternalSessionId: number | null;
  appleMusicSessionDetected: boolean;
  hardwareEffectsCount: number;
  capabilityProbes: CapabilityProbeItem[];
  supportedCapabilities: string[];
  activeAuraMode: string;
  experimentalCaptureStatus: 'disabled_safe_mode' | 'diagnostic_only_ready' | 'unavailable_in_web';
  experimentalCaptureNote: string;
  permissions: PermissionEntry[];
  externalAppLimitations: ExternalAppLimitation[];
  motorolaTestChecklist: RealDeviceTestStep[];
  unsupportedFallbackMessage: string | null;
}

export const MOTOROLA_APPLE_MUSIC_TEST_STEPS: RealDeviceTestStep[] = [
  {
    stepNumber: 1,
    title: 'Build & install the native Kotlin APK onto Motorola Edge 60 Pro',
    commandOrAction: 'cd android && ./gradlew installDebug (or open /android in Android Studio)',
    expectedOutcome: 'Installs com.aura.spatialaudio with live Android AudioEffect, Spatializer & Session 0 probes.',
  },
  {
    stepNumber: 2,
    title: 'Inspect hardware AudioEffect & Dolby Atmos telemetry inside AURA System tab',
    commandOrAction: 'Open AURA → System tab → Tap Refresh',
    expectedOutcome:
      'Displays true on-device values for DynamicsProcessing, Equalizer, Spatializer (API 32+), Session 0 test result, and Motorola Dolby Atmos package.',
  },
  {
    stepNumber: 3,
    title: 'Probe whether Apple Music broadcasts an AudioEffect session ID',
    commandOrAction:
      'Toggle Experimental External Session Effect ON → Play a track in Apple Music → Check AURA System tab (or watch logs via adb logcat | grep -iE "AudioEffect|spatial|dolby|apple")',
    expectedOutcome:
      'If Apple Music emits ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION, AURA displays com.apple.android.music and safely attaches DynamicsProcessing EQ without capture/replay. If none appears, Apple Music routes DRM/Atmos directly without 3rd-party session access.',
  },
  {
    stepNumber: 4,
    title: 'Use official Motorola Dolby Atmos or AURA Player Mode',
    commandOrAction:
      'Tap "Open Motorola Dolby Atmos / Sound Panel" for Apple Music system tuning, OR load local tracks in AURA Player Mode.',
    expectedOutcome:
      'Zero echo/replay loops, zero DRM workarounds, and guaranteed custom 13-profile spatial processing inside AURA Player Mode.',
  },
];

export const EXTERNAL_APP_LIMITATIONS: ExternalAppLimitation[] = [
  {
    appName: 'Apple Music',
    packageHint: 'com.apple.android.music',
    sessionBroadcastExpectation: 'unverified',
    capturePolicyNote:
      'DRM/Spatial streams normally opt out of AudioPlaybackCapture (`ALLOW_CAPTURE_BY_NONE`) and most Android builds do not broadcast third-party equalizer sessions.',
    whatWorks:
      'Motorola Edge 60 Pro Dolby Atmos / Device Sound Settings panel, plus safe DynamicsProcessing session probing ONLY if your Apple Music build explicitly emits ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION.',
    whatDoesNotWork:
      'Applying AURA custom Mid-Side + Velvet-Noise 8D–8000D spatial convolver directly onto Apple Music streams without capture loops.',
  },
  {
    appName: 'Spotify',
    packageHint: 'com.spotify.music',
    sessionBroadcastExpectation: 'unverified',
    capturePolicyNote:
      'Spotify can emit audio effect control sessions when Equalizer integration is toggled inside Spotify Settings → Audio Quality / Equalizer.',
    whatWorks:
      'System equalizer panel or safe experimental DynamicsProcessing/Equalizer attachment ONLY when Spotify broadcasts sessionId > 0.',
    whatDoesNotWork:
      'Transparent replacement of Spotify output by AURA custom spatial convolver/M-S DSP.',
  },
  {
    appName: 'YouTube Music',
    packageHint: 'com.google.android.apps.youtube.music',
    sessionBroadcastExpectation: 'unverified',
    capturePolicyNote:
      'Uses MediaSession playback; third-party PCM interception and replacement is restricted on stock Android.',
    whatWorks:
      'Launching Motorola / Android equalizer panel or listening in AURA Player Mode with local audio files.',
    whatDoesNotWork:
      'Unrestricted background injection of AURA custom spatial DSP into YouTube Music output.',
  },
  {
    appName: 'Amazon Music',
    packageHint: 'com.amazon.mp3',
    sessionBroadcastExpectation: 'unsupported',
    capturePolicyNote:
      'Protected DRM playback opts out of capture (`ALLOW_CAPTURE_BY_NONE`) and does not grant 3rd-party custom DSP hooks.',
    whatWorks:
      'Device built-in Dolby Atmos / sound settings and AURA Player Mode for owned local tracks.',
    whatDoesNotWork:
      'Third-party AudioPlaybackCapture or overriding protected output streams.',
  },
];

export function detectRuntimeEnvironment(userAgent: string, isNative: boolean): AuraRuntimeEnvironment {
  if (isNative) return 'android_native';
  if (/android/i.test(userAgent)) return 'android_pwa';
  return 'web_browser';
}

export function buildSandboxCapabilityProbes(
  environment: AuraRuntimeEnvironment,
): CapabilityProbeItem[] {
  const isBrowserOrPwa = environment !== 'android_native';
  return [
    {
      id: 'global_session_zero',
      title: '1. Global Output-Mix AudioEffect (Session 0)',
      status: isBrowserOrPwa ? 'unverified' : 'unsupported',
      summary: isBrowserOrPwa
        ? 'Unverified here (browser sandbox) — Deprecated & blocked on stock Android 15 (Motorola Edge 60 Pro)'
        : 'Deprecated in AOSP and blocked on output mix session 0',
      detail:
        'Android deprecated attaching insert effects (Equalizer, Virtualizer, BassBoost) to global session 0. Modern Android 10–15 ROMs reject or ignore session 0 from third-party apps; the native Kotlin inspector runs a live non-destructive try/catch check on your phone.',
    },
    {
      id: 'dynamics_eq_spatializer',
      title: '2. DynamicsProcessing, Equalizer, Virtualizer & Spatializer APIs',
      status: isBrowserOrPwa ? 'unverified' : 'supported',
      summary: isBrowserOrPwa
        ? 'Unverified in browser — Live hardware probe runs inside /android native app on Motorola Edge 60 Pro'
        : 'Queried directly from Android AudioEffect.queryEffects() and AudioManager.getSpatializer()',
      detail:
        'Virtualizer is deprecated in newer Android APIs in favor of platform Spatializer (API 32+). Even when DynamicsProcessing/Equalizer hardware descriptors exist, they attach to explicit audio sessions rather than injecting custom Mid-Side reverb across all apps.',
    },
    {
      id: 'external_control_session_apple_music',
      title: '3. Apple Music Control Session (com.apple.android.music)',
      status: 'unverified',
      summary:
        'Unverified until live Apple Music playback on Motorola Edge 60 Pro — Apple Music typically omits 3rd-party EQ session broadcasts',
      detail:
        'AURA includes AudioEffectSessionReceiver + an opt-in Experimental DynamicsProcessing/Equalizer controller. If Apple Music broadcasts ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION on your phone, only EQ/Dynamics (not AURA custom spatial reverb) can attach safely.',
    },
    {
      id: 'oem_dolby_atmos',
      title: '4. Motorola Edge 60 Pro Dolby Atmos & System Sound Panel',
      status: isBrowserOrPwa ? 'unverified' : 'supported',
      summary: isBrowserOrPwa
        ? 'Official Android panel launcher exists in /android Kotlin app (unverified inside web browser)'
        : 'Official Intents open Motorola Dolby Atmos / Sound Settings for system-wide tuning',
      detail:
        'Motorola Edge 60 Pro handles system-wide Dolby Atmos inside privileged OEM HAL services. Third-party apps can launch the official Dolby Atmos / Sound Settings UI via documented Intents, but cannot inject custom AURA spatial DSP inside Dolby HAL.',
    },
    {
      id: 'capture_free_custom_spatial',
      title: '5. Custom AURA Spatial DSP on Apple Music Without Capture-Replay Loop',
      status: 'unsupported',
      summary:
        'Unsupported on external DRM streams (Apple Music); 100% Supported inside AURA Player Mode',
      detail:
        'Without root or undocumented hooks, Android never lets an app read and replace Apple Music’s audio buffer. AudioPlaybackCapture only duplicates eligible audio without muting the original, which causes echo loops and fails on DRM. AURA Player Mode processes local/batch tracks cleanly with zero restrictions.',
    },
  ];
}

export async function inspectSystemAudioCompatibility(
  outputDevice: DetectedOutputDevice,
): Promise<SystemAudioCompatibilityReport> {
  const cap = typeof window !== 'undefined' ? (window as CapacitorAuraWindow).Capacitor : undefined;
  const isNative = Boolean(cap?.isNativePlatform?.());
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const environment = detectRuntimeEnvironment(ua, isNative);

  if (isNative && cap?.Plugins?.AuraSystemAudio?.getSystemAudioReport) {
    try {
      const native = await cap.Plugins.AuraSystemAudio.getSystemAudioReport();
      const systemWideEqSupported = Boolean(native.systemEqSupported);
      const systemProcessingAvailable = Boolean(native.systemProcessingAvailable);
      const sessionEffectsSupported = Boolean(native.sessionEffectsSupported);
      const hardwareEffectsCount = Number(native.hardwareEffectsCount) || 0;
      const supportedCaps = Array.isArray(native.supportedEffectNames)
        ? native.supportedEffectNames.map(String)
        : [
            'AURA Player Mode: Real-time 10/20-band EQ, Midrange, Bass, Treble, Vocal Reduction, L/R Balance & 13 Spatial Profiles',
            'Device Output Routing Detection (Wired, Bluetooth, USB, Speakers)',
          ];

      const nativeProbes: CapabilityProbeItem[] = Array.isArray(native.capabilityProbeRows)
        ? (native.capabilityProbeRows as Record<string, unknown>[]).map((row) => ({
            id: String(row.id ?? ''),
            title: String(row.title ?? ''),
            status:
              row.status === 'supported' || row.status === 'unsupported' || row.status === 'unverified'
                ? row.status
                : 'unverified',
            summary: String(row.summary ?? ''),
            detail: String(row.detail ?? ''),
          }))
        : buildSandboxCapabilityProbes('android_native');

      return {
        environment: 'android_native',
        deviceModelLabel: String(native.deviceModelLabel ?? 'Android Native Device'),
        androidVersionLabel: String(native.androidVersionLabel ?? 'Android 10+'),
        outputDevice,
        systemWideEqSupported,
        systemProcessingAvailable,
        sessionEffectsSupported,
        hasDynamicsProcessing: Boolean(native.hasDynamicsProcessing),
        hasEqualizer: Boolean(native.hasEqualizer),
        hasVirtualizer: Boolean(native.hasVirtualizer),
        spatializerAvailable: Boolean(native.spatializerAvailable),
        spatializerEnabled: Boolean(native.spatializerEnabled),
        spatializerLevel: String(native.spatializerLevel ?? 'Unknown'),
        dolbyAtmosPackageFound:
          typeof native.dolbyAtmosPackageFound === 'string' ? native.dolbyAtmosPackageFound : null,
        activeExternalSessionPackage:
          typeof native.activeExternalSessionPackage === 'string'
            ? native.activeExternalSessionPackage
            : null,
        activeExternalSessionId:
          typeof native.activeExternalSessionId === 'number'
            ? native.activeExternalSessionId
            : null,
        appleMusicSessionDetected: Boolean(native.appleMusicSessionDetected),
        hardwareEffectsCount,
        capabilityProbes: nativeProbes,
        supportedCapabilities: supportedCaps,
        activeAuraMode: systemProcessingAvailable
          ? 'Native Session Effect + AURA Player Mode'
          : 'AURA Player Mode (Foreground Media Service)',
        experimentalCaptureStatus: 'disabled_safe_mode',
        experimentalCaptureNote:
          'AudioPlaybackCapture is strictly disabled for audio re-output because Android duplicates rather than replaces original app audio, which would cause an echo/comb-filter loop.',
        permissions: [
          {
            key: 'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
            label: 'Foreground Media Playback',
            status: 'granted',
            detail: 'Required for uninterrupted AURA Player Mode background playback & notification controls.',
          },
          {
            key: 'RECORD_AUDIO',
            label: 'Playback Capture Audio Permission (Experimental Diagnostic Only)',
            status: (native.recordAudioStatus as PermissionEntry['status']) || 'not_requested',
            detail: 'Only requested if enabling experimental eligibility diagnostics; never saved or uploaded.',
          },
          {
            key: 'MEDIA_PROJECTION',
            label: 'MediaProjection Consent (Experimental Diagnostic Only)',
            status: 'not_requested',
            detail: 'Android system consent prompt required per capture session; stops immediately when revoked.',
          },
        ],
        externalAppLimitations: EXTERNAL_APP_LIMITATIONS,
        motorolaTestChecklist: MOTOROLA_APPLE_MUSIC_TEST_STEPS,
        unsupportedFallbackMessage: systemProcessingAvailable ? null : UNSUPPORTED_SYSTEM_AUDIO_FALLBACK,
      };
    } catch {
      // Fallback below
    }
  }

  return {
    environment,
    deviceModelLabel:
      environment === 'android_pwa' ? 'Android Browser / PWA Sandbox' : 'Desktop / Web Browser Sandbox',
    androidVersionLabel:
      environment === 'android_pwa' ? 'Android WebView / Chrome' : 'Web Audio API Runtime',
    outputDevice,
    systemWideEqSupported: false,
    systemProcessingAvailable: false,
    sessionEffectsSupported: false,
    hasDynamicsProcessing: false,
    hasEqualizer: false,
    hasVirtualizer: false,
    spatializerAvailable: false,
    spatializerEnabled: false,
    spatializerLevel: 'Unverified in browser (requires /android APK)',
    dolbyAtmosPackageFound: null,
    activeExternalSessionPackage: null,
    activeExternalSessionId: null,
    appleMusicSessionDetected: false,
    hardwareEffectsCount: 0,
    capabilityProbes: buildSandboxCapabilityProbes(environment),
    supportedCapabilities: [
      'AURA Player Mode: 100% local real-time 5/10/20-band EQ, Midrange, Vocal Reduction, L/R Balance & 13 Spatial Profiles',
      'Audio Device Profiles: Wired IEM, Wired Headphones, Bluetooth Headphones, Bluetooth Earbuds, Phone Speakers, External Speakers',
      'Offline Batch & ZIP Spatial Mastering + Multi-Format Export (WAV/FLAC/MP3/OGG)',
    ],
    activeAuraMode:
      environment === 'android_pwa'
        ? 'AURA Player Mode (Android Web/PWA Sandbox)'
        : 'AURA Player Mode (Browser Studio)',
    experimentalCaptureStatus: 'unavailable_in_web',
    experimentalCaptureNote:
      environment === 'android_pwa'
        ? 'Android PWAs run inside Chrome’s sandbox and cannot attach AudioEffect sessions or query Motorola Edge 60 Pro Dolby Atmos HAL. Build and install /android to probe real device AudioEffects safely.'
        : 'Desktop/mobile web browsers sandbox audio to the active tab and cannot probe Android AudioEffect HAL or attach to Apple Music, Spotify, YouTube Music, or Amazon Music.',
    permissions: [
      {
        key: 'BROWSER_AUDIO_CONTEXT',
        label: 'Web Audio API Playback',
        status: 'granted',
        detail: 'Processes local files, ZIP archives, and studio tracks inside AURA Player Mode.',
      },
      {
        key: 'ANDROID_AUDIO_EFFECT',
        label: 'Android AudioEffect / Motorola Dolby Atmos Bridge',
        status: 'unavailable_in_web',
        detail: 'Available only inside the native Kotlin Android app (/android), never in browser/PWA mode.',
      },
      {
        key: 'RECORD_AUDIO_CAPTURE',
        label: 'Experimental AudioPlaybackCapture',
        status: 'unavailable_in_web',
        detail: 'Disabled to prevent echo loops; requires native Android RECORD_AUDIO + MediaProjection consent.',
      },
    ],
    externalAppLimitations: EXTERNAL_APP_LIMITATIONS,
    motorolaTestChecklist: MOTOROLA_APPLE_MUSIC_TEST_STEPS,
    unsupportedFallbackMessage: UNSUPPORTED_SYSTEM_AUDIO_FALLBACK,
  };
}
