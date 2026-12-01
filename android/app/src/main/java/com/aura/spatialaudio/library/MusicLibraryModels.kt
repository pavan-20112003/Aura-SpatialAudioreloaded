package com.aura.spatialaudio.library

enum class LibraryTab(val label: String) {
    SONGS("Songs"),
    ALBUMS("Albums"),
    ARTISTS("Artists"),
    PLAYLISTS("Playlists"),
    FOLDERS("Folders"),
    FAVORITES("Favorites")
}

enum class LibrarySortOrder(val label: String) {
    TITLE_ASC("Title (A–Z)"),
    ARTIST_ASC("Artist (A–Z)"),
    DATE_ADDED_DESC("Recently Added"),
    DURATION_DESC("Longest First")
}

data class SongItem(
    val id: Long,
    val contentUriString: String,
    val title: String,
    val artist: String,
    val album: String,
    val albumId: Long,
    val albumArtUriString: String?,
    val durationMs: Long,
    val folderPath: String,
    val folderName: String,
    val dateAddedSec: Long,
    val mimeType: String,
    val sizeBytes: Long
)

data class AlbumItem(
    val id: Long,
    val name: String,
    val artist: String,
    val songCount: Int,
    val artworkUriString: String?
)

data class ArtistItem(
    val name: String,
    val songCount: Int,
    val albumCount: Int
)

data class FolderItem(
    val path: String,
    val name: String,
    val songCount: Int
)

data class UserPlaylist(
    val id: String,
    val name: String,
    val songIds: List<Long>,
    val createdAtMs: Long
)

object MusicLibraryHelper {

    fun formatDurationMs(durationMs: Long): String {
        val totalSec = (durationMs.coerceAtLeast(0L) / 1000L).toInt()
        val hours = totalSec / 3600
        val mins = (totalSec % 3600) / 60
        val secs = totalSec % 60
        return if (hours > 0) {
            "%d:%02d:%02d".format(hours, mins, secs)
        } else {
            "%d:%02d".format(mins, secs)
        }
    }

    fun deriveFolderName(relativeOrFullPath: String): String {
        val trimmed = relativeOrFullPath.trim().trimEnd('/')
        if (trimmed.isEmpty()) return "Internal Storage"
        return trimmed.substringAfterLast('/').ifEmpty { "Music" }
    }

    fun filterAndSortSongs(
        songs: List<SongItem>,
        query: String,
        sortOrder: LibrarySortOrder
    ): List<SongItem> {
        val q = query.trim().lowercase()
        val filtered = if (q.isEmpty()) {
            songs
        } else {
            songs.filter {
                it.title.lowercase().contains(q) ||
                    it.artist.lowercase().contains(q) ||
                    it.album.lowercase().contains(q) ||
                    it.folderName.lowercase().contains(q)
            }
        }
        return when (sortOrder) {
            LibrarySortOrder.TITLE_ASC -> filtered.sortedBy { it.title.lowercase() }
            LibrarySortOrder.ARTIST_ASC -> filtered.sortedWith(
                compareBy<SongItem> { it.artist.lowercase() }.thenBy { it.title.lowercase() }
            )
            LibrarySortOrder.DATE_ADDED_DESC -> filtered.sortedByDescending { it.dateAddedSec }
            LibrarySortOrder.DURATION_DESC -> filtered.sortedByDescending { it.durationMs }
        }
    }

    fun groupAlbums(songs: List<SongItem>): List<AlbumItem> {
        return songs.groupBy { it.albumId to it.album }
            .map { (key, list) ->
                val first = list.first()
                AlbumItem(
                    id = key.first,
                    name = key.second,
                    artist = first.artist,
                    songCount = list.size,
                    artworkUriString = list.firstNotNullOfOrNull { it.albumArtUriString }
                )
            }
            .sortedBy { it.name.lowercase() }
    }

    fun groupArtists(songs: List<SongItem>): List<ArtistItem> {
        return songs.groupBy { it.artist }
            .map { (artistName, list) ->
                ArtistItem(
                    name = artistName,
                    songCount = list.size,
                    albumCount = list.map { it.albumId }.distinct().size
                )
            }
            .sortedBy { it.name.lowercase() }
    }

    fun groupFolders(songs: List<SongItem>): List<FolderItem> {
        return songs.groupBy { it.folderPath }
            .map { (path, list) ->
                FolderItem(
                    path = path,
                    name = list.first().folderName,
                    songCount = list.size
                )
            }
            .sortedBy { it.name.lowercase() }
    }
}
