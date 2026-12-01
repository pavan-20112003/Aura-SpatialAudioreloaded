package com.aura.spatialaudio.data

import android.content.Context
import com.aura.spatialaudio.dsp.AudioPreset
import com.aura.spatialaudio.dsp.DspParams
import com.aura.spatialaudio.dsp.EqBandCount
import com.aura.spatialaudio.dsp.EqConfig
import com.aura.spatialaudio.dsp.MotionDirection
import com.aura.spatialaudio.dsp.SpatialProfiles
import org.json.JSONArray
import org.json.JSONObject

class PresetRepository(context: Context) {
    private val prefs = context.getSharedPreferences("aura_presets_v1", Context.MODE_PRIVATE)

    val builtInPresets: List<AudioPreset> = listOf(
        AudioPreset(
            id = "builtin_balanced",
            name = "Balanced",
            description = "Reference flat contour with gentle natural stereo air",
            params = SpatialProfiles.interpolate("natural", 55f, true),
            eqConfig = EqConfig(enabled = false, bandCount = EqBandCount.TEN),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_bass_impact",
            name = "Bass Impact",
            description = "Punchy 60-110 Hz kick weight with tight low-end mono lock",
            params = SpatialProfiles.interpolate("natural", 75f, true).copy(bassPreservationPercent = 98f),
            eqConfig = EqConfig(
                enabled = true, preampDb = -1.5f, bassDb = 2.5f,
                bandGainsDb = listOf(5.5f, 4.8f, 3.6f, 1.8f, 0.4f, 0f, 0f, 0.5f, 1.0f, 1.2f)
            ),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_deep_bass",
            name = "Deep Bass",
            description = "Sub-bass extension tailored for IEMs and over-ear drivers",
            params = SpatialProfiles.interpolate("8d", 70f, true).copy(bassPreservationPercent = 100f),
            eqConfig = EqConfig(
                enabled = true, preampDb = -2.5f, bassDb = 4.0f,
                bandGainsDb = listOf(6.5f, 5.5f, 3.8f, 1.5f, 0f, -0.5f, 0f, 0.5f, 1.0f, 1.5f)
            ),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_instrument_clarity",
            name = "Instrument Clarity",
            description = "Highlights strings, acoustic guitars, keys and harmonic definition",
            params = SpatialProfiles.interpolate("16d", 75f, true).copy(instrumentSeparationPercent = 72f),
            eqConfig = EqConfig(
                enabled = true, preampDb = -1.0f, midrangeDb = 1.5f,
                bandGainsDb = listOf(0.8f, 0.4f, -0.6f, 0.5f, 1.4f, 1.8f, 2.4f, 3.0f, 2.6f, 1.8f)
            ),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_treble_air",
            name = "Treble Air",
            description = "Crisp upper harmonics above 8 kHz for Bluetooth or warm headphones",
            params = SpatialProfiles.interpolate("natural", 70f, true).copy(trebleClarityDb = 2.4f),
            eqConfig = EqConfig(
                enabled = true, preampDb = -1.0f, trebleDb = 3.0f,
                bandGainsDb = listOf(-0.5f, -0.3f, 0f, 0f, 0.4f, 1.2f, 2.4f, 3.8f, 4.8f, 5.2f)
            ),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_u_shaped",
            name = "U-Shaped",
            description = "Smooth sub warmth and airy top end with gently recessed mids",
            params = SpatialProfiles.interpolate("8d", 72f, true),
            eqConfig = EqConfig(
                enabled = true, preampDb = -1.5f,
                bandGainsDb = listOf(4.2f, 3.2f, 1.4f, -0.6f, -1.5f, -1.4f, -0.4f, 1.8f, 3.6f, 4.5f)
            ),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_v_shaped",
            name = "V-Shaped",
            description = "Energetic club contour boosting lows and brilliance highs",
            params = SpatialProfiles.interpolate("16d", 80f, true),
            eqConfig = EqConfig(
                enabled = true, preampDb = -2.0f, midrangeDb = -1.5f,
                bandGainsDb = listOf(4.8f, 3.4f, 1.0f, -1.4f, -2.6f, -2.4f, -0.6f, 2.2f, 4.2f, 5.0f)
            ),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_natural_spatial",
            name = "Natural Spatial",
            description = "Signature AURA mastering stage with realistic room depth",
            params = SpatialProfiles.ALL_13.first { it.id == "natural" }.params,
            eqConfig = EqConfig(enabled = false),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_stationary_wide",
            name = "Stationary Wide",
            description = "Expansive 32D soundstage locked stationary without auto-panning",
            params = SpatialProfiles.interpolate("32d", 85f, true),
            eqConfig = EqConfig(
                enabled = true, preampDb = -1.0f,
                bandGainsDb = listOf(0.8f, 0.4f, -0.6f, 0.5f, 1.4f, 1.8f, 2.4f, 3.0f, 2.6f, 1.8f)
            ),
            isBuiltIn = true
        ),
        AudioPreset(
            id = "builtin_custom",
            name = "Custom",
            description = "Flexible custom curve ready for user adjustments",
            params = SpatialProfiles.ALL_13.first { it.id == "custom" }.params,
            eqConfig = EqConfig(enabled = true),
            isBuiltIn = true
        )
    )

