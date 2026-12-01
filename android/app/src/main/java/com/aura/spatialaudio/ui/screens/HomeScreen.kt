package com.aura.spatialaudio.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.aura.spatialaudio.AuraUiState
import com.aura.spatialaudio.library.SongItem
import com.aura.spatialaudio.ui.components.AlbumArtwork
import com.aura.spatialaudio.ui.components.SongRowItem

@Composable
fun HomeScreen(
    state: AuraUiState,
    onRequestMediaPermission: () -> Unit,
    onPickSingleAudioFile: () -> Unit,
    onPlaySongs: (List<SongItem>, Int) -> Unit,
    onToggleFavorite: (Long) -> Unit,
    onPlayNext: (SongItem) -> Unit,
    onAddToQueue: (SongItem) -> Unit,
    onAddToPlaylist: (SongItem) -> Unit,
    onShuffleAll: () -> Unit,
    onOpenAudioStudio: () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        if (!state.hasMediaPermission) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Discover your local music",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSecondaryContainer
                        )
                        Text(
                            text = "Allow audio library access so AURA can scan MP3, FLAC, WAV, OGG, and M4A tracks stored on your phone.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSecondaryContainer
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = onRequestMediaPermission) {
                                Text("Allow Music Access")
                            }
                            OutlinedButton(onClick = onPickSingleAudioFile) {
                                Text("Pick File")
                            }
                        }
                    }
                }
            }
        }

        // Quick Playback Actions
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                FilledTonalButton(
                    onClick = onShuffleAll,
                    enabled = state.allSongs.isNotEmpty(),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Default.Shuffle, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Shuffle all")
                }
                FilledTonalButton(
                    onClick = onOpenAudioStudio,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Default.Tune, null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Spatial & EQ")
                }
            }
        }

        // Favorites carousel
        if (state.favoriteSongs.isNotEmpty()) {
            item {
                SectionHeader("Favorites", "${state.favoriteSongs.size} tracks")
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    itemsIndexed(state.favoriteSongs) { idx, song ->
                        CompactSongCard(
                            song = song,
                            onClick = { onPlaySongs(state.favoriteSongs, idx) }
                        )
                    }
                }
            }
        }

        // Recently Played carousel
        if (state.recentlyPlayedSongs.isNotEmpty()) {
            item {
                SectionHeader("Recently played", null)
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    itemsIndexed(state.recentlyPlayedSongs) { idx, song ->
                        CompactSongCard(
                            song = song,
                            onClick = { onPlaySongs(state.recentlyPlayedSongs, idx) }
                        )
                    }
                }
            }
        }

        // Recently Added list
        if (state.recentlyAddedSongs.isNotEmpty()) {
            item {
                SectionHeader("Recently added", "${state.recentlyAddedSongs.size} tracks")
            }
            itemsIndexed(state.recentlyAddedSongs) { idx, song ->
                SongRowItem(
                    song = song,
                    isCurrent = state.currentSong?.id == song.id,
                    isFavorite = state.favoriteIds.contains(song.id),
                    onPlay = { onPlaySongs(state.recentlyAddedSongs, idx) },
                    onToggleFavorite = { onToggleFavorite(song.id) },
                    onPlayNext = { onPlayNext(song) },
                    onAddToQueue = { onAddToQueue(song) },
                    onAddToPlaylist = { onAddToPlaylist(song) }
                )
            }
        } else if (state.hasMediaPermission && !state.isScanningLibrary) {
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.LibraryMusic,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(44.dp)
                        )
                        Text(
                            text = "No local audio tracks found yet",
                            style = MaterialTheme.typography.titleMedium
                        )
                        OutlinedButton(onClick = onPickSingleAudioFile) {
                            Text("Open audio file directly")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SectionHeader(title: String, subtitle: String?) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        if (subtitle != null) {
            Text(
                subtitle,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
private fun CompactSongCard(song: SongItem, onClick: () -> Unit) {
    Column(
        modifier = Modifier
            .width(136.dp)
            .clickable(onClick = onClick),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        AlbumArtwork(
            artworkUri = song.albumArtUriString,
            contentDescription = song.album,
            size = 136.dp,
            cornerRadius = 16.dp
        )
        Text(
            text = song.title,
            style = MaterialTheme.typography.labelLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = song.artist,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
