package com.aura.spatialaudio.system

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.Spatializer
import android.media.audiofx.AudioEffect
import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.Equalizer
import android.os.Build
import android.provider.Settings
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import com.aura.spatialaudio.dsp.DeviceProfileId

data class SystemAudioInspectionResult(
    val deviceName: String,
    val deviceType: String,
    val deviceModelLabel: String,
    val androidVersionLabel: String,
    val transport: String,
    val recommendedProfileId: DeviceProfileId,
    val sampleRateHz: Int,
    val channelCount: Int,
    val systemWideEqSupported: Boolean,
    val systemProcessingAvailable: Boolean,
    val sessionEffectsSupported: Boolean,
    val sessionZeroEqSupported: Boolean,
    val sessionZeroDynamicsSupported: Boolean,
    val hasDynamicsProcessing: Boolean,
    val hasEqualizer: Boolean,
    val hasVirtualizer: Boolean,
    val hasBassBoost: Boolean,
    val hasLoudnessEnhancer: Boolean,
    val spatializer: SpatializerSnapshot,
    val dolbyAtmosPackageFound: String?,
    val hardwareEffectsCount: Int,
    val supportedEffectNames: List<String>,
    val activeExternalSessionPackage: String?,
    val activeExternalSessionId: Int?,
    val appleMusicSessionDetected: Boolean,
    val capabilityProbeRows: List<CapabilityProbeRow>,
    val fallbackMessage: String?
)

/**
 * Uses strictly official Android AudioManager, AudioDeviceInfo, Spatializer (API 32+),
 * and AudioEffect APIs to probe device/OEM capabilities on hardware such as Motorola Edge 60 Pro.
 * Never promises unrestricted global EQ when Android/OEM firmware does not expose it, and
 * never uses root, hidden APIs, DRM bypasses, or capture-and-replay loops.
 */
