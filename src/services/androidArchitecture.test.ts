import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultEqConfig, normalizeEqConfig } from './dspMath';
import { BUILT_IN_AUDIO_PRESETS, buildNewCustomPreset, buildPresetLibraryList } from './presetLibrary';
import {
  BUILT_IN_DEVICE_PROFILES,
  detectOutputDeviceHonest,
  getDeviceProfileById,
  mapDeviceLabelToProfileId,
} from './deviceProfiles';
import {
  UNSUPPORTED_SYSTEM_AUDIO_FALLBACK,
  detectRuntimeEnvironment,
  inspectSystemAudioCompatibility,
} from './systemAudioCompatibility';

test('EqConfig supports midrange, vocal reduction, and L/R balance with safe legacy hydration', () => {
  const eq = createDefaultEqConfig(10);
  assert.equal(eq.midrangeDb, 0);
  assert.equal(eq.vocalReduction, 0);
  assert.equal(eq.balance, 0);

  const hydrated = normalizeEqConfig({
    bandCount: 20,
    bassDb: 3,
  });
  assert.equal(hydrated.bandCount, 20);
  assert.equal(hydrated.gains.length, 20);
  assert.equal(hydrated.midrangeDb, 0);
  assert.equal(hydrated.vocalReduction, 0);
  assert.equal(hydrated.balance, 0);

  const clamped = normalizeEqConfig({
    vocalReduction: 250,
    balance: -999,
  });
  assert.equal(clamped.vocalReduction, 100);
  assert.equal(clamped.balance, -100);
});

test('My Audio Presets library includes all 10 required presets and custom CRUD merging', () => {
  const requiredNames = [
    'Balanced',
    'Bass Impact',
    'Deep Bass',
    'Instrument Clarity',
    'Treble Air',
    'U-Shaped',
    'V-Shaped',
    'Natural Spatial',
    'Stationary Wide',
    'Custom',
  ];
  assert.equal(BUILT_IN_AUDIO_PRESETS.length, 10);
  for (const name of requiredNames) {
    assert.ok(
      BUILT_IN_AUDIO_PRESETS.some((p) => p.name === name),
      `Missing built-in preset ${name}`,
    );
  }

  const created = buildNewCustomPreset(
    'Night Late Studio',
    BUILT_IN_AUDIO_PRESETS[0].params,
    { ...createDefaultEqConfig(10), midrangeDb: -2, balance: 10 },
    'wired_iem',
  );
  const combined = buildPresetLibraryList([created]);
  assert.equal(combined.length, 11);
  assert.equal(combined[0].name, 'Night Late Studio');
  assert.equal(combined[0].isBuiltIn, false);
  assert.equal(combined[0].eqConfig.midrangeDb, -2);
  assert.equal(combined[0].eqConfig.balance, 10);
});

test('Device profiles map output transports accurately without inventing device models', () => {
  assert.equal(BUILT_IN_DEVICE_PROFILES.length, 7);
  assert.equal(mapDeviceLabelToProfileId('True Wireless Buds', 'bluetooth_a2dp'), 'bt_earbuds');
  assert.equal(mapDeviceLabelToProfileId('Wireless Over-Ear', 'bluetooth_a2dp'), 'bt_headphones');
  assert.equal(mapDeviceLabelToProfileId('USB DAC IEM', 'usb_audio'), 'wired_iem');
  assert.equal(mapDeviceLabelToProfileId('Built-in Speaker', 'built_in_speaker'), 'phone_speakers');
  assert.equal(mapDeviceLabelToProfileId('HDMI Audio', 'external_hdmi_line'), 'external_speakers');

  const customProfile = getDeviceProfileById('custom_device', {
    id: 'custom_device',
    name: 'Custom',
    description: 'Custom trim',
    bassTrimDb: 2,
    midTrimDb: -1,
    trebleTrimDb: 1.5,
    widthScale: 1.1,
    isCustom: true,
  });
  assert.equal(customProfile.bassTrimDb, 2);
  assert.equal(customProfile.widthScale, 1.1);
});

test('System audio compatibility reports limitations and exact fallback banner in sandbox environments', async () => {
  assert.equal(
    detectRuntimeEnvironment('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/126.0 Mobile', false),
    'android_pwa',
  );
  assert.equal(detectRuntimeEnvironment('Android WebView', true), 'android_native');

  const output = await detectOutputDeviceHonest();
  const report = await inspectSystemAudioCompatibility(output);

  assert.equal(report.systemWideEqSupported, false);
  assert.equal(report.systemProcessingAvailable, false);
  assert.equal(report.unsupportedFallbackMessage, UNSUPPORTED_SYSTEM_AUDIO_FALLBACK);
  assert.equal(report.capabilityProbes.length, 5);
  assert.ok(report.capabilityProbes.some((p) => p.status === 'unverified'));
  assert.ok(report.capabilityProbes.some((p) => p.status === 'unsupported'));
  assert.ok(report.capabilityProbes.some((p) => p.id === 'external_control_session_apple_music'));
  assert.ok(report.capabilityProbes.some((p) => p.id === 'oem_dolby_atmos'));
  assert.ok(report.motorolaTestChecklist.length >= 4);
  assert.ok(report.externalAppLimitations.some((app) => app.appName === 'Apple Music'));
  assert.ok(report.externalAppLimitations.some((app) => app.appName === 'Spotify'));
  assert.ok(report.externalAppLimitations.some((app) => app.appName === 'YouTube Music'));
  assert.ok(report.externalAppLimitations.some((app) => app.appName === 'Amazon Music'));
});
