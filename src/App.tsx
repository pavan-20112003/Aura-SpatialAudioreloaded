import React from 'react';
import {
  AlertTriangle,
  CloudDownload,
  Download,
  Home,
  Library,
  Settings,
  Sliders,
  Smartphone,
  X,
} from 'lucide-react';
import { useStudioState, type StudioViewTab } from './hooks/useStudioState';
import { AudioPlayer } from './components/AudioPlayer';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { StorageIndicator } from './components/StorageIndicator';
import { HomeView } from './views/HomeView';
import { LibraryView } from './views/LibraryView';
import { StudioView } from './views/StudioView';
import { SystemAudioView } from './views/SystemAudioView';
import { BatchCloudView } from './views/BatchCloudView';
import { ExportView } from './views/ExportView';
import { SettingsView } from './views/SettingsView';
import { getSpatialProfile } from './services/spatialProfiles';

const NAV_ITEMS: { id: StudioViewTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home / Studio', shortLabel: 'Home', icon: Home },
  { id: 'library', label: 'Audio Library', shortLabel: 'Library', icon: Library },
  { id: 'studio', label: 'Processing Studio', shortLabel: 'Studio', icon: Sliders },
  { id: 'system', label: 'System Audio', shortLabel: 'System', icon: Smartphone },
  { id: 'batch', label: 'Files, ZIP & Cloud', shortLabel: 'Batch', icon: CloudDownload },
  { id: 'export', label: 'Export Centre', shortLabel: 'Export', icon: Download },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

const MOBILE_BOTTOM_NAV_ITEMS = NAV_ITEMS.filter((item) => item.id !== 'settings');

function AuraLogoMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 512 512" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="auraLogoGrad" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill="#0d101b" />
      <circle cx="256" cy="256" r="160" stroke="url(#auraLogoGrad)" strokeWidth="22" strokeOpacity="0.45" />
      <path d="M188 286V226M222 316V196M256 340V172M290 316V196M324 286V226" stroke="#f8fafc" strokeWidth="26" strokeLinecap="round" />
    </svg>
  );
}