class SystemAudioInspector(private val context: Context) {

    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    fun inspect(): SystemAudioInspectionResult {
        val outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        val primary = pickPrimaryOutput(outputs)

        val deviceType = describeDeviceType(primary?.type)
        val transport = mapTransport(primary?.type)
        val productName = primary?.productName?.toString()?.takeIf { it.isNotBlank() } ?: deviceType
        val sampleRate = primary?.sampleRates?.maxOrNull() ?: 48000
        val channels = primary?.channelCounts?.maxOrNull() ?: 2
        val deviceModelLabel = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
        val androidVersionLabel = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})"

        val descriptorList = try {
            AudioEffect.queryEffects()?.toList().orEmpty()
        } catch (_: Throwable) {
            emptyList()
        }

        val effectNames = descriptorList
            .map { "${it.name} (${it.implementor})" }
            .distinct()

        val hasEqEffect = descriptorList.any { it.type == AudioEffect.EFFECT_TYPE_EQUALIZER }
        val hasDynamicsEffect = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
            descriptorList.any { it.type == AudioEffect.EFFECT_TYPE_DYNAMICS_PROCESSING }
        @Suppress("DEPRECATION")
        val hasVirtualizer = descriptorList.any { it.type == AudioEffect.EFFECT_TYPE_VIRTUALIZER }
        val hasBassBoost = descriptorList.any { it.type == AudioEffect.EFFECT_TYPE_BASS_BOOST }
        val hasLoudnessEnhancer = descriptorList.any { it.type == AudioEffect.EFFECT_TYPE_LOUDNESS_ENHANCER }

        // Safe non-playing runtime probes of global output session 0 (try-catch + immediate release)
        val sessionZeroEqSupported = probeSessionZeroEqualizer()
        val sessionZeroDynamicsSupported = probeSessionZeroDynamicsProcessing()
        val globalSessionState = CompatibilityClassifier.classifySessionZeroGlobalEffect(
            sessionZeroEqSucceeded = sessionZeroEqSupported,
            sessionZeroDynamicsSucceeded = sessionZeroDynamicsSupported,
            hasAnyHardwareEffect = descriptorList.isNotEmpty()
        )

        val spatializerSnapshot = inspectSpatializer()
        val dolbyPackage = findInstalledDolbyAtmosPackage()
        val panelLaunchable = canLaunchSystemEffectPanel()

        val externalSnapshot = AudioEffectSessionReceiver.activeSessionSnapshot
        val activeExternalPkg = externalSnapshot?.packageName ?: AudioEffectSessionReceiver.lastExternalPackage
        val activeExternalSessionId = externalSnapshot?.sessionId ?: AudioEffectSessionReceiver.lastSessionId
        val appleMusicDetected = activeExternalPkg == AudioEffectSessionReceiver.APPLE_MUSIC_PACKAGE &&
            (activeExternalSessionId ?: 0) > 0

        val appleMusicState = CompatibilityClassifier.classifyExternalAppSession(
            activePackageName = activeExternalPkg,
            activeSessionId = activeExternalSessionId,
            targetPackageHint = AudioEffectSessionReceiver.APPLE_MUSIC_PACKAGE
        )

        val sessionEffectsSupported = hasEqEffect || hasDynamicsEffect
        val systemWideEqSupported = sessionZeroEqSupported || sessionZeroDynamicsSupported
        // Custom 3rd-party spatial DSP across external apps without capture-replay is never guaranteed by session 0
        val systemProcessingAvailable = false

        val probeRows = listOf(
            CapabilityProbeRow(
                id = "global_session_zero",
                title = "1. Global Output-Mix AudioEffect (Session 0)",
                status = globalSessionState,
                summary = when (globalSessionState) {
                    SupportState.SUPPORTED -> "Firmware accepted session-0 AudioEffect instantiation (EQ/Dynamics)"
                    SupportState.UNSUPPORTED -> "Deprecated & rejected/blocked on Android output mix session 0"
                    SupportState.UNVERIFIED -> "No audio effect descriptors exposed for session 0 check"
                },
                detail = "AOSP deprecated attaching third-party insert effects to global session 0. Probe result on $deviceModelLabel: Equalizer(0,0)=${if (sessionZeroEqSupported) "accepted" else "blocked"}, DynamicsProcessing(0,0)=${if (sessionZeroDynamicsSupported) "accepted" else "blocked"}."
            ),
            CapabilityProbeRow(
                id = "dynamics_eq_spatializer",
                title = "2. Hardware DynamicsProcessing, EQ, Virtualizer & Spatializer",
                status = if (hasDynamicsEffect || hasEqEffect) SupportState.SUPPORTED else SupportState.UNSUPPORTED,
                summary = "DynamicsProcessing=${if (hasDynamicsEffect) "Yes" else "No"}, Equalizer=${if (hasEqEffect) "Yes" else "No"}, Spatializer=${if (spatializerSnapshot.isAvailable) "Available" else "Unavailable"}",
                detail = "Virtualizer=${if (hasVirtualizer) "Present (deprecated)" else "Absent"}, BassBoost=${if (hasBassBoost) "Present" else "Absent"}, LoudnessEnhancer=${if (hasLoudnessEnhancer) "Present" else "Absent"}, Platform Spatializer level=${spatializerSnapshot.immersiveLevelLabel}."
            ),
            CapabilityProbeRow(
                id = "external_control_session_apple_music",
                title = "3. Apple Music Control Session Broadcast (com.apple.android.music)",
                status = appleMusicState,
                summary = if (appleMusicDetected) {
                    "Apple Music broadcast active session #$activeExternalSessionId"
                } else if (activeExternalPkg != null) {
                    "Active session from $activeExternalPkg (#${activeExternalSessionId ?: 0}); Apple Music not broadcasting"
                } else {
                    "Unverified live — play Apple Music with AURA open to observe ACTION_OPEN_AUDIO_EFFECT_CONTROL_SESSION"
                },
                detail = "Third-party session attachment can only run EQ/Dynamics if the player explicitly emits Android's audio effect control session broadcast. Many Apple Music Android builds handle Atmos/DRM playback internally without emitting third-party equalizer sessions."
            ),
            CapabilityProbeRow(
                id = "oem_dolby_atmos",
                title = "4. OEM Dolby Atmos & System Sound Panel",
                status = if (dolbyPackage != null || panelLaunchable) SupportState.SUPPORTED else SupportState.UNSUPPORTED,
                summary = if (dolbyPackage != null) {
                    "OEM Dolby panel detected ($dolbyPackage) · Official Sound Settings launchable"
                } else if (panelLaunchable) {
                    "Official Android Sound / Effect Panel launchable"
                } else {
                    "No official Sound/EQ panel activity resolved"
                },
                detail = "Documented Intents can open Motorola Dolby Atmos / Sound Settings for user tuning, while custom AURA Mid-Side + Velvet-Noise DSP cannot be injected inside proprietary Dolby HAL."
            ),
            CapabilityProbeRow(
                id = "capture_free_custom_spatial",
                title = "5. Custom AURA Spatial DSP on Apple Music Without Capture-Replay",
                status = SupportState.UNSUPPORTED,
                summary = "Unsupported by Android OS for external DRM apps; fully Supported inside AURA Player Mode",
                detail = "Android does not expose another app's decoded PCM stream for third-party spatial convolution without AudioPlaybackCapture (which duplicates audio rather than muting Apple Music and is blocked on DRM). AURA Player Mode remains 100% supported for local tracks."
            )
        )

        val capabilities = buildList {
            add("AURA Player Mode: Real-time Kotlin DSP (10/20-band EQ, Bass, Midrange, Treble, Vocal Reduction, L/R Balance, 13 Spatial Profiles)")
            add("Audio Device Routing Detection via AudioDeviceCallback ($deviceType)")
            if (hasEqEffect) add("Android Equalizer AudioEffect available for AURA Player & consenting session apps")
            if (hasDynamicsEffect) add("Android DynamicsProcessing multi-band engine present on device")
            if (spatializerSnapshot.apiSupported) {
                add("Android Spatializer API (${spatializerSnapshot.immersiveLevelLabel}, enabled=${spatializerSnapshot.isEnabled})")
            }
            if (dolbyPackage != null || panelLaunchable) {
                add("Motorola / OEM Sound Enhancement panel launchable via official Intent")
            }
        }

        val fallbackMessage = if (!systemProcessingAvailable) {
            "Your Android device does not expose a supported third-party interface to apply AURA's custom spatial audio DSP directly onto Apple Music without capture loops. You can open Motorola Dolby Atmos / Sound Settings, test experimental session EQ if Apple Music broadcasts a session ID, or use AURA Player Mode for full spatial processing."
        } else null

        return SystemAudioInspectionResult(
            deviceName = productName,
            deviceType = deviceType,
            deviceModelLabel = deviceModelLabel,
            androidVersionLabel = androidVersionLabel,
            transport = transport,
            recommendedProfileId = mapRecommendedProfile(primary?.type, productName),
            sampleRateHz = sampleRate,
            channelCount = channels,
            systemWideEqSupported = systemWideEqSupported,
            systemProcessingAvailable = systemProcessingAvailable,
            sessionEffectsSupported = sessionEffectsSupported,
            sessionZeroEqSupported = sessionZeroEqSupported,
            sessionZeroDynamicsSupported = sessionZeroDynamicsSupported,
            hasDynamicsProcessing = hasDynamicsEffect,
            hasEqualizer = hasEqEffect,
            hasVirtualizer = hasVirtualizer,
            hasBassBoost = hasBassBoost,
            hasLoudnessEnhancer = hasLoudnessEnhancer,
            spatializer = spatializerSnapshot,
            dolbyAtmosPackageFound = dolbyPackage,
            hardwareEffectsCount = descriptorList.size,
            supportedEffectNames = capabilities + effectNames.take(4),
            activeExternalSessionPackage = activeExternalPkg,
            activeExternalSessionId = activeExternalSessionId,
            appleMusicSessionDetected = appleMusicDetected,
            capabilityProbeRows = probeRows,
            fallbackMessage = fallbackMessage
        )
    }

    private fun probeSessionZeroEqualizer(): Boolean {
        var eq: Equalizer? = null
        return try {
            eq = Equalizer(0, 0)
            eq.numberOfBands > 0
        } catch (_: Throwable) {
            false
        } finally {
            runCatching { eq?.release() }
        }
    }

    private fun probeSessionZeroDynamicsProcessing(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
        var dp: DynamicsProcessing? = null
        return try {
            val cfg = DynamicsProcessing.Config.Builder(
                DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
                2,
                true,
                1,
                false,
                0,
                true,
                10,
                true
            ).build()
            dp = DynamicsProcessing(0, 0, cfg)
            dp.config.postEqBandCount > 0
        } catch (_: Throwable) {
            false
        } finally {
            runCatching { dp?.release() }
        }
    }

    private fun inspectSpatializer(): SpatializerSnapshot {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S_V2) {
            return SpatializerSnapshot(
                apiSupported = false,
                isAvailable = false,
                isEnabled = false,
                immersiveLevelLabel = "Requires Android 12L+ (API 32)",
                headTrackerAvailable = false
            )
        }
        return readSpatializerApi32()
    }

    @RequiresApi(Build.VERSION_CODES.S_V2)
    private fun readSpatializerApi32(): SpatializerSnapshot {
        return try {
            val sp = audioManager.spatializer
            val levelLabel = when (sp.immersiveAudioLevel) {
                Spatializer.SPATIALIZER_IMMERSIVE_LEVEL_MULTICHANNEL -> "Multichannel"
                Spatializer.SPATIALIZER_IMMERSIVE_LEVEL_MCHAN_BED_PLUS_OBJECTS -> "Multichannel + Objects"
                else -> "None"
            }
            SpatializerSnapshot(
                apiSupported = true,
                isAvailable = sp.isAvailable,
                isEnabled = sp.isEnabled,
                immersiveLevelLabel = levelLabel,
                headTrackerAvailable = sp.isHeadTrackerAvailable
            )
        } catch (_: Throwable) {
            SpatializerSnapshot(
                apiSupported = true,
                isAvailable = false,
                isEnabled = false,
                immersiveLevelLabel = "Query failed",
                headTrackerAvailable = false
            )
        }
    }

    fun findInstalledDolbyAtmosPackage(): String? {
        val candidates = listOf(
            "com.motorola.dolby.dolbyui",
            "com.dolby.daxappui",
            "com.dolby.daxservice"
        )
        val pm = context.packageManager
        for (pkg in candidates) {
            val launch = pm.getLaunchIntentForPackage(pkg)
            if (launch != null) return pkg
        }
        return null
    }

    fun registerDeviceCallback(onChanged: () -> Unit): AudioDeviceCallback {
        val cb = object : AudioDeviceCallback() {
            override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) = onChanged()
            override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) = onChanged()
        }
        audioManager.registerAudioDeviceCallback(cb, null)
        return cb
    }

    fun unregisterDeviceCallback(callback: AudioDeviceCallback) {
        audioManager.unregisterAudioDeviceCallback(callback)
    }

    fun canLaunchSystemEffectPanel(): Boolean {
        val panelIntent = Intent(AudioEffect.ACTION_DISPLAY_AUDIO_EFFECT_CONTROL_PANEL)
        val soundIntent = Intent(Settings.ACTION_SOUND_SETTINGS)
        val pm = context.packageManager
        return pm.resolveActivity(panelIntent, PackageManager.MATCH_DEFAULT_ONLY) != null ||
            pm.resolveActivity(soundIntent, PackageManager.MATCH_DEFAULT_ONLY) != null
    }

    fun openDeviceSoundSettings(): Boolean {
        val pm = context.packageManager
        val dolbyPkg = findInstalledDolbyAtmosPackage()
        if (dolbyPkg != null) {
            val dolbyLaunch = pm.getLaunchIntentForPackage(dolbyPkg)?.apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (dolbyLaunch != null) {
                context.startActivity(dolbyLaunch)
                return true
            }
        }
        val eqPanelIntent = Intent(AudioEffect.ACTION_DISPLAY_AUDIO_EFFECT_CONTROL_PANEL).apply {
            putExtra(AudioEffect.EXTRA_PACKAGE_NAME, context.packageName)
            putExtra(AudioEffect.EXTRA_CONTENT_TYPE, AudioEffect.CONTENT_TYPE_MUSIC)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (pm.resolveActivity(eqPanelIntent, PackageManager.MATCH_DEFAULT_ONLY) != null) {
            context.startActivity(eqPanelIntent)
            return true
        }
        val soundSettings = Intent(Settings.ACTION_SOUND_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (pm.resolveActivity(soundSettings, PackageManager.MATCH_DEFAULT_ONLY) != null) {
            context.startActivity(soundSettings)
            return true
        }
        return false
    }

    fun hasRecordAudioPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, android.Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED

    private fun pickPrimaryOutput(devices: Array<AudioDeviceInfo>): AudioDeviceInfo? {
        val priorityOrder = listOf(
            AudioDeviceInfo.TYPE_BLE_HEADSET,
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
            AudioDeviceInfo.TYPE_USB_DEVICE,
            AudioDeviceInfo.TYPE_HDMI,
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
        )
        for (type in priorityOrder) {
            val match = devices.firstOrNull { it.type == type }
            if (match != null) return match
        }
        return devices.firstOrNull()
    }

    private fun describeDeviceType(type: Int?): String = when (type) {
        AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET -> "Wired Headphones / Headset"
        AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_DEVICE -> "USB Audio / DAC"
        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLE_HEADSET -> "Bluetooth Audio"
        AudioDeviceInfo.TYPE_HDMI, AudioDeviceInfo.TYPE_LINE_ANALOG, AudioDeviceInfo.TYPE_LINE_DIGITAL -> "External Speakers / Line Out"
        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "Phone Built-in Speakers"
        else -> "Default Android Audio Route"
    }

    private fun mapTransport(type: Int?): String = when (type) {
        AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET -> "wired_headset"
        AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_DEVICE -> "usb_audio"
        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLE_HEADSET -> "bluetooth_a2dp"
        AudioDeviceInfo.TYPE_HDMI, AudioDeviceInfo.TYPE_LINE_ANALOG, AudioDeviceInfo.TYPE_LINE_DIGITAL -> "external_hdmi_line"
        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "built_in_speaker"
        else -> "unknown"
    }

    private fun mapRecommendedProfile(type: Int?, name: String): DeviceProfileId {
        val lower = name.lowercase()
        return when (type) {
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLE_HEADSET ->
                if (lower.contains("bud") || lower.contains("pod") || lower.contains("tws")) {
                    DeviceProfileId.BT_EARBUDS
                } else {
                    DeviceProfileId.BT_HEADPHONES
                }
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_USB_HEADSET ->
                if (lower.contains("iem") || lower.contains("in-ear")) {
                    DeviceProfileId.WIRED_IEM
                } else {
                    DeviceProfileId.WIRED_HEADPHONES
                }
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> DeviceProfileId.PHONE_SPEAKERS
            AudioDeviceInfo.TYPE_HDMI, AudioDeviceInfo.TYPE_LINE_ANALOG, AudioDeviceInfo.TYPE_LINE_DIGITAL -> DeviceProfileId.EXTERNAL_SPEAKERS
            else -> DeviceProfileId.WIRED_HEADPHONES
        }
    }
}