    fun loadAllPresets(): List<AudioPreset> {
        val savedCustom = loadCustomPresetsJson()
        val overrides = loadBuiltInOverridesJson()
        val resolvedBuiltIns = builtInPresets.map { builtIn ->
            overrides[builtIn.id] ?: builtIn
        }
        return savedCustom + resolvedBuiltIns
    }

    fun saveCustomPreset(preset: AudioPreset) {
        if (preset.isBuiltIn) {
            saveBuiltInOverride(preset)
            return
        }
        val current = loadCustomPresetsJson().toMutableList()
        val idx = current.indexOfFirst { it.id == preset.id }
        if (idx >= 0) current[idx] = preset else current.add(0, preset)
        persistCustomList(current)
    }

    fun renameCustomPreset(id: String, newName: String) {
        val trimmed = newName.trim()
        if (trimmed.isEmpty()) return
        val current = loadCustomPresetsJson().map {
            if (it.id == id) it.copy(name = trimmed) else it
        }
        persistCustomList(current)
    }

    fun deleteCustomPreset(id: String) {
        val current = loadCustomPresetsJson().filterNot { it.id == id }
        persistCustomList(current)
    }

    fun restoreBuiltInPresets() {
        prefs.edit().remove("builtin_overrides_json").apply()
    }

    private fun saveBuiltInOverride(preset: AudioPreset) {
        val overrides = loadBuiltInOverridesJson().toMutableMap()
        overrides[preset.id] = preset
        val arr = JSONArray()
        for (p in overrides.values) {
            val obj = JSONObject()
            obj.put("id", p.id)
            obj.put("name", p.name)
            obj.put("description", p.description)
            obj.put("stereoWidth", p.params.stereoWidth)
            obj.put("depthPercent", p.params.depthPercent)
            obj.put("earlyReflectionsPercent", p.params.earlyReflectionsPercent)
            obj.put("motionEnabled", p.params.motionEnabled)
            obj.put("motionDirection", p.params.motionDirection.name)
            obj.put("eqEnabled", p.eqConfig.enabled)
            obj.put("preampDb", p.eqConfig.preampDb)
            obj.put("bassDb", p.eqConfig.bassDb)
            obj.put("midrangeDb", p.eqConfig.midrangeDb)
            obj.put("trebleDb", p.eqConfig.trebleDb)
            obj.put("vocalReductionPercent", p.eqConfig.vocalReductionPercent)
            obj.put("balance", p.eqConfig.balance)
            obj.put("gains", JSONArray(p.eqConfig.bandGainsDb))
            arr.put(obj)
        }
        prefs.edit().putString("builtin_overrides_json", arr.toString()).apply()
    }

