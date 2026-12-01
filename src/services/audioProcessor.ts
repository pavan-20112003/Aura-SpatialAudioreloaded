import type { DeviceProfile, DspParams, EqConfig } from '../types/processing';
import {
  buildEqualizerFrequencies,
  calculateMonoCompatibility,
  dbToGain,
  generateMotionCycleSamples,
  generateSpatialImpulseData,
} from './dspMath';

export interface SpatialGraphNodes {
  inputGain: GainNode;
  outputNode: AudioNode;
  eqPreamp: GainNode;
  eqBass: BiquadFilterNode;
  eqMidrange: BiquadFilterNode;
  eqTreble: BiquadFilterNode;
  eqFilters: BiquadFilterNode[];
  midGain: GainNode;
  vocalFocus: BiquadFilterNode;
  vocalReduceFilter: BiquadFilterNode;
  sideWidthGain: GainNode;
  bassSideCut: BiquadFilterNode;
  instrumentLift: BiquadFilterNode;
  convolver: ConvolverNode;
  convolverWetGain: GainNode;
  depthDelayL: DelayNode;
  depthDelayR: DelayNode;
  depthWetGain: GainNode;
  drySpatialGain: GainNode;
  trebleClarityFilter: BiquadFilterNode;
  deviceBassTrim: BiquadFilterNode;
  deviceMidTrim: BiquadFilterNode;
  deviceTrebleTrim: BiquadFilterNode;
  balanceGainL: GainNode;
  balanceGainR: GainNode;
  motionPanner: StereoPannerNode;
  motionSource: AudioBufferSourceNode;
  motionLfoGain: GainNode;
  masterGain: GainNode;
  monoSumNode: GainNode;
  monoBypassGain: GainNode;
  monoActiveGain: GainNode;
  limiter: DynamicsCompressorNode;
  limiterBypassGain: GainNode;
  limiterActiveGain: GainNode;
  postLimiterMerge: GainNode;
  cleanup: () => void;
}

function makeImpulseAudioBuffer(
  ctx: BaseAudioContext,
  params: Pick<DspParams, 'earlyReflections' | 'depth' | 'reverb'>,
): AudioBuffer {
  const [irL, irR] = generateSpatialImpulseData(ctx.sampleRate, params);
  const buf = ctx.createBuffer(2, irL.length, ctx.sampleRate);
  buf.copyToChannel(new Float32Array(irL), 0);
  buf.copyToChannel(new Float32Array(irR), 1);
  return buf;
}

