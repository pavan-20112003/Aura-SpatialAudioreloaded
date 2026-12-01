import type { AppSettings, AudioProject, ProcessedVersion, StorageEstimateInfo } from '../types/audio';
import type { CustomPreset } from '../types/processing';

const DB_NAME = 'aura_spatial_studio_db';
const DB_VERSION = 1;

const STORES = {
  PROJECTS: 'projects',
  VERSIONS: 'versions',
  BLOBS: 'blobs',
  PRESETS: 'presets',
  SETTINGS: 'settings',
} as const;

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'obsidian',
  defaultProfileId: 'natural',
  defaultIntensity: 75,
  defaultStationaryMode: true,
  defaultExportFormat: 'wav',
  defaultExportQuality: '24',
  defaultSampleRate: 'original',
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser environment.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.PROJECTS)) {
        db.createObjectStore(STORES.PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.VERSIONS)) {
        const store = db.createObjectStore(STORES.VERSIONS, { keyPath: 'id' });
        store.createIndex('projectId', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.BLOBS)) {
        db.createObjectStore(STORES.BLOBS);
      }
      if (!db.objectStoreNames.contains(STORES.PRESETS)) {
        db.createObjectStore(STORES.PRESETS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.SETTINGS)) {
        db.createObjectStore(STORES.SETTINGS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open local studio database.'));
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB operation failed.'));
  });
}

function idbTxDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted (storage may be full).'));
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      const persisted =
        typeof navigator.storage.persisted === 'function' ? await navigator.storage.persisted() : false;
      return {
        supported: true,
        usedBytes: estimate.usage ?? 0,
        quotaBytes: estimate.quota ?? 0,
        persisted,
      };
    }
  } catch {
    // fallback
  }
  return { supported: false, usedBytes: 0, quotaBytes: 0, persisted: false };
}

export async function saveProjectWithOriginalBlob(project: AudioProject, originalBlob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORES.PROJECTS, STORES.BLOBS], 'readwrite');
  tx.objectStore(STORES.PROJECTS).put(project);
  tx.objectStore(STORES.BLOBS).put(originalBlob, `orig_${project.id}`);
  await idbTxDone(tx);
  db.close();
}

export async function updateProject(project: AudioProject): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.PROJECTS, 'readwrite');
  tx.objectStore(STORES.PROJECTS).put(project);
  await idbTxDone(tx);
  db.close();
}

export async function listProjects(): Promise<AudioProject[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.PROJECTS, 'readonly');
  const rows = await idbRequest(tx.objectStore(STORES.PROJECTS).getAll());
  db.close();
  return (rows as AudioProject[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getOriginalBlob(projectId: string): Promise<Blob | null> {
  const db = await openDb();
  const tx = db.transaction(STORES.BLOBS, 'readonly');
  const blob = await idbRequest(tx.objectStore(STORES.BLOBS).get(`orig_${projectId}`));
  db.close();
  return (blob as Blob | undefined) ?? null;
}

export async function saveBlobByKey(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.BLOBS, 'readwrite');
  tx.objectStore(STORES.BLOBS).put(blob, key);
  await idbTxDone(tx);
  db.close();
}

export async function getBlobByKey(key: string): Promise<Blob | null> {
  const db = await openDb();
  const tx = db.transaction(STORES.BLOBS, 'readonly');
  const blob = await idbRequest(tx.objectStore(STORES.BLOBS).get(key));
  db.close();
  return (blob as Blob | undefined) ?? null;
}

export async function deleteProjectAndAssets(projectId: string): Promise<void> {
  const db = await openDb();
  const versions = await listVersionsForProject(projectId);
  const tx = db.transaction([STORES.PROJECTS, STORES.VERSIONS, STORES.BLOBS], 'readwrite');
  tx.objectStore(STORES.PROJECTS).delete(projectId);
  tx.objectStore(STORES.BLOBS).delete(`orig_${projectId}`);
  for (const v of versions) {
    tx.objectStore(STORES.VERSIONS).delete(v.id);
    if (v.renderedBlobKey) {
      tx.objectStore(STORES.BLOBS).delete(v.renderedBlobKey);
    }
  }
  await idbTxDone(tx);
  db.close();
}

export async function listAllVersions(): Promise<ProcessedVersion[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.VERSIONS, 'readonly');
  const rows = await idbRequest(tx.objectStore(STORES.VERSIONS).getAll());
  db.close();
  return (rows as ProcessedVersion[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function listVersionsForProject(projectId: string): Promise<ProcessedVersion[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.VERSIONS, 'readonly');
  const idx = tx.objectStore(STORES.VERSIONS).index('projectId');
  const rows = await idbRequest(idx.getAll(projectId));
  db.close();
  return (rows as ProcessedVersion[]).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProcessedVersion(version: ProcessedVersion, renderedBlob?: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORES.VERSIONS, STORES.BLOBS], 'readwrite');
  tx.objectStore(STORES.VERSIONS).put(version);
  if (renderedBlob && version.renderedBlobKey) {
    tx.objectStore(STORES.BLOBS).put(renderedBlob, version.renderedBlobKey);
  }
  await idbTxDone(tx);
  db.close();
}

export async function deleteProcessedVersion(version: ProcessedVersion): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORES.VERSIONS, STORES.BLOBS], 'readwrite');
  tx.objectStore(STORES.VERSIONS).delete(version.id);
  if (version.renderedBlobKey) {
    tx.objectStore(STORES.BLOBS).delete(version.renderedBlobKey);
  }
  await idbTxDone(tx);
  db.close();
}