export default function App() {
  const studio = useStudioState();

  const canvasBgClass =
    studio.settings.theme === 'light'
      ? 'bg-slate-50 text-slate-900'
      : studio.settings.theme === 'midnight'
      ? 'bg-[#090d1a] text-slate-100'
      : 'bg-[#07080d] text-slate-100';

  const activeProfileName = getSpatialProfile(studio.profileId).name;
  const versionLabel = studio.activeVersion
    ? `${studio.activeVersion.name} · ${studio.stationaryMode ? 'Stationary' : 'Motion'}`
    : `${activeProfileName} (${studio.intensity}%) · ${studio.stationaryMode ? 'Stationary' : 'Motion'}`;

  const handleTabChange = (tab: StudioViewTab) => {
    studio.setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className={`min-h-screen flex flex-col md:flex-row ${canvasBgClass}`}>
      {/* Desktop Compact Sidebar */}
      <aside
        aria-label="Primary studio navigation"
        className="hidden md:flex md:w-64 lg:w-68 shrink-0 flex-col justify-between border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0a0d16] p-4 sticky top-0 h-screen"
      >
        <div className="space-y-6">
          {/* Brand Lockup */}
          <div className="flex items-center gap-3 px-2 pt-1">
            <AuraLogoMark />
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              AURA Studio
            </span>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = studio.activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap min-h-[42px] ${
                    isActive
                      ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {studio.activeProject && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#080b14] border border-slate-200 dark:border-slate-800/80 p-3 space-y-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                Loaded Track
              </span>
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {studio.activeProject.title}
              </p>
              <p className="text-[11px] text-blue-600 dark:text-blue-400 truncate">
                {activeProfileName} · {studio.intensity}%
              </p>
            </div>
          )}
        </div>

        <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800/80">
          <PWAInstallButton />
          <StorageIndicator storageInfo={studio.storageInfo} compact />
        </div>
      </aside>

      {/* Mobile Compact Header (<= 56px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] px-3 flex items-center justify-between gap-2 bg-white/90 dark:bg-[#0a0d16]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0">
          <AuraLogoMark />
          <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
            AURA Studio
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => handleTabChange('settings')}
            aria-label="Open studio settings"
            aria-current={studio.activeTab === 'settings' ? 'page' : undefined}
            className={`p-2 rounded-lg min-h-[38px] min-w-[38px] flex items-center justify-center ${
              studio.activeTab === 'settings'
                ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Scrollable Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10 space-y-6">
          {studio.errorBanner && (
            <div
              role="alert"
              className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 flex items-start justify-between gap-3 text-xs text-rose-700 dark:text-rose-200"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <p>{studio.errorBanner}</p>
              </div>
              <button
                type="button"
                onClick={() => studio.setErrorBanner(null)}
                aria-label="Dismiss error"
                className="p-1 text-rose-500 hover:text-rose-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {studio.activeBuffer && studio.activeProject && (studio.activeTab === 'studio' || studio.activeTab === 'export') && (
            <div className="md:hidden">
              <AudioPlayer
                title={studio.activeProject.title}
                versionLabel={versionLabel}
                hasAudio={Boolean(studio.activeBuffer)}
                isPlaying={studio.isPlaying}
                currentTime={studio.currentTime}
                duration={studio.duration}
                volume={studio.volume}
                muted={studio.muted}
                playbackRate={studio.playbackRate}
                loop={studio.loop}
                monitorMode={studio.monitorMode}
                hasMultipleVersions={studio.projectVersions.length > 1}
                onTogglePlay={() => void studio.togglePlay()}
                onSeek={studio.seekTo}
                onVolumeChange={(v) => {
                  studio.setVolume(v);
                  if (v > 0 && studio.muted) studio.setMuted(false);
                }}
                onToggleMute={() => studio.setMuted(!studio.muted)}
                onPlaybackRateChange={studio.setPlaybackRate}
                onToggleLoop={() => studio.setLoop(!studio.loop)}
                onMonitorChange={studio.setMonitorMode}
                onPrevVersion={() => studio.cycleVersion(-1)}
                onNextVersion={() => studio.cycleVersion(1)}
              />
            </div>
          )}

          {studio.activeTab === 'home' && (
            <HomeView
              projects={studio.projects}
              allVersions={studio.allVersions}
              storageInfo={studio.storageInfo}
              isDecoding={studio.isDecoding}
              activeProjectId={studio.activeProject?.id ?? null}
              onUploadFile={(file) => studio.handleUploadFile(file, true)}
              onLoadSample={studio.handleLoadSampleTrack}
              onOpenProject={(id) => studio.loadProjectIntoStudio(id, true)}
              onDeleteProject={studio.deleteProject}
              onNavigate={(tab) => studio.setActiveTab(tab)}
            />
          )}

          {studio.activeTab === 'library' && (
            <LibraryView
              projects={studio.projects}
              allVersions={studio.allVersions}
              storageInfo={studio.storageInfo}
              onOpenProject={(id) => studio.loadProjectIntoStudio(id, true)}
              onRenameProject={studio.renameProject}
              onDeleteProject={studio.deleteProject}
              onDownloadOriginal={studio.downloadOriginalProject}
              onLoadVersionAndOpen={async (projId, ver) => {
                await studio.loadProjectIntoStudio(projId, true);
                await studio.loadVersion(ver);
              }}
              onDeleteVersion={studio.removeVersion}
              onDownloadRenderedVersion={studio.downloadRenderedVersion}
              onNavigateHome={() => studio.setActiveTab('home')}
            />
          )}

          {studio.activeTab === 'studio' && (
            <StudioView
              project={studio.activeProject}
              projectVersions={studio.projectVersions}
              activeVersion={studio.activeVersion}
              profileId={studio.profileId}
              intensity={studio.intensity}
              stationaryMode={studio.stationaryMode}
              dspParams={studio.dspParams}
              eqConfig={studio.eqConfig}
              customPresets={studio.customPresets}
              audioPresetsLibrary={studio.audioPresetsLibrary}
              engine={studio.engine}
              isPlaying={studio.isPlaying}
              currentTime={studio.currentTime}
              duration={studio.duration}
              monitorMode={studio.monitorMode}
              onSeek={studio.seekTo}
              onSelectProfile={studio.selectProfile}
              onIntensityChange={studio.updateIntensity}
              onToggleStationary={studio.toggleStationaryMode}
              onResetProfile={studio.resetDspToProfile}
              onChangeParam={studio.updateSingleDspParam}
              onUpdateEq={studio.updateEqConfig}
              onResetEq={studio.resetEqConfig}
              onChangeEqBandCount={studio.changeEqBandCount}
              onApplyEqPreset={studio.applyEqPreset}
              onSavePreset={studio.createCustomPreset}
              onLoadPreset={studio.loadCustomPreset}
              onRenamePreset={studio.renameCustomPreset}
              onUpdatePresetFromCurrent={studio.updateCustomPresetFromCurrent}
              onDeletePreset={studio.removeCustomPreset}
              onSaveVersion={studio.saveAsVersion}
              onLoadVersion={studio.loadVersion}
              onRenameVersion={studio.renameVersion}
              onDeleteVersion={studio.removeVersion}
              onGoToExport={() => studio.setActiveTab('export')}
              onGoHome={() => studio.setActiveTab('home')}
              onLoadSample={studio.handleLoadSampleTrack}
            />
          )}

          {studio.activeTab === 'system' && (
            <SystemAudioView
              detectedOutputDevice={studio.detectedOutputDevice}
              compatibility={studio.systemCompatibility}
              isInspecting={studio.isInspectingSystemAudio}
              activeDeviceProfileId={studio.activeDeviceProfileId}
              activeDeviceProfile={studio.activeDeviceProfile}
              customDeviceProfile={studio.customDeviceProfile}
              activeProject={studio.activeProject}
              auraPlayerDspEnabled={studio.monitorMode === 'B'}
              onRefreshCompatibility={studio.refreshSystemAudioStatus}
              onSelectDeviceProfile={studio.selectDeviceProfile}
              onUpdateCustomDeviceProfile={studio.updateCustomDeviceProfile}
              onToggleAuraPlayerDsp={(enabled) => studio.setMonitorMode(enabled ? 'B' : 'A')}
              onOpenStudio={() => handleTabChange('studio')}
              onLoadSample={studio.handleLoadSampleTrack}
              onNotify={studio.showToast}
            />
          )}

          {studio.activeTab === 'batch' && (
            <BatchCloudView
              defaultProfileId={studio.settings.defaultProfileId}
              defaultIntensity={studio.settings.defaultIntensity}
              defaultStationaryMode={studio.settings.defaultStationaryMode}
              defaultExportFormat={studio.settings.defaultExportFormat}
              defaultSampleRate={studio.settings.defaultSampleRate}
              onNotify={studio.showToast}
            />
          )}

          {studio.activeTab === 'export' && (
            <ExportView
              project={studio.activeProject}
              profileId={studio.profileId}
              defaultFormat={studio.settings.defaultExportFormat}
              defaultSampleRate={studio.settings.defaultSampleRate}
              progress={studio.exportProgress}
              lastResult={studio.lastExportResult}
              onStartExport={studio.runOfflineExport}
              onCancelExport={studio.cancelExport}
              onGoToStudio={() => studio.setActiveTab('studio')}
              onResetProgress={() =>
                studio.setExportProgress({ stage: 'idle', progress: 0, message: '' })
              }
            />
          )}

          {studio.activeTab === 'settings' && (
            <SettingsView
              settings={studio.settings}
              storageInfo={studio.storageInfo}
              onUpdateSettings={studio.updateAppSettings}
              onClearCache={studio.handleClearCache}
              onClearLibrary={studio.handleClearLibrary}
            />
          )}
        </main>

        {/* Desktop Docked Sticky Transport Bar */}
        {studio.activeBuffer && studio.activeProject && (
          <div className="hidden md:block sticky bottom-0 z-30 border-t border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#0a0d16]/95 backdrop-blur-md">
            <div className="max-w-6xl mx-auto">
              <AudioPlayer
                title={studio.activeProject.title}
                versionLabel={versionLabel}
                hasAudio={Boolean(studio.activeBuffer)}
                isPlaying={studio.isPlaying}
                currentTime={studio.currentTime}
                duration={studio.duration}
                volume={studio.volume}
                muted={studio.muted}
                playbackRate={studio.playbackRate}
                loop={studio.loop}
                monitorMode={studio.monitorMode}
                hasMultipleVersions={studio.projectVersions.length > 1}
                onTogglePlay={() => void studio.togglePlay()}
                onSeek={studio.seekTo}
                onVolumeChange={(v) => {
                  studio.setVolume(v);
                  if (v > 0 && studio.muted) studio.setMuted(false);
                }}
                onToggleMute={() => studio.setMuted(!studio.muted)}
                onPlaybackRateChange={studio.setPlaybackRate}
                onToggleLoop={() => studio.setLoop(!studio.loop)}
                onMonitorChange={studio.setMonitorMode}
                onPrevVersion={() => studio.cycleVersion(-1)}
                onNextVersion={() => studio.cycleVersion(1)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar (<= 64px) */}
      <nav
        aria-label="Mobile studio navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0a0d16]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/80 grid grid-cols-6 items-center h-16 pb-safe"
      >
        {MOBILE_BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = studio.activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors ${
                isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[10px] font-medium mt-1">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Non-intrusive Centered Status Toast */}
      {studio.statusToast && (
        <div
          role="status"
          className="fixed top-14 md:top-3 left-1/2 -translate-x-1/2 md:left-[calc(50%+8rem)] z-50 pointer-events-none rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700 px-4 py-2 text-xs font-medium text-white shadow-xl whitespace-nowrap"
        >
          {studio.statusToast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
