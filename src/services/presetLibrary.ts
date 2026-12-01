import type { CustomPreset, DeviceProfileId, DspParams, EqConfig } from '../types/processing';
import { createDefaultEqConfig, getEqPresetGains, normalizeEqConfig } from './dspMath';
import { getSpatialProfile, interpolateProfileParams } from './spatialProfiles';

export interface BuiltInAudioPresetSpec {
  id: string;
  name: string;
  description: string;
  params: DspParams;
  eqConfig: EqConfig;
  deviceProfileId?: DeviceProfileId;
}

function makePresetEq(
  presetId: EqConfig['presetId'],
  overrides: Partial<EqConfig> = {},
): EqConfig {
  const base = createDefaultEqConfig(10);
  const enabled = presetId !== 'flat' || Boolean(overrides.enabled);
  return {
    ...base,
    enabled,
    presetId,
    gains: getEqPresetGains(presetId, 10),
    ...overrides,
  };
}

/**
 * 10 curated AURA Audio Presets for My Audio Presets library.
 */
export const BUILT_IN_AUDIO_PRESETS: BuiltInAudioPresetSpec[] = [
  {
    id: 'builtin_balanced',
    name: 'Balanced',
    description: 'Reference flat contour with gentle natural stereo breathing room.',
    params: interpolateProfileParams('natural', 55, true),
    eqConfig: makePresetEq('flat', { enabled: false }),
  },
  {
    id: 'builtin_bass_impact',
    name: 'Bass Impact',
    description: 'Punchy 60–110 Hz kick weight with tight mono low-end anchoring.',
    params: {
      ...interpolateProfileParams('natural', 75, true),
      bassPreservation: 98,
    },
    eqConfig: makePresetEq('bass_boost', { preampDb: -1.5, bassDb: 2.5, enabled: true }),
  },
  {
    id: 'builtin_deep_bass',
    name: 'Deep Bass',
    description: 'Sub-bass extension (31–62 Hz) tailored for warm IEMs and headphones.',
    params: {
      ...interpolateProfileParams('8d', 70, true),
      bassPreservation: 100,
    },
    eqConfig: {
      ...makePresetEq('bass_boost', { preampDb: -2.5, bassDb: 4.0, enabled: true }),
      presetId: 'custom',
      gains: [6.5, 5.5, 3.8, 1.5, 0, -0.5, 0, 0.5, 1.0, 1.5],
    },
  },
  {
    id: 'builtin_instrument_clarity',
    name: 'Instrument Clarity',
    description: 'Brings forward guitars, strings, keys, and transient separation.',
    params: {
      ...interpolateProfileParams('16d', 75, true),
      instrumentSeparation: 72,
    },
    eqConfig: makePresetEq('instrument_clarity', { preampDb: -1.0, midrangeDb: 1.5, enabled: true }),
  },
  {
    id: 'builtin_treble_air',
    name: 'Treble Air',
    description: 'Crisp upper harmonics above 8 kHz for dark headphones or Bluetooth codecs.',
    params: {
      ...interpolateProfileParams('natural', 70, true),
      trebleClarity: 2.4,
    },
    eqConfig: makePresetEq('treble', { preampDb: -1.0, trebleDb: 3.0, enabled: true }),
  },
  {
    id: 'builtin_u_shaped',
    name: 'U-Shaped',
    description: 'Smooth sub warmth and airy sparkle with relaxed upper-mids.',
    params: interpolateProfileParams('8d', 72, true),
    eqConfig: makePresetEq('u_shaped', { preampDb: -1.5, enabled: true }),
  },
  {
    id: 'builtin_v_shaped',
    name: 'V-Shaped',
    description: 'Energetic club contour boosting lows and highs with pulled-back mids.',
    params: interpolateProfileParams('16d', 80, true),
    eqConfig: makePresetEq('v_shaped', { preampDb: -2.0, midrangeDb: -1.5, enabled: true }),
  },
  {
    id: 'builtin_natural_spatial',
    name: 'Natural Spatial',
    description: 'Signature AURA mastering stage with realistic room depth and vocal focus.',
    params: getSpatialProfile('natural').params,
    eqConfig: makePresetEq('flat', { enabled: false }),
  },
  {
    id: 'builtin_stationary_wide',
    name: 'Stationary Wide',
    description: 'Expansive 32D soundstage locked stationary without auto-panning.',
    params: interpolateProfileParams('32d', 85, true),
    eqConfig: makePresetEq('instrument_clarity', { preampDb: -1.0, enabled: true }),
  },
  {
    id: 'builtin_custom',
    name: 'Custom',
    description: 'Starting custom template ready for your personal EQ and spatial curve.',
    params: getSpatialProfile('custom').params,
    eqConfig: makePresetEq('custom', { enabled: true }),
  },
];

export function buildPresetLibraryList(savedPresets: CustomPreset[]): CustomPreset[] {
  const now = 1700000000000;
  const savedById = new Map(savedPresets.map((p) => [p.id, p]));
  const builtIns: CustomPreset[] = BUILT_IN_AUDIO_PRESETS.map((spec, index) => {
    const overridden = savedById.get(spec.id);
    if (overridden) {
      return {
        ...overridden,
        params: { ...overridden.params },
        eqConfig: normalizeEqConfig(overridden.eqConfig),
        isBuiltIn: true,
      };
    }
    return {
      id: spec.id,
      name: spec.name,
      params: { ...spec.params },
      eqConfig: { ...spec.eqConfig, gains: [...spec.eqConfig.gains] },
      deviceProfileId: spec.deviceProfileId,
      isBuiltIn: true,
      createdAt: now + index,
      updatedAt: now + index,
    };
  });

  const userCreated = savedPresets
    .filter((p) => !BUILT_IN_AUDIO_PRESETS.some((b) => b.id === p.id))
    .map((p) => ({
      ...p,
      eqConfig: normalizeEqConfig(p.eqConfig),
      isBuiltIn: false,
    }));

  return [...userCreated, ...builtIns];
}

export function buildNewCustomPreset(
  name: string,
  params: DspParams,
  eqConfig: EqConfig,
  deviceProfileId?: DeviceProfileId,
): CustomPreset {
  const now = Date.now();
  return {
    id: `preset_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Untitled Preset',
    params: { ...params },
    eqConfig: normalizeEqConfig(eqConfig),
    deviceProfileId,
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
  };
}
