import type { AudioProject } from '../types/audio';
import { encodeWavFromChannels } from './audioEncoder';
import { analyzeAudioMetrics, computeWaveformPeaks } from './dspMath';
import { stripExtension } from '../utils/formatters';

export interface SupportedFormatInfo {
  ext: string;
  label: string;
  mimeTypes: string[];
  isLossy: boolean;
  supported: boolean;
}

export function getSupportedInputFormats(): SupportedFormatInfo[] {
  const audio = typeof document !== 'undefined' ? document.createElement('audio') : null;
  const canPlay = (mimes: string[]) => {
    if (!audio) return true;
    return mimes.some((m) => audio.canPlayType(m) !== '');
  };

  return [
    { ext: 'MP3', label: 'MP3', mimeTypes: ['audio/mpeg', 'audio/mp3'], isLossy: true, supported: canPlay(['audio/mpeg']) },
    { ext: 'WAV', label: 'WAV', mimeTypes: ['audio/wav', 'audio/wave', 'audio/x-wav'], isLossy: false, supported: true },
    { ext: 'FLAC', label: 'FLAC', mimeTypes: ['audio/flac', 'audio/x-flac'], isLossy: false, supported: canPlay(['audio/flac', 'audio/x-flac']) },
    { ext: 'M4A', label: 'AAC / M4A', mimeTypes: ['audio/mp4', 'audio/aac', 'audio/x-m4a'], isLossy: true, supported: canPlay(['audio/mp4', 'audio/aac']) },
    { ext: 'OGG', label: 'OGG', mimeTypes: ['audio/ogg', 'audio/vorbis'], isLossy: true, supported: canPlay(['audio/ogg; codecs="vorbis"', 'audio/ogg']) },
    { ext: 'WEBM', label: 'WebM', mimeTypes: ['audio/webm'], isLossy: true, supported: canPlay(['audio/webm; codecs="opus"', 'audio/webm']) },
  ];
}

export function getMaxRecommendedFileSizeBytes(): {
  maxBytes: number;
  deviceMemoryGb: number;
} {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const memGb = nav?.deviceMemory ?? 4;
  // Decoded 32-bit float stereo PCM expands ~10x vs compressed MP3, so cap sensibly per device RAM
  const maxMb = memGb <= 2 ? 45 : memGb <= 4 ? 90 : 180;
  return {
    maxBytes: maxMb * 1024 * 1024,
    deviceMemoryGb: memGb,
  };
}

export function detectFormatFromFile(file: File): { format: string; isLossy: boolean } {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const mime = file.type.toLowerCase();
  if (ext === 'wav' || mime.includes('wav')) return { format: 'WAV', isLossy: false };
  if (ext === 'flac' || mime.includes('flac')) return { format: 'FLAC', isLossy: false };
  if (ext === 'mp3' || mime.includes('mpeg') || mime.includes('mp3')) return { format: 'MP3', isLossy: true };
  if (ext === 'm4a' || ext === 'aac' || mime.includes('mp4') || mime.includes('aac')) return { format: 'AAC/M4A', isLossy: true };
  if (ext === 'ogg' || ext === 'oga' || mime.includes('ogg')) return { format: 'OGG', isLossy: true };
  if (ext === 'webm' || mime.includes('webm')) return { format: 'WebM', isLossy: true };
  return { format: ext ? ext.toUpperCase() : 'AUDIO', isLossy: true };
}

export async function decodeAudioBlob(blob: Blob): Promise<AudioBuffer> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export async function inspectAndCreateProject(file: File): Promise<{
  project: AudioProject;
  audioBuffer: AudioBuffer;
}> {
  if (file.size === 0) {
    throw new Error('The selected file is empty (0 bytes).');
  }
  const { maxBytes } = getMaxRecommendedFileSizeBytes();
  if (file.size > maxBytes * 1.5) {
    throw new Error(
      `File exceeds safe browser decoding memory limit (${Math.round(maxBytes / (1024 * 1024))} MB recommended for this device).`,
    );
  }

  let audioBuffer: AudioBuffer;
  try {
    audioBuffer = await decodeAudioBlob(file);
  } catch {
    throw new Error(
      `Could not decode "${file.name}". Ensure it is a valid MP3, WAV, FLAC, M4A, OGG, or WebM audio file supported by your browser.`,
    );
  }

  if (audioBuffer.duration <= 0.05 || audioBuffer.length === 0) {
    throw new Error('The decoded audio stream has zero audible duration.');
  }

  const channels: Float32Array[] = [];
  for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }

  const waveformPeaks = computeWaveformPeaks(channels, 240);
  const metrics = analyzeAudioMetrics(channels);
  const { format, isLossy } = detectFormatFromFile(file);
  const now = Date.now();
  const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `proj_${now}_${Math.random().toString(36).slice(2, 8)}`;

  const project: AudioProject = {
    id,
    title: stripExtension(file.name),
    fileName: file.name,
    format,
    mimeType: file.type || `audio/${format.toLowerCase()}`,
    fileSize: file.size,
    duration: Number(audioBuffer.duration.toFixed(3)),
    sampleRate: audioBuffer.sampleRate,
    channels: audioBuffer.numberOfChannels,
    createdAt: now,
    updatedAt: now,
    waveformPeaks,
    rmsDb: metrics.rmsDb,
    peakDb: metrics.peakDb,
    isLossySource: isLossy,
    activeVersionId: null,
  };

  return { project, audioBuffer };
}

