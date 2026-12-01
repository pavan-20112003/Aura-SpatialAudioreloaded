package com.aura.spatialaudio.dsp

enum class MotionDirection {
    PING_PONG,
    LEFT_TO_RIGHT,
    RIGHT_TO_LEFT
}

enum class EqBandCount(val count: Int) {
    FIVE(5),
    TEN(10),
    TWENTY(20)
}

enum class DeviceProfileId(val displayName: String, val description: String) {
    WIRED_IEM("Wired IEM", "High-isolation in-ear monitors with tight sub-bass control"),
    WIRED_HEADPHONES("Wired Headphones", "Over-ear studio headphones with full stage expansion"),
    BT_HEADPHONES("Bluetooth Headphones", "Wireless over-ear compensation for codec treble roll-off"),
    BT_EARBUDS("Bluetooth Earbuds", "True wireless seal warmth balance and safe stage width"),
    PHONE_SPEAKERS("Phone Speakers", "Protects micro-drivers from sub clipping and lifts vocal mids"),
    EXTERNAL_SPEAKERS("External Speakers", "Controlled near-field stereo width to reduce crosstalk"),
    CUSTOM("Custom", "User-defined bass, midrange, treble trim and width calibration")
}

data class DeviceProfile(
    val id: DeviceProfileId,
    val bassTrimDb: Float,
    val midTrimDb: Float,
    val trebleTrimDb: Float,
    val widthScale: Float
)

data class DspParams(
    val stereoWidth: Float = 122f,
    val midSideBalanceDb: Float = 0.5f,
    val depthPercent: Float = 22f,
    val earlyReflectionsPercent: Float = 20f,
    val reverbPercent: Float = 12f,
    val bassPreservationPercent: Float = 94f,
    val trebleClarityDb: Float = 0.8f,
    val vocalPreservationPercent: Float = 90f,
    val instrumentSeparationPercent: Float = 24f,
    val outputGainDb: Float = -0.3f,
    val wetDryMixPercent: Float = 65f,
    val motionEnabled: Boolean = false,
    val motionDirection: MotionDirection = MotionDirection.PING_PONG,
    val motionRateHz: Float = 0.12f,
    val motionDepthPercent: Float = 35f,
    val limiterEnabled: Boolean = true,
    val monoCheck: Boolean = false
)

data class EqConfig(
    val enabled: Boolean = false,
    val bandCount: EqBandCount = EqBandCount.TEN,
    val preampDb: Float = 0f,
    val bassDb: Float = 0f,
    val midrangeDb: Float = 0f,
    val trebleDb: Float = 0f,
    val vocalReductionPercent: Float = 0f,
    val balance: Float = 0f, // -100 Left .. +100 Right
    val bandGainsDb: List<Float> = List(10) { 0f },
    val limiterEnabled: Boolean = true
)

data class AudioPreset(
    val id: String,
    val name: String,
    val description: String,
    val params: DspParams,
    val eqConfig: EqConfig,
    val isBuiltIn: Boolean = false
)
