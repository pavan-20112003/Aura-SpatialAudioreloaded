package com.aura.spatialaudio.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.aura.spatialaudio.AudioStudioSubTab
import com.aura.spatialaudio.AuraUiState
import com.aura.spatialaudio.data.RepeatModePreference
import com.aura.spatialaudio.dsp.SpatialProfiles
import com.aura.spatialaudio.library.MusicLibraryHelper
import com.aura.spatialaudio.ui.components.AlbumArtwork
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NowPlayingScreen(
    state: AuraUiState,
    onTogglePlayPause: () -> Unit,
    onSeekTo: (Long) -> Unit,
    onPrevious: () -> Unit,
    onNext: () -> Unit,
    onToggleShuffle: () -> Unit,
    onCycleRepeat: () -> Unit,
    onToggleFavorite: (Long) -> Unit,
    onJumpToQueueIndex: (Int) -> Unit,
    onMoveQueueItem: (Int, Int) -> Unit,
    onRemoveQueueItem: (Int) -> Unit,
    onToggleDsp: (Boolean) -> Unit,
    onSelectSpatialProfile: (String) -> Unit,
    onToggleStationary: (Boolean) -> Unit,
    onSetSpatialIntensity: (Float) -> Unit,
    onOpenAudioSubTab: (AudioStudioSubTab) -> Unit,
    onPickAudioFile: () -> Unit,
    onOpenLibrary: () -> Unit
) {
    val song = state.currentSong
    var showQueueSheet by remember { mutableStateOf(false) }

    if (song == null) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Icon(
                    imageVector = Icons.Default.MusicNote,
                    contentDescription = null,
                    modifier = Modifier.size(56.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text("Nothing playing yet", style = MaterialTheme.typography.titleLarge)
                Text(
                    "Choose a song from your library or pick any audio file on your device.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(onClick = onOpenLibrary) { Text("Browse Library") }
                    OutlinedButton(onClick = onPickAudioFile) { Text("Pick File") }
                }
            }
        }
        return
    }

    var isScrubbing by remember { mutableStateOf(false) }
    var scrubPositionMs by remember(song.id) { mutableFloatStateOf(0f) }
    val safeDuration = state.durationMs.coerceAtLeast(1L)
    val sliderPos = if (isScrubbing) scrubPositionMs else state.positionMs.toFloat().coerceIn(0f, safeDuration.toFloat())
    val isFav = state.favoriteIds.contains(song.id)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Large Pixel-style Rounded Album Artwork
        AlbumArtwork(
            artworkUri = song.albumArtUriString,
            contentDescription = song.album,
            size = 264.dp,
            cornerRadius = 28.dp
        )

        // Track metadata + Favorite & Queue controls
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = song.title,
                    style = MaterialTheme.typography.titleLarge,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "${song.artist} · ${song.album}",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Row {
                IconButton(onClick = { onToggleFavorite(song.id) }) {
                    Icon(
                        imageVector = if (isFav) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        contentDescription = if (isFav) "Remove favorite" else "Add to favorites",
                        tint = if (isFav) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                IconButton(onClick = { showQueueSheet = true }) {
                    Icon(Icons.Default.QueueMusic, contentDescription = "Open queue")
                }
            }
        }

        // Seek bar & timestamps
        Column(modifier = Modifier.fillMaxWidth()) {
            Slider(
                value = sliderPos,
                onValueChange = {
                    isScrubbing = true
                    scrubPositionMs = it
                },
                onValueChangeFinished = {
                    isScrubbing = false
                    onSeekTo(scrubPositionMs.toLong())
                },
                valueRange = 0f..safeDuration.toFloat(),
                modifier = Modifier.fillMaxWidth()
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = MusicLibraryHelper.formatDurationMs(sliderPos.toLong()),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = MusicLibraryHelper.formatDurationMs(state.durationMs),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        // Transport controls (Shuffle, Previous, Play/Pause, Next, Repeat)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onToggleShuffle) {
                Icon(
                    imageVector = Icons.Default.Shuffle,
                    contentDescription = "Shuffle",
                    tint = if (state.shuffleEnabled) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            FilledTonalIconButton(
                onClick = onPrevious,
                modifier = Modifier.size(52.dp)
            ) {
                Icon(Icons.Default.SkipPrevious, contentDescription = "Previous track")
            }
            FilledIconButton(
                onClick = onTogglePlayPause,
                modifier = Modifier.size(68.dp),
                shape = RoundedCornerShape(24.dp)
            ) {
                Icon(
                    imageVector = if (state.isPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                    contentDescription = if (state.isPlaying) "Pause" else "Play",
                    modifier = Modifier.size(34.dp)
                )
            }
            FilledTonalIconButton(
                onClick = onNext,
                modifier = Modifier.size(52.dp)
            ) {
                Icon(Icons.Default.SkipNext, contentDescription = "Next track")
            }
            IconButton(onClick = onCycleRepeat) {
                val icon = when (state.repeatMode) {
                    RepeatModePreference.ONE -> Icons.Default.RepeatOne
                    else -> Icons.Default.Repeat
                }
                Icon(
                    imageVector = icon,
                    contentDescription = "Repeat mode",
                    tint = if (state.repeatMode != RepeatModePreference.OFF) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    }
                )
            }
        }

        // Active Output Device & Active Preset quick chips
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            AssistChip(
                onClick = { onOpenAudioSubTab(AudioStudioSubTab.DEVICES) },
                leadingIcon = { Icon(Icons.Default.Headphones, null, modifier = Modifier.size(16.dp)) },
                label = {
                    val outLabel = state.systemInspection?.deviceName ?: state.activeDeviceProfileId.displayName
                    Text(outLabel, maxLines = 1, overflow = TextOverflow.Ellipsis)
                },
                modifier = Modifier.weight(1f)
            )
            AssistChip(
                onClick = { onOpenAudioSubTab(AudioStudioSubTab.EQUALIZER) },
                leadingIcon = { Icon(Icons.Default.GraphicEq, null, modifier = Modifier.size(16.dp)) },
                label = {
                    Text(state.activePresetName, maxLines = 1, overflow = TextOverflow.Ellipsis)
                },
                modifier = Modifier.weight(1f)
            )
        }

        // Integrated Real-Time Spatial Audio Card on Now Playing
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
            shape = RoundedCornerShape(22.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Spatial audio", style = MaterialTheme.typography.titleMedium)
                        val activeProfileName = SpatialProfiles.ALL_13.find { it.id == state.activeSpatialProfileId }?.name ?: "Natural Spatial"
                        Text(
                            text = if (!state.dspEnabled) "Bypassed (Original)"
                            else "$activeProfileName · ${if (state.stationaryMode) "Stationary" else "Motion"}",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Switch(
                        checked = state.dspEnabled,
                        onCheckedChange = onToggleDsp
                    )
                }

                // Quick Stationary vs Motion toggle + All key profiles row
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item {
                        FilterChip(
                            selected = state.stationaryMode,
                            onClick = { onToggleStationary(!state.stationaryMode) },
                            leadingIcon = {
                                Icon(
                                    imageVector = if (state.stationaryMode) Icons.Default.Lock else Icons.Default.Sync,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                            },
                            label = { Text(if (state.stationaryMode) "Stationary" else "Motion") }
                        )
                    }
                    items(SpatialProfiles.ALL_13) { prof ->
                        FilterChip(
                            selected = state.activeSpatialProfileId == prof.id,
                            onClick = { onSelectSpatialProfile(prof.id) },
                            label = { Text(prof.name) }
                        )
                    }
                }

                // Real-time Intensity Slider
                Column {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Spatial depth & width", style = MaterialTheme.typography.labelLarge)
                        Text("${state.spatialIntensity.roundToInt()}%", style = MaterialTheme.typography.labelLarge)
                    }
                    Slider(
                        value = state.spatialIntensity,
                        onValueChange = onSetSpatialIntensity,
                        valueRange = 0f..100f
                    )
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedButton(
                        onClick = { onOpenAudioSubTab(AudioStudioSubTab.SPATIAL) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("All Spatial Settings")
                    }
                    OutlinedButton(
                        onClick = { onOpenAudioSubTab(AudioStudioSubTab.EQUALIZER) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Equalizer")
                    }
                }
            }
        }
    }

    if (showQueueSheet) {
        ModalBottomSheet(onDismissRequest = { showQueueSheet = false }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp)
            ) {
                Text(
                    text = "Playing queue (${state.queue.size} tracks)",
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.padding(bottom = 12.dp)
                )
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp)
                ) {
                    itemsIndexed(state.queue) { idx, qSong ->
                        val isCur = idx == state.currentQueueIndex
                        ListItem(
                            headlineContent = {
                                Text(
                                    qSong.title,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    color = if (isCur) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                                )
                            },
                            supportingContent = { Text(qSong.artist, maxLines = 1) },
                            leadingContent = {
                                AlbumArtwork(qSong.albumArtUriString, qSong.album, size = 40.dp, cornerRadius = 8.dp)
                            },
                            trailingContent = {
                                Row {
                                    if (idx > 0) {
                                        IconButton(onClick = { onMoveQueueItem(idx, idx - 1) }) {
                                            Icon(Icons.Default.KeyboardArrowUp, contentDescription = "Move up")
                                        }
                                    }
                                    if (idx < state.queue.lastIndex) {
                                        IconButton(onClick = { onMoveQueueItem(idx, idx + 1) }) {
                                            Icon(Icons.Default.KeyboardArrowDown, contentDescription = "Move down")
                                        }
                                    }
                                    IconButton(onClick = { onRemoveQueueItem(idx) }) {
                                        Icon(Icons.Default.Close, contentDescription = "Remove")
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (isCur) {
                            HorizontalDivider(color = MaterialTheme.colorScheme.primary.copy(alpha = 0.4f))
                        }
                    }
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}
