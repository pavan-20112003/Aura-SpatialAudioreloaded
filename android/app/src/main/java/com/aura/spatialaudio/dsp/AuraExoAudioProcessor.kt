package com.aura.spatialaudio.dsp

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.audio.AudioProcessor.AudioFormat
import androidx.media3.common.audio.AudioProcessor.UnhandledAudioFormatException
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.roundToInt

/**
 * Real-time Media3 ExoPlayer AudioProcessor bridging decoded PCM buffers directly through AuraDspEngine:
 *   Media3 Decoder -> PCM 16-bit / Float32 -> Stereo Float32 -> AuraDspEngine -> AudioSink
 *
 * Uses a pre-grown scratch FloatArray to avoid GC churn on the audio rendering thread and adapts
 * automatically to the track's native sample rate (44.1 kHz, 48 kHz, 96 kHz, etc.) without resampling.
 */
@OptIn(UnstableApi::class)
class AuraExoAudioProcessor(
    val dspEngine: AuraDspEngine = AuraDspEngine()
) : BaseAudioProcessor() {

    private var scratchStereo = FloatArray(4096 * 2)

    override fun onConfigure(inputAudioFormat: AudioFormat): AudioFormat {
        val encoding = inputAudioFormat.encoding
        if (encoding != C.ENCODING_PCM_16BIT && encoding != C.ENCODING_PCM_FLOAT) {
            throw UnhandledAudioFormatException(inputAudioFormat)
        }
        if (inputAudioFormat.channelCount !in 1..2) {
            throw UnhandledAudioFormatException(inputAudioFormat)
        }

        dspEngine.setSampleRate(inputAudioFormat.sampleRate)
        return AudioFormat(inputAudioFormat.sampleRate, 2, encoding)
    }

    override fun queueInput(inputBuffer: ByteBuffer) {
        val remaining = inputBuffer.remaining()
        if (remaining <= 0) return

        val inChannels = inputAudioFormat.channelCount
        val encoding = inputAudioFormat.encoding
        val inBytesPerFrame = inChannels * if (encoding == C.ENCODING_PCM_FLOAT) 4 else 2
        val frames = remaining / inBytesPerFrame
        if (frames <= 0) return

        val neededFloats = frames * 2
        if (scratchStereo.size < neededFloats) {
            scratchStereo = FloatArray(neededFloats)
        }

        inputBuffer.order(ByteOrder.LITTLE_ENDIAN)
        if (encoding == C.ENCODING_PCM_16BIT) {
            for (f in 0 until frames) {
                if (inChannels == 2) {
                    scratchStereo[f * 2] = inputBuffer.short / 32768f
                    scratchStereo[f * 2 + 1] = inputBuffer.short / 32768f
                } else {
                    val mono = inputBuffer.short / 32768f
                    scratchStereo[f * 2] = mono
                    scratchStereo[f * 2 + 1] = mono
                }
            }
        } else {
            // ENCODING_PCM_FLOAT
            for (f in 0 until frames) {
                if (inChannels == 2) {
                    scratchStereo[f * 2] = inputBuffer.float
                    scratchStereo[f * 2 + 1] = inputBuffer.float
                } else {
                    val mono = inputBuffer.float
                    scratchStereo[f * 2] = mono
                    scratchStereo[f * 2 + 1] = mono
                }
            }
        }

        dspEngine.processInterleavedStereo(scratchStereo, frames)

        val outBytesPerFrame = 2 * if (encoding == C.ENCODING_PCM_FLOAT) 4 else 2
        val outBuf = replaceOutputBuffer(frames * outBytesPerFrame).order(ByteOrder.LITTLE_ENDIAN)

        if (encoding == C.ENCODING_PCM_16BIT) {
            for (i in 0 until neededFloats) {
                val scaled = (scratchStereo[i].coerceIn(-1f, 1f) * 32767f).roundToInt().coerceIn(-32768, 32767)
                outBuf.putShort(scaled.toShort())
            }
        } else {
            for (i in 0 until neededFloats) {
                outBuf.putFloat(scratchStereo[i].coerceIn(-1f, 1f))
            }
        }
        outBuf.flip()
    }

    override fun onFlush() {
        dspEngine.resetStreamState()
    }

    override fun onReset() {
        dspEngine.resetStreamState()
    }
}
