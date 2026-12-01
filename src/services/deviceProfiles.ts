import type { DeviceProfile, DeviceProfileId } from '../types/processing';

export const BUILT_IN_DEVICE_PROFILES: DeviceProfile[] = [
  {
    id: 'wired_iem',
    name: 'Wired IEM',
    description: 'High-isolation in-ear monitors; preserves detail with balanced sub control.',
    bassTrimDb: 0.5,
    midTrimDb: 0,
    trebleTrimDb: -0.5,
    widthScale: 1.0,
  },
  {
    id: 'wired_headphones',
    name: 'Wired Headphones',
    description: 'Over-ear studio headphones; full width expansion and natural crossfeed.',
    bassTrimDb: 0.5,
    midTrimDb: 0,
    trebleTrimDb: 0,
    widthScale: 1.08,
  },
  {
    id: 'bt_headphones',
    name: 'Bluetooth Headphones',
    description: 'Compensates slight wireless codec treble roll-off with clean air lift.',
    bassTrimDb: 0,
    midTrimDb: 0,
    trebleTrimDb: 1.0,
    widthScale: 1.04,
  },
  {
    id: 'bt_earbuds',
    name: 'Bluetooth Earbuds',
    description: 'Tightens sub-bass seal resonance and widens compact stage safely.',
    bassTrimDb: 1.0,
    midTrimDb: -0.5,
    trebleTrimDb: 1.2,
    widthScale: 1.05,
  },
  {
    id: 'phone_speakers',
    name: 'Phone Speakers',
    description: 'Protects micro-drivers from sub clipping while lifting vocal/mid presence.',
    bassTrimDb: -2.0,
    midTrimDb: 1.5,
    trebleTrimDb: 1.0,
    widthScale: 0.72,
  },
  {
    id: 'external_speakers',
    name: 'External Speakers',
    description: 'Controlled near-field stereo width so acoustic crosstalk stays phase-clean.',
    bassTrimDb: 0,
    midTrimDb: 0,
    trebleTrimDb: 0.5,
    widthScale: 0.85,
  },
  {
    id: 'custom_device',
    name: 'Custom',
    description: 'User-calibrated bass, mid, treble trim, and spatial width scaling.',
    bassTrimDb: 0,
    midTrimDb: 0,
    trebleTrimDb: 0,
    widthScale: 1.0,
    isCustom: true,
  },
];

export type AudioOutputTransport =
  | 'wired_headset'
  | 'bluetooth_a2dp'
  | 'usb_audio'
  | 'built_in_speaker'
  | 'external_hdmi_line'
  | 'browser_default'
  | 'unknown';

export interface DetectedOutputDevice {
  deviceName: string;
  deviceType: string;
  transport: AudioOutputTransport;
  recommendedProfileId: DeviceProfileId;
  maxChannels: number;
  sampleRateHz: number | null;
  source: 'android_native_bridge' | 'web_media_devices' | 'unknown';
}

export interface AuraNativeBridgeDevicePayload {
  deviceName?: string;
  deviceType?: string;
  transport?: AudioOutputTransport;
  sampleRateHz?: number;
  channelCount?: number;
  systemEqSupported?: boolean;
  hardwareEffectsCount?: number;
  supportedEffectNames?: string[];
  platformApiLevel?: number;
  isAndroidNative?: boolean;
}

/**
 * Heuristically maps a real OS-reported device type/label to the nearest AURA Device Profile.
 * Never fabricates a headphone model name.
 */
