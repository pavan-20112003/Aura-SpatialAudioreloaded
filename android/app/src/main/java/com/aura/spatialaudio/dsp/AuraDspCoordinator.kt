package com.aura.spatialaudio.dsp

import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi

/**
 * Shared real-time DSP coordinator connecting Jetpack Compose UI state directly to
 * Media3 ExoPlayer's AuraExoAudioProcessor inside AuraMediaService without restarting playback.
 */
@OptIn(UnstableApi::class)
object AuraDspCoordinator {
    val dspEngine: AuraDspEngine = AuraDspEngine(48000)
    val audioProcessor: AuraExoAudioProcessor = AuraExoAudioProcessor(dspEngine)

    fun applyState(
        params: DspParams,
        eq: EqConfig,
        profile: DeviceProfile,
        isEnabled: Boolean
    ) {
        dspEngine.updateState(
            params = params,
            eq = eq,
            profile = profile,
            isEnabled = isEnabled
        )
    }
}
