package com.aura.spatialaudio.player

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import android.os.Binder
import android.os.Build
import android.os.IBinder
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import androidx.core.app.NotificationCompat
import com.aura.spatialaudio.MainActivity
import com.aura.spatialaudio.R
import com.aura.spatialaudio.dsp.AuraDspEngine
import kotlinx.coroutines.*
import java.nio.ByteOrder

/**
 * Genuine foreground Android mediaPlayback service for AURA Player Mode.
 * - Decodes local user-selected audio files via MediaExtractor + MediaCodec
 * - Processes stereo float32 PCM through AuraDspEngine in real time
 * - Outputs via AudioTrack with low-latency spatial & EQ response
 * - Exposes MediaSession notification controls, handles AudioFocus + ACTION_AUDIO_BECOMING_NOISY
 * - Stops cleanly when dismissed or paused to protect battery and audio routing.
 */
class AuraPlayerService : Service() {

    inner class LocalBinder : Binder() {
        fun getService(): AuraPlayerService = this@AuraPlayerService
    }

    private val binder = LocalBinder()
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val dspEngine = AuraDspEngine(48000)

    private lateinit var audioManager: AudioManager
    private lateinit var mediaSession: MediaSessionCompat
    private var focusRequest: AudioFocusRequest? = null
    private var playbackJob: Job? = null

    @Volatile
    var isPlaying: Boolean = false
        private set

    @Volatile
    var currentTitle: String = "AURA Spatial Player"
        private set

