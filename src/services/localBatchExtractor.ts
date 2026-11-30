import JSZip from 'jszip';
import type { CloudTrackItem } from '../types/batch.ts';
import { hasAudioExtension, stripAudioExtension } from './cloudLinkParser.ts';

export interface LocalBatchExtractionResult {
  sourceTitle: string;
  tracks: CloudTrackItem[];
  skippedCount: number;
}

const MIME_BY_EXT: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/opus',
  webm: 'audio/webm',
};

function getBaseName(entryPath: string): string {
  const normalized = entryPath.replace(/\\/g, '/');
  const parts = normalized.split('/').filter(Boolean);
  return parts[parts.length - 1] ?? entryPath;
}

export function isZipFileName(name: string, mimeType?: string): boolean {
  const lower = name.toLowerCase();
  return (
    lower.endsWith('.zip') ||
    mimeType === 'application/zip' ||
    mimeType === 'application/x-zip-compressed'
  );
}

/**
 * Returns true when an archive entry path points to a real audio file
 * (skipping macOS resource forks, hidden dotfiles, and non-audio entries).
 */
export function isValidZipAudioPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, '/').trim();
  if (!normalized || normalized.endsWith('/')) return false;

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  if (segments.some((seg) => seg === '__MACOSX' || seg.startsWith('.'))) {
    return false;
  }

  const baseName = segments[segments.length - 1];
  if (baseName.startsWith('._') || baseName.startsWith('.')) {
    return false;
  }

  return hasAudioExtension(baseName);
}

export function isValidLocalAudioFile(file: { name: string; type?: string }): boolean {
  const baseName = getBaseName(file.name);
  if (baseName.startsWith('._') || baseName.startsWith('.')) return false;
  if (hasAudioExtension(baseName)) return true;
  return Boolean(file.type && file.type.startsWith('audio/'));
}

function getMimeForFileName(fileName: string): string | undefined {
  const ext = fileName.split('.').pop()?.toLowerCase();
  return ext ? MIME_BY_EXT[ext] : undefined;
}

function makeTrackId(prefix: string, idx: number, fileName: string): string {
  const slug = fileName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || 'audio';
  return `${prefix}_${idx + 1}_${slug}`;
}

/**
 * Converts selected local File objects (multi-file pick or folder selection)
 * into batch queue items ready for DSP processing without server upload.
 */
export async function extractTracksFromLocalInput(
  inputFiles: FileList | File[],
): Promise<LocalBatchExtractionResult> {
  const fileList = Array.from(inputFiles);
  const tracks: CloudTrackItem[] = [];
  let skippedCount = 0;

  const sorted = [...fileList].sort((a, b) => {
    const pathA = (a as File & { webkitRelativePath?: string }).webkitRelativePath || a.name;
    const pathB = (b as File & { webkitRelativePath?: string }).webkitRelativePath || b.name;
    return pathA.localeCompare(pathB, undefined, { numeric: true, sensitivity: 'base' });
  });

  const zipFiles: File[] = [];
  const audioFiles: File[] = [];

  for (const file of sorted) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (rel.includes('__MACOSX/') || getBaseName(file.name).startsWith('._')) {
      skippedCount++;
      continue;
    }
    if (isZipFileName(file.name, file.type)) {
      zipFiles.push(file);
    } else if (isValidLocalAudioFile(file)) {
      audioFiles.push(file);
    } else {
      skippedCount++;
    }
  }

  audioFiles.forEach((file, idx) => {
    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const baseName = getBaseName(file.name);
    tracks.push({
      id: makeTrackId('local', idx, baseName),
      title: stripAudioExtension(baseName),
      fileName: baseName,
      relativePath: relPath !== baseName ? relPath : undefined,
      sourceUrl: `local://${relPath}`,
      downloadUrl: '',
      mimeType: file.type || getMimeForFileName(baseName),
      sizeBytes: file.size,
      loadBlob: async () => file,
      selected: true,
      status: 'idle',
      progress: 0,
    });
  });

  for (const zipFile of zipFiles) {
    const extracted = await extractTracksFromZipBlob(zipFile, zipFile.name);
    skippedCount += extracted.skippedCount;
    for (const zt of extracted.tracks) {
      tracks.push({
        ...zt,
        id: `${zt.id}_${tracks.length}`,
      });
    }
  }

  const firstRel = (audioFiles[0] as (File & { webkitRelativePath?: string }) | undefined)?.webkitRelativePath;
  const folderName = firstRel && firstRel.includes('/') ? firstRel.split('/')[0] : null;
  const sourceTitle =
    zipFiles.length === 1 && audioFiles.length === 0
      ? `ZIP Archive · ${zipFiles[0].name} (${tracks.length} ${tracks.length === 1 ? 'Track' : 'Tracks'})`
      : folderName
      ? `Local Folder · ${folderName} (${tracks.length} ${tracks.length === 1 ? 'Track' : 'Tracks'})`
      : `My Local Files (${tracks.length} ${tracks.length === 1 ? 'Track' : 'Tracks'})`;

  return {
    sourceTitle,
    tracks,
    skippedCount,
  };
}

