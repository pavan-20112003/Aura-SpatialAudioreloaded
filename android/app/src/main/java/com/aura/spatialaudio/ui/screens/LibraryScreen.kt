package com.aura.spatialaudio.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Sort
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.aura.spatialaudio.AuraUiState
import com.aura.spatialaudio.library.*
import com.aura.spatialaudio.ui.components.AlbumArtwork
import com.aura.spatialaudio.ui.components.SongRowItem

private sealed class LibraryDrillDown {
    data class Album(val item: AlbumItem) : LibraryDrillDown()
    data class Artist(val item: ArtistItem) : LibraryDrillDown()
    data class Folder(val item: FolderItem) : LibraryDrillDown()
    data class Playlist(val playlist: UserPlaylist) : LibraryDrillDown()
}

@Composable
fun LibraryScreen(
    state: AuraUiState,
    onSearchQueryChange: (String) -> Unit,
    onSortOrderChange: (LibrarySortOrder) -> Unit,
    onSelectLibraryTab: (LibraryTab) -> Unit,
    onRescanLibrary: () -> Unit,
    onRequestMediaPermission: () -> Unit,
    onPlaySongs: (List<SongItem>, Int) -> Unit,
    onToggleFavorite: (Long) -> Unit,
    onPlayNext: (SongItem) -> Unit,
    onAddToQueue: (SongItem) -> Unit,
    onRequestAddToPlaylist: (SongItem) -> Unit,
    onCreatePlaylist: (String) -> Unit,
    onRenamePlaylist: (String, String) -> Unit,
    onDeletePlaylist: (String) -> Unit,
    onRemoveFromPlaylist: (String, Long) -> Unit
) {
    var sortMenuOpen by remember { mutableStateOf(false) }
    var drillDown by remember { mutableStateOf<LibraryDrillDown?>(null) }
    var showCreatePlaylistDialog by remember { mutableStateOf(false) }
    var playlistNameDraft by remember { mutableStateOf("") }
    var renamePlaylistTarget by remember { mutableStateOf<UserPlaylist?>(null) }

    // Drill-down detail screen (Album, Artist, Folder, Playlist)
    val currentDrill = drillDown
    if (currentDrill != null) {
        val (title, songs, activePlaylist) = when (currentDrill) {
            is LibraryDrillDown.Album -> Triple(
                currentDrill.item.name,
                state.allSongs.filter { it.albumId == currentDrill.item.id && it.album == currentDrill.item.name },
                null
            )
            is LibraryDrillDown.Artist -> Triple(
                currentDrill.item.name,
                state.allSongs.filter { it.artist == currentDrill.item.name },
                null
            )
            is LibraryDrillDown.Folder -> Triple(
                currentDrill.item.name,
                state.allSongs.filter { it.folderPath == currentDrill.item.path },
                null
            )
            is LibraryDrillDown.Playlist -> {
                val fresh = state.playlists.find { it.id == currentDrill.playlist.id } ?: currentDrill.playlist
                val map = state.allSongs.associateBy { it.id }
                Triple(fresh.name, fresh.songIds.mapNotNull { map[it] }, fresh)
            }
        }

        Column(modifier = Modifier.fillMaxSize()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(onClick = { drillDown = null }) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text("${songs.size} tracks", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (songs.isNotEmpty()) {
                    FilledTonalButton(onClick = { onPlaySongs(songs, 0) }) {
                        Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Play all")
                    }
                }
            }
            LazyColumn(modifier = Modifier.fillMaxSize()) {
                itemsIndexed(songs) { idx, song ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(modifier = Modifier.weight(1f)) {
                            SongRowItem(
                                song = song,
                                isCurrent = state.currentSong?.id == song.id,
                                isFavorite = state.favoriteIds.contains(song.id),
                                onPlay = { onPlaySongs(songs, idx) },
                                onToggleFavorite = { onToggleFavorite(song.id) },
                                onPlayNext = { onPlayNext(song) },
                                onAddToQueue = { onAddToQueue(song) },
                                onAddToPlaylist = { onRequestAddToPlaylist(song) }
                            )
                        }
                        if (activePlaylist != null) {
                            IconButton(onClick = { onRemoveFromPlaylist(activePlaylist.id, song.id) }) {
                                Icon(Icons.Default.RemoveCircleOutline, contentDescription = "Remove from playlist")
                            }
                        }
                    }
                }
            }
        }
        return
    }

    val filteredSongs = remember(state.allSongs, state.searchQuery, state.sortOrder) {
        MusicLibraryHelper.filterAndSortSongs(state.allSongs, state.searchQuery, state.sortOrder)
    }

    Column(modifier = Modifier.fillMaxSize()) {
        // Search + Sort + Rescan bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = state.searchQuery,
                onValueChange = onSearchQueryChange,
                placeholder = { Text("Search songs, artists, albums...") },
                leadingIcon = { Icon(Icons.Default.Search, null) },
                trailingIcon = {
                    if (state.searchQuery.isNotEmpty()) {
                        IconButton(onClick = { onSearchQueryChange("") }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear search")
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(24.dp),
                modifier = Modifier.weight(1f)
            )

            Box {
                IconButton(onClick = { sortMenuOpen = true }) {
                    Icon(Icons.AutoMirrored.Filled.Sort, contentDescription = "Sort songs")
                }
                DropdownMenu(expanded = sortMenuOpen, onDismissRequest = { sortMenuOpen = false }) {
                    LibrarySortOrder.entries.forEach { order ->
                        DropdownMenuItem(
                            text = { Text(order.label) },
                            trailingIcon = {
                                if (state.sortOrder == order) Icon(Icons.Default.Check, null)
                            },
                            onClick = {
                                sortMenuOpen = false
                                onSortOrderChange(order)
                            }
                        )
                    }
                }
            }

            IconButton(onClick = {
                if (state.hasMediaPermission) onRescanLibrary() else onRequestMediaPermission()
            }) {
                Icon(Icons.Default.Refresh, contentDescription = "Rescan library")
            }
        }

        // Category Filter Chips
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(LibraryTab.entries) { tab ->
                FilterChip(
                    selected = state.activeLibraryTab == tab,
                    onClick = { onSelectLibraryTab(tab) },
                    label = { Text(tab.label) }
                )
            }
        }

        if (state.isScanningLibrary) {
            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }

        when (state.activeLibraryTab) {
            LibraryTab.SONGS -> {
                LazyColumn(modifier = Modifier.fillMaxSize()) {
                    itemsIndexed(filteredSongs, key = { _, s -> s.id }) { idx, song ->
                        SongRowItem(
                            song = song,
                            isCurrent = state.currentSong?.id == song.id,
                            isFavorite = state.favoriteIds.contains(song.id),
                            onPlay = { onPlaySongs(filteredSongs, idx) },
                            onToggleFavorite = { onToggleFavorite(song.id) },
                            onPlayNext = { onPlayNext(song) },
                            onAddToQueue = { onAddToQueue(song) },
                            onAddToPlaylist = { onRequestAddToPlaylist(song) }
                        )
                    }
                }
            }

            LibraryTab.ALBUMS -> {
                LazyColumn(modifier = Modifier.fillMaxSize()) {
                    items(state.albums) { album ->
                        ListItem(
                            modifier = Modifier.clickable { drillDown = LibraryDrillDown.Album(album) },
                            leadingContent = {
                                AlbumArtwork(album.artworkUriString, album.name, size = 52.dp, cornerRadius = 12.dp)
                            },
                            headlineContent = { Text(album.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            supportingContent = { Text("${album.artist} · ${album.songCount} songs") }
                        )
                    }
                }
            }

            LibraryTab.ARTISTS -> {
                LazyColumn(modifier = Modifier.fillMaxSize()) {
                    items(state.artists) { artist ->
                        ListItem(
                            modifier = Modifier.clickable { drillDown = LibraryDrillDown.Artist(artist) },
                            leadingContent = {
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.secondaryContainer,
                                    modifier = Modifier.size(44.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(Icons.Default.Person, null)
                                    }
                                }
                            },
                            headlineContent = { Text(artist.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                            supportingContent = { Text("${artist.albumCount} albums · ${artist.songCount} songs") }
                        )
                    }
                }
            }

            LibraryTab.FOLDERS -> {
                LazyColumn(modifier = Modifier.fillMaxSize()) {
                    items(state.folders) { folder ->
                        ListItem(
                            modifier = Modifier.clickable { drillDown = LibraryDrillDown.Folder(folder) },
                            leadingContent = { Icon(Icons.Default.Folder, null) },
                            headlineContent = { Text(folder.name) },
                            supportingContent = { Text("${folder.path} · ${folder.songCount} tracks") }
                        )
                    }
                }
            }

            LibraryTab.FAVORITES -> {
                val favs = remember(state.favoriteSongs, state.searchQuery, state.sortOrder) {
                    MusicLibraryHelper.filterAndSortSongs(state.favoriteSongs, state.searchQuery, state.sortOrder)
                }
                LazyColumn(modifier = Modifier.fillMaxSize()) {
                    itemsIndexed(favs, key = { _, s -> s.id }) { idx, song ->
                        SongRowItem(
                            song = song,
                            isCurrent = state.currentSong?.id == song.id,
                            isFavorite = true,
                            onPlay = { onPlaySongs(favs, idx) },
                            onToggleFavorite = { onToggleFavorite(song.id) },
                            onPlayNext = { onPlayNext(song) },
                            onAddToQueue = { onAddToQueue(song) },
                            onAddToPlaylist = { onRequestAddToPlaylist(song) }
                        )
                    }
                }
            }

            LibraryTab.PLAYLISTS -> {
                Column(modifier = Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("${state.playlists.size} playlists", style = MaterialTheme.typography.titleMedium)
                        FilledTonalButton(onClick = {
                            playlistNameDraft = ""
                            showCreatePlaylistDialog = true
                        }) {
                            Icon(Icons.Default.Add, null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("New playlist")
                        }
                    }
                    LazyColumn(modifier = Modifier.fillMaxSize()) {
                        items(state.playlists, key = { it.id }) { pl ->
                            ListItem(
                                modifier = Modifier.clickable { drillDown = LibraryDrillDown.Playlist(pl) },
                                leadingContent = { Icon(Icons.Default.QueueMusic, null) },
                                headlineContent = { Text(pl.name) },
                                supportingContent = { Text("${pl.songIds.size} tracks") },
                                trailingContent = {
                                    Row {
                                        IconButton(onClick = {
                                            playlistNameDraft = pl.name
                                            renamePlaylistTarget = pl
                                        }) {
                                            Icon(Icons.Default.Edit, contentDescription = "Rename playlist")
                                        }
                                        IconButton(onClick = { onDeletePlaylist(pl.id) }) {
                                            Icon(Icons.Default.DeleteOutline, contentDescription = "Delete playlist")
                                        }
                                    }
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    if (showCreatePlaylistDialog) {
        AlertDialog(
            onDismissRequest = { showCreatePlaylistDialog = false },
            title = { Text("New playlist") },
            text = {
                OutlinedTextField(
                    value = playlistNameDraft,
                    onValueChange = { playlistNameDraft = it },
                    placeholder = { Text("Playlist name") },
                    singleLine = true
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (playlistNameDraft.isNotBlank()) {
                        onCreatePlaylist(playlistNameDraft)
                        showCreatePlaylistDialog = false
                    }
                }) { Text("Create") }
            },
            dismissButton = {
                TextButton(onClick = { showCreatePlaylistDialog = false }) { Text("Cancel") }
            }
        )
    }

    val renameTarget = renamePlaylistTarget
    if (renameTarget != null) {
        AlertDialog(
            onDismissRequest = { renamePlaylistTarget = null },
            title = { Text("Rename playlist") },
            text = {
                OutlinedTextField(
                    value = playlistNameDraft,
                    onValueChange = { playlistNameDraft = it },
                    singleLine = true
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (playlistNameDraft.isNotBlank()) {
                        onRenamePlaylist(renameTarget.id, playlistNameDraft)
                        renamePlaylistTarget = null
                    }
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { renamePlaylistTarget = null }) { Text("Cancel") }
            }
        )
    }
}
