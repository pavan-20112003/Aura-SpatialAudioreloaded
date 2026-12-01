export type SpatialProfileId =
  | 'original'
  | 'natural'
  | '8d'
  | '16d'
  | '32d'
  | '64d'
  | '128d'
  | '256d'
  | '512d'
  | '1000d'
  | '5000d'
  | '8000d'
  | 'custom';

export type MotionDirection = 'ping_pong' | 'left_to_right' | 'right_to_left';

export interface DspParams {
  stereoWidth: number; // 0 to 200 (%)
  midSideBalance: number; // -12 to +12 (dB)
  depth: number; // 0 to 100 (%)
  earlyReflections: number; // 0 to 100 (%)
  reverb: number; // 0 to 100 (%)
  bassPreservation: number; // 0 to 100 (%)
  trebleClarity: number; // -6 to +6 (dB)
  vocalPreservation: number; // 0 to 100 (%)
  instrumentSeparation: number; // 0 to 100 (%)
  outputGain: number; // -12 to +6 (dB)
  wetDryMix: number; // 0 to 100 (%)
  motionEnabled: boolean; // OFF by default (Stationary spatial mode)
  motionDirection: MotionDirection; // Travel pattern when motionEnabled is true
  motionRate: number; // 0.05 to 0.35 Hz
  motionDepth: number; // 0 to 100 (%)
  limiterEnabled: boolean;
  monoCheck: boolean;
}

export interface SpatialProfile {
  id: SpatialProfileId;
  name: string;
  shortLabel: string;
  tagline: string;
  description: string;
  category: 'reference' | 'studio' | 'expansive';
  params: DspParams;
}

export type EqBandCount = 5 | 10 | 20;

export type EqPresetId =
  | 'flat'
  | 'bass_boost'
  | 'treble'
  | 'u_shaped'
  | 'v_shaped'
  | 'warm'
  | 'vocal_clarity'
  | 'instrument_clarity'
  | 'custom';

export interface EqConfig {
  enabled: boolean;
  bandCount: EqBandCount;
  presetId: EqPresetId;
  preampDb: number; // -12 to +12 dB
  bassDb: number; // -12 to +12 dB
  midrangeDb: number; // -12 to +12 dB (1 kHz center contour)
  trebleDb: number; // -12 to +12 dB
  vocalReduction: number; // 0 to 100 (%) Mid-channel vocal band attenuation
  balance: number; // -100 (Full Left) to +100 (Full Right)
  gains: number[]; // length matches bandCount, -12 to +12 dB
  limiterEnabled: boolean;
}

export type DeviceProfileId =
  | 'wired_iem'
  | 'wired_headphones'
  | 'bt_headphones'
  | 'bt_earbuds'
  | 'phone_speakers'
  | 'external_speakers'
  | 'custom_device';

export interface DeviceProfile {
  id: DeviceProfileId;
  name: string;
  description: string;
  bassTrimDb: number;
  midTrimDb: number;
  trebleTrimDb: number;
  widthScale: number; // 0.6 to 1.25
  isCustom?: boolean;
}

export interface CustomPreset {
  id: string;
  name: string;
  params: DspParams;
  eqConfig: EqConfig;
  deviceProfileId?: DeviceProfileId;
  isBuiltIn?: boolean;
  createdAt: number;
  updatedAt?: number;
}
