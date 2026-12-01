package com.aura.spatialaudio.dsp

data class SpatialProfileSpec(
    val id: String,
    val name: String,
    val tagline: String,
    val params: DspParams
)

object SpatialProfiles {
    val ORIGINAL = DspParams(
        stereoWidth = 100f,
        midSideBalanceDb = 0f,
        depthPercent = 0f,
        earlyReflectionsPercent = 0f,
        reverbPercent = 0f,
        bassPreservationPercent = 100f,
        trebleClarityDb = 0f,
        vocalPreservationPercent = 100f,
        instrumentSeparationPercent = 0f,
        outputGainDb = 0f,
        wetDryMixPercent = 0f,
        motionEnabled = false,
        motionDirection = MotionDirection.PING_PONG,
        motionRateHz = 0.12f,
        motionDepthPercent = 35f,
        limiterEnabled = true,
        monoCheck = false
    )

    val ALL_13: List<SpatialProfileSpec> = listOf(
        SpatialProfileSpec("original", "Original", "Bit-transparent dry reference", ORIGINAL),
        SpatialProfileSpec(
            "natural", "Natural Spatial", "Mastering-grade acoustic air",
            DspParams(122f, 0.5f, 22f, 20f, 12f, 94f, 0.8f, 90f, 24f, -0.3f, 65f)
        ),
        SpatialProfileSpec(
            "8d", "8D", "Intimate studio surround stage",
            DspParams(134f, -0.4f, 32f, 28f, 18f, 90f, 1.1f, 84f, 36f, -0.5f, 76f)
        ),
        SpatialProfileSpec(
            "16d", "16D", "Balanced club-stage depth",
            DspParams(142f, -0.7f, 40f, 34f, 22f, 88f, 1.4f, 82f, 45f, -0.7f, 80f)
        ),
        SpatialProfileSpec(
            "32d", "32D", "Wide concert studio horizon",
            DspParams(150f, -1.0f, 48f, 40f, 26f, 86f, 1.6f, 80f, 54f, -0.9f, 84f)
        ),
        SpatialProfileSpec(
            "64d", "64D", "Multi-layered room depth",
            DspParams(156f, -1.2f, 56f, 46f, 30f, 84f, 1.8f, 78f, 62f, -1.1f, 86f)
        ),
        SpatialProfileSpec(
            "128d", "128D", "High-definition acoustic hall",
            DspParams(162f, -1.5f, 64f, 52f, 34f, 82f, 2.0f, 76f, 68f, -1.3f, 88f)
        ),
        SpatialProfileSpec(
            "256d", "256D", "Cinema soundstage architecture",
            DspParams(168f, -1.8f, 70f, 58f, 38f, 80f, 2.1f, 74f, 74f, -1.5f, 90f)
        ),
        SpatialProfileSpec(
            "512d", "512D", "Panoramic orchestral dome",
            DspParams(174f, -2.0f, 76f, 64f, 42f, 78f, 2.3f, 72f, 80f, -1.7f, 92f)
        ),
        SpatialProfileSpec(
            "1000d", "1000D", "Ultra-wide acoustic field",
            DspParams(178f, -2.2f, 82f, 68f, 46f, 76f, 2.4f, 70f, 84f, -1.9f, 94f)
        ),
        SpatialProfileSpec(
            "5000d", "5000D", "Atmospheric spatial expanse",
            DspParams(183f, -2.5f, 88f, 74f, 50f, 74f, 2.6f, 68f, 88f, -2.1f, 96f)
        ),
        SpatialProfileSpec(
            "8000d", "8000D", "Maximum controlled immersion",
            DspParams(188f, -2.8f, 94f, 78f, 54f, 72f, 2.8f, 66f, 92f, -2.4f, 98f)
        ),
        SpatialProfileSpec(
            "custom", "Custom Studio", "User-defined mastering chain",
            DspParams(140f, -0.6f, 38f, 32f, 20f, 88f, 1.2f, 82f, 48f, -0.6f, 82f)
        )
    )

    fun interpolate(
        profileId: String,
        intensityPercent: Float,
        stationaryMode: Boolean,
        direction: MotionDirection = MotionDirection.PING_PONG
    ): DspParams {
        val spec = ALL_13.find { it.id == profileId } ?: ALL_13[1]
        if (spec.id == "original") {
            return ORIGINAL.copy(
                motionEnabled = !stationaryMode,
                motionDirection = direction
            )
        }
        val t = (intensityPercent / 100f).coerceIn(0f, 1f)
        fun lerp(a: Float, b: Float) = a + (b - a) * t
        val tgt = spec.params
        return DspParams(
            stereoWidth = lerp(ORIGINAL.stereoWidth, tgt.stereoWidth),
            midSideBalanceDb = lerp(ORIGINAL.midSideBalanceDb, tgt.midSideBalanceDb),
            depthPercent = lerp(ORIGINAL.depthPercent, tgt.depthPercent),
            earlyReflectionsPercent = lerp(ORIGINAL.earlyReflectionsPercent, tgt.earlyReflectionsPercent),
            reverbPercent = lerp(ORIGINAL.reverbPercent, tgt.reverbPercent),
            bassPreservationPercent = lerp(ORIGINAL.bassPreservationPercent, tgt.bassPreservationPercent),
            trebleClarityDb = lerp(ORIGINAL.trebleClarityDb, tgt.trebleClarityDb),
            vocalPreservationPercent = lerp(ORIGINAL.vocalPreservationPercent, tgt.vocalPreservationPercent),
            instrumentSeparationPercent = lerp(ORIGINAL.instrumentSeparationPercent, tgt.instrumentSeparationPercent),
            outputGainDb = lerp(ORIGINAL.outputGainDb, tgt.outputGainDb),
            wetDryMixPercent = lerp(0f, tgt.wetDryMixPercent),
            motionEnabled = !stationaryMode,
            motionDirection = direction,
            motionRateHz = tgt.motionRateHz,
            motionDepthPercent = tgt.motionDepthPercent * (0.4f + 0.6f * t),
            limiterEnabled = true,
            monoCheck = false
        )
    }

    fun frequenciesFor(bandCount: EqBandCount): FloatArray = when (bandCount) {
        EqBandCount.FIVE -> floatArrayOf(60f, 230f, 910f, 3600f, 12000f)
        EqBandCount.TEN -> floatArrayOf(31f, 62f, 125f, 250f, 500f, 1000f, 2000f, 4000f, 8000f, 16000f)
        EqBandCount.TWENTY -> floatArrayOf(
            31f, 44f, 62f, 88f, 125f, 177f, 250f, 354f, 500f, 707f,
            1000f, 1414f, 2000f, 2828f, 4000f, 5657f, 8000f, 11314f, 14000f, 16000f
        )
    }
}
