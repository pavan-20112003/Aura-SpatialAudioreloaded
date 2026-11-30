import type {
  ExportFormat,
  ExportSampleRate,
  FlacCompression,
  Mp3Bitrate,
  OggQuality,
  WavBitDepth,
} from './export';
import type { EqPresetId, MotionDirection, SpatialProfileId } from './processing';

export type CloudProviderType =
  | 'google_drive_folder'
  | 'google_drive_file'
  | 'dropbox'
  | 'onedrive'
  | 'direct_audio'
  | 'web_page'
  | 'demo_pack'
  | 'local_files'
  | 'zip_archive';

export type BatchDestinationType = 'default' | 'zip' | 'local_folder' | 'google_drive';

export type BatchTrackStatus =
  | 'idle'
  | 'fetching'
  | 'decoding'
  | 'processing'
  | 'encoding'
  | 'uploading'
  | 'done'
  | 'error';

export interface BatchCommonSettings {
  profileId: SpatialProfileId;
  intensity: number;
  stationaryMode: boolean;
  motionDirection: MotionDirection;
  motionRate: number;
  motionDepth: number;
  eqPresetId: EqPresetId;
  limiterEnabled: boolean;
  format: ExportFormat;
  wavBitDepth: WavBitDepth;
  mp3Bitrate: Mp3Bitrate;
  flacCompression: FlacCompression;
  oggQuality: OggQuality;
  sampleRate: ExportSampleRate;
}

export type SongOverrideSettings = Partial<BatchCommonSettings>;

export interface CloudTrackItem {
  id: string;
  title: string;
  fileName: string;
  relativePath?: string;
  sourceUrl: string;
  downloadUrl: string;
  mimeType?: string;
  sizeBytes?: number;
  loadBlob?: () => Promise<Blob>;
  selected: boolean;
  override?: SongOverrideSettings;
  status: BatchTrackStatus;
  progress: number;
  errorMessage?: string;
  outputFileName?: string;
  outputUrl?: string;
  driveFileId?: string;
  driveWebLink?: string;
}

export interface InspectCloudResponse {
  provider: CloudProviderType;
  sourceTitle: string;
  tracks: Array<{
    id: string;
    title: string;
    fileName: string;
    sourceUrl: string;
    downloadUrl: string;
    mimeType?: string;
    sizeBytes?: number;
  }>;
  warning?: string;
}

export interface DriveFolderItem {
  id: string;
  name: string;
}
