package com.aura.spatialaudio.system

import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.Equalizer
import com.aura.spatialaudio.dsp.DeviceProfile
import com.aura.spatialaudio.dsp.EqConfig

/**
 * Safe, opt-in Experimental External Session Effect Controller (OFF by default).
 *
 * ARCHITECTURAL GUARANTEES:
 * - Never captures, records, duplicates, or replays audio (zero AudioPlaybackCapture loop).
 * - Never attaches to global session 0 silently or bypasses DRM.
 * - Attaches official Android `DynamicsProcessing` (10-band post-EQ + limiter) or `Equalizer`
 *   ONLY when:
 *     1) User explicitly enables Experimental External Session Attachment, AND
 *     2) An external music app has explicitly broadcast ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION
 *        with a valid `audioSessionId > 0`.
 * - Note: Android's DynamicsProcessing/Equalizer can only tune EQ/dynamics on consenting sessions;
 *   it does NOT replace AURA's custom Mid-Side + Velvet-Noise spatial convolver (`AuraDspEngine`).
 */
class ExternalSessionEffectController {

    private var dynamicsProcessing: DynamicsProcessing? = null
    private var fallbackEqualizer: Equalizer? = null
    private var attachedSessionId: Int? = null
    private var attachedPackage: String? = null

    @Volatile
    var isEnabled: Boolean = false
        private set

    @Volatile
    var lastStatus: ExperimentalSessionAttachStatus = ExperimentalSessionAttachStatus.DISABLED
        private set

    @Volatile
    var lastDetailMessage: String = "Off by default. Enable only when testing external app session broadcasts."
        private set

    fun setExperimentalEnabled(
        enabled: Boolean,
        activeSession: ExternalAudioSessionSnapshot?,
        eqConfig: EqConfig,
        deviceProfile: DeviceProfile
    ) {
        isEnabled = enabled
        if (!enabled) {
            release()
            lastStatus = ExperimentalSessionAttachStatus.DISABLED
            lastDetailMessage = "Experimental external session attachment is turned off."
            return
        }
        onExternalSessionChanged(activeSession, eqConfig, deviceProfile)
    }

    fun onExternalSessionChanged(
        session: ExternalAudioSessionSnapshot?,
        eqConfig: EqConfig,
        deviceProfile: DeviceProfile
    ) {
        if (!isEnabled) {
            release()
            lastStatus = ExperimentalSessionAttachStatus.DISABLED
            return
        }
        if (session == null || session.sessionId <= 0) {
            release()
            lastStatus = ExperimentalSessionAttachStatus.WAITING_FOR_EXTERNAL_SESSION
            lastDetailMessage =
                "Listening for ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION. Start playback in Apple Music or Spotify on your device to test if it emits a session ID."
            return
        }

        if (attachedSessionId != session.sessionId) {
            attachToSession(session, eqConfig, deviceProfile)
        } else {
            updateParameters(eqConfig, deviceProfile)
        }
    }

    fun updateParameters(eqConfig: EqConfig, deviceProfile: DeviceProfile) {
        if (!isEnabled || attachedSessionId == null) return
        val gainsDb = CompatibilityClassifier.buildSafeDynamicsPostEqBandsDb(eqConfig, deviceProfile)

        dynamicsProcessing?.let { dp ->
            runCatching {
                val bandCount = dp.config.postEqBandCount.coerceAtMost(gainsDb.size)
                for (i in 0 until bandCount) {
                    val band = DynamicsProcessing.EqBand(
                        true,
                        CompatibilityClassifier.STANDARD_10_BAND_FREQS_HZ[i],
                        gainsDb[i]
                    )
                    dp.setPostEqBandAllChannelsTo(i, band)
                }
                dp.enabled = true
            }
            return
        }

        fallbackEqualizer?.let { eq ->
            runCatching {
                val bands = eq.numberOfBands.toInt()
                val range = eq.bandLevelRange
                val minMb = range[0].toInt()
                val maxMb = range[1].toInt()
                for (b in 0 until bands) {
                    val mappedIdx = ((b.toFloat() / bands.coerceAtLeast(1)) * (gainsDb.size - 1)).toInt()
                    val millibels = (gainsDb[mappedIdx] * 100f).toInt().coerceIn(minMb, maxMb)
                    eq.setBandLevel(b.toShort(), millibels.toShort())
                }
                eq.enabled = true
            }
        }
    }

    private fun attachToSession(
        session: ExternalAudioSessionSnapshot,
        eqConfig: EqConfig,
        deviceProfile: DeviceProfile
    ) {
        release()
        // Prefer API 28+ DynamicsProcessing (cleaner multi-band post-EQ + soft limiter)
        val dpAttached = try {
            val builder = DynamicsProcessing.Config.Builder(
                DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
                2,
                true,
                1,
                false,
                0,
                true,
                10,
                true
            )
            val cfg = builder.build()
            val dp = DynamicsProcessing(0, session.sessionId, cfg)
            dp.enabled = true
            dynamicsProcessing = dp
            attachedSessionId = session.sessionId
            attachedPackage = session.packageName
            updateParameters(eqConfig, deviceProfile)
            lastStatus = ExperimentalSessionAttachStatus.ATTACHED_DYNAMICS_PROCESSING
            lastDetailMessage =
                "DynamicsProcessing attached cleanly to ${session.packageName} (session ${session.sessionId}). Audio is NOT captured or replayed."
            true
        } catch (t: Throwable) {
            runCatching { dynamicsProcessing?.release() }
            dynamicsProcessing = null
            false
        }

        if (dpAttached) return

        // Fallback to standard Android Equalizer for consenting external session
        try {
            val eq = Equalizer(0, session.sessionId)
            eq.enabled = true
            fallbackEqualizer = eq
            attachedSessionId = session.sessionId
            attachedPackage = session.packageName
            updateParameters(eqConfig, deviceProfile)
            lastStatus = ExperimentalSessionAttachStatus.ATTACHED_EQUALIZER_FALLBACK
            lastDetailMessage =
                "Equalizer attached to ${session.packageName} (session ${session.sessionId})."
        } catch (t: Throwable) {
            release()
            lastStatus = ExperimentalSessionAttachStatus.FAILED_OR_REJECTED
            lastDetailMessage =
                "Device HAL or ROM rejected AudioEffect attachment for ${session.packageName} (session ${session.sessionId}): ${t.javaClass.simpleName}."
        }
    }

    fun release() {
        runCatching { dynamicsProcessing?.enabled = false }
        runCatching { dynamicsProcessing?.release() }
        runCatching { fallbackEqualizer?.enabled = false }
        runCatching { fallbackEqualizer?.release() }
        dynamicsProcessing = null
        fallbackEqualizer = null
        attachedSessionId = null
        attachedPackage = null
    }
}
