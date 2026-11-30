import type { ExportFormat, ExportOptions, ExportProgress } from '../types/export';

function clampSample(sample: number): number {
  return sample < -1 ? -1 : sample > 1 ? 1 : sample;
}

export function encodeWavFromChannels(
  channels: Float32Array[],
  sampleRate: number,
  bitDepth: 16 | 24 | 32 = 16,
): Uint8Array {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const numFrames = channels[0]?.length ?? 0;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, bitDepth === 32 ? 3 : 1, true); // 1 = PCM, 3 = IEEE Float
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  if (bitDepth === 16) {
    for (let i = 0; i < numFrames; i++) {
      for (let c = 0; c < numChannels; c++) {
        const s = clampSample(channels[c][i]);
        view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
        offset += 2;
      }
    }
  } else if (bitDepth === 24) {
    for (let i = 0; i < numFrames; i++) {
      for (let c = 0; c < numChannels; c++) {
        const s = clampSample(channels[c][i]);
        const intVal = s < 0 ? Math.round(s * 0x800000) : Math.round(s * 0x7fffff);
        view.setUint8(offset, intVal & 0xff);
        view.setUint8(offset + 1, (intVal >> 8) & 0xff);
        view.setUint8(offset + 2, (intVal >> 16) & 0xff);
        offset += 3;
      }
    }
  } else {
    for (let i = 0; i < numFrames; i++) {
      for (let c = 0; c < numChannels; c++) {
        view.setFloat32(offset, clampSample(channels[c][i]), true);
        offset += 4;
      }
    }
  }

  return new Uint8Array(buffer);
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

const yieldToMain = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function encodeMp3FromChannels(
  channels: Float32Array[],
  sampleRate: number,
  bitrateKbps: 128 | 192 | 256 | 320,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const { createMp3Encoder } = await import('wasm-media-encoders');
  const encoder = await createMp3Encoder();
  const numChannels = Math.min(2, Math.max(1, channels.length)) as 1 | 2;
  encoder.configure({
    sampleRate,
    channels: numChannels,
    bitrate: bitrateKbps,
  });

  const length = channels[0]?.length ?? 0;
  const chunkSize = 1152 * 16;
  const chunks: Uint8Array[] = [];

  for (let i = 0; i < length; i += chunkSize) {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    const end = Math.min(length, i + chunkSize);
    const slice =
      numChannels === 2
        ? [channels[0].subarray(i, end), channels[1].subarray(i, end)]
        : [channels[0].subarray(i, end)];
    const encoded = encoder.encode(slice);
    if (encoded.length > 0) {
      chunks.push(new Uint8Array(encoded));
    }
    if (onProgress && length > 0) {
      onProgress(Math.min(96, Math.round((end / length) * 95)));
    }
    await yieldToMain();
  }

  const tail = encoder.finalize();
  if (tail.length > 0) {
    chunks.push(new Uint8Array(tail));
  }
  onProgress?.(100);
  return concatUint8Arrays(chunks);
}

export async function encodeOggFromChannels(
  channels: Float32Array[],
  sampleRate: number,
  vbrQuality: number,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const { createOggEncoder } = await import('wasm-media-encoders');
  const encoder = await createOggEncoder();
  const numChannels = Math.min(2, Math.max(1, channels.length)) as 1 | 2;
  encoder.configure({
    sampleRate,
    channels: numChannels,
    vbrQuality,
  });

  const length = channels[0]?.length ?? 0;
  const chunkSize = 16384;
  const chunks: Uint8Array[] = [];

  for (let i = 0; i < length; i += chunkSize) {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    const end = Math.min(length, i + chunkSize);
    const slice =
      numChannels === 2
        ? [channels[0].subarray(i, end), channels[1].subarray(i, end)]
        : [channels[0].subarray(i, end)];
    const encoded = encoder.encode(slice);
    if (encoded.length > 0) {
      chunks.push(new Uint8Array(encoded));
    }
    if (onProgress && length > 0) {
      onProgress(Math.min(96, Math.round((end / length) * 95)));
    }
    await yieldToMain();
  }

  const tail = encoder.finalize();
  if (tail.length > 0) {
    chunks.push(new Uint8Array(tail));
  }
  onProgress?.(100);
  return concatUint8Arrays(chunks);
}

