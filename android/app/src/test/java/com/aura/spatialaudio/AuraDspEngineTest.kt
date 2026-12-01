package com.aura.spatialaudio

import com.aura.spatialaudio.dsp.*
import org.junit.Assert.*
import org.junit.Test
import kotlin.math.abs
import kotlin.math.sin

class AuraDspEngineTest {

    @Test
    fun `all 13 spatial profiles exist and default to stationary mode`() {
        assertEquals(13, SpatialProfiles.ALL_13.size)
        SpatialProfiles.ALL_13.forEach { spec ->
            assertFalse("${spec.id} should default to stationary", spec.params.motionEnabled)
        }
    }

    @Test
    fun `dsp engine processes stereo buffer cleanly with limiter and L R balance`() {
        val engine = AuraDspEngine(sampleRate = 48000)
        val eq = EqConfig(
            enabled = true,
            bandCount = EqBandCount.TEN,
            bassDb = 3f,
            midrangeDb = 1.5f,
            trebleDb = 2f,
            vocalReductionPercent = 50f,
            balance = 100f // Full right
        )
        val profile = DeviceProfile(DeviceProfileId.WIRED_HEADPHONES, 0.5f, 0f, 0f, 1.08f)
        engine.updateState(SpatialProfiles.interpolate("16d", 80f, true), eq, profile, isEnabled = true)

        val frames = 1024
        val pcm = FloatArray(frames * 2)
        for (i in 0 until frames) {
            val s = (0.6f * sin(2.0 * Math.PI * 440.0 * i / 48000.0)).toFloat()
            pcm[i * 2] = s
            pcm[i * 2 + 1] = s
        }

        engine.processInterleavedStereo(pcm, frames)

        var maxLeft = 0f
        var maxRight = 0f
        for (i in 0 until frames) {
            val l = pcm[i * 2]
            val r = pcm[i * 2 + 1]
            assertTrue("Samples must remain finite", l.isFinite() && r.isFinite())
            assertTrue("Limiter must keep samples <= 0.99", abs(l) <= 0.99f && abs(r) <= 0.99f)
            if (abs(l) > maxLeft) maxLeft = abs(l)
            if (abs(r) > maxRight) maxRight = abs(r)
        }
        assertTrue("Full-right balance should silence left channel", maxLeft < 0.01f)
        assertTrue("Right channel should carry signal", maxRight > 0.1f)
    }

    @Test
    fun `directional motion pan remains bounded for L to R and R to L`() {
        assertTrue(AuraDspEngine.computeMotionPan(0.0, MotionDirection.LEFT_TO_RIGHT) <= -0.99f)
        assertTrue(AuraDspEngine.computeMotionPan(0.85, MotionDirection.LEFT_TO_RIGHT) >= 0.95f)
        assertTrue(AuraDspEngine.computeMotionPan(0.0, MotionDirection.RIGHT_TO_LEFT) >= 0.99f)
        assertTrue(AuraDspEngine.computeMotionPan(0.85, MotionDirection.RIGHT_TO_LEFT) <= -0.95f)
    }
}
