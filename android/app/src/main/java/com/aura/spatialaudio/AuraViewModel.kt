package com.aura.spatialaudio

import android.app.Application
import android.content.ComponentName
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.aura.spatialaudio.data.*
import com.aura.spatialaudio.dsp.*
import com.aura.spatialaudio.library.*
import com.aura.spatialaudio.player.AuraMediaService
import com.aura.spatialaudio.player.QueueTransform
import com.aura.spatialaudio.system.*
import com.google.common.util.concurrent.ListenableFuture
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

enum class AuraDestination(val label: String) {
    HOME("Home"),
    LIBRARY("Library"),
    PLAYER("Player"),
    AUDIO("Audio")
}

enum class AudioStudioSubTab(val label: String) {
    SPATIAL("Spatial Audio"),
    EQUALIZER("Equalizer & Presets"),
    DEVICES("Devices")
}

data class AuraUiState(
    val activeDestination: AuraDestination = AuraDestination.HOME,
    val activeAudioSubTab: AudioStudioSubTab = AudioStudioSubTab.SPATIAL,
    val showSettingsScreen: Boolean = false,
    val hasMediaPermission: Boolean = false,
    val isScanningLibrary: Boolean = false,
    val allSongs: List<SongItem> = emptyList(),
    val albums: List<AlbumItem> = emptyList(),
    val artists: List<ArtistItem> = emptyList(),
    val folders: List<FolderItem> = emptyList(),
    val playlists: List<UserPlaylist> = emptyList(),
    val favoriteIds: Set<Long> = emptySet(),
    val recentlyPlayedIds: List<Long> = emptyList(),
    val searchQuery: String = "",
    val sortOrder: LibrarySortOrder = LibrarySortOrder.DATE_ADDED_DESC,
    val activeLibraryTab: LibraryTab = LibraryTab.SONGS,

    // Playback & Queue state
    val queue: List<SongItem> = emptyList(),
    val currentQueueIndex: Int = -1,
    val isPlaying: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val shuffleEnabled: Boolean = false,
    val repeatMode: RepeatModePreference = RepeatModePreference.OFF,

    // Spatial & EQ & Preset state
    val dspEnabled: Boolean = true,
    val activeSpatialProfileId: String = "natural",
    val spatialIntensity: Float = 75f,
    val stationaryMode: Boolean = true,
    val motionDirection: MotionDirection = MotionDirection.PING_PONG,
    val dspParams: DspParams = SpatialProfiles.interpolate("natural", 75f, true),
    val eqConfig: EqConfig = EqConfig(),
    val activePresetId: String? = "builtin_balanced",
    val activePresetName: String = "Balanced",
    val presets: List<AudioPreset> = emptyList(),

    // Device profile & System inspection state
    val activeDeviceProfileId: DeviceProfileId = DeviceProfileId.WIRED_HEADPHONES,
    val customDeviceProfile: DeviceProfile = DeviceProfile(DeviceProfileId.CUSTOM, 0f, 0f, 0f, 1.0f),
    val systemInspection: SystemAudioInspectionResult? = null,
    val experimentalSessionEnabled: Boolean = false,
    val experimentalSessionStatus: ExperimentalSessionAttachStatus = ExperimentalSessionAttachStatus.DISABLED,
    val experimentalSessionDetail: String = "Off by default.",

    // App Settings
    val settings: AuraAppSettings = AuraAppSettings()
) {
    val currentSong: SongItem?
        get() = queue.getOrNull(currentQueueIndex)

    val favoriteSongs: List<SongItem>
        get() = allSongs.filter { favoriteIds.contains(it.id) }

    val recentlyPlayedSongs: List<SongItem>
        get() {
            val map = allSongs.associateBy { it.id }
            return recentlyPlayedIds.mapNotNull { map[it] }
        }

    val recentlyAddedSongs: List<SongItem>
        get() = allSongs.sortedByDescending { it.dateAddedSec }.take(20)
}

class AuraViewModel(application: Application) : AndroidViewModel(application) {

    private val musicRepo = MediaStoreMusicRepository(application)
    private val stateRepo = MusicLibraryStateRepository(application)
    private val presetRepo = PresetRepository(application)
    private val deviceRepo = DeviceProfileManager(application)
    private val settingsRepo = AppSettingsRepository(application)
    private val systemInspector = SystemAudioInspector(application)
    private val externalSessionController = ExternalSessionEffectController()