export function mapDeviceLabelToProfileId(
  label: string,
  transport?: AudioOutputTransport,
): DeviceProfileId {
  const lower = label.toLowerCase();
  if (transport === 'bluetooth_a2dp' || lower.includes('bluetooth') || lower.includes('bt')) {
    if (lower.includes('bud') || lower.includes('pod') || lower.includes('tws') || lower.includes('in-ear')) {
      return 'bt_earbuds';
    }
    return 'bt_headphones';
  }
  if (transport === 'wired_headset' || transport === 'usb_audio') {
    if (lower.includes('iem') || lower.includes('earphone') || lower.includes('in-ear')) {
      return 'wired_iem';
    }
    return 'wired_headphones';
  }
  if (transport === 'built_in_speaker' || lower.includes('built-in speaker') || lower.includes('earpiece') || lower.includes('phone speaker')) {
    return 'phone_speakers';
  }
  if (transport === 'external_hdmi_line' || lower.includes('hdmi') || lower.includes('speaker') || lower.includes('line out')) {
    return 'external_speakers';
  }
  if (lower.includes('headphone') || lower.includes('headset')) {
    return 'wired_headphones';
  }
  return 'wired_headphones';
}

export function getDeviceProfileById(
  id: DeviceProfileId,
  customProfile?: DeviceProfile | null,
): DeviceProfile {
  if (id === 'custom_device' && customProfile) {
    return customProfile;
  }
  return BUILT_IN_DEVICE_PROFILES.find((p) => p.id === id) ?? BUILT_IN_DEVICE_PROFILES[1];
}

export interface CapacitorAuraWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: {
      AuraSystemAudio?: {
        getSystemAudioReport?: () => Promise<Record<string, unknown>>;
        openDeviceSoundSettings?: () => Promise<{ opened: boolean; intentAction?: string }>;
        getPlaybackCaptureStatus?: () => Promise<Record<string, unknown>>;
      };
    };
  };
}

export async function detectOutputDeviceHonest(): Promise<DetectedOutputDevice> {
  const cap = (typeof window !== 'undefined' ? (window as CapacitorAuraWindow).Capacitor : undefined);
  const plugin = cap?.Plugins?.AuraSystemAudio;

  if (plugin?.getSystemAudioReport) {
    try {
      const nativeReport = await plugin.getSystemAudioReport();
      const deviceName =
        typeof nativeReport.deviceName === 'string' && nativeReport.deviceName.trim()
          ? nativeReport.deviceName.trim()
          : 'Android Audio Output';
      const deviceType =
        typeof nativeReport.deviceType === 'string' && nativeReport.deviceType.trim()
          ? nativeReport.deviceType.trim()
          : 'System Output';
      const transport = (nativeReport.transport as AudioOutputTransport) || 'unknown';
      return {
        deviceName,
        deviceType,
        transport,
        recommendedProfileId: mapDeviceLabelToProfileId(`${deviceName} ${deviceType}`, transport),
        maxChannels: Number(nativeReport.channelCount) || 2,
        sampleRateHz: Number(nativeReport.sampleRateHz) || 48000,
        source: 'android_native_bridge',
      };
    } catch {
      // Fall back to browser enumeration
    }
  }

  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      const primary = outputs.find((d) => d.deviceId === 'default') ?? outputs[0];
      const rawLabel = primary?.label?.trim() || '';
      const hasRealLabel = rawLabel.length > 0 && rawLabel.toLowerCase() !== 'default';
      const deviceName = hasRealLabel
        ? rawLabel
        : 'Browser Default Output (Model undisclosed by browser)';
      const isBt = rawLabel.toLowerCase().includes('bluetooth');
      const transport: AudioOutputTransport = isBt ? 'bluetooth_a2dp' : 'browser_default';
      return {
        deviceName,
        deviceType: hasRealLabel
          ? isBt
            ? 'Bluetooth Audio Route'
            : 'System Output Route'
          : 'Web Audio Stereo Output',
        transport,
        recommendedProfileId: mapDeviceLabelToProfileId(rawLabel, transport),
        maxChannels: 2,
        sampleRateHz: null,
        source: 'web_media_devices',
      };
    } catch {
      // Ignore permission restriction
    }
  }

  return {
    deviceName: 'Browser Stereo Output (Undisclosed)',
    deviceType: 'Web Audio API Output',
    transport: 'unknown',
    recommendedProfileId: 'wired_headphones',
    maxChannels: 2,
    sampleRateHz: null,
    source: 'unknown',
  };
}
