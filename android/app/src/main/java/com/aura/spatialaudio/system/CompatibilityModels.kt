package com.aura.spatialaudio.system

import com.aura.spatialaudio.dsp.DeviceProfile
import com.aura.spatialaudio.dsp.EqConfig
import kotlin.math.abs

enum class SupportState(val label: String) {
    SUPPORTED("Supported"),
    UNSUPPORTED("Unsupported"),
    UNVERIFIED("Unverified")
}

enum class ExperimentalSessionAttachStatus(val label: String) {
    DISABLED("Disabled (Safe Default)"),
    WAITING_FOR_EXTERNAL_SESSION("Enabled · Waiting for player session broadcast"),
    ATTACHED_DYNAMICS_PROCESSING("Attached (DynamicsProcessing EQ/Limiter)"),
    ATTACHED_EQUALIZER_FALLBACK("Attached (Android Equalizer Fallback)"),
    FAILED_OR_REJECTED("Rejected by HAL / OS for this session")
}

data class CapabilityProbeRow(
    val id: String,
    val title: String,
    val status: SupportState,
    val summary: String,
    val detail: String
)

data class SpatializerSnapshot(
    val apiSupported: Boolean,
    val isAvailable: Boolean,
    val isEnabled: Boolean,
    val immersiveLevelLabel: String,
    val headTrackerAvailable: Boolean
)

/**
 * Pure JVM-testable compatibility classification & safe DynamicsProcessing band-mapping helpers.
 */
object CompatibilityClassifier {

    val STANDARD_10_BAND_FREQS_HZ = floatArrayOf(
        31f, 62f, 125f, 250f, 500f, 1000f, 2000f, 4000f, 8000f, 16000f
    )

    fun classifySessionZeroGlobalEffect(
        sessionZeroEqSucceeded: Boolean,
        sessionZeroDynamicsSucceeded: Boolean,
        hasAnyHardwareEffect: Boolean
    ): SupportState {
        if (sessionZeroEqSucceeded || sessionZeroDynamicsSucceeded) {
            return SupportState.SUPPORTED
        }
        return if (hasAnyHardwareEffect) SupportState.UNSUPPORTED else SupportState.UNVERIFIED
    }

    fun classifyExternalAppSession(
        activePackageName: String?,
        activeSessionId: Int?,
        targetPackageHint: String = "com.apple.android.music"
    ): SupportState {
        if (activePackageName == targetPackageHint && (activeSessionId ?: 0) > 0) {
            return SupportState.SUPPORTED
        }
        return SupportState.UNVERIFIED
    }

    /**
     * Combines AURA EqConfig + DeviceProfile trims into 10 clamped Post-EQ band gains (-12..+12 dB)
     * suitable for Android DynamicsProcessing (API 28+) without risking clipping.
     */
    fun buildSafeDynamicsPostEqBandsDb(
        eqConfig: EqConfig,
        deviceProfile: DeviceProfile
    ): FloatArray {
        val result = FloatArray(10)
        for (i in 0 until 10) {
            val baseBand = eqConfig.bandGainsDb.getOrElse(i) { 0f }
            val macroTrim = when {
                i <= 2 -> eqConfig.bassDb + deviceProfile.bassTrimDb
                i in 3..6 -> eqConfig.midrangeDb + deviceProfile.midTrimDb
                else -> eqConfig.trebleDb + deviceProfile.trebleTrimDb
            }
            val vocalReductionMidScoop = if (i in 4..6 && eqConfig.vocalReductionPercent > 0f) {
                -(eqConfig.vocalReductionPercent / 100f) * 4.5f
            } else {
                0f
            }
            // Apply preamp and gentle safety headroom when boosts accumulate
            val combined = baseBand + (macroTrim * 0.65f) + vocalReductionMidScoop + (eqConfig.preampDb * 0.5f)
            result[i] = combined.coerceIn(-12f, 12f)
        }
        // Prevent excessive overall gain buildup across bands
        val peakBoost = result.maxOrNull() ?: 0f
        if (peakBoost > 9f && abs(peakBoost) > 0.01f) {
            val trim = peakBoost - 9f
            for (i in result.indices) {
                result[i] = (result[i] - trim).coerceIn(-12f, 12f)
            }
        }
        return result
    }
}