    private val _uiState = MutableStateFlow(AuraUiState())
    val uiState: StateFlow<AuraUiState> = _uiState.asStateFlow()

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null
    private var positionTickerJob: Job? = null

    private val deviceCallback = systemInspector.registerDeviceCallback {
        refreshSystemInspection(autoMatchIfEnabled = true)
    }

    private val externalSessionListener: (ExternalAudioSessionSnapshot?) -> Unit = { snapshot ->
        val cur = _uiState.value
        val devProfile = deviceRepo.resolveProfile(cur.activeDeviceProfileId)
        externalSessionController.onExternalSessionChanged(snapshot, cur.eqConfig, devProfile)
        _uiState.update {
            it.copy(
                experimentalSessionStatus = externalSessionController.lastStatus,
                experimentalSessionDetail = externalSessionController.lastDetailMessage,
                systemInspection = systemInspector.inspect()
            )
        }
    }

    init {
        AudioEffectSessionReceiver.addSessionListener(externalSessionListener)
        loadInitialState()
        connectMediaController()
    }

    private fun loadInitialState() {
        val savedSettings = settingsRepo.loadSettings()
        val allPresets = presetRepo.loadAllPresets()
        val defaultPreset = allPresets.find { it.id == savedSettings.defaultEqPresetId } ?: allPresets.firstOrNull()
        val activeDevId = if (savedSettings.autoMatchOutputDevice) {
            systemInspector.inspect().recommendedProfileId
        } else {
            deviceRepo.loadActiveProfileId()
        }
        val spatialParams = SpatialProfiles.interpolate(
            profileId = savedSettings.defaultSpatialProfileId,
            intensityPercent = savedSettings.defaultSpatialIntensity,
            stationaryMode = savedSettings.defaultStationaryMode,
            direction = savedSettings.defaultMotionDirection
        )

        val initialEq = defaultPreset?.eqConfig ?: EqConfig()
        val initialInspection = systemInspector.inspect()

        _uiState.update {
            it.copy(
                hasMediaPermission = musicRepo.hasAudioPermission(),
                favoriteIds = stateRepo.loadFavoriteIds(),
                recentlyPlayedIds = stateRepo.loadRecentlyPlayedIds(),
                playlists = stateRepo.loadPlaylists(),
                shuffleEnabled = stateRepo.loadShuffleEnabled(),
                repeatMode = stateRepo.loadRepeatMode(),
                activeSpatialProfileId = savedSettings.defaultSpatialProfileId,
                spatialIntensity = savedSettings.defaultSpatialIntensity,
                stationaryMode = savedSettings.defaultStationaryMode,
                motionDirection = savedSettings.defaultMotionDirection,
                dspParams = spatialParams,
                eqConfig = initialEq,
                activePresetId = defaultPreset?.id,
                activePresetName = defaultPreset?.name ?: "Custom",
                presets = allPresets,
                activeDeviceProfileId = activeDevId,
                customDeviceProfile = deviceRepo.getCustomProfile(),
                systemInspection = initialInspection,
                settings = savedSettings
            )
        }
        syncDspEngine()

        if (musicRepo.hasAudioPermission()) {
            scanLibrary()
        }
    }

    private fun connectMediaController() {
        val app = getApplication<Application>()
        val token = SessionToken(app, ComponentName(app, AuraMediaService::class.java))
        val future = MediaController.Builder(app, token).buildAsync()
        controllerFuture = future
        future.addListener(
            {
                runCatching {
                    val controller = future.get()
                    mediaController = controller
                    controller.shuffleModeEnabled = _uiState.value.shuffleEnabled
                    controller.repeatMode = toMedia3RepeatMode(_uiState.value.repeatMode)
                    attachPlayerListener(controller)
                    syncFromController(controller)
                }
            },
            ContextCompat.getMainExecutor(app)
        )
    }

