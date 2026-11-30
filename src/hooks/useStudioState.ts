import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AppSettings, AudioProject, ProcessedVersion, StorageEstimateInfo } from '../types/audio';
import type { CustomPreset, DspParams, EqBandCount, EqConfig, EqPresetId, SpatialProfileId } from '../types/processing';
import type { ExportOptions, ExportProgress, ExportResult } from '../types/export';
import {
  createStudioReferenceTrackFile,
  decodeAudioBlob,
  inspectAndCreateProject,
} from '../services/audioDecoder';
import { encodeAudioBuffer } from '../services/audioEncoder';
import { RealtimeAudioEngine, renderAudioOffline } from '../services/audioProcessor';
import {
  createDefaultEqConfig,
  getEqPresetGains,
  resampleEqGains,
} from '../services/dspMath';
import {
  DEFAULT_APP_SETTINGS,
  clearEntireLibrary,
  clearRenderedCache,
  deleteCustomPreset,
  deleteProcessedVersion,
  deleteProjectAndAssets,
  getBlobByKey,
  getOriginalBlob,
  getStorageEstimate,
  listAllVersions,
  listCustomPresets,
  listProjects,
  listVersionsForProject,
  loadSettings,
  requestPersistentStorage,
  saveCustomPreset,
  saveProcessedVersion,
  saveProjectWithOriginalBlob,
  saveSettings,
  updateProject,
} from '../services/localStorageService';
import {
  clampDspParams,
  getSpatialProfile,
  interpolateProfileParams,
} from '../services/spatialProfiles';
import { sanitizeFileName, stripExtension } from '../utils/formatters';

export type StudioViewTab = 'home' | 'library' | 'studio' | 'batch' | 'export' | 'settings';

