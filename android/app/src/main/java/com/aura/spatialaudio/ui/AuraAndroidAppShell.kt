package com.aura.spatialaudio.ui

import android.net.Uri
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.aura.spatialaudio.*
import com.aura.spatialaudio.dsp.SpatialProfiles
import com.aura.spatialaudio.library.SongItem
import com.aura.spatialaudio.ui.components.AuraMiniPlayer
import com.aura.spatialaudio.ui.screens.*
import com.aura.spatialaudio.ui.theme.AuraTheme

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AuraAndroidAppShell(
    viewModel: AuraViewModel,
    state: AuraUiState,
    onRequestMediaPermission: () -> Unit,
    onPickSingleAudioFile: () -> Unit,
    onOpenDeviceSoundSettings: () -> Unit
) {
    var playlistPickerSong by remember { mutableStateOf<SongItem?>(null) }
    var newPlaylistDraft by remember { mutableStateOf("") }

    AuraTheme(
        themeMode = state.settings.themeMode,
        dynamicColor = state.settings.dynamicColorEnabled
    ) {
        if (state.showSettingsScreen) {
            SettingsScreen(
                state = state,
                onBack = { viewModel.openSettings(false) },
                onUpdateSettings = viewModel::updateSettings,
                onRescanLibrary = viewModel::scanLibrary,
                onRefreshSystemInspection = { viewModel.refreshSystemInspection(false) },
                onOpenDeviceSoundSettings = onOpenDeviceSoundSettings,
                onToggleExperimentalSession = viewModel::toggleExperimentalSession
            )
            return@AuraTheme
        }

        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Text(
                            text = when (state.activeDestination) {
                                AuraDestination.HOME -> "AURA"
                                AuraDestination.LIBRARY -> "Library"
                                AuraDestination.PLAYER -> "Now Playing"
                                AuraDestination.AUDIO -> "Audio Studio"
                            }
                        )
                    },
                    actions = {
                        IconButton(onClick = onPickSingleAudioFile) {
                            Icon(Icons.Default.AudioFile, contentDescription = "Open local audio file")
                        }
                        IconButton(onClick = { viewModel.openSettings(true) }) {
                            Icon(Icons.Default.Settings, contentDescription = "Settings")
                        }
                    }
                )
            },
            bottomBar = {
                Column {
                    val curSong = state.currentSong
                    if (curSong != null && state.activeDestination != AuraDestination.PLAYER) {
                        val activeSpatialName =
                            SpatialProfiles.ALL_13.find { it.id == state.activeSpatialProfileId }?.name ?: "Spatial"
                        val badge = if (state.dspEnabled) activeSpatialName else "Original"
                        val progress = if (state.durationMs > 0L) {
                            state.positionMs.toFloat() / state.durationMs.toFloat()
                        } else 0f

                        AuraMiniPlayer(
                            song = curSong,
                            isPlaying = state.isPlaying,
                            spatialBadge = badge,
                            progressFraction = progress,
                            onOpenPlayer = { viewModel.navigateTo(AuraDestination.PLAYER) },
                            onTogglePlayPause = viewModel::togglePlayPause,
                            onSkipNext = viewModel::skipNext
                        )
                    }

                    NavigationBar {
                        NavigationBarItem(
                            selected = state.activeDestination == AuraDestination.HOME,
                            onClick = { viewModel.navigateTo(AuraDestination.HOME) },
                            icon = { Icon(Icons.Default.Home, null) },
                            label = { Text("Home") }
                        )
                        NavigationBarItem(
                            selected = state.activeDestination == AuraDestination.LIBRARY,
                            onClick = { viewModel.navigateTo(AuraDestination.LIBRARY) },
                            icon = { Icon(Icons.Default.LibraryMusic, null) },
                            label = { Text("Library") }
                        )
                        NavigationBarItem(
                            selected = state.activeDestination == AuraDestination.PLAYER,
                            onClick = { viewModel.navigateTo(AuraDestination.PLAYER) },
                            icon = { Icon(Icons.Default.PlayCircle, null) },
                            label = { Text("Player") }
                        )
                        NavigationBarItem(
                            selected = state.activeDestination == AuraDestination.AUDIO,
                            onClick = { viewModel.navigateTo(AuraDestination.AUDIO) },
                            icon = { Icon(Icons.Default.Tune, null) },
                            label = { Text("Audio") }
                        )
                    }
                }
            }
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
            ) {
                AnimatedContent(
                    targetState = state.activeDestination,
                    label = "AuraMainDestination"
                ) { dest ->
                    when (dest) {
                        AuraDestination.HOME -> HomeScreen(
                            state = state,
                            onRequestMediaPermission = onRequestMediaPermission,
                            onPickSingleAudioFile = onPickSingleAudioFile,
                            onPlaySongs = { list, idx -> viewModel.playSongs(list, idx, openPlayerScreen = true) },
                            onToggleFavorite = viewModel::toggleFavorite,
                            onPlayNext = viewModel::playNext,
                            onAddToQueue = viewModel::addToQueue,
                            onAddToPlaylist = { playlistPickerSong = it },
                            onShuffleAll = {
                                if (state.allSongs.isNotEmpty()) {
                                    viewModel.playSongs(state.allSongs.shuffled(), 0, openPlayerScreen = true)
                                }
                            },
                            onOpenAudioStudio = { viewModel.navigateTo(AuraDestination.AUDIO) }
                        )

                        AuraDestination.LIBRARY -> LibraryScreen(
                            state = state,
                            onSearchQueryChange = viewModel::setSearchQuery,
                            onSortOrderChange = viewModel::setSortOrder,
                            onSelectLibraryTab = viewModel::setLibraryTab,
                            onRescanLibrary = viewModel::scanLibrary,
                            onRequestMediaPermission = onRequestMediaPermission,
                            onPlaySongs = { list, idx -> viewModel.playSongs(list, idx, openPlayerScreen = true) },
                            onToggleFavorite = viewModel::toggleFavorite,
                            onPlayNext = viewModel::playNext,
                            onAddToQueue = viewModel::addToQueue,
                            onRequestAddToPlaylist = { playlistPickerSong = it },
                            onCreatePlaylist = { name -> viewModel.createPlaylist(name) },
                            onRenamePlaylist = viewModel::renamePlaylist,
                            onDeletePlaylist = viewModel::deletePlaylist,
                            onRemoveFromPlaylist = viewModel::removeSongFromPlaylist
                        )

                        AuraDestination.PLAYER -> NowPlayingScreen(
                            state = state,
                            onTogglePlayPause = viewModel::togglePlayPause,
                            onSeekTo = viewModel::seekTo,
                            onPrevious = viewModel::skipPrevious,
                            onNext = viewModel::skipNext,
                            onToggleShuffle = viewModel::toggleShuffle,
                            onCycleRepeat = viewModel::cycleRepeatMode,
                            onToggleFavorite = viewModel::toggleFavorite,
                            onJumpToQueueIndex = viewModel::jumpToQueueIndex,
                            onMoveQueueItem = viewModel::moveQueueItem,
                            onRemoveQueueItem = viewModel::removeQueueItem,
                            onToggleDsp = viewModel::toggleDspEnabled,
                            onSelectSpatialProfile = viewModel::selectSpatialProfile,
                            onToggleStationary = viewModel::setStationaryMode,
                            onSetSpatialIntensity = viewModel::setSpatialIntensity,
                            onOpenAudioSubTab = viewModel::selectAudioSubTab,
                            onPickAudioFile = onPickSingleAudioFile,
                            onOpenLibrary = { viewModel.navigateTo(AuraDestination.LIBRARY) }
                        )

                        AuraDestination.AUDIO -> AudioStudioScreen(
                            state = state,
                            onSelectSubTab = viewModel::selectAudioSubTab,
                            onToggleDsp = viewModel::toggleDspEnabled,
                            onSelectSpatialProfile = viewModel::selectSpatialProfile,
                            onSetSpatialIntensity = viewModel::setSpatialIntensity,
                            onSetStationaryMode = viewModel::setStationaryMode,
                            onSetMotionDirection = viewModel::setMotionDirection,
                            onUpdateEq = viewModel::updateEqConfig,
                            onChangeBandCount = viewModel::changeEqBandCount,
                            onResetEq = viewModel::resetEq,
                            onApplyPreset = viewModel::applyPreset,
                            onSaveNewPreset = viewModel::saveNewCustomPreset,
                            onOverwritePreset = viewModel::overwritePresetWithCurrent,
                            onRenamePreset = viewModel::renameCustomPreset,
                            onDeletePreset = viewModel::deleteCustomPreset,
                            onRestoreBuiltIns = viewModel::restoreBuiltInPresets,
                            onSelectDeviceProfile = viewModel::selectDeviceProfile,
                            onUpdateCustomDeviceProfile = viewModel::updateCustomDeviceProfile
                        )
                    }
                }
            }
        }
    }

    val targetSong = playlistPickerSong
    if (targetSong != null) {
        AlertDialog(
            onDismissRequest = { playlistPickerSong = null },
            title = { Text("Add to playlist") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = newPlaylistDraft,
                        onValueChange = { newPlaylistDraft = it },
                        placeholder = { Text("Create new playlist...") },
                        singleLine = true,
                        trailingIcon = {
                            if (newPlaylistDraft.isNotBlank()) {
                                IconButton(onClick = {
                                    viewModel.createPlaylist(newPlaylistDraft, listOf(targetSong.id))
                                    newPlaylistDraft = ""
                                    playlistPickerSong = null
                                }) {
                                    Icon(Icons.Default.Add, contentDescription = "Create and add")
                                }
                            }
                        }
                    )
                    LazyColumn(modifier = Modifier.heightIn(max = 220.dp)) {
                        items(state.playlists, key = { it.id }) { pl ->
                            ListItem(
                                headlineContent = { Text(pl.name) },
                                supportingContent = { Text("${pl.songIds.size} tracks") },
                                modifier = Modifier.clickable {
                                    viewModel.addSongToPlaylist(pl.id, targetSong.id)
                                    playlistPickerSong = null
                                }
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { playlistPickerSong = null }) { Text("Close") }
            }
        )
    }
}
