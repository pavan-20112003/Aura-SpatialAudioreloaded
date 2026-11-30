import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  CloudDownload,
  Download,
  ExternalLink,
  FileArchive,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  MoreVertical,
  Music,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import type {
  BatchCommonSettings,
  BatchDestinationType,
  CloudTrackItem,
  DriveFolderItem,
  InspectCloudResponse,
  SongOverrideSettings,
} from '../types/batch';
import type {
  ExportFormat,
  ExportSampleRate,
  FlacCompression,
  Mp3Bitrate,
  OggQuality,
  WavBitDepth,
} from '../types/export';
import type { EqPresetId, MotionDirection, SpatialProfileId } from '../types/processing';
import { BatchSongSettingsPanel } from '../components/BatchSongSettingsPanel';
import { decodeAudioBlob } from '../services/audioDecoder';
import { encodeAudioBuffer, getMimeTypeForFormat } from '../services/audioEncoder';
import { renderAudioOffline } from '../services/audioProcessor';
import { resolveSongBatchSettings } from '../services/cloudLinkParser';
import {
  createSampleDemoZipBlob,
  extractTracksFromLocalInput,
  extractTracksFromZipBlob,
} from '../services/localBatchExtractor';
import { createDefaultEqConfig, getEqPresetGains } from '../services/dspMath';
import {
  createDriveFolder,
  getDriveAccessToken,
  initDriveAuth,
  listDriveFolders,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  uploadAudioToDrive,
} from '../services/googleDriveService';
import { getSpatialProfile, interpolateProfileParams, SPATIAL_PROFILES } from '../services/spatialProfiles';
import { formatBytes, sanitizeFileName, stripExtension } from '../utils/formatters';

interface BatchCloudViewProps {
  defaultProfileId: SpatialProfileId;
  defaultIntensity: number;
  defaultStationaryMode: boolean;
  defaultExportFormat: ExportFormat;
  defaultSampleRate: ExportSampleRate;
  onNotify: (message: string) => void;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

const DIRECTION_SHORT: Record<MotionDirection, string> = {
  left_to_right: 'L → R',
  right_to_left: 'R → L',
  ping_pong: '8D L ↔ R',
};

const EQ_OPTIONS: Array<{ id: EqPresetId; label: string }> = [
  { id: 'flat', label: 'Flat (Bypass)' },
  { id: 'bass_boost', label: 'Bass Boost' },
  { id: 'treble', label: 'Treble Air' },
  { id: 'u_shaped', label: 'U-Shaped' },
  { id: 'v_shaped', label: 'V-Shaped' },
  { id: 'warm', label: 'Warm Studio' },
  { id: 'vocal_clarity', label: 'Vocal Clarity' },
  { id: 'instrument_clarity', label: 'Instrument Clarity' },
];

export const BatchCloudView: React.FC<BatchCloudViewProps> = ({
  defaultProfileId,
  defaultIntensity,
  defaultStationaryMode,
  defaultExportFormat,
  defaultSampleRate,
  onNotify,
}) => {
  const [linkInput, setLinkInput] = useState('');
  const [isInspecting, setIsInspecting] = useState(false);
  const [isReadingLocal, setIsReadingLocal] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isDraggingZip, setIsDraggingZip] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [sourceTitle, setSourceTitle] = useState<string | null>(null);
  const [sourceNote, setSourceNote] = useState<string | null>(null);
  const [tracks, setTracks] = useState<CloudTrackItem[]>([]);
  const [openSettingsTrackId, setOpenSettingsTrackId] = useState<string | null>(null);
  const localFilesInputRef = useRef<HTMLInputElement | null>(null);
  const localFolderInputRef = useRef<HTMLInputElement | null>(null);
  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const appendFilesInputRef = useRef<HTMLInputElement | null>(null);

  // Common features applied to all songs without per-song overrides
  const [commonSettings, setCommonSettings] = useState<BatchCommonSettings>({
    profileId: defaultProfileId === 'original' ? '8d' : defaultProfileId,
    intensity: defaultIntensity,
    stationaryMode: defaultStationaryMode,
    motionDirection: 'left_to_right',
    motionRate: 0.14,
    motionDepth: 65,
    eqPresetId: 'flat',
    limiterEnabled: true,
    format: defaultExportFormat,
    wavBitDepth: 24,
    mp3Bitrate: 320,
    flacCompression: 5,
    oggQuality: 8,
    sampleRate: defaultSampleRate,
  });

  // Destination Path state (Default Downloads is default)
  const [destination, setDestination] = useState<BatchDestinationType>('default');
  const [bundleZip, setBundleZip] = useState(false);
  const [directoryHandle, setDirectoryHandle] = useState<FileSystemDirectoryHandle | null>(null);

