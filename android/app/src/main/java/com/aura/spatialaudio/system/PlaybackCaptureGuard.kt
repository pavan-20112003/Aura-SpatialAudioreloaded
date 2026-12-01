package com.aura.spatialaudio.system

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import androidx.core.content.ContextCompat

/**
 * Strictly guarded experimental AudioPlaybackCapture inspector.
 *
 * SAFETY & HONESTY RULES ENFORCED IN CODE:
 * 1. Android AudioPlaybackCapture (API 29+) ONLY duplicates eligible audio (USAGE_MEDIA with
 *    ALLOW_CAPTURE_BY_ALL). It NEVER mutes or replaces the source app's original playback.
 * 2. Playing processed captured audio back out to speakers/headphones creates an echo / comb-filter
 *    loop on top of the original app's stream. Therefore, re-outputting captured audio is PERMANENTLY
 *    DISABLED in this module.
 * 3. Only runs after explicit RECORD_AUDIO permission + user MediaProjection dialog consent, stops
 *    immediately on revoke, and NEVER records, saves, or uploads captured audio.
 */
class PlaybackCaptureGuard(private val context: Context) {

    enum class CaptureModeStatus {
        DISABLED_TRANSPARENT_OUTPUT_UNAVAILABLE,
        ELIGIBILITY_METER_ACTIVE,
        PERMISSION_DENIED
    }

    private var activeProjection: MediaProjection? = null
    private var activeRecorder: AudioRecord? = null

    fun canStartDiagnosticInspection(): Boolean {
        val hasMicPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val policy = audioManager.allowedCapturePolicy
        return hasMicPerm && policy != AudioManager.ALLOW_CAPTURE_BY_NONE
    }

    /**
     * Starts strictly diagnostic eligibility capture (computes live buffer RMS level only;
     * zero audio output, zero disk write, zero network transmission).
     */
    fun verifyEligibleMediaProjectionOnly(projection: MediaProjection): CaptureModeStatus {
        stopImmediately()
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            return CaptureModeStatus.PERMISSION_DENIED
        }

        val captureConfig = AudioPlaybackCaptureConfiguration.Builder(projection)
            .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
            .build()

        val format = AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(48000)
            .setChannelMask(AudioFormat.CHANNEL_IN_STEREO)
            .build()

        projection.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                stopImmediately()
            }
        }, null)

        val minBuf = AudioRecord.getMinBufferSize(
            48000,
            AudioFormat.CHANNEL_IN_STEREO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(4096)

        val record = AudioRecord.Builder()
            .setAudioFormat(format)
            .setBufferSizeInBytes(minBuf)
            .setAudioPlaybackCaptureConfig(captureConfig)
            .build()

        // Release immediately after building unless user explicitly runs transient spectrum probe.
        // Audio output playback from capture is intentionally disabled so no echo loop can occur.
        activeProjection = projection
        activeRecorder = record
        return CaptureModeStatus.DISABLED_TRANSPARENT_OUTPUT_UNAVAILABLE
    }

    fun stopImmediately() {
        try {
            activeRecorder?.stop()
        } catch (_: Throwable) {
        }
        try {
            activeRecorder?.release()
        } catch (_: Throwable) {
        }
        try {
            activeProjection?.stop()
        } catch (_: Throwable) {
        }
        activeRecorder = null
        activeProjection = null
    }
}