export async function listCustomPresets(): Promise<CustomPreset[]> {
  const db = await openDb();
  const tx = db.transaction(STORES.PRESETS, 'readonly');
  const rows = await idbRequest(tx.objectStore(STORES.PRESETS).getAll());
  db.close();
  return (rows as CustomPreset[]).sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveCustomPreset(preset: CustomPreset): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.PRESETS, 'readwrite');
  tx.objectStore(STORES.PRESETS).put(preset);
  await idbTxDone(tx);
  db.close();
}

export async function deleteCustomPreset(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.PRESETS, 'readwrite');
  tx.objectStore(STORES.PRESETS).delete(id);
  await idbTxDone(tx);
  db.close();
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORES.SETTINGS, 'readonly');
    const saved = await idbRequest(tx.objectStore(STORES.SETTINGS).get('app_settings'));
    db.close();
    if (saved) {
      return { ...DEFAULT_APP_SETTINGS, ...(saved as Partial<AppSettings>) };
    }
  } catch {
    // return defaults
  }
  return DEFAULT_APP_SETTINGS;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.SETTINGS, 'readwrite');
  tx.objectStore(STORES.SETTINGS).put(settings, 'app_settings');
  await idbTxDone(tx);
  db.close();
}

export interface PersistedDeviceProfileState {
  activeDeviceProfileId: string;
  customDeviceProfile?: {
    bassTrimDb: number;
    midTrimDb: number;
    trebleTrimDb: number;
    widthScale: number;
  };
}

export async function loadDeviceProfileState(): Promise<PersistedDeviceProfileState | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORES.SETTINGS, 'readonly');
    const saved = await idbRequest(tx.objectStore(STORES.SETTINGS).get('device_profile_state'));
    db.close();
    return (saved as PersistedDeviceProfileState | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveDeviceProfileState(state: PersistedDeviceProfileState): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORES.SETTINGS, 'readwrite');
  tx.objectStore(STORES.SETTINGS).put(state, 'device_profile_state');
  await idbTxDone(tx);
  db.close();
}

/**
 * Clears cached rendered version blobs while keeping original user audio and project metadata intact.
 */
export async function clearRenderedCache(): Promise<void> {
  const db = await openDb();
  const versions = await listAllVersions();
  const tx = db.transaction([STORES.VERSIONS, STORES.BLOBS], 'readwrite');
  const blobStore = tx.objectStore(STORES.BLOBS);
  const versionStore = tx.objectStore(STORES.VERSIONS);
  for (const v of versions) {
    if (v.renderedBlobKey) {
      blobStore.delete(v.renderedBlobKey);
      versionStore.put({ ...v, renderedBlobKey: undefined, renderedSize: undefined, renderedFormat: undefined });
    }
  }
  await idbTxDone(tx);
  db.close();
}

export async function clearEntireLibrary(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORES.PROJECTS, STORES.VERSIONS, STORES.BLOBS], 'readwrite');
  tx.objectStore(STORES.PROJECTS).clear();
  tx.objectStore(STORES.VERSIONS).clear();
  tx.objectStore(STORES.BLOBS).clear();
  await idbTxDone(tx);
  db.close();
}