export async function encodeFlacFromChannels(
  channels: Float32Array[],
  sampleRate: number,
  compression: 0 | 2 | 5 | 8,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const mod = await import('@audio/encode-flac');
  const createFlacEncoder = mod.default;
  const numChannels = Math.min(2, Math.max(1, channels.length));
  const length = channels[0]?.length ?? 0;

  const encoder = await createFlacEncoder({
    sampleRate,
    channels: numChannels,
    bitDepth: 16,
    compression,
    frames: length,
    stream: false,
  });

  const chunkSize = 16384;
  const chunks: Uint8Array[] = [];

  try {
    for (let i = 0; i < length; i += chunkSize) {
      if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
      const end = Math.min(length, i + chunkSize);
      const slice =
        numChannels === 2
          ? [channels[0].subarray(i, end), channels[1].subarray(i, end)]
          : [channels[0].subarray(i, end)];
      const encoded = encoder.encode(slice);
      if (encoded.length > 0) {
        chunks.push(new Uint8Array(encoded));
      }
      if (onProgress && length > 0) {
        onProgress(Math.min(96, Math.round((end / length) * 95)));
      }
      await yieldToMain();
    }
    const tail = encoder.flush();
    if (tail.length > 0) {
      chunks.push(new Uint8Array(tail));
    }
    const combined = concatUint8Arrays(chunks);
    const head = encoder.head?.();
    if (head && head.length > 0 && combined.length >= head.length) {
      combined.set(head, 0);
    }
    onProgress?.(100);
    return combined;
  } finally {
    encoder.free();
  }
}

export function getMimeTypeForFormat(format: ExportFormat): string {
  switch (format) {
    case 'wav':
      return 'audio/wav';
    case 'mp3':
      return 'audio/mpeg';
    case 'flac':
      return 'audio/flac';
    case 'ogg':
      return 'audio/ogg';
  }
}

export function estimateExportSizeBytes(
  durationSeconds: number,
  sampleRate: number,
  channels: number,
  options: Pick<ExportOptions, 'format' | 'wavBitDepth' | 'mp3Bitrate' | 'flacCompression' | 'oggQuality'>,
): number {
  const safeDur = Math.max(0, durationSeconds);
  const ch = Math.max(1, Math.min(2, channels));
  switch (options.format) {
    case 'wav':
      return Math.round(44 + safeDur * sampleRate * ch * (options.wavBitDepth / 8));
    case 'mp3':
      return Math.round((safeDur * options.mp3Bitrate * 1000) / 8);
    case 'flac': {
      const uncompressed = safeDur * sampleRate * ch * 2;
      const ratio = 0.62 - options.flacCompression * 0.015;
      return Math.round(8192 + uncompressed * Math.max(0.45, ratio));
    }
    case 'ogg': {
      // Approximate Vorbis kbps by quality level
      const approxKbps = 64 + options.oggQuality * 32;
      return Math.round((safeDur * approxKbps * 1000) / 8);
    }
  }
}

export async function encodeAudioBuffer(
  audioBuffer: AudioBuffer,
  options: ExportOptions,
  onProgress?: (p: ExportProgress) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const channels: Float32Array[] = [];
  for (let c = 0; c < Math.min(2, audioBuffer.numberOfChannels); c++) {
    channels.push(audioBuffer.getChannelData(c));
  }
  if (channels.length === 1) {
    channels.push(channels[0]);
  }

  const report = (pct: number) => {
    onProgress?.({
      stage: 'encoding',
      progress: pct,
      message: `Encoding ${options.format.toUpperCase()} (${pct}%)`,
    });
  };

  let bytes: Uint8Array;
  switch (options.format) {
    case 'wav':
      report(50);
      bytes = encodeWavFromChannels(channels, audioBuffer.sampleRate, options.wavBitDepth);
      report(100);
      break;
    case 'mp3':
      bytes = await encodeMp3FromChannels(channels, audioBuffer.sampleRate, options.mp3Bitrate, report, signal);
      break;
    case 'flac':
      bytes = await encodeFlacFromChannels(channels, audioBuffer.sampleRate, options.flacCompression, report, signal);
      break;
    case 'ogg':
      bytes = await encodeOggFromChannels(channels, audioBuffer.sampleRate, options.oggQuality, report, signal);
      break;
  }

  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: getMimeTypeForFormat(options.format) });
}
