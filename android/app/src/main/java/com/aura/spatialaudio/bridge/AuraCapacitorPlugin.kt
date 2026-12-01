package com.aura.spatialaudio.bridge

import android.content.Context
import android.webkit.JavascriptInterface
import com.aura.spatialaudio.system.PlaybackCaptureGuard
import com.aura.spatialaudio.system.SystemAudioInspector
import org.json.JSONArray
import org.json.JSONObject

/**
 * Native bridge usable by WebView / Capacitor wrappers to query genuine Android audio output routing,
 * hardware AudioEffect capability, Spatializer API state, Motorola Dolby Atmos availability,
 * and launch official Android Sound Settings panels.
 */
class AuraCapacitorPlugin(private val context: Context) {

    private val inspector = SystemAudioInspector(context)
    private val captureGuard = PlaybackCaptureGuard(context)

    @JavascriptInterface
    fun getSystemAudioReportJson(): String {
        val result = inspector.inspect()
        val probeArray = JSONArray().apply {
            for (row in result.capabilityProbeRows) {
                put(JSONObject().apply {
                    put("id", row.id)
                    put("title", row.title)
                    put("status", row.status.name.lowercase())
                    put("summary", row.summary)
                    put("detail", row.detail)
                })
            }
        }

        return JSONObject().apply {
            put("isAndroidNative", true)
            put("deviceName", result.deviceName)
            put("deviceType", result.deviceType)
            put("deviceModelLabel", result.deviceModelLabel)
            put("androidVersionLabel", result.androidVersionLabel)
            put("transport", result.transport)
            put("recommendedProfileId", result.recommendedProfileId.name)
            put("sampleRateHz", result.sampleRateHz)
            put("channelCount", result.channelCount)
            put("systemEqSupported", result.systemWideEqSupported)
            put("systemProcessingAvailable", result.systemProcessingAvailable)
            put("sessionEffectsSupported", result.sessionEffectsSupported)
            put("sessionZeroEqSupported", result.sessionZeroEqSupported)
            put("sessionZeroDynamicsSupported", result.sessionZeroDynamicsSupported)
            put("hasDynamicsProcessing", result.hasDynamicsProcessing)
            put("hasEqualizer", result.hasEqualizer)
            put("hasVirtualizer", result.hasVirtualizer)
            put("hasBassBoost", result.hasBassBoost)
            put("hasLoudnessEnhancer", result.hasLoudnessEnhancer)
            put("spatializerAvailable", result.spatializer.isAvailable)
            put("spatializerEnabled", result.spatializer.isEnabled)
            put("spatializerLevel", result.spatializer.immersiveLevelLabel)
            put("dolbyAtmosPackageFound", result.dolbyAtmosPackageFound ?: JSONObject.NULL)
            put("activeExternalSessionPackage", result.activeExternalSessionPackage ?: JSONObject.NULL)
            put("activeExternalSessionId", result.activeExternalSessionId ?: JSONObject.NULL)
            put("appleMusicSessionDetected", result.appleMusicSessionDetected)
            put("hardwareEffectsCount", result.hardwareEffectsCount)
            put("supportedEffectNames", JSONArray(result.supportedEffectNames))
            put("capabilityProbeRows", probeArray)
            put("recordAudioStatus", if (inspector.hasRecordAudioPermission()) "granted" else "not_requested")
            put("fallbackMessage", result.fallbackMessage ?: JSONObject.NULL)
        }.toString()
    }

    @JavascriptInterface
    fun openDeviceSoundSettings(): Boolean {
        return inspector.openDeviceSoundSettings()
    }

    @JavascriptInterface
    fun getPlaybackCaptureStatusJson(): String {
        return JSONObject().apply {
            put("diagnosticEligible", captureGuard.canStartDiagnosticInspection())
            put("audioOutputLoopDisabled", true)
            put(
                "reason",
                "Android AudioPlaybackCapture duplicates rather than replaces original app audio; output playback is permanently disabled to prevent echo loops."
            )
        }.toString()
    }
}