export function buildSpatialDspGraph(
  ctx: BaseAudioContext,
  params: DspParams,
  eqConfig: EqConfig,
  deviceProfile?: DeviceProfile | null,
): SpatialGraphNodes {
  const inputGain = ctx.createGain();
  inputGain.channelCount = 2;
  inputGain.channelCountMode = 'explicit';

  // 1. Equaliser Stage (Preamp -> Bass Shelf -> Multi-Band Peaking -> Midrange Contour -> Treble Shelf)
  const eqPreamp = ctx.createGain();
  const eqBass = ctx.createBiquadFilter();
  eqBass.type = 'lowshelf';
  eqBass.frequency.value = 110;

  const eqMidrange = ctx.createBiquadFilter();
  eqMidrange.type = 'peaking';
  eqMidrange.frequency.value = 1000;
  eqMidrange.Q.value = 0.85;

  const eqTreble = ctx.createBiquadFilter();
  eqTreble.type = 'highshelf';
  eqTreble.frequency.value = 8500;

  const freqs = buildEqualizerFrequencies(eqConfig.bandCount);
  const qValue = eqConfig.bandCount === 5 ? 1.35 : eqConfig.bandCount === 10 ? 2.0 : 3.2;
  const eqFilters = freqs.map((freq) => {
    const f = ctx.createBiquadFilter();
    f.type = 'peaking';
    f.frequency.value = freq;
    f.Q.value = qValue;
    return f;
  });

  inputGain.connect(eqPreamp);
  let eqChainTail: AudioNode = eqPreamp;
  eqChainTail.connect(eqBass);
  eqChainTail = eqBass;
  for (const f of eqFilters) {
    eqChainTail.connect(f);
    eqChainTail = f;
  }
  eqChainTail.connect(eqMidrange);
  eqMidrange.connect(eqTreble);
  eqChainTail = eqTreble;

  // 2. Mid-Side Encoding Matrix
  const msSplitter = ctx.createChannelSplitter(2);
  eqChainTail.connect(msSplitter);

  const midSum = ctx.createGain();
  const midL = ctx.createGain();
  midL.gain.value = 0.5;
  const midR = ctx.createGain();
  midR.gain.value = 0.5;
  msSplitter.connect(midL, 0);
  msSplitter.connect(midR, 1);
  midL.connect(midSum);
  midR.connect(midSum);

  const sideSum = ctx.createGain();
  const sideL = ctx.createGain();
  sideL.gain.value = 0.5;
  const sideR = ctx.createGain();
  sideR.gain.value = -0.5;
  msSplitter.connect(sideL, 0);
  msSplitter.connect(sideR, 1);
  sideL.connect(sideSum);
  sideR.connect(sideSum);

  // Mid processing (vocal focus + optional vocal attenuation + M/S balance)
  const vocalFocus = ctx.createBiquadFilter();
  vocalFocus.type = 'peaking';
  vocalFocus.frequency.value = 2100;
  vocalFocus.Q.value = 0.9;

  const vocalReduceFilter = ctx.createBiquadFilter();
  vocalReduceFilter.type = 'peaking';
  vocalReduceFilter.frequency.value = 1150;
  vocalReduceFilter.Q.value = 0.65;

  const midGain = ctx.createGain();
  midSum.connect(vocalFocus);
  vocalFocus.connect(vocalReduceFilter);
  vocalReduceFilter.connect(midGain);

  // Side processing (bass preservation cut + instrument separation + stereo width)
  const bassSideCut = ctx.createBiquadFilter();
  bassSideCut.type = 'lowshelf';
  bassSideCut.frequency.value = 145;

  const instrumentLift = ctx.createBiquadFilter();
  instrumentLift.type = 'peaking';
  instrumentLift.frequency.value = 2400;
  instrumentLift.Q.value = 0.72;

  const sideWidthGain = ctx.createGain();
  sideSum.connect(bassSideCut);
  bassSideCut.connect(instrumentLift);
  instrumentLift.connect(sideWidthGain);

  // Mid-Side Decoding back to L/R
  const msMerger = ctx.createChannelMerger(2);
  const decodeL = ctx.createGain();
  const decodeR = ctx.createGain();
  const sideInvR = ctx.createGain();
  sideInvR.gain.value = -1;

  midGain.connect(decodeL);
  sideWidthGain.connect(decodeL);

  midGain.connect(decodeR);
  sideWidthGain.connect(sideInvR);
  sideInvR.connect(decodeR);

  decodeL.connect(msMerger, 0, 0);
  decodeR.connect(msMerger, 0, 1);

  // 3. Dry Spatial + Early Reflections/Reverb Convolver + Stationary Micro-Depth Tap
  const spatialSum = ctx.createGain();
  const drySpatialGain = ctx.createGain();
  msMerger.connect(drySpatialGain);
  drySpatialGain.connect(spatialSum);

  const convolverPreFilter = ctx.createBiquadFilter();
  convolverPreFilter.type = 'highpass';
  convolverPreFilter.frequency.value = 180;
  const convolver = ctx.createConvolver();
  convolver.normalize = false;
  convolver.buffer = makeImpulseAudioBuffer(ctx, params);
  const convolverWetGain = ctx.createGain();

  msMerger.connect(convolverPreFilter);
  convolverPreFilter.connect(convolver);
  convolver.connect(convolverWetGain);
  convolverWetGain.connect(spatialSum);

  // Stationary depth micro-diffuser (subtle front-to-back air without comb resonance)
  const depthBand = ctx.createBiquadFilter();
  depthBand.type = 'bandpass';
  depthBand.frequency.value = 1800;
  depthBand.Q.value = 0.55;

  const depthSplitter = ctx.createChannelSplitter(2);
  const depthDelayL = ctx.createDelay(0.05);
  depthDelayL.delayTime.value = 0.007;
  const depthDelayR = ctx.createDelay(0.05);
  depthDelayR.delayTime.value = 0.011;
  const depthMerger = ctx.createChannelMerger(2);
  const depthWetGain = ctx.createGain();

  msMerger.connect(depthBand);
  depthBand.connect(depthSplitter);
  depthSplitter.connect(depthDelayL, 0);
  depthSplitter.connect(depthDelayR, 1);
  depthDelayL.connect(depthMerger, 0, 0);
  depthDelayR.connect(depthMerger, 0, 1);
  depthMerger.connect(depthWetGain);
  depthWetGain.connect(spatialSum);

  // 4. Treble Air Clarity + Device Profile Calibration + L/R Balance + Optional Motion Panner
  const trebleClarityFilter = ctx.createBiquadFilter();
  trebleClarityFilter.type = 'highshelf';
  trebleClarityFilter.frequency.value = 9000;

  const deviceBassTrim = ctx.createBiquadFilter();
  deviceBassTrim.type = 'lowshelf';
  deviceBassTrim.frequency.value = 115;

  const deviceMidTrim = ctx.createBiquadFilter();
  deviceMidTrim.type = 'peaking';
  deviceMidTrim.frequency.value = 1200;
  deviceMidTrim.Q.value = 0.8;

  const deviceTrebleTrim = ctx.createBiquadFilter();
  deviceTrebleTrim.type = 'highshelf';
  deviceTrebleTrim.frequency.value = 7500;

  const balSplitter = ctx.createChannelSplitter(2);
  const balanceGainL = ctx.createGain();
  const balanceGainR = ctx.createGain();
  const balMerger = ctx.createChannelMerger(2);

  spatialSum.connect(trebleClarityFilter);
  trebleClarityFilter.connect(deviceBassTrim);
  deviceBassTrim.connect(deviceMidTrim);
  deviceMidTrim.connect(deviceTrebleTrim);
  deviceTrebleTrim.connect(balSplitter);
  balSplitter.connect(balanceGainL, 0);
  balSplitter.connect(balanceGainR, 1);
  balanceGainL.connect(balMerger, 0, 0);
  balanceGainR.connect(balMerger, 0, 1);

  const motionPanner = ctx.createStereoPanner();
  const motionCycleLen = Math.max(256, Math.round(ctx.sampleRate));
  const motionBuffer = ctx.createBuffer(1, motionCycleLen, ctx.sampleRate);
  motionBuffer.copyToChannel(
    new Float32Array(generateMotionCycleSamples(motionCycleLen, params.motionDirection)),
    0,
  );
  const motionSource = ctx.createBufferSource();
  motionSource.buffer = motionBuffer;
  motionSource.loop = true;
  motionSource.playbackRate.value = params.motionRate;

  const motionLfoGain = ctx.createGain();
  motionSource.connect(motionLfoGain);
  motionLfoGain.connect(motionPanner.pan);
  motionSource.start(0);

  balMerger.connect(motionPanner);

  // 5. Master Gain Compensation + Mono Fold-Down Check
  const masterGain = ctx.createGain();
  motionPanner.connect(masterGain);

  const monoRouter = ctx.createGain();
  const monoBypassGain = ctx.createGain();
  const monoActiveGain = ctx.createGain();
  const monoSumNode = ctx.createGain();
  monoSumNode.channelCount = 1;
  monoSumNode.channelCountMode = 'explicit';
  const monoExpandNode = ctx.createGain();
  monoExpandNode.channelCount = 2;
  monoExpandNode.channelCountMode = 'explicit';

  masterGain.connect(monoBypassGain);
  monoBypassGain.connect(monoRouter);

  masterGain.connect(monoSumNode);
  monoSumNode.connect(monoExpandNode);
  monoExpandNode.connect(monoActiveGain);
  monoActiveGain.connect(monoRouter);

  // 6. Safety Peak Limiter
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1.0;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;

  const limiterActiveGain = ctx.createGain();
  const limiterBypassGain = ctx.createGain();
  const postLimiterMerge = ctx.createGain();

  monoRouter.connect(limiter);
  limiter.connect(limiterActiveGain);
  limiterActiveGain.connect(postLimiterMerge);

  monoRouter.connect(limiterBypassGain);
  limiterBypassGain.connect(postLimiterMerge);

  const nodes: SpatialGraphNodes = {
    inputGain,
    outputNode: postLimiterMerge,
    eqPreamp,
    eqBass,
    eqMidrange,
    eqTreble,
    eqFilters,
    midGain,
    vocalFocus,
    vocalReduceFilter,
    sideWidthGain,
    bassSideCut,
    instrumentLift,
    convolver,
    convolverWetGain,
    depthDelayL,
    depthDelayR,
    depthWetGain,
    drySpatialGain,
    trebleClarityFilter,
    deviceBassTrim,
    deviceMidTrim,
    deviceTrebleTrim,
    balanceGainL,
    balanceGainR,
    motionPanner,
    motionSource,
    motionLfoGain,
    masterGain,
    monoSumNode,
    monoBypassGain,
    monoActiveGain,
    limiter,
    limiterBypassGain,
    limiterActiveGain,
    postLimiterMerge,
    cleanup: () => {
      try {
        motionSource.stop();
        motionSource.disconnect();
      } catch {
        // ignore already stopped
      }
      inputGain.disconnect();
      postLimiterMerge.disconnect();
    },
  };

  applyParamsToGraph(ctx, nodes, params, eqConfig, false, false, deviceProfile);
  return nodes;
}

