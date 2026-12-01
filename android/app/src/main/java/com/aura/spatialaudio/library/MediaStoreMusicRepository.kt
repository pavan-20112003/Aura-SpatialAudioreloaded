package com.aura.spatialaudio.library

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Discovers local audio tracks via Android MediaStore without loading whole audio files into RAM.
 * Supports MP3, FLAC, WAV, OGG, M4A/AAC, Opus and other ExoPlayer-playable formats.
 */
class MediaStoreMusicRepository(private val context: Context) {

    fun requiredAudioPermission(): String =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }

    fun hasAudioPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, requiredAudioPermission()) ==
            PackageManager.PERMISSION_GRANTED

    suspend fun scanDeviceMusic(minDurationMs: Long = 5_000L): List<SongItem> =
        withContext(Dispatchers.IO) {
            if (!hasAudioPermission()) return@withContext emptyList()

            val collection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
            } else {
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
            }

            val projection = buildList {
                add(MediaStore.Audio.Media._ID)
                add(MediaStore.Audio.Media.TITLE)
                add(MediaStore.Audio.Media.ARTIST)
                add(MediaStore.Audio.Media.ALBUM)
                add(MediaStore.Audio.Media.ALBUM_ID)
                add(MediaStore.Audio.Media.DURATION)
                add(MediaStore.Audio.Media.DATE_ADDED)
                add(MediaStore.Audio.Media.MIME_TYPE)
                add(MediaStore.Audio.Media.SIZE)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    add(MediaStore.Audio.Media.RELATIVE_PATH)
                }
                add(MediaStore.Audio.Media.DISPLAY_NAME)
            }.toTypedArray()

            val selection =
                "(${MediaStore.Audio.Media.IS_MUSIC} != 0 OR ${MediaStore.Audio.Media.MIME_TYPE} LIKE 'audio/%') AND ${MediaStore.Audio.Media.DURATION} >= ?"
            val selectionArgs = arrayOf(minDurationMs.coerceAtLeast(1000L).toString())
            val sortOrder = "${MediaStore.Audio.Media.DATE_ADDED} DESC"

            val albumArtBase = Uri.parse("content://media/external/audio/albumart")
            val results = mutableListOf<SongItem>()

            runCatching {
                context.contentResolver.query(
                    collection,
                    projection,
                    selection,
                    selectionArgs,
                    sortOrder
                )?.use { cursor ->
                    val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                    val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
                    val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
                    val albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
                    val albumIdCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
                    val durationCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                    val dateAddedCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_ADDED)
                    val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE)
                    val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE)
                    val relPathCol = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        cursor.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH)
                    } else -1
                    val displayNameCol = cursor.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME)

                    while (cursor.moveToNext()) {
                        val id = cursor.getLong(idCol)
                        val displayName = if (displayNameCol >= 0) cursor.getString(displayNameCol) else null
                        val rawTitle = cursor.getString(titleCol)?.takeIf { it.isNotBlank() }
                            ?: displayName?.substringBeforeLast('.')
                            ?: "Unknown Track"
                        val rawArtist = cursor.getString(artistCol)?.takeIf {
                            it.isNotBlank() && it != "<unknown>"
                        } ?: "Unknown Artist"
                        val rawAlbum = cursor.getString(albumCol)?.takeIf {
                            it.isNotBlank() && it != "<unknown>"
                        } ?: "Unknown Album"
                        val albumId = cursor.getLong(albumIdCol)
                        val duration = cursor.getLong(durationCol).coerceAtLeast(0L)
                        val dateAdded = cursor.getLong(dateAddedCol).coerceAtLeast(0L)
                        val mimeType = cursor.getString(mimeCol).orEmpty()
                        val sizeBytes = cursor.getLong(sizeCol).coerceAtLeast(0L)

                        val rawRelPath = if (relPathCol >= 0) cursor.getString(relPathCol) else null
                        val folderPath = rawRelPath?.trim()?.ifEmpty { "Music/" } ?: "Music/"
                        val folderName = MusicLibraryHelper.deriveFolderName(folderPath)

                        val contentUri = ContentUris.withAppendedId(
                            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                            id
                        )
                        val artUri = if (albumId > 0L) {
                            ContentUris.withAppendedId(albumArtBase, albumId).toString()
                        } else null

                        results.add(
                            SongItem(
                                id = id,
                                contentUriString = contentUri.toString(),
                                title = rawTitle,
                                artist = rawArtist,
                                album = rawAlbum,
                                albumId = albumId,
                                albumArtUriString = artUri,
                                durationMs = duration,
                                folderPath = folderPath,
                                folderName = folderName,
                                dateAddedSec = dateAdded,
                                mimeType = mimeType,
                                sizeBytes = sizeBytes
                            )
                        )
                    }
                }
            }
            results
        }
}
