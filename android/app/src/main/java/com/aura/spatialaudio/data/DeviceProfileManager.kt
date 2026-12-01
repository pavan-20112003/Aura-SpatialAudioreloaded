package com.aura.spatialaudio.data

import android.content.Context
import com.aura.spatialaudio.dsp.DeviceProfile
import com.aura.spatialaudio.dsp.DeviceProfileId

class DeviceProfileManager(context: Context) {
    private val prefs = context.getSharedPreferences("aura_device_profiles", Context.MODE_PRIVATE)

    val builtInProfiles: List<DeviceProfile> = listOf(
        DeviceProfile(DeviceProfileId.WIRED_IEM, 0.5f, 0f, -0.5f, 1.00f),
        DeviceProfile(DeviceProfileId.WIRED_HEADPHONES, 0.5f, 0f, 0f, 1.08f),
        DeviceProfile(DeviceProfileId.BT_HEADPHONES, 0f, 0f, 1.0f, 1.04f),
        DeviceProfile(DeviceProfileId.BT_EARBUDS, 1.0f, -0.5f, 1.2f, 1.05f),
        DeviceProfile(DeviceProfileId.PHONE_SPEAKERS, -2.0f, 1.5f, 1.0f, 0.72f),
        DeviceProfile(DeviceProfileId.EXTERNAL_SPEAKERS, 0f, 0f, 0.5f, 0.85f)
    )

    fun loadActiveProfileId(): DeviceProfileId {
        val raw = prefs.getString("active_profile_id", DeviceProfileId.WIRED_HEADPHONES.name)
        return runCatching { DeviceProfileId.valueOf(raw!!) }.getOrDefault(DeviceProfileId.WIRED_HEADPHONES)
    }

    fun saveActiveProfileId(id: DeviceProfileId) {
        prefs.edit().putString("active_profile_id", id.name).apply()
    }

    fun getCustomProfile(): DeviceProfile = DeviceProfile(
        id = DeviceProfileId.CUSTOM,
        bassTrimDb = prefs.getFloat("custom_bass", 0f),
        midTrimDb = prefs.getFloat("custom_mid", 0f),
        trebleTrimDb = prefs.getFloat("custom_treble", 0f),
        widthScale = prefs.getFloat("custom_width", 1.0f)
    )

    fun saveCustomProfile(profile: DeviceProfile) {
        prefs.edit()
            .putString("active_profile_id", DeviceProfileId.CUSTOM.name)
            .putFloat("custom_bass", profile.bassTrimDb)
            .putFloat("custom_mid", profile.midTrimDb)
            .putFloat("custom_treble", profile.trebleTrimDb)
            .putFloat("custom_width", profile.widthScale)
            .apply()
    }

    fun resolveProfile(id: DeviceProfileId): DeviceProfile {
        if (id == DeviceProfileId.CUSTOM) return getCustomProfile()
        return builtInProfiles.find { it.id == id } ?: builtInProfiles[1]
    }
}