export function useStudioState() {
  const [activeTab, setActiveTab] = useState<StudioViewTab>('home');
  const [projects, setProjects] = useState<AudioProject[]>([]);
  const [allVersions, setAllVersions] = useState<ProcessedVersion[]>([]);
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [storageInfo, setStorageInfo] = useState<StorageEstimateInfo>({
    supported: false,
    usedBytes: 0,
    quotaBytes: 0,
    persisted: false,
  });

  const [isLoadingLibrary, setIsLoadingLibrary] = useState(true);
  const [isDecoding, setIsDecoding] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Active project & audio buffer
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeBuffer, setActiveBuffer] = useState<AudioBuffer | null>(null);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);

  // DSP & EQ state
  const [profileId, setProfileId] = useState<SpatialProfileId>('natural');
  const [intensity, setIntensity] = useState<number>(75);
  const [stationaryMode, setStationaryMode] = useState<boolean>(true);
  const [dspParams, setDspParams] = useState<DspParams>(() =>
    interpolateProfileParams('natural', 75, true),
  );
  const [eqConfig, setEqConfig] = useState<EqConfig>(() => createDefaultEqConfig(10));

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loop, setLoop] = useState(false);
  const [monitorMode, setMonitorMode] = useState<'A' | 'B'>('B');

  // Export state
  const [exportProgress, setExportProgress] = useState<ExportProgress>({
    stage: 'idle',
    progress: 0,
    message: '',
  });
  const [lastExportResult, setLastExportResult] = useState<ExportResult | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  // Real-time engine ref
  const engineRef = useRef<RealtimeAudioEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new RealtimeAudioEngine(dspParams, eqConfig);
  }

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = setTimeout(() => setStatusToast(null), 3600);
    return () => clearTimeout(t);
  }, [statusToast]);

  const refreshStorageEstimate = useCallback(async () => {
    const est = await getStorageEstimate();
    setStorageInfo(est);
  }, []);

  const refreshLibrary = useCallback(async () => {
    try {
      const [projs, vers, presets, loadedSettings] = await Promise.all([
        listProjects(),
        listAllVersions(),
        listCustomPresets(),
        loadSettings(),
      ]);
      setProjects(projs);
      setAllVersions(vers);
      setCustomPresets(presets);
      setSettings(loadedSettings);
      await refreshStorageEstimate();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to read local audio library.');
    } finally {
      setIsLoadingLibrary(false);
    }
  }, [refreshStorageEstimate]);

  useEffect(() => {
    void refreshLibrary();
    return () => {
      engineRef.current?.dispose();
    };
  }, [refreshLibrary]);

  // Apply theme attribute/class to document
  useEffect(() => {
    const html = document.documentElement;
    if (settings.theme === 'light') {
      html.classList.remove('dark');
    } else {
      html.classList.add('dark');
    }
  }, [settings.theme]);

  // Sync DSP changes to live engine
  useEffect(() => {
    engineRef.current?.updateDsp(dspParams, eqConfig);
  }, [dspParams, eqConfig]);

  useEffect(() => {
    engineRef.current?.setMonitorMode(monitorMode);
  }, [monitorMode]);

  useEffect(() => {
    engineRef.current?.setVolume(volume, muted);
  }, [volume, muted]);

  useEffect(() => {
    engineRef.current?.setPlaybackRate(playbackRate);
  }, [playbackRate]);

  useEffect(() => {
    engineRef.current?.setLoop(loop);
  }, [loop]);

  // Poll playback timer smoothly while playing
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const tick = () => {
      if (engineRef.current) {
        setCurrentTime(engineRef.current.getCurrentTime());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying]);

  useEffect(() => {
    engineRef.current?.setOnEnded(() => {
      setIsPlaying(false);
      setCurrentTime(0);
    });
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );

  const projectVersions = useMemo(
    () => allVersions.filter((v) => v.projectId === activeProjectId),
    [allVersions, activeProjectId],
  );

  const activeVersion = useMemo(
    () => projectVersions.find((v) => v.id === activeVersionId) ?? null,
    [projectVersions, activeVersionId],
  );

  const loadProjectIntoStudio = useCallback(
    async (projectId: string, navigateToStudio = true) => {
      setErrorBanner(null);
      setIsDecoding(true);
      try {
        const blob = await getOriginalBlob(projectId);
        if (!blob) {
          throw new Error('Original audio file was not found in local storage.');
        }
        const buffer = await decodeAudioBlob(blob);
        engineRef.current?.setBuffer(buffer);
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(buffer.duration);
        setActiveBuffer(buffer);
        setActiveProjectId(projectId);

        const versions = await listVersionsForProject(projectId);
        const proj = projects.find((p) => p.id === projectId);
        const initialVersion =
          versions.find((v) => v.id === proj?.activeVersionId) ?? versions[0] ?? null;

        if (initialVersion) {
          setActiveVersionId(initialVersion.id);
          setProfileId(initialVersion.profileId);
          setIntensity(initialVersion.intensity);
          setStationaryMode(initialVersion.stationaryMode);
          setDspParams(initialVersion.params);
          setEqConfig(initialVersion.eqConfig);
        } else {
          setActiveVersionId(null);
          setProfileId(settings.defaultProfileId);
          setIntensity(settings.defaultIntensity);
          setStationaryMode(settings.defaultStationaryMode);
          setDspParams(
            interpolateProfileParams(
              settings.defaultProfileId,
              settings.defaultIntensity,
              settings.defaultStationaryMode,
            ),
          );
          setEqConfig(createDefaultEqConfig(10));
        }

        setMonitorMode('B');
        if (navigateToStudio) {
          setActiveTab('studio');
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Failed to open audio project.');
      } finally {
        setIsDecoding(false);
      }
    },
    [projects, settings],
  );

  const handleUploadFile = useCallback(
    async (file: File, openImmediately = true) => {
      setErrorBanner(null);
      setIsDecoding(true);
      try {
        await requestPersistentStorage();
        const { project, audioBuffer } = await inspectAndCreateProject(file);
        await saveProjectWithOriginalBlob(project, file);

        // Create an initial default processed version entry so version history starts cleanly
        const initParams = interpolateProfileParams(
          settings.defaultProfileId,
          settings.defaultIntensity,
          settings.defaultStationaryMode,
        );
        const initEq = createDefaultEqConfig(10);
        const initVersion: ProcessedVersion = {
          id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          projectId: project.id,
          name: `${getSpatialProfile(settings.defaultProfileId).name} (${settings.defaultIntensity}%)`,
          profileId: settings.defaultProfileId,
          intensity: settings.defaultIntensity,
          stationaryMode: settings.defaultStationaryMode,
          params: initParams,
          eqConfig: initEq,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          monoCompatibilityScore: 95,
        };
        await saveProcessedVersion(initVersion);
        project.activeVersionId = initVersion.id;
        await updateProject(project);

        await refreshLibrary();

        if (openImmediately) {
          engineRef.current?.setBuffer(audioBuffer);
          setIsPlaying(false);
          setCurrentTime(0);
          setDuration(audioBuffer.duration);
          setActiveBuffer(audioBuffer);
          setActiveProjectId(project.id);
          setActiveVersionId(initVersion.id);
          setProfileId(initVersion.profileId);
          setIntensity(initVersion.intensity);
          setStationaryMode(initVersion.stationaryMode);
          setDspParams(initParams);
          setEqConfig(initEq);
          setMonitorMode('B');
          setActiveTab('studio');
        }
        showToast(`Loaded "${project.title}" into local studio`);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Failed to load audio file.');
      } finally {
        setIsDecoding(false);
      }
    },
    [refreshLibrary, settings, showToast],
  );

  const handleLoadSampleTrack = useCallback(async () => {
    const file = createStudioReferenceTrackFile();
    await handleUploadFile(file, true);
  }, [handleUploadFile]);

  // Playback controls
  const togglePlay = useCallback(async () => {
    if (!activeBuffer || !engineRef.current) return;
    if (isPlaying) {
      const pos = engineRef.current.pause();
      setIsPlaying(false);
      setCurrentTime(pos);
    } else {
      await engineRef.current.play(currentTime);
      setIsPlaying(true);
    }
  }, [activeBuffer, currentTime, isPlaying]);

  const seekTo = useCallback((seconds: number) => {
    if (!engineRef.current) return;
    engineRef.current.seek(seconds);
    setCurrentTime(seconds);
  }, []);

  // Spatial profile & parameter handlers
  const selectProfile = useCallback(
    (nextProfileId: SpatialProfileId) => {
      setProfileId(nextProfileId);
      const nextParams = interpolateProfileParams(
        nextProfileId,
        intensity,
        stationaryMode,
        dspParams.motionDirection,
      );
      setDspParams((prev) => ({
        ...nextParams,
        monoCheck: prev.monoCheck,
        limiterEnabled: prev.limiterEnabled,
      }));
    },
    [dspParams.motionDirection, intensity, stationaryMode],
  );

  const updateIntensity = useCallback(
    (nextIntensity: number) => {
      setIntensity(nextIntensity);
      if (profileId !== 'custom') {
        const nextParams = interpolateProfileParams(
          profileId,
          nextIntensity,
          stationaryMode,
          dspParams.motionDirection,
        );
        setDspParams((prev) => ({
          ...nextParams,
          monoCheck: prev.monoCheck,
          limiterEnabled: prev.limiterEnabled,
        }));
      }
    },
    [dspParams.motionDirection, profileId, stationaryMode],
  );

  const toggleStationaryMode = useCallback(
    (stationary: boolean) => {
      setStationaryMode(stationary);
      setDspParams((prev) => ({
        ...prev,
        motionEnabled: !stationary,
      }));
    },
    [],
  );

  const updateSingleDspParam = useCallback(
    <K extends keyof DspParams>(key: K, value: DspParams[K]) => {
      setDspParams((prev) => {
        const updated = clampDspParams({ ...prev, [key]: value });
        return updated;
      });
      if (key === 'motionEnabled') {
        setStationaryMode(!value);
      } else if (
        key !== 'monoCheck' &&
        key !== 'limiterEnabled' &&
        key !== 'motionDirection' &&
        key !== 'motionRate' &&
        key !== 'motionDepth'
      ) {
        setProfileId('custom');
      }
    },
    [],
  );

  const resetDspToProfile = useCallback(() => {
    const targetProfile = profileId === 'custom' ? 'natural' : profileId;
    setProfileId(targetProfile);
    const nextParams = interpolateProfileParams(
      targetProfile,
      intensity,
      stationaryMode,
      dspParams.motionDirection,
    );
    setDspParams(nextParams);
    showToast(`Reset DSP to ${getSpatialProfile(targetProfile).name}`);
  }, [dspParams.motionDirection, intensity, profileId, showToast, stationaryMode]);

  // Equalizer handlers
  const updateEqConfig = useCallback((updater: (prev: EqConfig) => EqConfig) => {
    setEqConfig((prev) => updater(prev));
  }, []);

  const changeEqBandCount = useCallback((nextCount: EqBandCount) => {
    setEqConfig((prev) => ({
      ...prev,
      bandCount: nextCount,
      gains:
        prev.presetId === 'custom'
          ? resampleEqGains(prev.gains, prev.bandCount, nextCount)
          : getEqPresetGains(prev.presetId, nextCount),
    }));
  }, []);

  const applyEqPreset = useCallback((presetId: EqPresetId) => {
    setEqConfig((prev) => ({
      ...prev,
      enabled: presetId !== 'flat' ? true : prev.enabled,
      presetId,
      gains: getEqPresetGains(presetId, prev.bandCount),
    }));
  }, []);

  // Version management
  const saveAsVersion = useCallback(
    async (customName?: string, overwriteVersionId?: string) => {
      if (!activeProject || !activeBuffer) return null;
      const now = Date.now();
      const profile = getSpatialProfile(profileId);
      const defaultName =
        customName?.trim() ||
        `${profile.name}${profileId === 'original' ? '' : ` · ${intensity}%`}${stationaryMode ? '' : ' · Motion'}`;

      const { monoScore } = await renderAudioOffline(
        activeBuffer.duration > 6
          ? (() => {
              // Fast 3-second preview snippet for mono compatibility measurement
              const sr = activeBuffer.sampleRate;
              const frames = Math.min(activeBuffer.length, sr * 3);
              const ctx = new OfflineAudioContext(activeBuffer.numberOfChannels, frames, sr);
              const snippet = ctx.createBuffer(activeBuffer.numberOfChannels, frames, sr);
              for (let c = 0; c < activeBuffer.numberOfChannels; c++) {
                snippet.copyToChannel(activeBuffer.getChannelData(c).subarray(0, frames), c);
              }
              return snippet;
            })()
          : activeBuffer,
        dspParams,
        eqConfig,
      );

      const version: ProcessedVersion = {
        id: overwriteVersionId ?? `ver_${now}_${Math.random().toString(36).slice(2, 7)}`,
        projectId: activeProject.id,
        name: defaultName,
        profileId,
        intensity,
        stationaryMode,
        params: { ...dspParams },
        eqConfig: { ...eqConfig, gains: [...eqConfig.gains] },
        createdAt: overwriteVersionId
          ? allVersions.find((v) => v.id === overwriteVersionId)?.createdAt ?? now
          : now,
        updatedAt: now,
        monoCompatibilityScore: monoScore,
      };

      await saveProcessedVersion(version);
      await updateProject({ ...activeProject, activeVersionId: version.id, updatedAt: now });
      setActiveVersionId(version.id);
      await refreshLibrary();
      showToast(`Saved version "${version.name}"`);
      return version;
    },
    [
      activeBuffer,
      activeProject,
      allVersions,
      dspParams,
      eqConfig,
      intensity,
      profileId,
      refreshLibrary,
      showToast,
      stationaryMode,
    ],
  );

  const loadVersion = useCallback(
    async (version: ProcessedVersion) => {
      setActiveVersionId(version.id);
      setProfileId(version.profileId);
      setIntensity(version.intensity);
      setStationaryMode(version.stationaryMode);
      setDspParams({ ...version.params });
      setEqConfig({ ...version.eqConfig, gains: [...version.eqConfig.gains] });
      if (activeProject) {
        await updateProject({ ...activeProject, activeVersionId: version.id });
      }
      showToast(`Loaded "${version.name}"`);
    },
    [activeProject, showToast],
  );

  const cycleVersion = useCallback(
    (direction: -1 | 1) => {
      if (projectVersions.length === 0) return;
      const idx = projectVersions.findIndex((v) => v.id === activeVersionId);
      const nextIdx =
        idx < 0
          ? 0
          : (idx + direction + projectVersions.length) % projectVersions.length;
      void loadVersion(projectVersions[nextIdx]);
    },
    [activeVersionId, loadVersion, projectVersions],
  );

  const renameVersion = useCallback(
    async (version: ProcessedVersion, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      await saveProcessedVersion({ ...version, name: trimmed, updatedAt: Date.now() });
      await refreshLibrary();
      showToast('Version renamed');
    },
    [refreshLibrary, showToast],
  );

  const removeVersion = useCallback(
    async (version: ProcessedVersion) => {
      await deleteProcessedVersion(version);
      if (activeVersionId === version.id) {
        setActiveVersionId(null);
      }
      await refreshLibrary();
      showToast(`Deleted "${version.name}"`);
    },
    [activeVersionId, refreshLibrary, showToast],
  );

  // Project library actions
  const renameProject = useCallback(
    async (project: AudioProject, newTitle: string) => {
      const trimmed = newTitle.trim();
      if (!trimmed) return;
      await updateProject({ ...project, title: trimmed, updatedAt: Date.now() });
      await refreshLibrary();
      showToast('Project renamed');
    },
    [refreshLibrary, showToast],
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (activeProjectId === projectId) {
        engineRef.current?.stop();
        engineRef.current?.setBuffer(null);
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        setActiveBuffer(null);
        setActiveProjectId(null);
        setActiveVersionId(null);
      }
      await deleteProjectAndAssets(projectId);
      await refreshLibrary();
      showToast('Project deleted from local storage');
    },
    [activeProjectId, refreshLibrary, showToast],
  );

  const downloadOriginalProject = useCallback(async (project: AudioProject) => {
    const blob = await getOriginalBlob(project.id);
    if (!blob) {
      setErrorBanner('Original audio file could not be retrieved from storage.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = project.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, []);

  const downloadRenderedVersion = useCallback(async (version: ProcessedVersion) => {
    if (!version.renderedBlobKey) return;
    const blob = await getBlobByKey(version.renderedBlobKey);
    if (!blob) {
      setErrorBanner('Rendered audio file is no longer in cache. Re-export it from Export Centre.');
      return;
    }
    const ext = version.renderedFormat ?? 'wav';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeFileName(version.name)}.${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }, []);

  // Custom presets
  const createCustomPreset = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const preset: CustomPreset = {
        id: `preset_${Date.now()}`,
        name: trimmed,
        params: { ...dspParams },
        eqConfig: { ...eqConfig, gains: [...eqConfig.gains] },
        createdAt: Date.now(),
      };
      await saveCustomPreset(preset);
      await refreshLibrary();
      showToast(`Saved custom preset "${trimmed}"`);
    },
    [dspParams, eqConfig, refreshLibrary, showToast],
  );

  const loadCustomPreset = useCallback(
    (preset: CustomPreset) => {
      setProfileId('custom');
      setDspParams({ ...preset.params });
      setStationaryMode(!preset.params.motionEnabled);
      setEqConfig({ ...preset.eqConfig, gains: [...preset.eqConfig.gains] });
      showToast(`Applied preset "${preset.name}"`);
    },
    [showToast],
  );

  const removeCustomPreset = useCallback(
    async (id: string) => {
      await deleteCustomPreset(id);
      await refreshLibrary();
      showToast('Custom preset deleted');
    },
    [refreshLibrary, showToast],
  );

  // Offline Export
  const runOfflineExport = useCallback(
    async (options: ExportOptions, saveToVersionLibrary = true): Promise<ExportResult | null> => {
      if (!activeBuffer || !activeProject) {
        setErrorBanner('Open an audio track in the studio before exporting.');
        return null;
      }
      exportAbortRef.current?.abort();
      const abort = new AbortController();
      exportAbortRef.current = abort;

      const startMs = performance.now();
      setExportProgress({
        stage: 'rendering',
        progress: 5,
        message: 'Rendering spatial DSP chain via OfflineAudioContext...',
      });

      try {
        const targetSr = options.sampleRate === 'original' ? activeBuffer.sampleRate : options.sampleRate;
        const { renderedBuffer, monoScore } = await renderAudioOffline(
          activeBuffer,
          dspParams,
          eqConfig,
          targetSr,
          (pct) => {
            setExportProgress({
              stage: 'rendering',
              progress: Math.round(pct * 0.5),
              message: `Processing spatial DSP (${pct}%)`,
            });
          },
          abort.signal,
        );

        const blob = await encodeAudioBuffer(
          renderedBuffer,
          options,
          (p) => {
            const totalPct = 50 + Math.round(p.progress * 0.5);
            const elapsedSec = (performance.now() - startMs) / 1000;
            const estTotal = totalPct > 15 ? (elapsedSec / totalPct) * 100 : undefined;
            setExportProgress({
              stage: 'encoding',
              progress: totalPct,
              message: p.message,
              estimatedSecondsRemaining: estTotal ? Math.max(0, Math.round(estTotal - elapsedSec)) : undefined,
            });
          },
          abort.signal,
        );

        const base = sanitizeFileName(stripExtension(options.fileName || activeProject.title));
        const fullName = `${base}.${options.format}`;

        const result: ExportResult = {
          blob,
          fileName: fullName,
          format: options.format,
          sizeBytes: blob.size,
          sampleRate: renderedBuffer.sampleRate,
          duration: renderedBuffer.duration,
        };

        if (saveToVersionLibrary) {
          const verId = activeVersionId ?? `ver_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const blobKey = `ren_${verId}`;
          const existing = allVersions.find((v) => v.id === verId);
          const profile = getSpatialProfile(profileId);
          const version: ProcessedVersion = {
            id: verId,
            projectId: activeProject.id,
            name: existing?.name ?? `${profile.name} (${intensity}%)`,
            profileId,
            intensity,
            stationaryMode,
            params: { ...dspParams },
            eqConfig: { ...eqConfig, gains: [...eqConfig.gains] },
            createdAt: existing?.createdAt ?? Date.now(),
            updatedAt: Date.now(),
            renderedBlobKey: blobKey,
            renderedSize: blob.size,
            renderedFormat: options.format,
            monoCompatibilityScore: monoScore,
          };
          await saveProcessedVersion(version, blob);
          setActiveVersionId(verId);
          await refreshLibrary();
        }

        setLastExportResult(result);
        setExportProgress({
          stage: 'complete',
          progress: 100,
          message: `Ready: ${fullName}`,
        });
        showToast(`Exported ${fullName}`);
        return result;
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          setExportProgress({
            stage: 'cancelled',
            progress: 0,
            message: 'Export cancelled',
          });
          return null;
        }
        const msg = err instanceof Error ? err.message : 'Export failed.';
        setExportProgress({
          stage: 'error',
          progress: 0,
          message: msg,
        });
        setErrorBanner(msg);
        return null;
      }
    },
    [
      activeBuffer,
      activeProject,
      activeVersionId,
      allVersions,
      dspParams,
      eqConfig,
      intensity,
      profileId,
      refreshLibrary,
      showToast,
      stationaryMode,
    ],
  );

  const cancelExport = useCallback(() => {
    exportAbortRef.current?.abort();
  }, []);

  const updateAppSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      const next = { ...settings, ...partial };
      setSettings(next);
      await saveSettings(next);
      showToast('Preferences saved');
    },
    [settings, showToast],
  );

  const handleClearCache = useCallback(async () => {
    await clearRenderedCache();
    await refreshLibrary();
    showToast('Cleared cached rendered exports (originals preserved)');
  }, [refreshLibrary, showToast]);

  const handleClearLibrary = useCallback(async () => {
    engineRef.current?.stop();
    engineRef.current?.setBuffer(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setActiveBuffer(null);
    setActiveProjectId(null);
    setActiveVersionId(null);
    await clearEntireLibrary();
    await refreshLibrary();
    showToast('Local audio library cleared');
  }, [refreshLibrary, showToast]);

  return {
    activeTab,
    setActiveTab,
    projects,
    allVersions,
    projectVersions,
    customPresets,
    settings,
    storageInfo,
    isLoadingLibrary,
    isDecoding,
    errorBanner,
    setErrorBanner,
    statusToast,
    showToast,
    activeProject,
    activeBuffer,
    activeVersion,
    activeVersionId,
    profileId,
    intensity,
    stationaryMode,
    dspParams,
    eqConfig,
    isPlaying,
    currentTime,
    duration,
    volume,
    setVolume,
    muted,
    setMuted,
    playbackRate,
    setPlaybackRate,
    loop,
    setLoop,
    monitorMode,
    setMonitorMode,
    exportProgress,
    setExportProgress,
    lastExportResult,
    engine: engineRef.current,
    handleUploadFile,
    handleLoadSampleTrack,
    loadProjectIntoStudio,
    togglePlay,
    seekTo,
    selectProfile,
    updateIntensity,
    toggleStationaryMode,
    updateSingleDspParam,
    resetDspToProfile,
    updateEqConfig,
    changeEqBandCount,
    applyEqPreset,
    saveAsVersion,
    loadVersion,
    cycleVersion,
    renameVersion,
    removeVersion,
    renameProject,
    deleteProject,
    downloadOriginalProject,
    downloadRenderedVersion,
    createCustomPreset,
    loadCustomPreset,
    removeCustomPreset,
    runOfflineExport,
    cancelExport,
    updateAppSettings,
    handleClearCache,
    handleClearLibrary,
    refreshStorageEstimate,
  };
}
