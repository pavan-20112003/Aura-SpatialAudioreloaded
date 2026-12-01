package com.aura.spatialaudio.data

import android.content.Context
import com.aura.spatialaudio.library.UserPlaylist
import org.json.JSONArray
import org.json.JSONObject

enum class RepeatModePreference {
    OFF,
    ALL,
    ONE
}

/**
 * Local persistence for favorites, recently played history, custom user playlists,
 * and playback shuffle/repeat preferences.
 */
class MusicLibraryStateRepository(context: Context) {
    private val prefs = context.getSharedPreferences("aura_music_state_v1", Context.MODE_PRIVATE)

    fun loadFavoriteIds(): Set<Long> {
        val raw = prefs.getString("favorites_json", null) ?: return emptySet()
        return runCatching {
            val arr = JSONArray(raw)
            buildSet {
                for (i in 0 until arr.length()) add(arr.getLong(i))
            }
        }.getOrDefault(emptySet())
    }

    fun toggleFavorite(songId: Long): Set<Long> {
        val next = loadFavoriteIds().toMutableSet()
        if (!next.add(songId)) next.remove(songId)
        val arr = JSONArray(next.toList())
        prefs.edit().putString("favorites_json", arr.toString()).apply()
        return next
    }

    fun loadRecentlyPlayedIds(): List<Long> {
        val raw = prefs.getString("recent_played_json", null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { arr.getLong(it) }
        }.getOrDefault(emptyList())
    }

    fun recordPlayedSong(songId: Long): List<Long> {
        val updated = (listOf(songId) + loadRecentlyPlayedIds().filterNot { it == songId }).take(50)
        prefs.edit().putString("recent_played_json", JSONArray(updated).toString()).apply()
        return updated
    }

    fun loadPlaylists(): List<UserPlaylist> {
        val raw = prefs.getString("playlists_json", null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { idx ->
                val obj = arr.getJSONObject(idx)
                val idsArr = obj.optJSONArray("songIds") ?: JSONArray()
                val songIds = (0 until idsArr.length()).map { i -> idsArr.getLong(i) }
                UserPlaylist(
                    id = obj.getString("id"),
                    name = obj.getString("name"),
                    songIds = songIds,
                    createdAtMs = obj.optLong("createdAtMs", System.currentTimeMillis())
                )
            }
        }.getOrDefault(emptyList())
    }

    fun createPlaylist(name: String, initialSongIds: List<Long> = emptyList()): List<UserPlaylist> {
        val trimmed = name.trim()
        if (trimmed.isEmpty()) return loadPlaylists()
        val created = UserPlaylist(
            id = "pl_${System.currentTimeMillis()}",
            name = trimmed,
            songIds = initialSongIds.distinct(),
            createdAtMs = System.currentTimeMillis()
        )
        val next = listOf(created) + loadPlaylists()
        persistPlaylists(next)
        return next
    }

    fun renamePlaylist(playlistId: String, newName: String): List<UserPlaylist> {
        val trimmed = newName.trim()
        if (trimmed.isEmpty()) return loadPlaylists()
        val next = loadPlaylists().map {
            if (it.id == playlistId) it.copy(name = trimmed) else it
        }
        persistPlaylists(next)
        return next
    }

    fun deletePlaylist(playlistId: String): List<UserPlaylist> {
        val next = loadPlaylists().filterNot { it.id == playlistId }
        persistPlaylists(next)
        return next
    }

    fun addSongToPlaylist(playlistId: String, songId: Long): List<UserPlaylist> {
        val next = loadPlaylists().map { pl ->
            if (pl.id == playlistId && !pl.songIds.contains(songId)) {
                pl.copy(songIds = pl.songIds + songId)
            } else pl
        }
        persistPlaylists(next)
        return next
    }

    fun removeSongFromPlaylist(playlistId: String, songId: Long): List<UserPlaylist> {
        val next = loadPlaylists().map { pl ->
            if (pl.id == playlistId) {
                pl.copy(songIds = pl.songIds.filterNot { it == songId })
            } else pl
        }
        persistPlaylists(next)
        return next
    }

    private fun persistPlaylists(playlists: List<UserPlaylist>) {
        val arr = JSONArray()
        for (pl in playlists) {
            val obj = JSONObject()
            obj.put("id", pl.id)
            obj.put("name", pl.name)
            obj.put("createdAtMs", pl.createdAtMs)
            obj.put("songIds", JSONArray(pl.songIds))
            arr.put(obj)
        }
        prefs.edit().putString("playlists_json", arr.toString()).apply()
    }

    fun loadShuffleEnabled(): Boolean = prefs.getBoolean("shuffle_enabled", false)

    fun saveShuffleEnabled(enabled: Boolean) {
        prefs.edit().putBoolean("shuffle_enabled", enabled).apply()
    }

    fun loadRepeatMode(): RepeatModePreference {
        val raw = prefs.getString("repeat_mode", RepeatModePreference.OFF.name)
        return runCatching { RepeatModePreference.valueOf(raw!!) }.getOrDefault(RepeatModePreference.OFF)
    }

    fun saveRepeatMode(mode: RepeatModePreference) {
        prefs.edit().putString("repeat_mode", mode.name).apply()
    }
}