export function applyParamsToGraph(
  ctx: BaseAudioContext,
  nodes: SpatialGraphNodes,
  params: DspParams,
  eqConfig: EqConfig,
  smooth = true,
  rebuildImpulse = false,
  deviceProfile?: DeviceProfile | null,
): void {
  const now = ctx.currentTime;
  const setParam = (param: AudioParam, value: number) => {
    if (smooth && 'setTargetAtTime' in param) {
      param.setTargetAtTime(value, now, 0.018);
    } else {
      param.setValueAtTime(value, now);
    }
  };

  // EQ values
  const eqActive = eqConfig.enabled;
  const midContourDb = Number.isFinite(eqConfig.midrangeDb) ? eqConfig.midrangeDb : 0;
  const vocalRedPct = Number.isFinite(eqConfig.vocalReduction)
    ? Math.max(0, Math.min(100, eqConfig.vocalReduction))
    : 0;
  const balanceVal = Number.isFinite(eqConfig.balance)
    ? Math.max(-100, Math.min(100, eqConfig.balance))
    : 0;

  setParam(nodes.eqPreamp.gain, eqActive ? dbToGain(eqConfig.preampDb) : 1);
  setParam(nodes.eqBass.gain, eqActive ? eqConfig.bassDb : 0);
  setParam(nodes.eqMidrange.gain, eqActive ? midContourDb : 0);
  setParam(nodes.eqTreble.gain, eqActive ? eqConfig.trebleDb : 0);
  nodes.eqFilters.forEach((f, idx) => {
    const g = eqActive ? (eqConfig.gains[idx] ?? 0) : 0;
    setParam(f.gain, g);
  });

  // L/R Balance (independent of EQ toggle so user balance always works cleanly)
  const gainL = balanceVal > 0 ? Math.max(0, 1 - balanceVal / 100) : 1;
  const gainR = balanceVal < 0 ? Math.max(0, 1 + balanceVal / 100) : 1;
  setParam(nodes.balanceGainL.gain, gainL);
  setParam(nodes.balanceGainR.gain, gainR);

  // Mid-Side Matrix + Device Profile Width Calibration
  const wetMix = params.wetDryMix / 100;
  const widthScale = deviceProfile?.widthScale ?? 1;
  const effectiveWidth = (1 + ((params.stereoWidth / 100) - 1) * wetMix) * widthScale;
  const msBal = params.midSideBalance * wetMix;

  const midDropFactor = 1 - (vocalRedPct / 100) * 0.45;
  setParam(nodes.midGain.gain, dbToGain(msBal * 0.4) * midDropFactor);
  setParam(nodes.vocalFocus.gain, (params.vocalPreservation / 100) * 2.2 * wetMix);
  setParam(nodes.vocalReduceFilter.gain, -(vocalRedPct / 100) * 16);

  setParam(nodes.bassSideCut.gain, -(params.bassPreservation / 100) * 18 * wetMix);
  setParam(nodes.instrumentLift.gain, (params.instrumentSeparation / 100) * 3.4 * wetMix);
  setParam(nodes.sideWidthGain.gain, effectiveWidth * dbToGain(-msBal * 0.4));

  // Reflections & Ambience
  const ambienceWeight =
    (params.earlyReflections * 0.45 + params.reverb * 0.4 + params.depth * 0.15) / 100;
  const wetAmt = ambienceWeight * wetMix * 0.55;
  setParam(nodes.drySpatialGain.gain, Math.max(0.72, 1 - wetAmt * 0.25));
  setParam(nodes.convolverWetGain.gain, wetAmt);
  setParam(nodes.depthWetGain.gain, (params.depth / 100) * wetMix * 0.16);

  if (rebuildImpulse) {
    nodes.convolver.buffer = makeImpulseAudioBuffer(ctx, params);
  }

  // Treble Air Clarity + Device Output Calibration Trims
  setParam(nodes.trebleClarityFilter.gain, params.trebleClarity * wetMix);
  setParam(nodes.deviceBassTrim.gain, deviceProfile?.bassTrimDb ?? 0);
  setParam(nodes.deviceMidTrim.gain, deviceProfile?.midTrimDb ?? 0);
  setParam(nodes.deviceTrebleTrim.gain, deviceProfile?.trebleTrimDb ?? 0);

  // Stationary vs Motion Mode (Motion is OFF by default; supports ping_pong, left_to_right, right_to_left)
  setParam(nodes.motionSource.playbackRate, params.motionRate);
  setParam(
    nodes.motionLfoGain.gain,
    params.motionEnabled ? (params.motionDepth / 100) * 0.85 * wetMix : 0,
  );

  // Output Gain & Mono Check
  setParam(nodes.masterGain.gain, dbToGain(params.outputGain));
  setParam(nodes.monoActiveGain.gain, params.monoCheck ? 1 : 0);
  setParam(nodes.monoBypassGain.gain, params.monoCheck ? 0 : 1);

  // Safety Limiter
  const limitOn = params.limiterEnabled || eqConfig.limiterEnabled;
  setParam(nodes.limiterActiveGain.gain, limitOn ? 1 : 0);
  setParam(nodes.limiterBypassGain.gain, limitOn ? 0 : 1);
}

