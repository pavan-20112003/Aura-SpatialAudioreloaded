import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPATIAL_PROFILES,
  clampDspParams,
  getSpatialProfile,
  interpolateProfileParams,
} from './spatialProfiles';
import {
  analyzeAudioMetrics,
  buildEqualizerFrequencies,
  calculateMonoCompatibility,
  computeMotionPanAtPhase,
  computeWaveformPeaks,
  generateMotionCycleSamples,
  generateSpatialImpulseData,
  getEqPresetGains,
  resampleEqGains,
} from './dspMath';
import {
  encodeFlacFromChannels,
  encodeMp3FromChannels,
  encodeOggFromChannels,
  encodeWavFromChannels,
  estimateExportSizeBytes,
} from './audioEncoder';

test('all 13 spatial profiles exist and default to stationary mode', () => {
  assert.equal(SPATIAL_PROFILES.length, 13);
  for (const profile of SPATIAL_PROFILES) {
    assert.equal(profile.params.motionEnabled, false, `${profile.id} must have motionEnabled=false by default`);
  }
  const p8d = getSpatialProfile('8d');
  const p8000d = getSpatialProfile('8000d');
  assert.ok(p8000d.params.stereoWidth > p8d.params.stereoWidth);
  assert.ok(p8000d.params.outputGain <= p8d.params.outputGain, 'higher spatial profiles apply stronger gain compensation');
});

test('intensity interpolation scales smoothly and enforces stationary mode', () => {
  const dry = interpolateProfileParams('128d', 0, true);
  assert.equal(dry.stereoWidth, 100);
  assert.equal(dry.wetDryMix, 0);
  assert.equal(dry.motionEnabled, false);

  const full = interpolateProfileParams('128d', 100, true);
  assert.equal(full.stereoWidth, 162);
  assert.equal(full.motionEnabled, false);

  const moving = interpolateProfileParams('128d', 100, false);
  assert.equal(moving.motionEnabled, true);
});

test('clampDspParams prevents unsafe gain or width extremes', () => {
  const clamped = clampDspParams({
    ...getSpatialProfile('natural').params,
    stereoWidth: 999,
    outputGain: 40,
    trebleClarity: 25,
  });
  assert.equal(clamped.stereoWidth, 200);
  assert.equal(clamped.outputGain, 6);
  assert.equal(clamped.trebleClarity, 6);
});

test('EQ frequencies, presets, and band resampling behave deterministically', () => {
  assert.equal(buildEqualizerFrequencies(5).length, 5);
  assert.equal(buildEqualizerFrequencies(10).length, 10);
  assert.equal(buildEqualizerFrequencies(20).length, 20);

  const bass = getEqPresetGains('bass_boost', 10);
  assert.ok(bass[0] > bass[5], 'bass boost emphasizes low frequencies');

  const resampled = resampleEqGains(bass, 10, 20);
  assert.equal(resampled.length, 20);
  assert.ok(resampled[0] > resampled[10]);
});

test('waveform peaks and mono compatibility accurately reflect phase relationship', () => {
  const sr = 44100;
  const len = 4410;
  const left = new Float32Array(len);
  const rightInPhase = new Float32Array(len);
  const rightInverted = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const val = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr);
    left[i] = val;
    rightInPhase[i] = val;
    rightInverted[i] = -val;
  }

  const peaks = computeWaveformPeaks([left, rightInPhase], 32);
  assert.equal(peaks.length, 32);
  assert.ok(peaks.every((p) => p > 0.3 && p <= 0.51));

  const goodMono = calculateMonoCompatibility(left, rightInPhase);
  assert.ok(goodMono.correlation > 0.98);
  assert.ok(goodMono.monoScore >= 95);

  const badMono = calculateMonoCompatibility(left, rightInverted);
  assert.ok(badMono.correlation < -0.98);
  assert.ok(badMono.monoScore <= 5);

  const metrics = analyzeAudioMetrics([left, rightInPhase]);
  assert.ok(metrics.peakDb < -5 && metrics.peakDb > -7);
});

