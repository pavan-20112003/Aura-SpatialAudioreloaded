package com.aura.spatialaudio.data

import android.content.Context
import com.aura.spatialaudio.dsp.DeviceProfileId
import com.aura.spatialaudio.dsp.MotionDirection

enum class AppThemeMode(val label: String) {
    SYSTEM("System"),
    LIGHT("Light"),
    DARK("Dark")
}

data class AuraAppSettings(
    val themeMode: AppThemeMode = AppThemeMode.SYSTEM,
    val dynamicColorEnabled: Boolean = true,
    val defaultSpatialProfileId: String = "natural",
    val defaultStationaryMode: Boolean = true,
    val defaultSpatialIntensity: Float = 75f,
    val defaultMotionDirection: MotionDirection = MotionDirection.PING_PONG,
    val defaultEqPresetId: String = "builtin_balanced",
    val defaultDeviceProfileId: DeviceProfileId = DeviceProfileId.WIRED_HEADPHONES,
    val autoMatchOutputDevice: Boolean = true,
    val gaplessPlaybackEnabled: Boolean = true,
    val minTrackDurationSec: Int = 5
)

class AppSettingsRepository(context: Context) {
    private val prefs = context.getSharedPreferences("aura_app_settings_v1", Context.MODE_PRIVATE)

    fun loadSettings(): AuraAppSettings {
        val theme = runCatching {
            AppThemeMode.valueOf(prefs.getString("theme_mode", AppThemeMode.SYSTEM.name)!!)
        }.getOrDefault(AppThemeMode.SYSTEM)
        val dir = runCatching {
            MotionDirection.valueOf(prefs.getString("default_motion_dir", MotionDirection.PING_PONG.name)!!)
        }.getOrDefault(MotionDirection.PING_PONG)
        val dev = runCatching {
            DeviceProfileId.valueOf(prefs.getString("default_device_profile", DeviceProfileId.WIRED_HEADPHONES.name)!!)
        }.getOrDefault(DeviceProfileId.WIRED_HEADPHONES)

        return AuraAppSettings(
            themeMode = theme,
            dynamicColorEnabled = prefs.getBoolean("dynamic_color", true),
            defaultSpatialProfileId = prefs.getString("default_spatial_id", "natural") ?: "natural",
            defaultStationaryMode = prefs.getBoolean("default_stationary", true),
            defaultSpatialIntensity = prefs.getFloat("default_intensity", 75f).coerceIn(0f, 100f),
            defaultMotionDirection = dir,
            defaultEqPresetId = prefs.getString("default_eq_preset_id", "builtin_balanced") ?: "builtin_balanced",
            defaultDeviceProfileId = dev,
            autoMatchOutputDevice = prefs.getBoolean("auto_match_device", true),
            gaplessPlaybackEnabled = prefs.getBoolean("gapless", true),
            minTrackDurationSec = prefs.getInt("min_duration_sec", 5).coerceIn(1, 60)
        )
    }

    fun saveSettings(settings: AuraAppSettings) {
        prefs.edit()
            .putString("theme_mode", settings.themeMode.name)
            .putBoolean("dynamic_color", settings.dynamicColorEnabled)
            .putString("default_spatial_id", settings.defaultSpatialProfileId)
            .putBoolean("default_stationary", settings.defaultStationaryMode)
            .putFloat("default_intensity", settings.defaultSpatialIntensity)
            .putString("default_motion_dir", settings.defaultMotionDirection.name)
            .putString("default_eq_preset_id", settings.defaultEqPresetId)
            .putString("default_device_profile", settings.defaultDeviceProfileId.name)
            .putBoolean("auto_match_device", settings.autoMatchOutputDevice)
            .putBoolean("gapless", settings.gaplessPlaybackEnabled)
            .putInt("min_duration_sec", settings.minTrackDurationSec)
            .apply()
    }
}
