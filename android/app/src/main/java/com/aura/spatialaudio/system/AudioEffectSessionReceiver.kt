package com.aura.spatialaudio.system

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.audiofx.AudioEffect
import java.util.concurrent.CopyOnWriteArraySet

data class ExternalAudioSessionSnapshot(
    val sessionId: Int,
    val packageName: String,
    val openedAtMillis: Long,
    val isAppleMusic: Boolean
)

/**
 * Official Android broadcast receiver for music players that explicitly emit
 * ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION / ACTION_CLOSE_AUDIO_EFFECT_CONTROL_SESSION.
 *
 * Apple Music (`com.apple.android.music`), Spotify (`com.spotify.music`), and DRM players
 * may or may not emit this broadcast on a given device/ROM. When an external player omits it,
 * AURA honestly marks external session attachment as Unverified/Unavailable rather than faking hooks.
 */
class AudioEffectSessionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val pkg = intent.getStringExtra(AudioEffect.EXTRA_PACKAGE_NAME) ?: return
        if (pkg == context.packageName) return
        val sessionId = intent.getIntExtra(AudioEffect.EXTRA_AUDIO_SESSION, AudioEffect.ERROR)

        when (intent.action) {
            AudioEffect.ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION -> {
                if (sessionId > 0) {
                    val snapshot = ExternalAudioSessionSnapshot(
                        sessionId = sessionId,
                        packageName = pkg,
                        openedAtMillis = System.currentTimeMillis(),
                        isAppleMusic = pkg == APPLE_MUSIC_PACKAGE
                    )
                    lastSessionId = sessionId
                    lastExternalPackage = pkg
                    activeSessionSnapshot = snapshot
                    notifyListeners(snapshot)
                }
            }
            AudioEffect.ACTION_CLOSE_AUDIO_EFFECT_CONTROL_SESSION -> {
                if (lastExternalPackage == pkg || lastSessionId == sessionId) {
                    lastSessionId = null
                    lastExternalPackage = null
                    activeSessionSnapshot = null
                    notifyListeners(null)
                }
            }
        }
    }

    companion object {
        const val APPLE_MUSIC_PACKAGE = "com.apple.android.music"

        @Volatile
        var lastSessionId: Int? = null
            private set

        @Volatile
        var lastExternalPackage: String? = null
            private set

        @Volatile
        var activeSessionSnapshot: ExternalAudioSessionSnapshot? = null
            private set

        private val listeners = CopyOnWriteArraySet<(ExternalAudioSessionSnapshot?) -> Unit>()

        fun addSessionListener(listener: (ExternalAudioSessionSnapshot?) -> Unit) {
            listeners.add(listener)
        }

        fun removeSessionListener(listener: (ExternalAudioSessionSnapshot?) -> Unit) {
            listeners.remove(listener)
        }

        private fun notifyListeners(snapshot: ExternalAudioSessionSnapshot?) {
            for (listener in listeners) {
                runCatching { listener(snapshot) }
            }
        }
    }
}