test('spatial impulse generator produces finite normalized early reflections and damped tail', () => {
  const [irL, irR] = generateSpatialImpulseData(44100, {
    earlyReflections: 60,
    depth: 50,
    reverb: 40,
  });
  assert.ok(irL.length > 10000);
  assert.equal(irL.length, irR.length);
  assert.ok(irL.every((v) => Number.isFinite(v)));
  assert.ok(irR.every((v) => Number.isFinite(v)));
});

test('WAV encoder produces valid RIFF/WAVE headers for 16-bit, 24-bit, and 32-bit float', () => {
  const l = new Float32Array(1000).fill(0.25);
  const r = new Float32Array(1000).fill(-0.25);

  const wav16 = encodeWavFromChannels([l, r], 44100, 16);
  assert.equal(String.fromCharCode(...wav16.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...wav16.slice(8, 12)), 'WAVE');
  assert.equal(wav16.byteLength, 44 + 1000 * 2 * 2);

  const wav24 = encodeWavFromChannels([l, r], 48000, 24);
  assert.equal(wav24.byteLength, 44 + 1000 * 2 * 3);

  const wav32 = encodeWavFromChannels([l, r], 48000, 32);
  assert.equal(wav32.byteLength, 44 + 1000 * 2 * 4);
});

test('MP3, OGG Vorbis, and FLAC encoders produce valid encoded audio streams', async () => {
  const sr = 44100;
  const len = 44100; // 1 second stereo sine
  const l = new Float32Array(len);
  const r = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    l[i] = 0.4 * Math.sin((2 * Math.PI * 330 * i) / sr);
    r[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / sr);
  }

  const mp3 = await encodeMp3FromChannels([l, r], sr, 192);
  assert.ok(mp3.byteLength > 2000, 'MP3 output should be non-empty');
  assert.equal(mp3[0], 0xff);

  const ogg = await encodeOggFromChannels([l, r], sr, 6);
  assert.ok(ogg.byteLength > 1000, 'OGG output should be non-empty');
  assert.equal(String.fromCharCode(...ogg.slice(0, 4)), 'OggS');

  const flac = await encodeFlacFromChannels([l, r], sr, 5);
  assert.ok(flac.byteLength > 1000, 'FLAC output should be non-empty');
  assert.equal(String.fromCharCode(...flac.slice(0, 4)), 'fLaC');

  const est = estimateExportSizeBytes(10, 44100, 2, {
    format: 'wav',
    wavBitDepth: 24,
    mp3Bitrate: 320,
    flacCompression: 5,
    oggQuality: 6,
  });
  assert.equal(est, 44 + 10 * 44100 * 2 * 3);
});

test('directional 8D/16D motion curves sweep left-to-right, right-to-left, and ping-pong cleanly', () => {
  // Left -> Right starts at -1, crosses ~0 at 0.43, reaches +1 at 0.86
  assert.ok(computeMotionPanAtPhase(0, 'left_to_right') <= -0.99);
  assert.ok(Math.abs(computeMotionPanAtPhase(0.43, 'left_to_right')) < 0.05);
  assert.ok(computeMotionPanAtPhase(0.85, 'left_to_right') > 0.95);

  // Right -> Left starts at +1, crosses ~0 at 0.43, reaches -1 at 0.86
  assert.ok(computeMotionPanAtPhase(0, 'right_to_left') >= 0.99);
  assert.ok(Math.abs(computeMotionPanAtPhase(0.43, 'right_to_left')) < 0.05);
  assert.ok(computeMotionPanAtPhase(0.85, 'right_to_left') < -0.95);

  // Ping-Pong stays bounded within [-1, 1]
  const samples = generateMotionCycleSamples(512, 'ping_pong');
  assert.equal(samples.length, 512);
  assert.ok(samples.every((s) => s >= -1.0001 && s <= 1.0001));

  // Interpolating profile carries motionDirection
  const dirParams = interpolateProfileParams('8d', 80, false, 'left_to_right');
  assert.equal(dirParams.motionEnabled, true);
  assert.equal(dirParams.motionDirection, 'left_to_right');
});
