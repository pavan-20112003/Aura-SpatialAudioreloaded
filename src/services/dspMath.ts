import type { DspParams, EqBandCount, EqConfig, EqPresetId, MotionDirection } from '../types/processing';

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export function gainToDb(gain: number): number {
  if (gain <= 1e-7) return -140;
  return 20 * Math.log10(gain);
}

/**
 * Computes normalized stereo pan (-1 = Left, +1 = Right) at cycle phase [0, 1).
 * - ping_pong: smooth sinusoidal L <-> R 8D/16D oscillation
 * - left_to_right: sweeps smoothly Left (-1) -> Center (0) -> Right (+1) with a soft cosine return
 * - right_to_left: sweeps smoothly Right (+1) -> Center (0) -> Left (-1) with a soft cosine return
 */
export function computeMotionPanAtPhase(phase: number, direction: MotionDirection): number {
  const p = ((phase % 1) + 1) % 1;
  if (direction === 'left_to_right') {
    if (p < 0.86) {
      return -1 + 2 * (p / 0.86);
    }
    const wrapPhase = (p - 0.86) / 0.14;
    return Math.cos(wrapPhase * Math.PI);
  }
  if (direction === 'right_to_left') {
    if (p < 0.86) {
      return 1 - 2 * (p / 0.86);
    }
    const wrapPhase = (p - 0.86) / 0.14;
    return -Math.cos(wrapPhase * Math.PI);
  }
  return Math.sin(2 * Math.PI * p);
}

/**
 * Generates one full cycle of normalized pan (-1..+1) samples for Web Audio looping.
 */
export function generateMotionCycleSamples(length: number, direction: MotionDirection): Float32Array {
  const safeLen = Math.max(64, Math.floor(length));
  const out = new Float32Array(safeLen);
  for (let i = 0; i < safeLen; i++) {
    out[i] = computeMotionPanAtPhase(i / safeLen, direction);
  }
  return out;
}