/**
 * Generates a real, musical 14-second stereo WAV reference file (warm electric piano chords,
 * centered vocal-range melody, tight sub-bass, and stereo percussion) for immediate studio auditioning.
 */
export function createStudioReferenceTrackFile(): File {
  const sampleRate = 44100;
  const duration = 14;
  const length = sampleRate * duration;
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  // Chord progression: Fm9 -> DbMaj9 -> AbMaj7 -> Eb6
  const chords = [
    [174.61, 207.65, 261.63, 311.13, 392.0],
    [138.59, 174.61, 207.65, 261.63, 311.13],
    [207.65, 261.63, 311.13, 392.0, 466.16],
    [155.56, 196.0, 233.08, 293.66, 349.23],
  ];
  const bassNotes = [87.31, 69.3, 103.83, 77.78];
  const melodyNotes = [523.25, 622.25, 587.33, 466.16, 523.25, 698.46, 622.25, 466.16];

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const bar = Math.floor(t / 3.5) % 4;
    const barT = t % 3.5;

    // Warm stereo Rhodes-like chord pad (slight L/R voice spread)
    const chord = chords[bar];
    const padEnv = Math.min(1, barT / 0.08) * Math.exp(-barT * 0.45);
    let padL = 0;
    let padR = 0;
    for (let v = 0; v < chord.length; v++) {
      const freq = chord[v];
      const tone = Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t) * Math.exp(-barT * 1.8);
      const pan = (v / (chord.length - 1)) * 0.7 - 0.35; // -0.35..+0.35
      padL += tone * (0.5 - pan * 0.5);
      padR += tone * (0.5 + pan * 0.5);
    }
    padL *= padEnv * 0.09;
    padR *= padEnv * 0.09;

    // Tight center sub-bass pulse on beats
    const beatT = t % 0.875;
    const bassEnv = Math.min(1, beatT / 0.015) * Math.exp(-beatT * 2.6);
    const bassFreq = bassNotes[bar];
    const bass = (Math.sin(2 * Math.PI * bassFreq * t) + 0.3 * Math.sin(4 * Math.PI * bassFreq * t)) * bassEnv * 0.22;

    // Centered lead vocal-range synth bell
    const noteIdx = Math.floor(t / 0.875) % melodyNotes.length;
    const melFreq = melodyNotes[noteIdx];
    const melEnv = Math.min(1, beatT / 0.02) * Math.exp(-beatT * 3.8);
    const lead = (Math.sin(2 * Math.PI * melFreq * t) + 0.18 * Math.sin(6 * Math.PI * melFreq * t)) * melEnv * 0.14;

    // Crisp stereo percussion transient (soft shaker on eighth notes)
    const eighthT = t % 0.4375;
    const hatEnv = Math.exp(-eighthT * 55);
    const noise = Math.sin(i * 12.9898) * 43758.5453;
    const white = (noise - Math.floor(noise)) * 2 - 1;
    const hatPan = Math.floor(t / 0.4375) % 2 === 0 ? 0.35 : -0.35;
    const hat = white * hatEnv * 0.045;

    // Subtle fade-out at end
    const tailFade = t > duration - 0.8 ? Math.max(0, (duration - t) / 0.8) : 1;

    left[i] = Math.tanh((padL + bass + lead + hat * (0.5 - hatPan)) * tailFade);
    right[i] = Math.tanh((padR + bass + lead + hat * (0.5 + hatPan)) * tailFade);
  }

  const wavBytes = encodeWavFromChannels([left, right], sampleRate, 16);
  const copy = new Uint8Array(wavBytes.byteLength);
  copy.set(wavBytes);
  return new File([copy.buffer], 'AURA_Reference_Horizon.wav', { type: 'audio/wav' });
}
