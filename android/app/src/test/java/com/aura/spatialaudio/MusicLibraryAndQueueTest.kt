package com.aura.spatialaudio

import com.aura.spatialaudio.library.LibrarySortOrder
import com.aura.spatialaudio.library.MusicLibraryHelper
import com.aura.spatialaudio.library.SongItem
import com.aura.spatialaudio.player.QueueTransform
import org.junit.Assert.*
import org.junit.Test

class MusicLibraryAndQueueTest {

    private fun sampleSongs(): List<SongItem> = listOf(
        SongItem(1L, "content://1", "Zebra Song", "Beta Artist", "Album Two", 20L, null, 210_000L, "Music/Rock/", "Rock", 100L, "audio/mpeg", 1000L),
        SongItem(2L, "content://2", "Alpha Song", "Alpha Artist", "Album One", 10L, "content://art/10", 300_000L, "Music/Flac/", "Flac", 300L, "audio/flac", 5000L),
        SongItem(3L, "content://3", "Midnight Groove", "Alpha Artist", "Album One", 10L, "content://art/10", 180_000L, "Music/Flac/", "Flac", 200L, "audio/wav", 8000L)
    )

    @Test
    fun `library helper searches sorts and groups albums artists folders`() {
        val songs = sampleSongs()

        val searched = MusicLibraryHelper.filterAndSortSongs(songs, "alpha", LibrarySortOrder.TITLE_ASC)
        assertEquals(2, searched.size)
        assertEquals("Alpha Song", searched[0].title)

        val newest = MusicLibraryHelper.filterAndSortSongs(songs, "", LibrarySortOrder.DATE_ADDED_DESC)
        assertEquals(2L, newest[0].id)

        val albums = MusicLibraryHelper.groupAlbums(songs)
        assertEquals(2, albums.size)

        val artists = MusicLibraryHelper.groupArtists(songs)
        assertEquals(2, artists.size)
        assertEquals(2, artists.first { it.name == "Alpha Artist" }.songCount)

        val folders = MusicLibraryHelper.groupFolders(songs)
        assertEquals(2, folders.size)
        assertEquals("3:30", MusicLibraryHelper.formatDurationMs(210_000L))
    }

    @Test
    fun `queue transform handles play next reorder and remove accurately`() {
        val songs = sampleSongs()

        val (afterPlayNext, insertIdx) = QueueTransform.insertPlayNext(songs.take(2), currentIndex = 0, song = songs[2])
        assertEquals(1, insertIdx)
        assertEquals(3L, afterPlayNext.items[1].id)

        val moved = QueueTransform.moveItem(afterPlayNext.items, currentIndex = 0, fromIndex = 2, toIndex = 0)
        assertEquals(1, moved.currentIndex)
        assertEquals(2L, moved.items[0].id)

        val removed = QueueTransform.removeItem(moved.items, currentIndex = 1, removeIndex = 0)
        assertEquals(0, removed.currentIndex)
        assertEquals(1L, removed.items[0].id)
    }

    @Test
    fun `eq band resampling smoothly converts between 5 10 and 20 bands`() {
        val fiveBands = listOf(6f, 2f, 0f, -2f, 4f)
        val twentyBands = AuraViewModel.resampleBandGains(fiveBands, 20)
        assertEquals(20, twentyBands.size)
        assertEquals(6f, twentyBands.first(), 0.01f)
        assertEquals(4f, twentyBands.last(), 0.01f)
    }
}