/**
 * Deterministic offline rendering via OfflineAudioContext.
 * Uses the exact same spatial DSP graph as live preview.
 */
export async function renderAudioOffline(
  sourceBuffer: AudioBuffer,
  params: DspParams,
  eqConfig: EqConfig,
  targetSampleRate?: number,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
  deviceProfile?: DeviceProfile | null,
): Promise<{
  renderedBuffer: AudioBuffer;
  monoScore: number;
  correlation: number;
}> {
  if (signal?.aborted) {
    throw new DOMException('Processing cancelled', 'AbortError');
  }
  const outRate = targetSampleRate && targetSampleRate > 0 ? targetSampleRate : sourceBuffer.sampleRate;
  const tailSeconds = params.reverb > 5 || params.earlyReflections > 5 ? 0.6 : 0.05;
  const totalSamples = Math.ceil((sourceBuffer.duration + tailSeconds) * outRate);

  const offlineCtx = new OfflineAudioContext(2, totalSamples, outRate);
  const source = offlineCtx.createBufferSource();
  source.buffer = sourceBuffer;

  const graph = buildSpatialDspGraph(offlineCtx, params, eqConfig, deviceProfile);
  source.connect(graph.inputGain);
  graph.outputNode.connect(offlineCtx.destination);
  source.start(0);

  let progressTimer: ReturnType<typeof setInterval> | null = null;
  if (onProgress) {
    onProgress(10);
    progressTimer = setInterval(() => {
      if (signal?.aborted) return;
      const pct = Math.min(92, Math.round((offlineCtx.currentTime / sourceBuffer.duration) * 85 + 10));
      onProgress(pct);
    }, 100);
  }

  try {
    const rendered = await offlineCtx.startRendering();
    if (signal?.aborted) {
      throw new DOMException('Processing cancelled', 'AbortError');
    }
    onProgress?.(100);

    const ch0 = rendered.getChannelData(0);
    const ch1 = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : ch0;
    const { monoScore, correlation } = calculateMonoCompatibility(ch0, ch1);

    return {
      renderedBuffer: rendered,
      monoScore,
      correlation,
    };
  } finally {
    if (progressTimer) clearInterval(progressTimer);
    graph.cleanup();
  }
}

