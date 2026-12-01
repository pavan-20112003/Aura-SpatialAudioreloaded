package com.aura.spatialaudio.dsp

import kotlin.math.*

/**
 * Pure Kotlin real-time stereo float32 DSP processor for AURA Player Mode & Media3 ExoPlayer.
 * Signal chain:
 *   Preamp -> Bass Shelf -> N-Band Peaking EQ (5/10/20) -> Midrange (1kHz) -> Treble Shelf
 *   -> Mid-Side Matrix (Bass Side Preservation, Vocal Focus/Reduction, Instrument Lift, Width)
 *   -> Stationary Early Reflection Delay Diffuser -> Device Profile Calibration -> L/R Balance
 *   -> Optional 8D/16D Directional Motion Panner -> Soft-Knee Peak Limiter.
 *
 * Thread-safe parameter updates allow switching spatial profiles, EQ, and device trims in real time
 * without restarting playback or introducing audio gaps.
 */
class AuraDspEngine(
    initialSampleRate: Int = 48000
) {
    private class StereoBiquad {
        @Volatile var b0 = 1f
        @Volatile var b1 = 0f
        @Volatile var b2 = 0f
        @Volatile var a1 = 0f
        @Volatile var a2 = 0f
        private var xl1 = 0f; private var xl2 = 0f
        private var yl1 = 0f; private var yl2 = 0f
        private var xr1 = 0f; private var xr2 = 0f
        private var yr1 = 0f; private var yr2 = 0f

        fun reset() {
            xl1 = 0f; xl2 = 0f; yl1 = 0f; yl2 = 0f
            xr1 = 0f; xr2 = 0f; yr1 = 0f; yr2 = 0f
        }

        fun configurePeaking(sampleRate: Int, freqHz: Float, q: Float, gainDb: Float) {
            if (abs(gainDb) < 0.02f) {
                b0 = 1f; b1 = 0f; b2 = 0f; a1 = 0f; a2 = 0f
                return
            }
            val a = 10.0.pow(gainDb / 40.0)
            val w0 = 2.0 * PI * min(freqHz.toDouble(), sampleRate * 0.45) / sampleRate
            val cosW0 = cos(w0)
            val alpha = sin(w0) / (2.0 * q)
            val norm = 1.0 + alpha / a
            b0 = ((1.0 + alpha * a) / norm).toFloat()
            b1 = ((-2.0 * cosW0) / norm).toFloat()
            b2 = ((1.0 - alpha * a) / norm).toFloat()
            a1 = ((-2.0 * cosW0) / norm).toFloat()
            a2 = ((1.0 - alpha / a) / norm).toFloat()
        }

        fun configureLowShelf(sampleRate: Int, freqHz: Float, gainDb: Float) {
            if (abs(gainDb) < 0.02f) {
                b0 = 1f; b1 = 0f; b2 = 0f; a1 = 0f; a2 = 0f
                return
            }
            val a = 10.0.pow(gainDb / 40.0)
            val w0 = 2.0 * PI * min(freqHz.toDouble(), sampleRate * 0.45) / sampleRate
            val cosW0 = cos(w0)
            val sinW0 = sin(w0)
            val sqrtA2 = 2.0 * sqrt(a) * (sinW0 / 2.0 * sqrt(2.0))
            val norm = (a + 1.0) + (a - 1.0) * cosW0 + sqrtA2
            b0 = (a * ((a + 1.0) - (a - 1.0) * cosW0 + sqrtA2) / norm).toFloat()
            b1 = (2.0 * a * ((a - 1.0) - (a + 1.0) * cosW0) / norm).toFloat()
            b2 = (a * ((a + 1.0) - (a - 1.0) * cosW0 - sqrtA2) / norm).toFloat()
            a1 = (-2.0 * ((a - 1.0) + (a + 1.0) * cosW0) / norm).toFloat()
            a2 = (((a + 1.0) + (a - 1.0) * cosW0 - sqrtA2) / norm).toFloat()
        }

        fun configureHighShelf(sampleRate: Int, freqHz: Float, gainDb: Float) {
            if (abs(gainDb) < 0.02f) {
                b0 = 1f; b1 = 0f; b2 = 0f; a1 = 0f; a2 = 0f
                return
            }
            val a = 10.0.pow(gainDb / 40.0)
            val w0 = 2.0 * PI * min(freqHz.toDouble(), sampleRate * 0.45) / sampleRate
            val cosW0 = cos(w0)
            val sinW0 = sin(w0)
            val sqrtA2 = 2.0 * sqrt(a) * (sinW0 / 2.0 * sqrt(2.0))
            val norm = (a + 1.0) - (a - 1.0) * cosW0 + sqrtA2
            b0 = (a * ((a + 1.0) + (a - 1.0) * cosW0 + sqrtA2) / norm).toFloat()
            b1 = (-2.0 * a * ((a - 1.0) + (a + 1.0) * cosW0) / norm).toFloat()
            b2 = (a * ((a + 1.0) + (a - 1.0) * cosW0 - sqrtA2) / norm).toFloat()
            a1 = (2.0 * ((a - 1.0) - (a + 1.0) * cosW0) / norm).toFloat()
            a2 = (((a + 1.0) - (a - 1.0) * cosW0 - sqrtA2) / norm).toFloat()
        }

        fun processLeft(x: Float): Float {
            val y = b0 * x + b1 * xl1 + b2 * xl2 - a1 * yl1 - a2 * yl2
            xl2 = xl1; xl1 = x; yl2 = yl1; yl1 = y
            return y
        }

        fun processRight(x: Float): Float {
            val y = b0 * x + b1 * xr1 + b2 * xr2 - a1 * yr1 - a2 * yr2
            xr2 = xr1; xr1 = x; yr2 = yr1; yr1 = y
            return y
        }
    }

    private val stateLock = Any()

    @Volatile
    var sampleRate: Int = initialSampleRate.coerceIn(8000, 192000)
        private set

    @Volatile private var dspParams = DspParams()
    @Volatile private var eqConfig = EqConfig()
    @Volatile private var deviceProfile = DeviceProfile(DeviceProfileId.WIRED_HEADPHONES, 0.5f, 0f, 0f, 1.08f)
    @Volatile private var enabled = true

    private val bassShelf = StereoBiquad()
    private val midContour = StereoBiquad()
    private val trebleShelf = StereoBiquad()
    private val bandFilters = Array(20) { StereoBiquad() }
    private val bassSideCut = StereoBiquad()
    private val vocalMidCut = StereoBiquad()
    private val devBassTrim = StereoBiquad()
    private val devMidTrim = StereoBiquad()
    private val devTrebleTrim = StereoBiquad()

    // Early reflection & micro-depth stereo ring buffers
    private var maxDelaySamples = max(2048, (this.sampleRate * 0.08f).toInt())
    private var delayL = FloatArray(maxDelaySamples)
    private var delayR = FloatArray(maxDelaySamples)
    private var delayWriteIdx = 0
    private var motionPhase = 0.0
    private var limiterEnv = 1.0f

    init {
        recomputeFiltersLocked()
    }

    fun setSampleRate(newSampleRate: Int) {
        val clamped = newSampleRate.coerceIn(8000, 192000)
        synchronized(stateLock) {
            if (clamped != sampleRate) {
                sampleRate = clamped
                maxDelaySamples = max(2048, (clamped * 0.08f).toInt())
                delayL = FloatArray(maxDelaySamples)
                delayR = FloatArray(maxDelaySamples)
                delayWriteIdx = 0
                resetStreamStateLocked()
                recomputeFiltersLocked()
            }
        }
    }

    fun resetStreamState() {
        synchronized(stateLock) {
            resetStreamStateLocked()
        }
    }

    private fun resetStreamStateLocked() {
        bassShelf.reset()
        midContour.reset()
        trebleShelf.reset()
        for (f in bandFilters) f.reset()
        bassSideCut.reset()
        vocalMidCut.reset()
        devBassTrim.reset()
        devMidTrim.reset()
        devTrebleTrim.reset()
        delayL.fill(0f)
        delayR.fill(0f)
        delayWriteIdx = 0
        limiterEnv = 1.0f
    }

    fun updateState(
        params: DspParams = dspParams,
        eq: EqConfig = eqConfig,
        profile: DeviceProfile = deviceProfile,
        isEnabled: Boolean = enabled
    ) {
        synchronized(stateLock) {
            dspParams = params
            eqConfig = eq
            deviceProfile = profile
            enabled = isEnabled
            recomputeFiltersLocked()
        }
    }

    private fun recomputeFiltersLocked() {
        val sr = sampleRate
        val eqOn = eqConfig.enabled
        bassShelf.configureLowShelf(sr, 110f, if (eqOn) eqConfig.bassDb else 0f)
        midContour.configurePeaking(sr, 1000f, 0.85f, if (eqOn) eqConfig.midrangeDb else 0f)
        trebleShelf.configureHighShelf(sr, 8500f, if (eqOn) eqConfig.trebleDb else 0f)

        val freqs = SpatialProfiles.frequenciesFor(eqConfig.bandCount)
        val q = when (eqConfig.bandCount) {
            EqBandCount.FIVE -> 1.35f
            EqBandCount.TEN -> 2.0f
            EqBandCount.TWENTY -> 3.2f
        }
        for (i in 0 until 20) {
            if (eqOn && i < freqs.size) {
                val gain = eqConfig.bandGainsDb.getOrElse(i) { 0f }.coerceIn(-12f, 12f)
                bandFilters[i].configurePeaking(sr, freqs[i], q, gain)
            } else {
                bandFilters[i].configurePeaking(sr, 1000f, 1f, 0f)
            }
        }

        val wetMix = dspParams.wetDryMixPercent.coerceIn(0f, 100f) / 100f
        bassSideCut.configureLowShelf(
            sr,
            145f,
            -(dspParams.bassPreservationPercent / 100f) * 18f * wetMix
        )
        vocalMidCut.configurePeaking(
            sr,
            1150f,
            0.65f,
            -(eqConfig.vocalReductionPercent.coerceIn(0f, 100f) / 100f) * 16f
        )

        devBassTrim.configureLowShelf(sr, 115f, deviceProfile.bassTrimDb)
        devMidTrim.configurePeaking(sr, 1200f, 0.8f, deviceProfile.midTrimDb)
        devTrebleTrim.configureHighShelf(sr, 7500f, deviceProfile.trebleTrimDb)
    }

    /**
     * Processes interleaved stereo PCM samples in-place (-1f .. +1f).
     */
    fun processInterleavedStereo(buffer: FloatArray, frames: Int) {
        if (!enabled || frames <= 0) return

        val curDsp = dspParams
        val curEq = eqConfig
        val curDev = deviceProfile
        val sr = sampleRate

        val preampGain = if (curEq.enabled) dbToGain(curEq.preampDb) else 1f
        val bandCount = curEq.bandCount.count
        val wetMix = curDsp.wetDryMixPercent.coerceIn(0f, 100f) / 100f
        val effectiveWidth = (1f + ((curDsp.stereoWidth / 100f) - 1f) * wetMix) * curDev.widthScale
        val msBal = curDsp.midSideBalanceDb * wetMix
        val midDropFactor = 1f - (curEq.vocalReductionPercent.coerceIn(0f, 100f) / 100f) * 0.45f
        val midGainVal = dbToGain(msBal * 0.4f) * midDropFactor
        val sideGainVal = effectiveWidth * dbToGain(-msBal * 0.4f)

        val ambience = ((curDsp.earlyReflectionsPercent * 0.55f + curDsp.depthPercent * 0.25f + curDsp.reverbPercent * 0.2f) / 100f) * wetMix * 0.28f
        val curMaxDelay = maxDelaySamples
        val dL = delayL
        val dR = delayR
        val tapL1 = min(curMaxDelay - 1, (sr * 0.009f).toInt())
        val tapL2 = min(curMaxDelay - 1, (sr * 0.023f).toInt())
        val tapR1 = min(curMaxDelay - 1, (sr * 0.013f).toInt())
        val tapR2 = min(curMaxDelay - 1, (sr * 0.029f).toInt())

        val balance = curEq.balance.coerceIn(-100f, 100f)
        val balGainL = if (balance > 0f) 1f - balance / 100f else 1f
        val balGainR = if (balance < 0f) 1f + balance / 100f else 1f
        val outGain = dbToGain(curDsp.outputGainDb)
        val limitOn = curDsp.limiterEnabled || curEq.limiterEnabled

        val phaseStep = curDsp.motionRateHz.coerceIn(0.05f, 0.35f) / sr.toDouble()
        val motionDepth = if (curDsp.motionEnabled) (curDsp.motionDepthPercent / 100f) * 0.85f * wetMix else 0f

        for (i in 0 until frames) {
            val idxL = i * 2
            val idxR = idxL + 1
            var l = buffer[idxL] * preampGain
            var r = buffer[idxR] * preampGain

            if (curEq.enabled) {
                l = bassShelf.processLeft(l)
                r = bassShelf.processRight(r)
                for (b in 0 until bandCount) {
                    l = bandFilters[b].processLeft(l)
                    r = bandFilters[b].processRight(r)
                }
                l = midContour.processLeft(l)
                r = midContour.processRight(r)
                l = trebleShelf.processLeft(l)
                r = trebleShelf.processRight(r)
            }

            // Mid-Side encoding + processing
            var mid = 0.5f * (l + r)
            var side = 0.5f * (l - r)
            mid = vocalMidCut.processLeft(mid) * midGainVal
            side = bassSideCut.processRight(side) * sideGainVal

            var outL = mid + side
            var outR = mid - side

            // Stationary early-reflection diffuser
            dL[delayWriteIdx] = outL
            dR[delayWriteIdx] = outR
            val refL = dL[(delayWriteIdx - tapL1 + curMaxDelay) % curMaxDelay] * 0.6f -
                dR[(delayWriteIdx - tapL2 + curMaxDelay) % curMaxDelay] * 0.4f
            val refR = dR[(delayWriteIdx - tapR1 + curMaxDelay) % curMaxDelay] * 0.6f +
                dL[(delayWriteIdx - tapR2 + curMaxDelay) % curMaxDelay] * 0.4f
            delayWriteIdx = (delayWriteIdx + 1) % curMaxDelay

            outL = outL * (1f - ambience * 0.25f) + refL * ambience
            outR = outR * (1f - ambience * 0.25f) + refR * ambience

            // Device output trim calibration
            outL = devTrebleTrim.processLeft(devMidTrim.processLeft(devBassTrim.processLeft(outL)))
            outR = devTrebleTrim.processRight(devMidTrim.processRight(devBassTrim.processRight(outR)))

            // L/R Balance
            outL *= balGainL
            outR *= balGainR

            // Optional 8D/16D motion panner (OFF by default)
            if (motionDepth > 0.001f) {
                val pan = (computeMotionPan(motionPhase, curDsp.motionDirection) * motionDepth).coerceIn(-1f, 1f)
                val panL = cos(((pan + 1f) * 0.25f * PI).toFloat()) * 1.15f
                val panR = sin(((pan + 1f) * 0.25f * PI).toFloat()) * 1.15f
                outL *= panL
                outR *= panR
                motionPhase = (motionPhase + phaseStep) % 1.0
            }

            outL *= outGain
            outR *= outGain

            if (curDsp.monoCheck) {
                val m = 0.5f * (outL + outR)
                outL = m
                outR = m
            }

            if (limitOn) {
                val peak = max(abs(outL), abs(outR))
                val targetEnv = if (peak > 0.89f) 0.89f / peak else 1.0f
                val coeff = if (targetEnv < limiterEnv) 0.25f else 0.0015f
                limiterEnv += coeff * (targetEnv - limiterEnv)
                outL = (outL * limiterEnv).coerceIn(-0.98f, 0.98f)
                outR = (outR * limiterEnv).coerceIn(-0.98f, 0.98f)
            }

            buffer[idxL] = outL
            buffer[idxR] = outR
        }
    }

    companion object {
        fun dbToGain(db: Float): Float = 10.0.pow(db / 20.0).toFloat()

        fun computeMotionPan(phase: Double, direction: MotionDirection): Float {
            val p = ((phase % 1.0) + 1.0) % 1.0
            return when (direction) {
                MotionDirection.LEFT_TO_RIGHT ->
                    if (p < 0.86) (-1.0 + 2.0 * (p / 0.86)).toFloat()
                    else cos(((p - 0.86) / 0.14) * PI).toFloat()
                MotionDirection.RIGHT_TO_LEFT ->
                    if (p < 0.86) (1.0 - 2.0 * (p / 0.86)).toFloat()
                    else (-cos(((p - 0.86) / 0.14) * PI)).toFloat()
                MotionDirection.PING_PONG -> sin(2.0 * PI * p).toFloat()
            }
        }
    }
}