  // Google Drive Auth & Destination state
  const [driveUser, setDriveUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(() => getDriveAccessToken());
  const [isSigningInDrive, setIsSigningInDrive] = useState(false);
  const [driveFolders, setDriveFolders] = useState<DriveFolderItem[]>([]);
  const [selectedDriveFolderId, setSelectedDriveFolderId] = useState<string>('root');
  const [newDriveFolderName, setNewDriveFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);

  // Batch processing state
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const unsub = initDriveAuth(
      (user, token) => {
        setDriveUser(user);
        setDriveToken(token);
      },
      () => {
        setDriveUser(null);
        setDriveToken(null);
      },
    );
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const u of objectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  const loadDriveFoldersList = async (token: string) => {
    try {
      const folders = await listDriveFolders(token);
      setDriveFolders(folders);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Unable to load Drive folders.');
    }
  };

  useEffect(() => {
    if (driveToken) {
      void loadDriveFoldersList(driveToken);
    }
  }, [driveToken]);

  const supportsDirectoryPicker =
    typeof window !== 'undefined' &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === 'function';

  const selectedCount = useMemo(() => tracks.filter((t) => t.selected).length, [tracks]);
  const customizedCount = useMemo(
    () => tracks.filter((t) => t.override && Object.keys(t.override).length > 0).length,
    [tracks],
  );

  const inspectCloudLink = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? linkInput).trim();
    if (!targetUrl) {
      setInspectError('Paste a public Google Drive, Dropbox, OneDrive, or direct audio link first.');
      return;
    }

    setInspectError(null);
    setBatchSummary(null);
    setIsInspecting(true);

