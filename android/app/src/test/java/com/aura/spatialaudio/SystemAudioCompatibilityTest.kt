package com.aura.spatialaudio

import com.aura.spatialaudio.dsp.DeviceProfile
import com.aura.spatialaudio.dsp.DeviceProfileId
import com.aura.spatialaudio.dsp.EqConfig
import com.aura.spatialaudio.system.CompatibilityClassifier
import com.aura.spatialaudio.system.SupportState
import org.junit.Assert.*
import org.junit.Test

class SystemAudioCompatibilityTest {

    @Test
    fun `session 0 global effect classifies unsupported when hardware descriptors exist but session 0 is blocked`() {
        val state = CompatibilityClassifier.classifySessionZeroGlobalEffect(
            sessionZeroEqSucceeded = false,
            sessionZeroDynamicsSucceeded = false,
            hasAnyHardwareEffect = true
        )
        assertEquals(SupportState.UNSUPPORTED, state)

        val accepted = CompatibilityClassifier.classifySessionZeroGlobalEffect(
            sessionZeroEqSucceeded = false,
            sessionZeroDynamicsSucceeded = true,
            hasAnyHardwareEffect = true
        )
        assertEquals(SupportState.SUPPORTED, accepted)
    }

    @Test
    fun `apple music session stays unverified until matching session broadcast is observed`() {
        assertEquals(
            SupportState.UNVERIFIED,
            CompatibilityClassifier.classifyExternalAppSession(null, null)
        )
        assertEquals(
            SupportState.UNVERIFIED,
            CompatibilityClassifier.classifyExternalAppSession("com.spotify.music", 42)
        )
        assertEquals(
            SupportState.SUPPORTED,
            CompatibilityClassifier.classifyExternalAppSession("com.apple.android.music", 108)
        )
    }

    @Test
    fun `dynamics post eq band mapping safely clamps extreme gains and vocal reduction`() {
        val eq = EqConfig(
            enabled = true,
            preampDb = 6f,
            bassDb = 12f,
            midrangeDb = 0f,
            trebleDb = 12f,
            vocalReductionPercent = 100f,
            bandGainsDb = List(10) { 10f }
        )
        val profile = DeviceProfile(
            id = DeviceProfileId.WIRED_HEADPHONES,
            bassTrimDb = 4f,
            midTrimDb = 0f,
            trebleTrimDb = 4f,
            widthScale = 1.08f
        )

        val bands = CompatibilityClassifier.buildSafeDynamicsPostEqBandsDb(eq, profile)
        assertEquals(10, bands.size)
        for (gain in bands) {
            assertTrue("Gain $gain must stay within -12..12 dB", gain in -12f..12f)
            assertTrue("Peak gain $gain should be safety-trimmed <= 9.01 dB", gain <= 9.01f)
        }
    }
}
