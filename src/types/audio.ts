import type { DspParams, EqConfig, SpatialProfileId } from './processing';
import type { ExportFormat, ExportSampleRate } from './export';

export interface AudioProject {
  id: string;
  title: string;
  fileName: string;
  format: string;
  mimeType: string;
  fileSize: number;
  duration: number;
  sampleRate: number;
  channels: number;
  createdAt: number;
  updatedAt: number;
  waveformPeaks: number[];
  rmsDb: number;
  peakDb: number;
  isLossySource: boolean;
  activeVersionId: string | null;
}

export interface ProcessedVersion {
  id: string;
  projectId: string;
  name: string;
  profileId: SpatialProfileId;
  intensity: number;
  stationaryMode: boolean;
  params: DspParams;
  eqConfig: EqConfig;
  createdAt: number;
  updatedAt: number;
  renderedBlobKey?: string;
  renderedSize?: number;
  renderedFormat?: string;
  monoCompatibilityScore: number;
}

export type AppTheme = 'obsidian' | 'midnight' | 'light';

export interface AppSettings {
  theme: AppTheme;
  defaultProfileId: SpatialProfileId;
  defaultIntensity: number;
  defaultStationaryMode: boolean;
  defaultExportFormat: ExportFormat;
  defaultExportQuality: string;
  defaultSampleRate: ExportSampleRate;
}

export interface StorageEstimateInfo {
  supported: boolean;
  usedBytes: number;
  quotaBytes: number;
  persisted: boolean;
}
