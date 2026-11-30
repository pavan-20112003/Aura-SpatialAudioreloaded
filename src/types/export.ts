export type ExportFormat = 'wav' | 'mp3' | 'flac' | 'ogg';

export type WavBitDepth = 16 | 24 | 32;
export type Mp3Bitrate = 128 | 192 | 256 | 320;
export type FlacCompression = 0 | 2 | 5 | 8;
export type OggQuality = 2 | 4 | 6 | 8 | 10;
export type ExportSampleRate = 'original' | 44100 | 48000;

export interface ExportOptions {
  format: ExportFormat;
  wavBitDepth: WavBitDepth;
  mp3Bitrate: Mp3Bitrate;
  flacCompression: FlacCompression;
  oggQuality: OggQuality;
  sampleRate: ExportSampleRate;
  fileName: string;
}

export interface ExportProgress {
  stage: 'idle' | 'rendering' | 'resampling' | 'encoding' | 'complete' | 'error' | 'cancelled';
  progress: number; // 0 to 100
  message: string;
  estimatedSecondsRemaining?: number;
}

export interface ExportResult {
  blob: Blob;
  fileName: string;
  format: ExportFormat;
  sizeBytes: number;
  sampleRate: number;
  duration: number;
}