export interface LiveMeterSnapshot {
  frequencyBins: Uint8Array;
  correlation: number;
  leftLevel: number;
  rightLevel: number;
}

/**
 * Real-time playback engine with glitch-free A/B switching (Original vs Processed),
 * live EQ/DSP updates, device profile trim calibration, playback rate, loop, seek, and real FFT/Stereo metering.
 */
export class RealtimeAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceBuffer: AudioBuffer | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private graph: SpatialGraphNodes | null = null;

  private dryAbGain: GainNode | null = null;
  private wetAbGain: GainNode | null = null;
  private outputVolumeGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private leftAnalyser: AnalyserNode | null = null;
  private rightAnalyser: AnalyserNode | null = null;

  private freqArray: Uint8Array<ArrayBuffer> = new Uint8Array(128) as Uint8Array<ArrayBuffer>;
  private timeL: Float32Array<ArrayBuffer> = new Float32Array(1024) as Float32Array<ArrayBuffer>;
  private timeR: Float32Array<ArrayBuffer> = new Float32Array(1024) as Float32Array<ArrayBuffer>;

  private isPlaying = false;
  private startCtxTime = 0;
  private startOffsetSec = 0;
  private playbackRate = 1;
  private loop = false;
  private volume = 0.9;
  private muted = false;
  private activeMonitor: 'A' | 'B' = 'B';
  private lastImpulseSignature = '';
  private currentBandCount = 10;
  private currentMotionDirection = 'ping_pong';

  private params: DspParams;
  private eqConfig: EqConfig;
  private deviceProfile: DeviceProfile | null = null;
  private onEndedCallback?: () => void;

  constructor(initialParams: DspParams, initialEq: EqConfig) {
    this.params = initialParams;
    this.eqConfig = initialEq;
    this.currentBandCount = initialEq.bandCount;
    this.currentMotionDirection = initialParams.motionDirection;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  public setBuffer(buffer: AudioBuffer | null): void {
    this.stop();
    this.sourceBuffer = buffer;
    this.startOffsetSec = 0;
  }

  public setOnEnded(cb: (() => void) | undefined): void {
    this.onEndedCallback = cb;
  }

  public setDeviceProfile(profile: DeviceProfile | null): void {
    this.deviceProfile = profile;
    if (this.ctx && this.graph && this.isPlaying) {
      applyParamsToGraph(this.ctx, this.graph, this.params, this.eqConfig, true, false, profile);
    }
  }

  public updateDsp(params: DspParams, eqConfig: EqConfig): void {
    const bandCountChanged = eqConfig.bandCount !== this.currentBandCount;
    const directionChanged = params.motionDirection !== this.currentMotionDirection;
    const impulseSig = `${params.earlyReflections}_${params.depth}_${params.reverb}`;
    const rebuildImpulse = impulseSig !== this.lastImpulseSignature;
    this.lastImpulseSignature = impulseSig;
    this.params = params;
    this.eqConfig = eqConfig;
    this.currentBandCount = eqConfig.bandCount;
    this.currentMotionDirection = params.motionDirection;

    if (this.ctx && this.graph && this.isPlaying) {
      if (bandCountChanged || directionChanged) {
        const pos = this.getCurrentTime();
        void this.play(pos);
      } else {
        applyParamsToGraph(this.ctx, this.graph, params, eqConfig, true, rebuildImpulse, this.deviceProfile);
      }
    }
  }

  public setMonitorMode(mode: 'A' | 'B'): void {
    this.activeMonitor = mode;
    if (this.ctx && this.dryAbGain && this.wetAbGain) {
      const now = this.ctx.currentTime;
      this.dryAbGain.gain.setTargetAtTime(mode === 'A' ? 1 : 0, now, 0.008);
      this.wetAbGain.gain.setTargetAtTime(mode === 'B' ? 1 : 0, now, 0.008);
    }
  }

  public setVolume(vol: number, muted: boolean): void {
    this.volume = vol;
    this.muted = muted;
    if (this.ctx && this.outputVolumeGain) {
      this.outputVolumeGain.gain.setTargetAtTime(muted ? 0 : vol, this.ctx.currentTime, 0.01);
    }
  }

  public setPlaybackRate(rate: number): void {
    if (this.isPlaying) {
      const pos = this.getCurrentTime();
      this.playbackRate = rate;
      if (this.sourceNode && this.ctx) {
        this.startOffsetSec = pos;
        this.startCtxTime = this.ctx.currentTime;
        this.sourceNode.playbackRate.setValueAtTime(rate, this.ctx.currentTime);
      }
    } else {
      this.playbackRate = rate;
    }
  }

  public setLoop(loop: boolean): void {
    this.loop = loop;
    if (this.sourceNode) {
      this.sourceNode.loop = loop;
    }
  }

  public getCurrentTime(): number {
    if (!this.sourceBuffer) return 0;
    if (!this.isPlaying || !this.ctx) return this.startOffsetSec;
    const elapsed = (this.ctx.currentTime - this.startCtxTime) * this.playbackRate;
    const pos = this.startOffsetSec + elapsed;
    if (this.loop && this.sourceBuffer.duration > 0) {
      return pos % this.sourceBuffer.duration;
    }
    return Math.min(this.sourceBuffer.duration, Math.max(0, pos));
  }

  public async play(offsetSec?: number): Promise<void> {
    if (!this.sourceBuffer) return;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const targetOffset =
      offsetSec !== undefined
        ? Math.max(0, Math.min(this.sourceBuffer.duration - 0.01, offsetSec))
        : this.startOffsetSec;

    this.teardownActiveNodes();

    const source = ctx.createBufferSource();
    source.buffer = this.sourceBuffer;
    source.playbackRate.value = this.playbackRate;
    source.loop = this.loop;

    const graph = buildSpatialDspGraph(ctx, this.params, this.eqConfig, this.deviceProfile);
    this.lastImpulseSignature = `${this.params.earlyReflections}_${this.params.depth}_${this.params.reverb}`;

    const dryAbGain = ctx.createGain();
    dryAbGain.gain.value = this.activeMonitor === 'A' ? 1 : 0;

    const wetAbGain = ctx.createGain();
    wetAbGain.gain.value = this.activeMonitor === 'B' ? 1 : 0;

    const outputVolumeGain = ctx.createGain();
    outputVolumeGain.gain.value = this.muted ? 0 : this.volume;

    const masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 256;
    masterAnalyser.smoothingTimeConstant = 0.78;
    this.freqArray = new Uint8Array(masterAnalyser.frequencyBinCount);

    const meterSplitter = ctx.createChannelSplitter(2);
    const leftAnalyser = ctx.createAnalyser();
    leftAnalyser.fftSize = 1024;
    const rightAnalyser = ctx.createAnalyser();
    rightAnalyser.fftSize = 1024;
    this.timeL = new Float32Array(leftAnalyser.fftSize);
    this.timeR = new Float32Array(rightAnalyser.fftSize);

    // Parallel Dry (A) and Processed (B) paths for glitch-free sample-accurate A/B switch
    source.connect(dryAbGain);
    dryAbGain.connect(outputVolumeGain);

    source.connect(graph.inputGain);
    graph.outputNode.connect(wetAbGain);
    wetAbGain.connect(outputVolumeGain);

    outputVolumeGain.connect(masterAnalyser);
    masterAnalyser.connect(ctx.destination);

    outputVolumeGain.connect(meterSplitter);
    meterSplitter.connect(leftAnalyser, 0);
    meterSplitter.connect(rightAnalyser, 1);

    source.onended = () => {
      if (this.sourceNode === source && !this.loop && this.isPlaying) {
        this.isPlaying = false;
        this.startOffsetSec = 0;
        this.teardownActiveNodes();
        this.onEndedCallback?.();
      }
    };

    this.sourceNode = source;
    this.graph = graph;
    this.dryAbGain = dryAbGain;
    this.wetAbGain = wetAbGain;
    this.outputVolumeGain = outputVolumeGain;
    this.masterAnalyser = masterAnalyser;
    this.leftAnalyser = leftAnalyser;
    this.rightAnalyser = rightAnalyser;

    this.startOffsetSec = targetOffset;
    this.startCtxTime = ctx.currentTime;
    this.isPlaying = true;
    source.start(0, targetOffset);
  }

  public pause(): number {
    const current = this.getCurrentTime();
    this.isPlaying = false;
    this.startOffsetSec = current;
    this.teardownActiveNodes();
    return current;
  }

  public stop(): void {
    this.isPlaying = false;
    this.startOffsetSec = 0;
    this.teardownActiveNodes();
  }

  public seek(seconds: number): void {
    const clamped = this.sourceBuffer
      ? Math.max(0, Math.min(this.sourceBuffer.duration, seconds))
      : 0;
    this.startOffsetSec = clamped;
    if (this.isPlaying) {
      void this.play(clamped);
    }
  }

  public getLiveMeters(): LiveMeterSnapshot | null {
    if (!this.isPlaying || !this.masterAnalyser || !this.leftAnalyser || !this.rightAnalyser) {
      return null;
    }
    this.masterAnalyser.getByteFrequencyData(this.freqArray);
    this.leftAnalyser.getFloatTimeDomainData(this.timeL);
    this.rightAnalyser.getFloatTimeDomainData(this.timeR);

    let sumL = 0;
    let sumR = 0;
    let dot = 0;
    for (let i = 0; i < this.timeL.length; i += 2) {
      const l = this.timeL[i];
      const r = this.timeR[i];
      sumL += l * l;
      sumR += r * r;
      dot += l * r;
    }
    const denom = Math.sqrt(sumL * sumR);
    const correlation = denom > 1e-8 ? Math.max(-1, Math.min(1, dot / denom)) : 1;
    const count = this.timeL.length / 2;
    return {
      frequencyBins: this.freqArray,
      correlation,
      leftLevel: Math.min(1, Math.sqrt(sumL / count) * 2.2),
      rightLevel: Math.min(1, Math.sqrt(sumR / count) * 2.2),
    };
  }

  private teardownActiveNodes(): void {
    if (this.sourceNode) {
      this.sourceNode.onended = null;
      try {
        this.sourceNode.stop();
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.graph) {
      this.graph.cleanup();
      this.graph = null;
    }
    this.dryAbGain?.disconnect();
    this.wetAbGain?.disconnect();
    this.outputVolumeGain?.disconnect();
    this.masterAnalyser?.disconnect();
    this.leftAnalyser?.disconnect();
    this.rightAnalyser?.disconnect();
    this.dryAbGain = null;
    this.wetAbGain = null;
    this.outputVolumeGain = null;
    this.masterAnalyser = null;
    this.leftAnalyser = null;
    this.rightAnalyser = null;
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