export function buildEqualizerFrequencies(bandCount: EqBandCount): number[] {
  if (bandCount === 5) {
    return [60, 230, 910, 3600, 12000];
  }
  if (bandCount === 10) {
    return [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  }
  return [
    31, 44, 62, 88, 125, 177, 250, 354, 500, 707,
    1000, 1414, 2000, 2828, 4000, 5657, 8000, 11314, 14000, 16000,
  ];
}

const PRESET_CURVES_10: Record<EqPresetId, number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  bass_boost: [5.5, 4.8, 3.6, 1.8, 0.4, 0, 0, 0.5, 1.0, 1.2],
  treble: [-0.5, -0.3, 0, 0, 0.4, 1.2, 2.4, 3.8, 4.8, 5.2],
  u_shaped: [4.2, 3.2, 1.4, -0.6, -1.5, -1.4, -0.4, 1.8, 3.6, 4.5],
  v_shaped: [4.8, 3.4, 1.0, -1.4, -2.6, -2.4, -0.6, 2.2, 4.2, 5.0],
  warm: [3.2, 2.8, 1.8, 0.9, 0.2, -0.4, -1.0, -1.6, -2.2, -2.8],
  vocal_clarity: [-2.0, -1.2, -0.4, 0.4, 1.4, 2.6, 3.6, 3.2, 1.8, 0.6],
  instrument_clarity: [0.8, 0.4, -0.6, 0.5, 1.4, 1.8, 2.4, 3.0, 2.6, 1.8],
  custom: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

function sampleCurveAtFreq(freq: number, curve10: number[]): number {
  const freqs10 = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const logF = Math.log2(freq);
  if (logF <= Math.log2(freqs10[0])) return curve10[0];
  if (logF >= Math.log2(freqs10[freqs10.length - 1])) return curve10[curve10.length - 1];
  for (let i = 0; i < freqs10.length - 1; i++) {
    const f0 = Math.log2(freqs10[i]);
    const f1 = Math.log2(freqs10[i + 1]);
    if (logF >= f0 && logF <= f1) {
      const t = (logF - f0) / (f1 - f0);
      return Number((curve10[i] + (curve10[i + 1] - curve10[i]) * t).toFixed(1));
    }
  }
  return 0;
}

export function getEqPresetGains(presetId: EqPresetId, bandCount: EqBandCount): number[] {
  const freqs = buildEqualizerFrequencies(bandCount);
  const curve = PRESET_CURVES_10[presetId] ?? PRESET_CURVES_10.flat;
  return freqs.map((f) => sampleCurveAtFreq(f, curve));
}

export function createDefaultEqConfig(bandCount: EqBandCount = 10): EqConfig {
  return {
    enabled: false,
    bandCount,
    presetId: 'flat',
    preampDb: 0,
    bassDb: 0,
    midrangeDb: 0,
    trebleDb: 0,
    vocalReduction: 0,
    balance: 0,
    gains: new Array(bandCount).fill(0),
    limiterEnabled: true,
  };
}

export function normalizeEqConfig(raw?: Partial<EqConfig> | null): EqConfig {
  const bandCount: EqBandCount =
    raw?.bandCount === 5 || raw?.bandCount === 20 ? raw.bandCount : 10;
  const base = createDefaultEqConfig(bandCount);
  const gains =
    Array.isArray(raw?.gains) && raw.gains.length === bandCount
      ? raw.gains.map((g) => (Number.isFinite(g) ? Math.max(-12, Math.min(12, g)) : 0))
      : base.gains;
  return {
    ...base,
    ...raw,
    bandCount,
    midrangeDb: Number.isFinite(raw?.midrangeDb) ? Number(raw?.midrangeDb) : 0,
    vocalReduction: Number.isFinite(raw?.vocalReduction)
      ? Math.max(0, Math.min(100, Number(raw?.vocalReduction)))
      : 0,
    balance: Number.isFinite(raw?.balance)
      ? Math.max(-100, Math.min(100, Number(raw?.balance)))
      : 0,
    gains,
  };
}

export function resampleEqGains(oldGains: number[], oldCount: EqBandCount, newCount: EqBandCount): number[] {
  if (oldCount === newCount && oldGains.length === newCount) return [...oldGains];
  const oldFreqs = buildEqualizerFrequencies(oldCount);
  const newFreqs = buildEqualizerFrequencies(newCount);
  return newFreqs.map((f) => {
    const logF = Math.log2(f);
    if (logF <= Math.log2(oldFreqs[0])) return oldGains[0] ?? 0;
    if (logF >= Math.log2(oldFreqs[oldFreqs.length - 1])) return oldGains[oldGains.length - 1] ?? 0;
    for (let i = 0; i < oldFreqs.length - 1; i++) {
      const f0 = Math.log2(oldFreqs[i]);
      const f1 = Math.log2(oldFreqs[i + 1]);
      if (logF >= f0 && logF <= f1) {
        const t = (logF - f0) / (f1 - f0);
        const g0 = oldGains[i] ?? 0;
        const g1 = oldGains[i + 1] ?? 0;
        return Number((g0 + (g1 - g0) * t).toFixed(1));
      }
    }
    return 0;
  });
}

/**
 * Computes real waveform peak amplitudes across `targetBins` windows for rendering.
 */
export function computeWaveformPeaks(channels: Float32Array[], targetBins = 240): number[] {
  if (channels.length === 0 || channels[0].length === 0) {
    return new Array(targetBins).fill(0);
  }
  const length = channels[0].length;
  const bins = Math.max(16, Math.min(targetBins, length));
  const peaks = new Array<number>(bins);
  const samplesPerBin = length / bins;

  for (let b = 0; b < bins; b++) {
    const start = Math.floor(b * samplesPerBin);
    const end = Math.min(length, Math.max(start + 1, Math.floor((b + 1) * samplesPerBin)));
    const step = Math.max(1, Math.floor((end - start) / 64));
    let maxVal = 0;
    for (let i = start; i < end; i += step) {
      let sumAbs = 0;
      for (let c = 0; c < channels.length; c++) {
        sumAbs += Math.abs(channels[c][i]);
      }
      const avg = sumAbs / channels.length;
      if (avg > maxVal) maxVal = avg;
    }
    peaks[b] = Number(Math.min(1, maxVal).toFixed(4));
  }
  return peaks;
}

/**
 * Measures real stereo phase correlation (-1 to +1) and mono compatibility percentage (0 to 100).
 */
export function calculateMonoCompatibility(left: Float32Array, right?: Float32Array): {
  correlation: number;
  monoScore: number;
} {
  if (!right || left.length === 0) {
    return { correlation: 1, monoScore: 100 };
  }
  const len = Math.min(left.length, right.length);
  const step = Math.max(1, Math.floor(len / 50000));
  let dot = 0;
  let energyL = 0;
  let energyR = 0;
  let monoEnergy = 0;
  let stereoEnergy = 0;

  for (let i = 0; i < len; i += step) {
    const l = left[i];
    const r = right[i];
    dot += l * r;
    energyL += l * l;
    energyR += r * r;
    const mid = 0.5 * (l + r);
    monoEnergy += 2 * mid * mid;
    stereoEnergy += l * l + r * r;
  }

  const denom = Math.sqrt(energyL * energyR);
  const correlation = denom > 1e-12 ? Math.max(-1, Math.min(1, dot / denom)) : 1;
  const retention = stereoEnergy > 1e-12 ? Math.min(1, monoEnergy / stereoEnergy) : 1;
  const monoScore = Math.round(Math.max(0, Math.min(100, (0.5 * (correlation + 1) * 0.65 + retention * 0.35) * 100)));
  return {
    correlation: Number(correlation.toFixed(3)),
    monoScore,
  };
}

export function analyzeAudioMetrics(channels: Float32Array[]): {
  rmsDb: number;
  peakDb: number;
  monoScore: number;
  correlation: number;
} {
  if (channels.length === 0 || channels[0].length === 0) {
    return { rmsDb: -60, peakDb: -60, monoScore: 100, correlation: 1 };
  }
  const len = channels[0].length;
  const step = Math.max(1, Math.floor(len / 80000));
  let sumSq = 0;
  let count = 0;
  let peak = 0;

  for (let i = 0; i < len; i += step) {
    for (let c = 0; c < channels.length; c++) {
      const s = channels[c][i];
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      sumSq += s * s;
      count++;
    }
  }

  const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
  const { correlation, monoScore } = calculateMonoCompatibility(channels[0], channels[1]);
  return {
    rmsDb: Number(Math.max(-90, gainToDb(rms)).toFixed(1)),
    peakDb: Number(Math.max(-90, gainToDb(peak)).toFixed(1)),
    monoScore,
    correlation,
  };
}

/**
 * Deterministic PRNG for clean velvet-noise impulse generation (no Math.random jitter).
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates a natural, non-metallic stereo Impulse Response with:
 * - Discrete early reflections (5ms..48ms) scaled by `earlyReflections` and `depth`
 * - Smooth high-frequency-damped velvet-noise diffuse tail scaled by `reverb`
 * Returns [leftIR, rightIR] normalized for unity energy.
 */
export function generateSpatialImpulseData(
  sampleRate: number,
  params: Pick<DspParams, 'earlyReflections' | 'depth' | 'reverb'>,
): [Float32Array, Float32Array] {
  const earlyAmt = params.earlyReflections / 100;
  const depthAmt = params.depth / 100;
  const reverbAmt = params.reverb / 100;

  const rt60 = 0.25 + reverbAmt * 1.45 + depthAmt * 0.35;
  const durationSec = Math.min(2.2, Math.max(0.25, rt60));
  const length = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  // Subtle direct impulse at sample 0 so convolver stays phase-aligned if needed,
  // kept small because dry path handles main direct signal.
  const randL = mulberry32(104729);
  const randR = mulberry32(224737);

  // Discrete early reflection taps (5ms to 52ms) with L/R prime offsets
  const tapTimesMs = [6.2, 9.7, 13.4, 18.9, 24.3, 31.1, 39.5, 48.8];
  tapTimesMs.forEach((ms, idx) => {
    const spreadMs = ms * (0.88 + depthAmt * 0.24);
    const idxL = Math.min(length - 1, Math.floor((spreadMs / 1000) * sampleRate));
    const idxR = Math.min(length - 1, Math.floor(((spreadMs + (idx % 2 === 0 ? 1.7 : -1.4)) / 1000) * sampleRate));
    const polarityL = idx % 2 === 0 ? 1 : -1;
    const polarityR = idx % 3 === 0 ? -1 : 1;
    const amp = (0.36 * earlyAmt + 0.14 * depthAmt) * Math.pow(0.82, idx);
    if (idxL > 0) left[idxL] += polarityL * amp;
    if (idxR > 0) right[idxR] += polarityR * amp;
  });

  // Diffuse velvet-noise tail starting after 18ms
  const tailStart = Math.floor(sampleRate * 0.018);
  const density = 1800; // pulses per second
  const step = Math.max(4, Math.floor(sampleRate / density));
  const decayRate = 6.9078 / rt60; // -60 dB at rt60

  let lpL = 0;
  let lpR = 0;
  const lpCoeff = 0.42; // high-frequency air absorption

  for (let i = tailStart; i < length; i += step) {
    const t = i / sampleRate;
    const env = Math.exp(-decayRate * t) * (0.04 + 0.36 * reverbAmt);
    const offsetL = Math.min(length - 1, i + Math.floor(randL() * (step - 1)));
    const offsetR = Math.min(length - 1, i + Math.floor(randR() * (step - 1)));
    const signL = randL() > 0.5 ? 1 : -1;
    const signR = randR() > 0.5 ? 1 : -1;
    left[offsetL] += signL * env;
    right[offsetR] += signR * env;
  }

  // Smooth air damping across the IR so reverb never sounds brittle or metallic
  for (let i = 0; i < length; i++) {
    lpL = lpL + lpCoeff * (left[i] - lpL);
    lpR = lpR + lpCoeff * (right[i] - lpR);
    left[i] = lpL;
    right[i] = lpR;
  }

  // Energy normalization
  let energy = 0;
  for (let i = 0; i < length; i++) {
    energy += left[i] * left[i] + right[i] * right[i];
  }
  const rmsScale = energy > 1e-8 ? Math.min(1.5, 0.45 / Math.sqrt(energy * 0.5)) : 1;
  for (let i = 0; i < length; i++) {
    left[i] *= rmsScale;
    right[i] *= rmsScale;
  }

  return [left, right];
}