/**
 * Opens a .zip archive client-side with JSZip, extracts valid audio tracks,
 * and skips macOS metadata or non-audio files.
 */
export async function extractTracksFromZipBlob(
  zipInput: Blob | ArrayBuffer | Uint8Array,
  zipFileName = 'archive.zip',
): Promise<LocalBatchExtractionResult> {
  const zip = await JSZip.loadAsync(zipInput);
  const candidateEntries: Array<{ path: string; entry: JSZip.JSZipObject }> = [];
  let skippedCount = 0;

  zip.forEach((relativePath, zipEntry) => {
    if (zipEntry.dir) return;
    if (isValidZipAudioPath(relativePath)) {
      candidateEntries.push({ path: relativePath, entry: zipEntry });
    } else {
      skippedCount++;
    }
  });

  candidateEntries.sort((a, b) =>
    a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' }),
  );

  const tracks: CloudTrackItem[] = candidateEntries.map(({ path, entry }, idx) => {
    const baseName = getBaseName(path);
    const mimeType = getMimeForFileName(baseName) ?? 'audio/wav';
    const rawData = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
    const approxSize =
      rawData && typeof rawData.uncompressedSize === 'number' && rawData.uncompressedSize > 0
        ? rawData.uncompressedSize
        : undefined;

    return {
      id: makeTrackId('zip', idx, baseName),
      title: stripAudioExtension(baseName),
      fileName: baseName,
      relativePath: path !== baseName ? path : undefined,
      sourceUrl: `zip://${zipFileName}/${path}`,
      downloadUrl: '',
      mimeType,
      sizeBytes: approxSize,
      loadBlob: async () => {
        const buf = await entry.async('arraybuffer');
        return new Blob([buf], { type: mimeType });
      },
      selected: true,
      status: 'idle',
      progress: 0,
    };
  });

  return {
    sourceTitle: `ZIP Extracted · ${zipFileName} (${tracks.length} ${tracks.length === 1 ? 'Track' : 'Tracks'})`,
    tracks,
    skippedCount,
  };
}

/**
 * Builds a deterministic 16-bit PCM stereo WAV byte array for demo ZIP testing.
 */
function synthesizeDemoWavBytes(rootHz: number, chordRatio: number, durationSec = 4): Uint8Array {
  const sampleRate = 22050;
  const numChannels = 2;
  const numFrames = Math.floor(sampleRate * durationSec);
  const dataBytes = numFrames * numChannels * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.08) * Math.min(1, Math.max(0, (durationSec - t) / 0.12));
    const pulse = 0.65 + 0.35 * Math.sin(2 * Math.PI * 1.5 * t);
    const lSample =
      0.34 * env * pulse * (Math.sin(2 * Math.PI * rootHz * t) + 0.55 * Math.sin(2 * Math.PI * rootHz * chordRatio * t));
    const rSample =
      0.34 * env * pulse * (Math.sin(2 * Math.PI * rootHz * t + 0.45) + 0.55 * Math.sin(2 * Math.PI * rootHz * 1.5 * t));

    const lInt = Math.max(-32767, Math.min(32767, Math.round(lSample * 32767)));
    const rInt = Math.max(-32767, Math.min(32767, Math.round(rSample * 32767)));
    view.setInt16(offset, lInt, true);
    view.setInt16(offset + 2, rInt, true);
    offset += 4;
  }

  return new Uint8Array(buf);
}

/**
 * Generates a realistic multi-track ZIP archive (including a non-audio readme
 * and __MACOSX junk entry to verify filtering) for instant ZIP workflow testing.
 */
export async function createSampleDemoZipBlob(): Promise<{ blob: Blob; fileName: string }> {
  const zip = new JSZip();
  const folder = zip.folder('AURA_Sample_Album');
  folder?.file('01_Velvet_Horizon.wav', synthesizeDemoWavBytes(220, 1.25, 4));
  folder?.file('02_Neon_Drift.wav', synthesizeDemoWavBytes(261.63, 1.2, 4));
  folder?.file('03_Lunar_Echo.wav', synthesizeDemoWavBytes(293.66, 1.33, 4));
  folder?.file('cover_notes.txt', 'Sample album notes (non-audio file should be skipped).');
  zip.file('__MACOSX/AURA_Sample_Album/._01_Velvet_Horizon.wav', new Uint8Array([0, 5, 22, 7]));

  const blob = await zip.generateAsync({ type: 'blob' });
  return { blob, fileName: 'AURA_Sample_Album.zip' };
}