    private var noisyReceiverRegistered = false
    private val becomingNoisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (intent.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
                pausePlayback()
            }
        }
    }

    private val focusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS,
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> pausePlayback()
        }
    }

    override fun onCreate() {
        super.onCreate()
        audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        createNotificationChannel()

        mediaSession = MediaSessionCompat(this, "AuraSpatialPlayer").apply {
            setCallback(object : MediaSessionCompat.Callback() {
                override fun onPause() = pausePlayback()
                override fun onStop() = stopPlaybackAndService()
            })
            isActive = true
        }
    }

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_PAUSE -> pausePlayback()
            ACTION_STOP -> stopPlaybackAndService()
        }
        return START_NOT_STICKY
    }

    fun playUri(uri: Uri, title: String) {
        stopActiveStreamOnly()
        currentTitle = title

        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()

        focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attrs)
            .setOnAudioFocusChangeListener(focusChangeListener)
            .build()

        val granted = audioManager.requestAudioFocus(focusRequest!!)
        if (granted != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return

        registerNoisyReceiver()
        isPlaying = true
        updateMediaSessionState(PlaybackStateCompat.STATE_PLAYING)
        startForeground(NOTIFICATION_ID, buildNotification())

        playbackJob = serviceScope.launch {
            streamDecodedAudio(uri)
        }
    }

    fun pausePlayback() {
        isPlaying = false
        playbackJob?.cancel()
        playbackJob = null
        updateMediaSessionState(PlaybackStateCompat.STATE_PAUSED)
        abandonFocusAndReceiver()
        stopForeground(STOP_FOREGROUND_DETACH)
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildNotification())
    }

    fun stopPlaybackAndService() {
        stopActiveStreamOnly()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun stopActiveStreamOnly() {
        isPlaying = false
        playbackJob?.cancel()
        playbackJob = null
        updateMediaSessionState(PlaybackStateCompat.STATE_STOPPED)
        abandonFocusAndReceiver()
    }

    private suspend fun streamDecodedAudio(uri: Uri) = withContext(Dispatchers.IO) {
        val extractor = MediaExtractor()
        var codec: MediaCodec? = null
        var audioTrack: AudioTrack? = null

        try {
            extractor.setDataSource(this@AuraPlayerService, uri, null)
            val trackIndex = (0 until extractor.trackCount).firstOrNull { i ->
                extractor.getTrackFormat(i).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: return@withContext

            extractor.selectTrack(trackIndex)
            val format = extractor.getTrackFormat(trackIndex)
            val mime = format.getString(MediaFormat.KEY_MIME) ?: return@withContext
            val sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            val channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT).coerceIn(1, 2)

            codec = MediaCodec.createDecoderByType(mime).apply {
                configure(format, null, null, 0)
                start()
            }

            val minBuf = AudioTrack.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_OUT_STEREO,
                AudioFormat.ENCODING_PCM_FLOAT
            ).coerceAtLeast(8192)

            audioTrack = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setSampleRate(sampleRate)
                        .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                        .build()
                )
                .setBufferSizeInBytes(minBuf)
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
                .apply { play() }

            val info = MediaCodec.BufferInfo()
            var inputDone = false
            var outputDone = false

            while (coroutineContext.isActive && isPlaying && !outputDone) {
                if (!inputDone) {
                    val inIdx = codec.dequeueInputBuffer(10_000)
                    if (inIdx >= 0) {
                        val inBuf = codec.getInputBuffer(inIdx)!!
                        val sampleSize = extractor.readSampleData(inBuf, 0)
                        if (sampleSize < 0) {
                            codec.queueInputBuffer(inIdx, 0, 0, 0L, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            inputDone = true
                        } else {
                            codec.queueInputBuffer(inIdx, 0, sampleSize, extractor.sampleTime, 0)
                            extractor.advance()
                        }
                    }
                }

                val outIdx = codec.dequeueOutputBuffer(info, 10_000)
                if (outIdx >= 0) {
                    val outBuf = codec.getOutputBuffer(outIdx)!!
                    if (info.size > 0) {
                        val shortBuf = outBuf.order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
                        val rawShorts = ShortArray(shortBuf.remaining())
                        shortBuf.get(rawShorts)

                        val frames = rawShorts.size / channels
                        val stereoFloats = FloatArray(frames * 2)
                        for (f in 0 until frames) {
                            if (channels == 2) {
                                stereoFloats[f * 2] = rawShorts[f * 2] / 32768f
                                stereoFloats[f * 2 + 1] = rawShorts[f * 2 + 1] / 32768f
                            } else {
                                val mono = rawShorts[f] / 32768f
                                stereoFloats[f * 2] = mono
                                stereoFloats[f * 2 + 1] = mono
                            }
                        }

                        dspEngine.processInterleavedStereo(stereoFloats, frames)
                        audioTrack.write(stereoFloats, 0, stereoFloats.size, AudioTrack.WRITE_BLOCKING)
                    }
                    codec.releaseOutputBuffer(outIdx, false)
                    if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        outputDone = true
                    }
                }
            }
        } catch (_: Throwable) {
            // Cancelled or unsupported file codec
        } finally {
            runCatching { audioTrack?.stop(); audioTrack?.release() }
            runCatching { codec?.stop(); codec?.release() }
            runCatching { extractor.release() }
            withContext(Dispatchers.Main) {
                isPlaying = false
                updateMediaSessionState(PlaybackStateCompat.STATE_STOPPED)
                abandonFocusAndReceiver()
                stopForeground(STOP_FOREGROUND_REMOVE)
            }
        }
    }

    private fun registerNoisyReceiver() {
        if (!noisyReceiverRegistered) {
            val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(becomingNoisyReceiver, filter, RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(becomingNoisyReceiver, filter)
            }
            noisyReceiverRegistered = true
        }
    }

    private fun abandonFocusAndReceiver() {
        focusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
        focusRequest = null
        if (noisyReceiverRegistered) {
            runCatching { unregisterReceiver(becomingNoisyReceiver) }
            noisyReceiverRegistered = false
        }
    }

    private fun updateMediaSessionState(state: Int) {
        val playbackState = PlaybackStateCompat.Builder()
            .setActions(PlaybackStateCompat.ACTION_PAUSE or PlaybackStateCompat.ACTION_STOP)
            .setState(state, 0L, 1.0f)
            .build()
        mediaSession.setPlaybackState(playbackState)
    }

    private fun buildNotification(): Notification {
        val openAppIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val stopIntent = PendingIntent.getService(
            this, 1,
            Intent(this, AuraPlayerService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(currentTitle)
            .setContentText(if (isPlaying) "AURA Player DSP Active" else "Paused")
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentIntent(openAppIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopIntent)
            .setOngoing(isPlaying)
            .setStyle(androidx.media.app.NotificationCompat.MediaStyle().setMediaSession(mediaSession.sessionToken))
            .build()
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.notification_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.notification_channel_desc)
        }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(channel)
    }

    override fun onDestroy() {
        stopActiveStreamOnly()
        mediaSession.release()
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        const val CHANNEL_ID = "aura_player_playback"
        const val NOTIFICATION_ID = 4102
        const val ACTION_PAUSE = "com.aura.spatialaudio.ACTION_PAUSE"
        const val ACTION_STOP = "com.aura.spatialaudio.ACTION_STOP"
    }
}