    private fun loadBuiltInOverridesJson(): Map<String, AudioPreset> {
        val raw = prefs.getString("builtin_overrides_json", null) ?: return emptyMap()
        return runCatching {
            val arr = JSONArray(raw)
            buildMap {
                for (i in 0 until arr.length()) {
                    val obj = arr.getJSONObject(i)
                    val gainsArr = obj.optJSONArray("gains")
                    val gains = if (gainsArr != null) {
                        (0 until gainsArr.length()).map { g -> gainsArr.optDouble(g, 0.0).toFloat() }
                    } else List(10) { 0f }
                    val id = obj.getString("id")
                    put(
                        id,
                        AudioPreset(
                            id = id,
                            name = obj.getString("name"),
                            description = obj.optString("description", ""),
                            params = DspParams(
                                stereoWidth = obj.optDouble("stereoWidth", 130.0).toFloat(),
                                depthPercent = obj.optDouble("depthPercent", 30.0).toFloat(),
                                earlyReflectionsPercent = obj.optDouble("earlyReflectionsPercent", 24.0).toFloat(),
                                motionEnabled = obj.optBoolean("motionEnabled", false),
                                motionDirection = runCatching {
                                    MotionDirection.valueOf(obj.optString("motionDirection", "PING_PONG"))
                                }.getOrDefault(MotionDirection.PING_PONG)
                            ),
                            eqConfig = EqConfig(
                                enabled = obj.optBoolean("eqEnabled", true),
                                bandCount = if (gains.size == 20) EqBandCount.TWENTY else if (gains.size == 5) EqBandCount.FIVE else EqBandCount.TEN,
                                preampDb = obj.optDouble("preampDb", 0.0).toFloat(),
                                bassDb = obj.optDouble("bassDb", 0.0).toFloat(),
                                midrangeDb = obj.optDouble("midrangeDb", 0.0).toFloat(),
                                trebleDb = obj.optDouble("trebleDb", 0.0).toFloat(),
                                vocalReductionPercent = obj.optDouble("vocalReductionPercent", 0.0).toFloat(),
                                balance = obj.optDouble("balance", 0.0).toFloat(),
                                bandGainsDb = gains
                            ),
                            isBuiltIn = true
                        )
                    )
                }
            }
        }.getOrDefault(emptyMap())
    }

    private fun loadCustomPresetsJson(): List<AudioPreset> {
        val raw = prefs.getString("custom_list", null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { i ->
                val obj = arr.getJSONObject(i)
                val gainsArr = obj.optJSONArray("gains")
                val gains = if (gainsArr != null) {
                    (0 until gainsArr.length()).map { g -> gainsArr.optDouble(g, 0.0).toFloat() }
                } else List(10) { 0f }

                AudioPreset(
                    id = obj.getString("id"),
                    name = obj.getString("name"),
                    description = obj.optString("description", "Custom user preset"),
                    params = DspParams(
                        stereoWidth = obj.optDouble("stereoWidth", 130.0).toFloat(),
                        depthPercent = obj.optDouble("depthPercent", 30.0).toFloat(),
                        earlyReflectionsPercent = obj.optDouble("earlyReflectionsPercent", 24.0).toFloat(),
                        motionEnabled = obj.optBoolean("motionEnabled", false),
                        motionDirection = runCatching {
                            MotionDirection.valueOf(obj.optString("motionDirection", "PING_PONG"))
                        }.getOrDefault(MotionDirection.PING_PONG)
                    ),
                    eqConfig = EqConfig(
                        enabled = obj.optBoolean("eqEnabled", true),
                        bandCount = if (gains.size == 20) EqBandCount.TWENTY else if (gains.size == 5) EqBandCount.FIVE else EqBandCount.TEN,
                        preampDb = obj.optDouble("preampDb", 0.0).toFloat(),
                        bassDb = obj.optDouble("bassDb", 0.0).toFloat(),
                        midrangeDb = obj.optDouble("midrangeDb", 0.0).toFloat(),
                        trebleDb = obj.optDouble("trebleDb", 0.0).toFloat(),
                        vocalReductionPercent = obj.optDouble("vocalReductionPercent", 0.0).toFloat(),
                        balance = obj.optDouble("balance", 0.0).toFloat(),
                        bandGainsDb = gains
                    ),
                    isBuiltIn = false
                )
            }
        }.getOrDefault(emptyList())
    }

    private fun persistCustomList(list: List<AudioPreset>) {
        val arr = JSONArray()
        for (p in list) {
            val obj = JSONObject()
            obj.put("id", p.id)
            obj.put("name", p.name)
            obj.put("description", p.description)
            obj.put("stereoWidth", p.params.stereoWidth)
            obj.put("depthPercent", p.params.depthPercent)
            obj.put("earlyReflectionsPercent", p.params.earlyReflectionsPercent)
            obj.put("motionEnabled", p.params.motionEnabled)
            obj.put("motionDirection", p.params.motionDirection.name)
            obj.put("eqEnabled", p.eqConfig.enabled)
            obj.put("preampDb", p.eqConfig.preampDb)
            obj.put("bassDb", p.eqConfig.bassDb)
            obj.put("midrangeDb", p.eqConfig.midrangeDb)
            obj.put("trebleDb", p.eqConfig.trebleDb)
            obj.put("vocalReductionPercent", p.eqConfig.vocalReductionPercent)
            obj.put("balance", p.eqConfig.balance)
            obj.put("gains", JSONArray(p.eqConfig.bandGainsDb))
            arr.put(obj)
        }
        prefs.edit().putString("custom_list", arr.toString()).apply()
    }
}