    try {
      const resp = await fetch('/api/cloud/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl }),
      });
      const data = (await resp.json()) as InspectCloudResponse & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || `Failed to inspect link (${resp.status}).`);
      }

      const mapped: CloudTrackItem[] = data.tracks.map((t) => ({
        ...t,
        selected: true,
        status: 'idle',
        progress: 0,
      }));
      setSourceTitle(data.sourceTitle);
      setSourceNote(data.warning ?? null);
      setTracks(mapped);
      setOpenSettingsTrackId(null);
      onNotify(`Found ${mapped.length} audio ${mapped.length === 1 ? 'song' : 'songs'}`);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Could not fetch songs from that link.');
      setTracks([]);
      setSourceTitle(null);
      setSourceNote(null);
    } finally {
      setIsInspecting(false);
    }
  };

  const handleLoadSamplePack = async () => {
    const demoUrl = '/api/demo-cloud-pack/playlist.m3u';
    setLinkInput(demoUrl);
    await inspectCloudLink(demoUrl);
  };

  const handleLoadLocalFiles = async (files: FileList | File[], append = false) => {
    if (!files || files.length === 0) return;
    setInspectError(null);
    setBatchSummary(null);
    setIsReadingLocal(true);
    try {
      const result = await extractTracksFromLocalInput(files);
      if (result.tracks.length === 0) {
        throw new Error('No supported audio files or audio tracks inside ZIP archives were found.');
      }
      if (append && tracks.length > 0) {
        setTracks((prev) => [
          ...prev,
          ...result.tracks.map((t, i) => ({ ...t, id: `${t.id}_app_${prev.length + i}` })),
        ]);
        setSourceNote(
          result.skippedCount > 0 ? `Skipped ${result.skippedCount} non-audio entries.` : null,
        );
        onNotify(`Added ${result.tracks.length} tracks from your files`);
      } else {
        setSourceTitle(result.sourceTitle);
        setSourceNote(
          result.skippedCount > 0 ? `Skipped ${result.skippedCount} non-audio or system entries.` : null,
        );
        setTracks(result.tracks);
        setOpenSettingsTrackId(null);
        onNotify(`Loaded ${result.tracks.length} audio ${result.tracks.length === 1 ? 'song' : 'songs'} from your files`);
      }
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Could not read selected files.');
    } finally {
      setIsReadingLocal(false);
    }
  };

  const handleLoadZipFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setInspectError(null);
    setBatchSummary(null);
    setIsReadingLocal(true);
    try {
      const combinedTracks: CloudTrackItem[] = [];
      let totalSkipped = 0;
      for (const file of list) {
        const res = await extractTracksFromZipBlob(file, file.name);
        totalSkipped += res.skippedCount;
        for (const t of res.tracks) {
          combinedTracks.push({
            ...t,
            id: `${t.id}_${combinedTracks.length}`,
          });
        }
      }
      if (combinedTracks.length === 0) {
        throw new Error('No audio files (MP3, WAV, FLAC, M4A, AAC, OGG, OPUS) were found inside the ZIP archive.');
      }
      const title =
        list.length === 1
          ? `ZIP Extracted · ${list[0].name} (${combinedTracks.length} ${combinedTracks.length === 1 ? 'Track' : 'Tracks'})`
          : `ZIP Extracted (${list.length} Archives · ${combinedTracks.length} Tracks)`;
      setSourceTitle(title);
      setSourceNote(
        totalSkipped > 0 ? `Skipped ${totalSkipped} non-audio or macOS metadata entries.` : null,
      );
      setTracks(combinedTracks);
      setOpenSettingsTrackId(null);
      onNotify(`Extracted ${combinedTracks.length} songs from ZIP`);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Could not extract audio files from ZIP.');
    } finally {
      setIsReadingLocal(false);
    }
  };

  const handleLoadSampleZip = async () => {
    setInspectError(null);
    setBatchSummary(null);
    setIsReadingLocal(true);
    try {
      const { blob, fileName } = await createSampleDemoZipBlob();
      const res = await extractTracksFromZipBlob(blob, fileName);
      setSourceTitle(res.sourceTitle);
      setSourceNote(
        res.skippedCount > 0 ? `Skipped ${res.skippedCount} non-audio or macOS metadata entries.` : null,
      );
      setTracks(res.tracks);
      setOpenSettingsTrackId(null);
      onNotify(`Extracted ${res.tracks.length} songs from sample ZIP`);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Failed to extract sample ZIP.');
    } finally {
      setIsReadingLocal(false);
    }
  };

  const clearQueue = () => {
    setTracks([]);
    setSourceTitle(null);
    setSourceNote(null);
    setOpenSettingsTrackId(null);
    setBatchSummary(null);
  };

  const selectAllTracks = () => {
    setTracks((prev) => prev.map((t) => ({ ...t, selected: true })));
  };

  const deselectAllTracks = () => {
    setTracks((prev) => prev.map((t) => ({ ...t, selected: false })));
  };

  const toggleTrackSelected = (id: string) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, selected: !t.selected } : t)),
    );
  };

  const updateTrackOverride = (trackId: string, nextOverride: SongOverrideSettings | undefined) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, override: nextOverride } : t)),
    );
  };

  const updateCommonField = <K extends keyof BatchCommonSettings>(
    key: K,
    value: BatchCommonSettings[K],
  ) => {
    setCommonSettings((prev) => ({ ...prev, [key]: value }));
  };

  const setCommonTravelMode = (mode: 'stationary' | MotionDirection) => {
    if (mode === 'stationary') {
      setCommonSettings((prev) => ({ ...prev, stationaryMode: true }));
    } else {
      setCommonSettings((prev) => ({
        ...prev,
        stationaryMode: false,
        motionDirection: mode,
      }));
    }
  };

  const handlePickLocalFolder = async () => {
    const win = window as DirectoryPickerWindow;
    if (!win.showDirectoryPicker) {
      setInspectError(
        'Direct folder picking is unavailable in this browser or embedded frame. Use Default Downloads / ZIP or Google Drive Upload instead.',
      );
      return;
    }
    try {
      const handle = await win.showDirectoryPicker({ mode: 'readwrite' });
      setDirectoryHandle(handle);
      setDestination('local_folder');
      setInspectError(null);
      onNotify(`Selected folder "${handle.name}"`);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setInspectError(
          'Could not open local folder picker (restricted in embedded preview frames). Use Default Downloads or Google Drive Upload.',
        );
      }
    }
  };

  const handleDriveSignIn = async () => {
    setIsSigningInDrive(true);
    setInspectError(null);
    try {
      const { user, accessToken } = await signInWithGoogleDrive();
      setDriveUser(user);
      setDriveToken(accessToken);
      setDestination('google_drive');
      onNotify(`Connected Google Drive (${user.email ?? user.displayName ?? 'Signed in'})`);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Google Drive sign-in failed.');
    } finally {
      setIsSigningInDrive(false);
    }
  };

  const handleCreateDriveFolder = async () => {
    if (!driveToken || !newDriveFolderName.trim()) return;
    setIsCreatingFolder(true);
    try {
      const folder = await createDriveFolder(
        driveToken,
        newDriveFolderName.trim(),
        selectedDriveFolderId,
      );
      setDriveFolders((prev) => [folder, ...prev]);
      setSelectedDriveFolderId(folder.id);
      setNewDriveFolderName('');
      onNotify(`Created Google Drive folder "${folder.name}"`);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Failed to create Drive folder.');
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const triggerBrowserDownload = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    objectUrlsRef.current.push(url);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    return url;
  };

  const runBatchDownload = async () => {
    const chosen = tracks.filter((t) => t.selected);
    if (chosen.length === 0) {
      setInspectError('Select at least one song to process and download.');
      return;
    }

    if (destination === 'local_folder' && !directoryHandle) {
      setInspectError('Choose a local destination folder first, or switch back to Default Downloads.');
      return;
    }

    if (destination === 'google_drive' && !driveToken) {
      setInspectError('Sign in with Google Drive first to upload processed songs directly to Drive.');
      return;
    }

    setInspectError(null);
    setBatchSummary(null);
    setIsProcessingBatch(true);

    const abort = new AbortController();
    abortRef.current = abort;

    const useZip = destination === 'default' && bundleZip && chosen.length > 1;
    const zip = useZip ? new JSZip() : null;
    let completedCount = 0;
    let failedCount = 0;

    const patchTrack = (id: string, patch: Partial<CloudTrackItem>) => {
      setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    };

    try {
      for (const track of chosen) {
        if (abort.signal.aborted) break;

        const effective = resolveSongBatchSettings(commonSettings, track.override);
        const dspParams = interpolateProfileParams(
          effective.profileId,
          effective.intensity,
          effective.stationaryMode,
          effective.motionDirection,
        );
        dspParams.motionRate = effective.motionRate;
        dspParams.motionDepth = effective.motionDepth;
        dspParams.limiterEnabled = effective.limiterEnabled;

        const eqConfig = createDefaultEqConfig(10);
        if (effective.eqPresetId !== 'flat') {
          eqConfig.enabled = true;
          eqConfig.presetId = effective.eqPresetId;
          eqConfig.gains = getEqPresetGains(effective.eqPresetId, 10);
        }
        eqConfig.limiterEnabled = effective.limiterEnabled;

        try {
          patchTrack(track.id, { status: 'fetching', progress: 12, errorMessage: undefined });
          let rawBlob: Blob;
          if (track.loadBlob) {
            rawBlob = await track.loadBlob();
          } else {
            const fetchUrl = `/api/cloud/fetch?url=${encodeURIComponent(track.downloadUrl)}`;
            const resp = await fetch(fetchUrl, { signal: abort.signal });
            if (!resp.ok) {
              const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
              throw new Error(errJson.error || `Download failed (${resp.status})`);
            }
            rawBlob = await resp.blob();
          }

          patchTrack(track.id, { status: 'decoding', progress: 30 });
          const audioBuffer = await decodeAudioBlob(rawBlob);

          patchTrack(track.id, { status: 'processing', progress: 50 });
          const targetSr =
            effective.sampleRate === 'original' ? audioBuffer.sampleRate : effective.sampleRate;
          const { renderedBuffer } = await renderAudioOffline(
            audioBuffer,
            dspParams,
            eqConfig,
            targetSr,
            (pct) => {
              patchTrack(track.id, { status: 'processing', progress: 45 + Math.round(pct * 0.25) });
            },
            abort.signal,
          );

          patchTrack(track.id, { status: 'encoding', progress: 75 });
          const outBase = sanitizeFileName(stripExtension(track.title || track.fileName));
          const motionTag = effective.stationaryMode
            ? ''
            : `_${effective.motionDirection === 'left_to_right' ? 'L2R' : effective.motionDirection === 'right_to_left' ? 'R2L' : '8D'}`;
          const outFileName = `${outBase}_${effective.profileId}${motionTag}.${effective.format}`;

          const outBlob = await encodeAudioBuffer(
            renderedBuffer,
            {
              format: effective.format,
              wavBitDepth: effective.wavBitDepth,
              mp3Bitrate: effective.mp3Bitrate,
              flacCompression: effective.flacCompression,
              oggQuality: effective.oggQuality,
              sampleRate: effective.sampleRate,
              fileName: outBase,
            },
            (p) => {
              patchTrack(track.id, {
                status: 'encoding',
                progress: 75 + Math.round(p.progress * 0.2),
              });
            },
            abort.signal,
          );

          const objUrl = URL.createObjectURL(outBlob);
          objectUrlsRef.current.push(objUrl);

          if (destination === 'local_folder' && directoryHandle) {
            patchTrack(track.id, { status: 'uploading', progress: 95 });
            const fileHandle = await directoryHandle.getFileHandle(outFileName, { create: true });
            const writable = await fileHandle.createWritable();
            await writable.write(outBlob);
            await writable.close();
          } else if (destination === 'google_drive' && driveToken) {
            patchTrack(track.id, { status: 'uploading', progress: 95 });
            const uploaded = await uploadAudioToDrive(
              driveToken,
              outBlob,
              outFileName,
              getMimeTypeForFormat(effective.format),
              selectedDriveFolderId,
            );
            patchTrack(track.id, {
              driveFileId: uploaded.id,
              driveWebLink: uploaded.webViewLink,
            });
          } else if (zip) {
            zip.file(outFileName, outBlob);
          } else {
            triggerBrowserDownload(outBlob, outFileName);
            await new Promise((r) => setTimeout(r, 220));
          }

          patchTrack(track.id, {
            status: 'done',
            progress: 100,
            outputFileName: outFileName,
            outputUrl: objUrl,
          });
          completedCount++;
        } catch (err) {
          if ((err as Error).name === 'AbortError') {
            patchTrack(track.id, { status: 'idle', progress: 0 });
            break;
          }
          failedCount++;
          patchTrack(track.id, {
            status: 'error',
            progress: 0,
            errorMessage: err instanceof Error ? err.message : 'Processing failed',
          });
        }
      }

      if (zip && completedCount > 0 && !abort.signal.aborted) {
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        const zipName = `${sanitizeFileName(sourceTitle || 'AURA_Cloud_Batch')}_spatial.zip`;
        triggerBrowserDownload(zipBlob, zipName);
      }

      if (abort.signal.aborted) {
        setBatchSummary('Batch processing cancelled.');
      } else {
        const destLabel =
          destination === 'google_drive'
            ? 'uploaded to Google Drive'
            : destination === 'local_folder'
            ? `saved to "${directoryHandle?.name ?? 'selected folder'}"`
            : useZip
            ? 'bundled into ZIP download'
            : 'downloaded to your default folder';
        const summary = `Completed ${completedCount} song${completedCount === 1 ? '' : 's'} (${destLabel})${
          failedCount > 0 ? ` · ${failedCount} failed` : ''
        }.`;
        setBatchSummary(summary);
        onNotify(summary);
      }
    } finally {
      setIsProcessingBatch(false);
    }
  };

  const commonTravelValue: 'stationary' | MotionDirection = commonSettings.stationaryMode
    ? 'stationary'
    : commonSettings.motionDirection;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            Batch &amp; Cloud Spatial Processor
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Access songs straight from your local files or folders, extract tracks from a ZIP archive, or fetch a public cloud link — then apply common or per-song 8D/16D settings and save anywhere.
          </p>
        </div>
      </div>

      {/* 1A. Direct Local Files & ZIP Extractor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Access From My Files / Folder */}
        <section
          aria-labelledby="local-files-heading"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFiles(true);
          }}
          onDragLeave={() => setIsDraggingFiles(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFiles(false);
            if (e.dataTransfer.files.length > 0 && !isProcessingBatch) {
              void handleLoadLocalFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-2xl bg-white dark:bg-[#0d101b] border p-5 space-y-3.5 transition-colors ${
            isDraggingFiles
              ? 'border-blue-500 bg-blue-600/5'
              : 'border-slate-200 dark:border-slate-800/90'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <Music className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="local-files-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                Access From My Files / Folder
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Select multiple audio tracks or an entire music folder from your device.
              </p>
            </div>
          </div>

          <input
            ref={localFilesInputRef}
            type="file"
            multiple
            accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.webm,.zip"
            className="hidden"
            aria-label="Choose local audio files"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleLoadLocalFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />
          <input
            ref={localFolderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            className="hidden"
            aria-label="Choose local music folder"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleLoadLocalFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700/90 bg-slate-50 dark:bg-[#080b14] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Drop audio files here, or pick files / folder directly.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isReadingLocal || isProcessingBatch}
                onClick={() => localFilesInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[38px]"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                Choose Audio Files
              </button>
              <button
                type="button"
                disabled={isReadingLocal || isProcessingBatch}
                onClick={() => localFolderInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d101b] hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-white whitespace-nowrap min-h-[38px]"
              >
                <FolderInput className="w-3.5 h-3.5" aria-hidden="true" />
                Choose Folder
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            100% local reading — supports MP3, WAV, FLAC, M4A, AAC, OGG, OPUS, and WebM without uploading originals.
          </p>
        </section>

        {/* Extract From ZIP Archive */}
        <section
          aria-labelledby="zip-extract-heading"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingZip(true);
          }}
          onDragLeave={() => setIsDraggingZip(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingZip(false);
            if (e.dataTransfer.files.length > 0 && !isProcessingBatch) {
              void handleLoadZipFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-2xl bg-white dark:bg-[#0d101b] border p-5 space-y-3.5 transition-colors ${
            isDraggingZip
              ? 'border-violet-500 bg-violet-600/5'
              : 'border-slate-200 dark:border-slate-800/90'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <FileArchive className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
              <div>
                <h2 id="zip-extract-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                  Extract From ZIP File
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Unpack all songs from a .zip archive into the same selection &amp; 8D/16D workflow.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleLoadSampleZip()}
              disabled={isReadingLocal || isProcessingBatch}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline disabled:opacity-45 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Load Sample ZIP (3 Tracks)
            </button>
          </div>

          <input
            ref={zipInputRef}
            type="file"
            multiple
            accept=".zip,application/zip,application/x-zip-compressed"
            className="hidden"
            aria-label="Choose ZIP archive file"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleLoadZipFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700/90 bg-slate-50 dark:bg-[#080b14] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Drop a <span className="font-mono">.zip</span> music pack here, or browse your files.
            </p>
            <button
              type="button"
              disabled={isReadingLocal || isProcessingBatch}
              onClick={() => zipInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-45 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap min-h-[38px] shrink-0"
            >
              {isReadingLocal ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Extracting...
                </>
              ) : (
                <>
                  <FileArchive className="w-3.5 h-3.5" aria-hidden="true" />
                  Extract ZIP Archive
                </>
              )}
            </button>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Automatically detects nested audio tracks, skips artwork/system files, and lets you download all or deselect individual songs.
          </p>
        </section>
      </div>

      {/* 1B. Public Link Input */}
      <section
        aria-labelledby="cloud-link-heading"
        className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <CloudDownload className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
            <h2 id="cloud-link-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
              Public Cloud or Audio Link
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void handleLoadSamplePack()}
            disabled={isInspecting || isProcessingBatch}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-45"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            Load Sample Public Cloud Pack (3 Tracks)
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void inspectCloudLink();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder="https://drive.google.com/... or Dropbox / OneDrive / audio URL"
            aria-label="Public cloud link URL"
            className="flex-1 rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 min-h-[44px]"
          />
          <button
            type="submit"
            disabled={isInspecting || isProcessingBatch}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap min-h-[44px]"
          >
            {isInspecting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Fetching Songs...
              </>
            ) : (
              <>
                <CloudDownload className="w-4 h-4" aria-hidden="true" />
                Fetch Songs
              </>
            )}
          </button>
        </form>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Supported public sources: Google Drive folders &amp; files (&ldquo;Anyone with the link&rdquo;) · Dropbox shared links · OneDrive · Open audio directories &amp; M3U playlists
        </p>

        {inspectError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200"
          >
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{inspectError}</p>
          </div>
        )}
      </section>

      {/* 2. Common Song Features (Shared Settings) */}
      <section
        aria-labelledby="common-settings-heading"
        className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="common-settings-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                Common Song Features (Shared Across All Songs)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Applies to every selected track unless you customize a specific song with its ⋯ settings button.
              </p>
            </div>
          </div>
          {customizedCount > 0 && (
            <span className="text-xs text-blue-600 dark:text-blue-400 font-medium tabular-nums">
              {customizedCount} {customizedCount === 1 ? 'song has' : 'songs have'} custom overrides (protected)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="batch-profile" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Spatial Profile
            </label>
            <select
              id="batch-profile"
              value={commonSettings.profileId}
              onChange={(e) => updateCommonField('profileId', e.target.value as SpatialProfileId)}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
            >
              {SPATIAL_PROFILES.filter((p) => p.id !== 'custom').map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.params.stereoWidth}% Width)
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              <label htmlFor="batch-intensity">Spatial Intensity</label>
              <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                {commonSettings.intensity}%
              </span>
            </div>
            <input
              id="batch-intensity"
              type="range"
              min={0}
              max={100}
              step={5}
              disabled={commonSettings.profileId === 'original'}
              value={commonSettings.intensity}
              onChange={(e) => updateCommonField('intensity', Number(e.target.value))}
              className="studio-slider w-full mt-2 disabled:opacity-40"
            />
          </div>

          <div>
            <label htmlFor="batch-travel" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Audio Travel Direction (8D / 16D)
            </label>
            <select
              id="batch-travel"
              value={commonTravelValue}
              onChange={(e) => setCommonTravelMode(e.target.value as 'stationary' | MotionDirection)}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
            >
              <option value="stationary">Stationary (Anchored)</option>
              <option value="left_to_right">Travel Left → Right</option>
              <option value="right_to_left">Travel Right → Left</option>
              <option value="ping_pong">8D Ping-Pong (Left ↔ Right)</option>
            </select>
          </div>

          <div>
            <label htmlFor="batch-eq" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              EQ Preset
            </label>
            <select
              id="batch-eq"
              value={commonSettings.eqPresetId}
              onChange={(e) => updateCommonField('eqPresetId', e.target.value as EqPresetId)}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
            >
              {EQ_OPTIONS.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="batch-format" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Output Format
            </label>
            <select
              id="batch-format"
              value={commonSettings.format}
              onChange={(e) => updateCommonField('format', e.target.value as ExportFormat)}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
            >
              <option value="mp3">MP3 (LAME WASM)</option>
              <option value="wav">WAV (Uncompressed PCM)</option>
              <option value="flac">FLAC (Lossless)</option>
              <option value="ogg">OGG Vorbis</option>
            </select>
          </div>

          {commonSettings.format === 'mp3' && (
            <div>
              <label htmlFor="batch-mp3" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                MP3 Bitrate
              </label>
              <select
                id="batch-mp3"
                value={commonSettings.mp3Bitrate}
                onChange={(e) => updateCommonField('mp3Bitrate', Number(e.target.value) as Mp3Bitrate)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps (Max)</option>
              </select>
            </div>
          )}

          {commonSettings.format === 'wav' && (
            <div>
              <label htmlFor="batch-wav" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                WAV Bit Depth
              </label>
              <select
                id="batch-wav"
                value={commonSettings.wavBitDepth}
                onChange={(e) => updateCommonField('wavBitDepth', Number(e.target.value) as WavBitDepth)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
              >
                <option value={16}>16-bit PCM</option>
                <option value={24}>24-bit PCM (Mastering)</option>
                <option value={32}>32-bit IEEE Float</option>
              </select>
            </div>
          )}

          {commonSettings.format === 'flac' && (
            <div>
              <label htmlFor="batch-flac" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                FLAC Compression
              </label>
              <select
                id="batch-flac"
                value={commonSettings.flacCompression}
                onChange={(e) => updateCommonField('flacCompression', Number(e.target.value) as FlacCompression)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
              >
                <option value={0}>Level 0 (Fastest)</option>
                <option value={2}>Level 2</option>
                <option value={5}>Level 5 (Standard)</option>
                <option value={8}>Level 8 (Smallest)</option>
              </select>
            </div>
          )}

          {commonSettings.format === 'ogg' && (
            <div>
              <label htmlFor="batch-ogg" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Vorbis Quality
              </label>
              <select
                id="batch-ogg"
                value={commonSettings.oggQuality}
                onChange={(e) => updateCommonField('oggQuality', Number(e.target.value) as OggQuality)}
                className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
              >
                <option value={2}>Q2</option>
                <option value={4}>Q4</option>
                <option value={6}>Q6</option>
                <option value={8}>Q8</option>
                <option value={10}>Q10</option>
              </select>
            </div>
          )}

          <div>
            <label htmlFor="batch-sr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Sample Rate
            </label>
            <select
              id="batch-sr"
              value={commonSettings.sampleRate}
              onChange={(e) => {
                const v = e.target.value;
                updateCommonField('sampleRate', v === 'original' ? 'original' : (Number(v) as ExportSampleRate));
              }}
              className="w-full rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs text-slate-900 dark:text-white"
            >
              <option value="original">Match Original</option>
              <option value={44100}>44.1 kHz</option>
              <option value={48000}>48 kHz</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={commonSettings.limiterEnabled}
                onChange={(e) => updateCommonField('limiterEnabled', e.target.checked)}
                className="rounded border-slate-400 text-blue-600"
              />
              Safety Peak Limiter (-1.0 dBFS)
            </label>
          </div>
        </div>

        {!commonSettings.stationaryMode && (
          <div className="rounded-xl bg-violet-500/10 border border-violet-500/25 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
                <label htmlFor="batch-motion-rate">8D / 16D Travel Speed</label>
                <span className="font-mono tabular-nums">{commonSettings.motionRate.toFixed(2)} Hz</span>
              </div>
              <input
                id="batch-motion-rate"
                type="range"
                min={0.05}
                max={0.35}
                step={0.01}
                value={commonSettings.motionRate}
                onChange={(e) => updateCommonField('motionRate', Number(e.target.value))}
                className="studio-slider w-full mt-2"
              />
            </div>
            <div>
              <div className="flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-200">
                <label htmlFor="batch-motion-depth">Left / Right Travel Depth</label>
                <span className="font-mono tabular-nums">{commonSettings.motionDepth}%</span>
              </div>
              <input
                id="batch-motion-depth"
                type="range"
                min={0}
                max={100}
                step={1}
                value={commonSettings.motionDepth}
                onChange={(e) => updateCommonField('motionDepth', Number(e.target.value))}
                className="studio-slider w-full mt-2"
              />
            </div>
          </div>
        )}
      </section>

      {/* 3. Fetched Songs List with Select All / Deselect Some + Per-Song (⋯) Overrides */}
      <section
        aria-labelledby="fetched-songs-heading"
        className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 id="fetched-songs-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
              {sourceTitle ? `${sourceTitle}` : 'Songs Batch Queue'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {tracks.length === 0
                ? 'Choose local files, extract a ZIP archive, or fetch a public cloud link above.'
                : `${selectedCount} of ${tracks.length} songs selected for download${sourceNote ? ` · ${sourceNote}` : ''}`}
            </p>
          </div>

          {tracks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={appendFilesInputRef}
                type="file"
                multiple
                accept="audio/*,.mp3,.wav,.flac,.m4a,.aac,.ogg,.opus,.webm,.zip"
                className="hidden"
                aria-label="Add more audio or ZIP files to queue"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleLoadLocalFiles(e.target.files, true);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={selectAllTracks}
                disabled={isProcessingBatch}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
              >
                All Present Songs ({tracks.length})
              </button>
              <button
                type="button"
                onClick={deselectAllTracks}
                disabled={isProcessingBatch}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
              >
                Deselect All
              </button>
              <button
                type="button"
                onClick={() => appendFilesInputRef.current?.click()}
                disabled={isProcessingBatch || isReadingLocal}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Files
              </button>
              <button
                type="button"
                onClick={clearQueue}
                disabled={isProcessingBatch}
                aria-label="Clear song queue"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-45 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            </div>
          )}
        </div>

        {tracks.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No songs loaded yet. Pick audio files or a folder from your device, extract a <span className="font-mono">.zip</span> archive, or paste a public cloud link above.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {tracks.map((track, idx) => {
              const effective = resolveSongBatchSettings(commonSettings, track.override);
              const isCustomized = Boolean(track.override && Object.keys(track.override).length > 0);
              const isSettingsOpen = openSettingsTrackId === track.id;
              const profileName = getSpatialProfile(effective.profileId).name;
              const travelSummary = effective.stationaryMode
                ? 'Stationary'
                : DIRECTION_SHORT[effective.motionDirection];

              return (
                <div
                  key={track.id}
                  data-testid={`batch-track-${track.id}`}
                  className="p-3.5 sm:p-4 bg-white dark:bg-[#0d101b]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={track.selected}
                        disabled={isProcessingBatch}
                        onChange={() => toggleTrackSelected(track.id)}
                        aria-label={`Select ${track.title}`}
                        className="mt-1 sm:mt-0 h-4 w-4 rounded border-slate-400 text-blue-600 focus:ring-blue-500 shrink-0"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {track.title}
                          </span>
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span className="truncate max-w-[240px]" title={track.relativePath || track.fileName}>
                            {track.relativePath || track.fileName}
                          </span>
                          {track.sizeBytes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatBytes(track.sizeBytes)}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className={isCustomized ? 'text-violet-600 dark:text-violet-400 font-medium' : ''}>
                            {isCustomized ? 'Custom' : 'Common'}: {profileName} ({effective.intensity}%) · {travelSummary} · {effective.format.toUpperCase()}
                          </span>
                        </div>

                        {track.status !== 'idle' && (
                          <div className="mt-2 space-y-1">
                            <div className="flex items-center justify-between text-[11px] tabular-nums">
                              <span
                                className={
                                  track.status === 'error'
                                    ? 'text-rose-500 font-medium'
                                    : track.status === 'done'
                                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                    : 'text-blue-600 dark:text-blue-400 font-medium'
                                }
                              >
                                {track.status === 'fetching' &&
                                  (track.loadBlob ? 'Reading local / ZIP audio...' : 'Fetching from cloud...')}
                                {track.status === 'decoding' && 'Decoding audio...'}
                                {track.status === 'processing' && 'Applying spatial DSP & travel...'}
                                {track.status === 'encoding' && 'Encoding output...'}
                                {track.status === 'uploading' && 'Saving to destination...'}
                                {track.status === 'done' && `Ready · ${track.outputFileName}`}
                                {track.status === 'error' && (track.errorMessage || 'Failed')}
                              </span>
                              {track.status !== 'error' && (
                                <span className="font-mono text-slate-500">{track.progress}%</span>
                              )}
                            </div>
                            {track.status !== 'done' && track.status !== 'error' && (
                              <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className="h-full bg-blue-500 transition-all duration-150"
                                  style={{ width: `${track.progress}%` }}
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {track.status === 'done' && track.outputUrl && track.outputFileName && (
                        <a
                          href={track.outputUrl}
                          download={track.outputFileName}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 px-2.5 py-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          Save Copy
                        </a>
                      )}
                      {track.driveWebLink && (
                        <a
                          href={track.driveWebLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 px-2.5 py-1.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-500/10"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          Drive
                        </a>
                      )}
                      {isCustomized && (
                        <button
                          type="button"
                          disabled={isProcessingBatch}
                          onClick={() => updateTrackOverride(track.id, undefined)}
                          title="Reset to common settings"
                          aria-label={`Reset ${track.title} to common settings`}
                          className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isProcessingBatch}
                        aria-expanded={isSettingsOpen}
                        aria-label={`Customize settings for ${track.title}`}
                        onClick={() =>
                          setOpenSettingsTrackId((cur) => (cur === track.id ? null : track.id))
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors min-h-[36px] ${
                          isSettingsOpen || isCustomized
                            ? 'border-blue-500 bg-blue-600/10 text-blue-600 dark:text-blue-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Song Settings</span>
                      </button>
                    </div>
                  </div>

                  {isSettingsOpen && (
                    <BatchSongSettingsPanel
                      track={track}
                      commonSettings={commonSettings}
                      onUpdateOverride={updateTrackOverride}
                      onClose={() => setOpenSettingsTrackId(null)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Download / Save Destination Path */}
      <section
        aria-labelledby="destination-heading"
        className="rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800/90 p-5 space-y-4"
      >
        <div>
          <h2 id="destination-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
            Download / Upload Destination Path
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Default Downloads path is active by default, or select a custom local folder or upload straight to Google Drive.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3" role="radiogroup" aria-label="Destination path">
          {/* Default Downloads */}
          <button
            type="button"
            role="radio"
            aria-checked={destination === 'default' || destination === 'zip'}
            onClick={() => setDestination('default')}
            className={`p-4 rounded-xl border text-left transition-colors space-y-1.5 ${
              destination === 'default' || destination === 'zip'
                ? 'border-blue-500 bg-blue-600/10'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <Download className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
              <span>Default Downloads Path</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Saves processed songs directly to your browser&apos;s default Downloads folder.
            </p>
          </button>

          {/* Custom Local Folder */}
          <button
            type="button"
            role="radio"
            aria-checked={destination === 'local_folder'}
            onClick={() => setDestination('local_folder')}
            className={`p-4 rounded-xl border text-left transition-colors space-y-1.5 ${
              destination === 'local_folder'
                ? 'border-blue-500 bg-blue-600/10'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <HardDrive className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
              <span>Another Local Folder / Drive</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {directoryHandle
                ? `Target folder: ${directoryHandle.name}`
                : 'Pick a specific folder or mounted drive on your device.'}
            </p>
          </button>

          {/* Google Drive Upload */}
          <button
            type="button"
            role="radio"
            aria-checked={destination === 'google_drive'}
            onClick={() => setDestination('google_drive')}
            className={`p-4 rounded-xl border text-left transition-colors space-y-1.5 ${
              destination === 'google_drive'
                ? 'border-blue-500 bg-blue-600/10'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
              <UploadCloud className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
              <span>Upload to Google Drive</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {driveUser
                ? `Connected: ${driveUser.email ?? driveUser.displayName}`
                : 'Sign in with Google to upload processed songs to a Drive folder.'}
            </p>
          </button>
        </div>

        {/* Sub-options for selected destination */}
        {(destination === 'default' || destination === 'zip') && (
          <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={bundleZip}
              onChange={(e) => setBundleZip(e.target.checked)}
              className="rounded border-slate-400 text-blue-600"
            />
            Bundle all selected songs into a single ZIP archive when downloading
          </label>
        )}

        {destination === 'local_folder' && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              {directoryHandle ? (
                <span>
                  Selected folder: <strong className="text-slate-900 dark:text-white">{directoryHandle.name}</strong>
                </span>
              ) : supportsDirectoryPicker ? (
                <span>Choose any local directory where processed songs will be written.</span>
              ) : (
                <span>
                  Your current browser frame does not expose local directory picking. Use Default Downloads or Google Drive Upload.
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => void handlePickLocalFolder()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0d101b] hover:bg-slate-100 dark:hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-white whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4 text-emerald-500" aria-hidden="true" />
              {directoryHandle ? 'Change Local Folder' : 'Choose Local Folder'}
            </button>
          </div>
        )}

        {destination === 'google_drive' && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            {!driveToken ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Connect your Google Drive account to browse folders and upload processed tracks.
                </p>
                <button
                  type="button"
                  disabled={isSigningInDrive}
                  onClick={() => void handleDriveSignIn()}
                  className="gsi-material-button shrink-0"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningInDrive ? 'Connecting...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-700 dark:text-slate-200">
                    Signed in as <strong>{driveUser?.email ?? driveUser?.displayName ?? 'Google User'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => void signOutGoogleDrive()}
                    className="text-xs font-medium text-rose-500 hover:underline"
                  >
                    Sign out
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="drive-folder-select" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Target Google Drive Folder
                    </label>
                    <select
                      id="drive-folder-select"
                      value={selectedDriveFolderId}
                      onChange={(e) => setSelectedDriveFolderId(e.target.value)}
                      className="w-full rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="root">My Drive (Root Folder)</option>
                      {driveFolders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="new-drive-folder" className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Or Create New Drive Folder
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="new-drive-folder"
                        type="text"
                        value={newDriveFolderName}
                        onChange={(e) => setNewDriveFolderName(e.target.value)}
                        placeholder="e.g. AURA 8D Mixes"
                        className="flex-1 min-w-0 rounded-lg bg-white dark:bg-[#0d101b] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={!newDriveFolderName.trim() || isCreatingFolder}
                        onClick={() => void handleCreateDriveFolder()}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-45 px-3 py-2 text-xs font-semibold text-white whitespace-nowrap"
                      >
                        <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        Create
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Primary Batch Action */}
        <div className="pt-2 flex flex-wrap items-center gap-3">
          {!isProcessingBatch ? (
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={() => void runBatchDownload()}
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 px-6 py-3 text-sm font-semibold text-white transition-colors min-h-[46px]"
            >
              {destination === 'google_drive' ? (
                <UploadCloud className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Download className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {destination === 'google_drive'
                  ? `Process & Upload ${selectedCount} ${selectedCount === 1 ? 'Song' : 'Songs'} to Drive`
                  : `Process & Download ${selectedCount} ${selectedCount === 1 ? 'Song' : 'Songs'}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 px-5 py-3 text-sm font-semibold text-white transition-colors min-h-[46px]"
            >
              <XCircle className="w-4 h-4" aria-hidden="true" />
              Cancel Batch
            </button>
          )}

          {batchSummary && (
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{batchSummary}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