    private fun attachPlayerListener(player: Player) {
        player.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                _uiState.update { it.copy(isPlaying = isPlaying) }
                if (isPlaying) startPositionTicker() else stopPositionTicker()
            }

            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                syncFromController(player)
                val idx = player.currentMediaItemIndex
                val song = _uiState.value.queue.getOrNull(idx)
                if (song != null && song.id > 0L) {
                    val recent = stateRepo.recordPlayedSong(song.id)
                    _uiState.update { it.copy(recentlyPlayedIds = recent) }
                }
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                syncFromController(player)
            }

            override fun onShuffleModeEnabledChanged(shuffleModeEnabled: Boolean) {
                stateRepo.saveShuffleEnabled(shuffleModeEnabled)
                _uiState.update { it.copy(shuffleEnabled = shuffleModeEnabled) }
            }

            override fun onRepeatModeChanged(repeatMode: Int) {
                val mapped = fromMedia3RepeatMode(repeatMode)
                stateRepo.saveRepeatMode(mapped)
                _uiState.update { it.copy(repeatMode = mapped) }
            }
        })
    }

    private fun syncFromController(player: Player) {
        val idx = player.currentMediaItemIndex
        val pos = player.currentPosition.coerceAtLeast(0L)
        val dur = player.duration.takeIf { it > 0L } ?: (_uiState.value.queue.getOrNull(idx)?.durationMs ?: 0L)
        _uiState.update {
            it.copy(
                currentQueueIndex = if (idx in it.queue.indices) idx else it.currentQueueIndex,
                positionMs = pos,
                durationMs = dur,
                isPlaying = player.isPlaying
            )
        }
    }

    private fun startPositionTicker() {
        positionTickerJob?.cancel()
        positionTickerJob = viewModelScope.launch {
            while (isActive) {
                val p = mediaController
                if (p != null) {
                    val pos = p.currentPosition.coerceAtLeast(0L)
                    val dur = p.duration.takeIf { it > 0L } ?: _uiState.value.durationMs
                    _uiState.update { it.copy(positionMs = pos, durationMs = dur) }
                }
                delay(250L)
            }
        }
    }

    private fun stopPositionTicker() {
        positionTickerJob?.cancel()
        positionTickerJob = null
    }

    // --- Navigation ---
    fun navigateTo(destination: AuraDestination) {
        _uiState.update { it.copy(activeDestination = destination, showSettingsScreen = false) }
    }

    fun selectAudioSubTab(subTab: AudioStudioSubTab) {
        _uiState.update {
            it.copy(
                activeDestination = AuraDestination.AUDIO,
                activeAudioSubTab = subTab,
                showSettingsScreen = false
            )
        }
    }

    fun openSettings(open: Boolean) {
        _uiState.update { it.copy(showSettingsScreen = open) }
    }

    // --- Library & Permissions ---
    fun requiredAudioPermission(): String = musicRepo.requiredAudioPermission()

    fun onPermissionResult(granted: Boolean) {
        _uiState.update { it.copy(hasMediaPermission = granted || musicRepo.hasAudioPermission()) }
        if (_uiState.value.hasMediaPermission) {
            scanLibrary()
        }
    }

    fun scanLibrary() {
        viewModelScope.launch {
            _uiState.update { it.copy(isScanningLibrary = true) }
            val minMs = _uiState.value.settings.minTrackDurationSec * 1000L
            val songs = musicRepo.scanDeviceMusic(minMs)
            _uiState.update {
                it.copy(
                    hasMediaPermission = musicRepo.hasAudioPermission(),
                    isScanningLibrary = false,
                    allSongs = songs,
                    albums = MusicLibraryHelper.groupAlbums(songs),
                    artists = MusicLibraryHelper.groupArtists(songs),
                    folders = MusicLibraryHelper.groupFolders(songs)
                )
            }
        }
    }

    fun setSearchQuery(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun setSortOrder(order: LibrarySortOrder) {
        _uiState.update { it.copy(sortOrder = order) }
    }

    fun setLibraryTab(tab: LibraryTab) {
        _uiState.update { it.copy(activeLibraryTab = tab) }
    }

    // --- Favorites & Playlists ---
    fun toggleFavorite(songId: Long) {
        val next = stateRepo.toggleFavorite(songId)
        _uiState.update { it.copy(favoriteIds = next) }
    }

    fun createPlaylist(name: String, initialSongIds: List<Long> = emptyList()) {
        val next = stateRepo.createPlaylist(name, initialSongIds)
        _uiState.update { it.copy(playlists = next) }
    }

    fun renamePlaylist(playlistId: String, newName: String) {
        val next = stateRepo.renamePlaylist(playlistId, newName)
        _uiState.update { it.copy(playlists = next) }
    }

    fun deletePlaylist(playlistId: String) {
        val next = stateRepo.deletePlaylist(playlistId)
        _uiState.update { it.copy(playlists = next) }
    }

    fun addSongToPlaylist(playlistId: String, songId: Long) {
        val next = stateRepo.addSongToPlaylist(playlistId, songId)
        _uiState.update { it.copy(playlists = next) }
    }

    fun removeSongFromPlaylist(playlistId: String, songId: Long) {
        val next = stateRepo.removeSongFromPlaylist(playlistId, songId)
        _uiState.update { it.copy(playlists = next) }
    }

    // --- Playback & Queue ---
    fun playSongs(songs: List<SongItem>, startIndex: Int = 0, openPlayerScreen: Boolean = false) {
        if (songs.isEmpty()) return
        val safeIdx = startIndex.coerceIn(0, songs.lastIndex)
        val controller = mediaController
        val mediaItems = songs.map { it.toMediaItem() }

        _uiState.update {
            it.copy(
                queue = songs,
                currentQueueIndex = safeIdx,
                activeDestination = if (openPlayerScreen) AuraDestination.PLAYER else it.activeDestination,
                showSettingsScreen = if (openPlayerScreen) false else it.showSettingsScreen
            )
        }

        val currentSong = songs[safeIdx]
        if (currentSong.id > 0L) {
            val recent = stateRepo.recordPlayedSong(currentSong.id)
            _uiState.update { it.copy(recentlyPlayedIds = recent) }
        }

        if (controller != null) {
            controller.setMediaItems(mediaItems, safeIdx, 0L)
            controller.prepare()
            controller.play()
        }
    }

    fun playPickedUri(uri: Uri, displayTitle: String) {
        val adHocSong = SongItem(
            id = -System.currentTimeMillis(),
            contentUriString = uri.toString(),
            title = displayTitle,
            artist = "Local File",
            album = "Device Storage",
            albumId = -1L,
            albumArtUriString = null,
            durationMs = 0L,
            folderPath = "",
            folderName = "Device Storage",
            dateAddedSec = System.currentTimeMillis() / 1000L,
            mimeType = "audio/*",
            sizeBytes = 0L
        )
        playSongs(listOf(adHocSong), 0, openPlayerScreen = true)
    }

    fun togglePlayPause() {
        val p = mediaController ?: return
        if (p.isPlaying) {
            p.pause()
        } else {
            if (p.playbackState == Player.STATE_IDLE && _uiState.value.queue.isNotEmpty()) {
                val idx = _uiState.value.currentQueueIndex.coerceAtLeast(0)
                p.setMediaItems(_uiState.value.queue.map { it.toMediaItem() }, idx, _uiState.value.positionMs)
                p.prepare()
            }
            p.play()
        }
    }

    fun seekTo(positionMs: Long) {
        mediaController?.seekTo(positionMs.coerceAtLeast(0L))
        _uiState.update { it.copy(positionMs = positionMs.coerceAtLeast(0L)) }
    }

    fun skipNext() {
        mediaController?.seekToNextMediaItem()
    }

    fun skipPrevious() {
        val p = mediaController ?: return
        if (p.currentPosition > 3_500L) {
            p.seekTo(0L)
        } else {
            p.seekToPreviousMediaItem()
        }
    }

    fun toggleShuffle() {
        val p = mediaController
        val next = !_uiState.value.shuffleEnabled
        stateRepo.saveShuffleEnabled(next)
        _uiState.update { it.copy(shuffleEnabled = next) }
        if (p != null) p.shuffleModeEnabled = next
    }

    fun cycleRepeatMode() {
        val next = when (_uiState.value.repeatMode) {
            RepeatModePreference.OFF -> RepeatModePreference.ALL
            RepeatModePreference.ALL -> RepeatModePreference.ONE
            RepeatModePreference.ONE -> RepeatModePreference.OFF
        }
        stateRepo.saveRepeatMode(next)
        _uiState.update { it.copy(repeatMode = next) }
        mediaController?.repeatMode = toMedia3RepeatMode(next)
    }

    fun playNext(song: SongItem) {
        val cur = _uiState.value
        if (cur.queue.isEmpty()) {
            playSongs(listOf(song), 0)
            return
        }
        val (snapshot, insertIdx) = QueueTransform.insertPlayNext(cur.queue, cur.currentQueueIndex, song)
        _uiState.update { it.copy(queue = snapshot.items, currentQueueIndex = snapshot.currentIndex) }
        mediaController?.addMediaItem(insertIdx, song.toMediaItem())
    }

    fun addToQueue(song: SongItem) {
        val cur = _uiState.value
        if (cur.queue.isEmpty()) {
            playSongs(listOf(song), 0)
            return
        }
        val nextQueue = cur.queue + song
        _uiState.update { it.copy(queue = nextQueue) }
        mediaController?.addMediaItem(song.toMediaItem())
    }

    fun moveQueueItem(fromIndex: Int, toIndex: Int) {
        val cur = _uiState.value
        val snapshot = QueueTransform.moveItem(cur.queue, cur.currentQueueIndex, fromIndex, toIndex)
        _uiState.update { it.copy(queue = snapshot.items, currentQueueIndex = snapshot.currentIndex) }
        mediaController?.moveMediaItem(fromIndex, toIndex)
    }

    fun removeQueueItem(index: Int) {
        val cur = _uiState.value
        val snapshot = QueueTransform.removeItem(cur.queue, cur.currentQueueIndex, index)
        _uiState.update { it.copy(queue = snapshot.items, currentQueueIndex = snapshot.currentIndex) }
        mediaController?.removeMediaItem(index)
    }

    fun jumpToQueueIndex(index: Int) {
        val cur = _uiState.value
        if (index !in cur.queue.indices) return
        _uiState.update { it.copy(currentQueueIndex = index) }
        mediaController?.seekTo(index, 0L)
        mediaController?.play()
    }

    // --- Spatial Audio & EQ & Presets (Immediate Real-Time Engine Updates) ---
    fun toggleDspEnabled(enabled: Boolean) {
        _uiState.update { it.copy(dspEnabled = enabled) }
        syncDspEngine()
    }

    fun selectSpatialProfile(profileId: String) {
        val cur = _uiState.value
        val nextParams = SpatialProfiles.interpolate(
            profileId = profileId,
            intensityPercent = cur.spatialIntensity,
            stationaryMode = cur.stationaryMode,
            direction = cur.motionDirection
        )
        _uiState.update {
            it.copy(
                activeSpatialProfileId = profileId,
                dspParams = nextParams
            )
        }
        syncDspEngine()
    }

    fun setSpatialIntensity(intensity: Float) {
        val cur = _uiState.value
        val clamped = intensity.coerceIn(0f, 100f)
        val nextParams = SpatialProfiles.interpolate(
            profileId = cur.activeSpatialProfileId,
            intensityPercent = clamped,
            stationaryMode = cur.stationaryMode,
            direction = cur.motionDirection
        )
        _uiState.update { it.copy(spatialIntensity = clamped, dspParams = nextParams) }
        syncDspEngine()
    }

    fun setStationaryMode(stationary: Boolean) {
        val cur = _uiState.value
        val nextParams = SpatialProfiles.interpolate(
            profileId = cur.activeSpatialProfileId,
            intensityPercent = cur.spatialIntensity,
            stationaryMode = stationary,
            direction = cur.motionDirection
        )
        _uiState.update { it.copy(stationaryMode = stationary, dspParams = nextParams) }
        syncDspEngine()
    }

    fun setMotionDirection(direction: MotionDirection) {
        val cur = _uiState.value
        val nextParams = SpatialProfiles.interpolate(
            profileId = cur.activeSpatialProfileId,
            intensityPercent = cur.spatialIntensity,
            stationaryMode = cur.stationaryMode,
            direction = direction
        )
        _uiState.update { it.copy(motionDirection = direction, dspParams = nextParams) }
        syncDspEngine()
    }

    fun updateEqConfig(nextEq: EqConfig) {
        _uiState.update { it.copy(eqConfig = nextEq) }
        syncDspEngine()
    }

    fun changeEqBandCount(bandCount: EqBandCount) {
        val curEq = _uiState.value.eqConfig
        if (curEq.bandCount == bandCount) return
        val resampled = resampleBandGains(curEq.bandGainsDb, bandCount.count)
        updateEqConfig(curEq.copy(bandCount = bandCount, bandGainsDb = resampled))
    }

    fun resetEq() {
        val curEq = _uiState.value.eqConfig
        updateEqConfig(
            EqConfig(
                enabled = curEq.enabled,
                bandCount = curEq.bandCount,
                bandGainsDb = List(curEq.bandCount.count) { 0f },
                limiterEnabled = curEq.limiterEnabled
            )
        )
    }

    fun applyPreset(preset: AudioPreset) {
        val isMotion = preset.params.motionEnabled
        _uiState.update {
            it.copy(
                dspParams = preset.params,
                stationaryMode = !isMotion,
                motionDirection = preset.params.motionDirection,
                eqConfig = preset.eqConfig,
                activePresetId = preset.id,
                activePresetName = preset.name
            )
        }
        syncDspEngine()
    }

    fun saveNewCustomPreset(name: String) {
        val cur = _uiState.value
        val created = AudioPreset(
            id = "user_${System.currentTimeMillis()}",
            name = name.trim(),
            description = "Saved EQ & spatial curve",
            params = cur.dspParams,
            eqConfig = cur.eqConfig,
            isBuiltIn = false
        )
        presetRepo.saveCustomPreset(created)
        _uiState.update {
            it.copy(
                presets = presetRepo.loadAllPresets(),
                activePresetId = created.id,
                activePresetName = created.name
            )
        }
    }

    fun overwritePresetWithCurrent(presetId: String) {
        val cur = _uiState.value
        val target = cur.presets.find { it.id == presetId } ?: return
        val updated = target.copy(params = cur.dspParams, eqConfig = cur.eqConfig)
        presetRepo.saveCustomPreset(updated)
        _uiState.update {
            it.copy(
                presets = presetRepo.loadAllPresets(),
                activePresetId = updated.id,
                activePresetName = updated.name
            )
        }
    }

    fun renameCustomPreset(presetId: String, newName: String) {
        presetRepo.renameCustomPreset(presetId, newName)
        val refreshed = presetRepo.loadAllPresets()
        _uiState.update { state ->
            val activeName = if (state.activePresetId == presetId) newName.trim() else state.activePresetName
            state.copy(presets = refreshed, activePresetName = activeName)
        }
    }

    fun deleteCustomPreset(presetId: String) {
        presetRepo.deleteCustomPreset(presetId)
        val refreshed = presetRepo.loadAllPresets()
        _uiState.update { state ->
            val fallback = if (state.activePresetId == presetId) refreshed.firstOrNull() else null
            state.copy(
                presets = refreshed,
                activePresetId = fallback?.id ?: state.activePresetId,
                activePresetName = fallback?.name ?: state.activePresetName
            )
        }
    }

    fun restoreBuiltInPresets() {
        presetRepo.restoreBuiltInPresets()
        val refreshed = presetRepo.loadAllPresets()
        _uiState.update { it.copy(presets = refreshed) }
    }

    // --- Device Profiles & System Audio ---
    fun selectDeviceProfile(id: DeviceProfileId) {
        deviceRepo.saveActiveProfileId(id)
        _uiState.update { it.copy(activeDeviceProfileId = id) }
        syncDspEngine()
    }

    fun updateCustomDeviceProfile(profile: DeviceProfile) {
        deviceRepo.saveCustomProfile(profile)
        _uiState.update {
            it.copy(
                activeDeviceProfileId = DeviceProfileId.CUSTOM,
                customDeviceProfile = profile
            )
        }
        syncDspEngine()
    }

    fun refreshSystemInspection(autoMatchIfEnabled: Boolean = false) {
        val inspection = systemInspector.inspect()
        _uiState.update { state ->
            val nextDeviceId = if (autoMatchIfEnabled && state.settings.autoMatchOutputDevice) {
                deviceRepo.saveActiveProfileId(inspection.recommendedProfileId)
                inspection.recommendedProfileId
            } else {
                state.activeDeviceProfileId
            }
            state.copy(
                systemInspection = inspection,
                activeDeviceProfileId = nextDeviceId
            )
        }
        syncDspEngine()
    }

    fun toggleExperimentalSession(enabled: Boolean) {
        val cur = _uiState.value
        val devProfile = deviceRepo.resolveProfile(cur.activeDeviceProfileId)
        externalSessionController.setExperimentalEnabled(
            enabled = enabled,
            activeSession = AudioEffectSessionReceiver.activeSessionSnapshot,
            eqConfig = cur.eqConfig,
            deviceProfile = devProfile
        )
        _uiState.update {
            it.copy(
                experimentalSessionEnabled = enabled,
                experimentalSessionStatus = externalSessionController.lastStatus,
                experimentalSessionDetail = externalSessionController.lastDetailMessage
            )
        }
    }

    fun openDeviceSoundSettings(): Boolean = systemInspector.openDeviceSoundSettings()

    // --- App Settings ---
    fun updateSettings(next: AuraAppSettings) {
        val prevMinSec = _uiState.value.settings.minTrackDurationSec
        settingsRepo.saveSettings(next)
        _uiState.update { it.copy(settings = next) }
        if (next.minTrackDurationSec != prevMinSec && _uiState.value.hasMediaPermission) {
            scanLibrary()
        }
    }

    private fun syncDspEngine() {
        val cur = _uiState.value
        val devProfile = if (cur.activeDeviceProfileId == DeviceProfileId.CUSTOM) {
            cur.customDeviceProfile
        } else {
            deviceRepo.resolveProfile(cur.activeDeviceProfileId)
        }
        AuraDspCoordinator.applyState(
            params = cur.dspParams,
            eq = cur.eqConfig,
            profile = devProfile,
            isEnabled = cur.dspEnabled
        )
        if (cur.experimentalSessionEnabled) {
            externalSessionController.updateParameters(cur.eqConfig, devProfile)
        }
    }

    override fun onCleared() {
        stopPositionTicker()
        AudioEffectSessionReceiver.removeSessionListener(externalSessionListener)
        systemInspector.unregisterDeviceCallback(deviceCallback)
        externalSessionController.release()
        controllerFuture?.let { MediaController.releaseFuture(it) }
        super.onCleared()
    }

    private fun SongItem.toMediaItem(): MediaItem {
        val metaBuilder = MediaMetadata.Builder()
            .setTitle(title)
            .setArtist(artist)
            .setAlbumTitle(album)
        if (!albumArtUriString.isNullOrBlank()) {
            metaBuilder.setArtworkUri(Uri.parse(albumArtUriString))
        }
        return MediaItem.Builder()
            .setMediaId(id.toString())
            .setUri(Uri.parse(contentUriString))
            .setMediaMetadata(metaBuilder.build())
            .build()
    }

    companion object {
        fun resampleBandGains(source: List<Float>, targetCount: Int): List<Float> {
            if (source.isEmpty()) return List(targetCount) { 0f }
            if (source.size == targetCount) return source
            return List(targetCount) { idx ->
                val pos = if (targetCount <= 1) 0f else (idx.toFloat() / (targetCount - 1)) * (source.size - 1)
                val low = pos.toInt().coerceIn(0, source.lastIndex)
                val high = (low + 1).coerceIn(0, source.lastIndex)
                val frac = pos - low
                source[low] + (source[high] - source[low]) * frac
            }
        }

        private fun toMedia3RepeatMode(pref: RepeatModePreference): Int = when (pref) {
            RepeatModePreference.OFF -> Player.REPEAT_MODE_OFF
            RepeatModePreference.ALL -> Player.REPEAT_MODE_ALL
            RepeatModePreference.ONE -> Player.REPEAT_MODE_ONE
        }

        private fun fromMedia3RepeatMode(mode: Int): RepeatModePreference = when (mode) {
            Player.REPEAT_MODE_ALL -> RepeatModePreference.ALL
            Player.REPEAT_MODE_ONE -> RepeatModePreference.ONE
            else -> RepeatModePreference.OFF
        }
    }
}
