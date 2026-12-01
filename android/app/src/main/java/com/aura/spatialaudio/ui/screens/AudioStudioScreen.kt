package com.aura.spatialaudio.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.aura.spatialaudio.AudioStudioSubTab
import com.aura.spatialaudio.AuraUiState
import com.aura.spatialaudio.dsp.*
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AudioStudioScreen(
    state: AuraUiState,
    onSelectSubTab: (AudioStudioSubTab) -> Unit,
    onToggleDsp: (Boolean) -> Unit,
    onSelectSpatialProfile: (String) -> Unit,
    onSetSpatialIntensity: (Float) -> Unit,
    onSetStationaryMode: (Boolean) -> Unit,
    onSetMotionDirection: (MotionDirection) -> Unit,
    onUpdateEq: (EqConfig) -> Unit,
    onChangeBandCount: (EqBandCount) -> Unit,
    onResetEq: () -> Unit,
    onApplyPreset: (AudioPreset) -> Unit,
    onSaveNewPreset: (String) -> Unit,
    onOverwritePreset: (String) -> Unit,
    onRenamePreset: (String, String) -> Unit,
    onDeletePreset: (String) -> Unit,
    onRestoreBuiltIns: () -> Unit,
    onSelectDeviceProfile: (DeviceProfileId) -> Unit,
    onUpdateCustomDeviceProfile: (DeviceProfile) -> Unit
) {
    var saveDialogOpen by remember { mutableStateOf(false) }
    var presetNameDraft by remember { mutableStateOf("") }
    var renamePresetTarget by remember { mutableStateOf<AudioPreset?>(null) }

    Column(modifier = Modifier.fillMaxSize()) {
        // Material 3 Segmented Button Switcher
        SingleChoiceSegmentedButtonRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp)
        ) {
            AudioStudioSubTab.entries.forEachIndexed { idx, tab ->
                SegmentedButton(
                    selected = state.activeAudioSubTab == tab,
                    onClick = { onSelectSubTab(tab) },
                    shape = SegmentedButtonDefaults.itemShape(idx, AudioStudioSubTab.entries.size)
                ) {
                    Text(tab.label, maxLines = 1)
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            when (state.activeAudioSubTab) {
                AudioStudioSubTab.SPATIAL -> {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
                            shape = RoundedCornerShape(20.dp)
                        ) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Spatial audio engine", style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            if (state.dspEnabled) "Active on ExoPlayer PCM stream" else "Bypassed (Bit-transparent)",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Switch(checked = state.dspEnabled, onCheckedChange = onToggleDsp)
                                }

                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Stationary mode (Default)", style = MaterialTheme.typography.bodyLarge)
                                        Text(
                                            "Keeps instruments locked stably without auto-rotation",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Switch(checked = state.stationaryMode, onCheckedChange = onSetStationaryMode)
                                }

                                if (!state.stationaryMode) {
                                    Text("Motion pan direction", style = MaterialTheme.typography.labelLarge)
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        MotionDirection.entries.forEach { dir ->
                                            val label = when (dir) {
                                                MotionDirection.PING_PONG -> "Ping-Pong"
                                                MotionDirection.LEFT_TO_RIGHT -> "L -> R"
                                                MotionDirection.RIGHT_TO_LEFT -> "R -> L"
                                            }
                                            FilterChip(
                                                selected = state.motionDirection == dir,
                                                onClick = { onSetMotionDirection(dir) },
                                                label = { Text(label) }
                                            )
                                        }
                                    }
                                }

                                Column {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Intensity", style = MaterialTheme.typography.labelLarge)
                                        Text("${state.spatialIntensity.roundToInt()}%", style = MaterialTheme.typography.labelLarge)
                                    }
                                    Slider(
                                        value = state.spatialIntensity,
                                        onValueChange = onSetSpatialIntensity,
                                        valueRange = 0f..100f
                                    )
                                }
                            }
                        }
                    }

                    item {
                        Text("All 13 spatial profiles", style = MaterialTheme.typography.titleMedium)
                    }

                    items(SpatialProfiles.ALL_13, key = { it.id }) { prof ->
                        val selected = state.activeSpatialProfileId == prof.id
                        Card(
                            colors = CardDefaults.cardColors(
                                containerColor = if (selected) {
                                    MaterialTheme.colorScheme.primaryContainer
                                } else {
                                    MaterialTheme.colorScheme.surfaceContainerLow
                                }
                            ),
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onSelectSpatialProfile(prof.id) }
                        ) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = prof.name,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface
                                    )
                                    Text(
                                        text = prof.tagline,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = if (selected) MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f) else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                if (selected) {
                                    Icon(
                                        Icons.Default.CheckCircle,
                                        contentDescription = "Active",
                                        tint = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                }
                            }
                        }
                    }
                }

                AudioStudioSubTab.EQUALIZER -> {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
                            shape = RoundedCornerShape(20.dp)
                        ) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text("Equalizer", style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            "${state.eqConfig.bandCount.count}-band graphic & parametric controls",
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        TextButton(onClick = onResetEq) { Text("Reset") }
                                        Switch(
                                            checked = state.eqConfig.enabled,
                                            onCheckedChange = { onUpdateEq(state.eqConfig.copy(enabled = it)) }
                                        )
                                    }
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    EqBandCount.entries.forEach { bc ->
                                        FilterChip(
                                            selected = state.eqConfig.bandCount == bc,
                                            onClick = { onChangeBandCount(bc) },
                                            label = { Text("${bc.count}-Band") }
                                        )
                                    }
                                }

                                // Individual Band Sliders (5, 10, or 20 bands)
                                val freqs = SpatialProfiles.frequenciesFor(state.eqConfig.bandCount)
                                freqs.forEachIndexed { idx, freqHz ->
                                    val gain = state.eqConfig.bandGainsDb.getOrElse(idx) { 0f }
                                    val freqLabel = if (freqHz >= 1000f) {
                                        val khz = freqHz / 1000f
                                        if (khz % 1f == 0f) "${khz.toInt()} kHz" else "${"%.1f".format(khz)} kHz"
                                    } else {
                                        "${freqHz.toInt()} Hz"
                                    }
                                    LabeledSliderRow(
                                        label = freqLabel,
                                        value = gain,
                                        range = -12f..12f,
                                        unit = "dB"
                                    ) { newVal ->
                                        val nextGains = state.eqConfig.bandGainsDb.toMutableList()
                                        while (nextGains.size < freqs.size) nextGains.add(0f)
                                        nextGains[idx] = newVal
                                        onUpdateEq(state.eqConfig.copy(enabled = true, bandGainsDb = nextGains))
                                    }
                                }
                            }
                        }
                    }

                    // Tone shaping, Vocal Reduction, Balance, Preamp & Limiter
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
                            shape = RoundedCornerShape(20.dp)
                        ) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Tone, Balance & Dynamics", style = MaterialTheme.typography.titleMedium)
                                LabeledSliderRow("Preamp", state.eqConfig.preampDb, -12f..12f, "dB") {
                                    onUpdateEq(state.eqConfig.copy(enabled = true, preampDb = it))
                                }
                                LabeledSliderRow("Bass (110 Hz)", state.eqConfig.bassDb, -12f..12f, "dB") {
                                    onUpdateEq(state.eqConfig.copy(enabled = true, bassDb = it))
                                }
                                LabeledSliderRow("Midrange (1 kHz)", state.eqConfig.midrangeDb, -12f..12f, "dB") {
                                    onUpdateEq(state.eqConfig.copy(enabled = true, midrangeDb = it))
                                }
                                LabeledSliderRow("Treble (8.5 kHz)", state.eqConfig.trebleDb, -12f..12f, "dB") {
                                    onUpdateEq(state.eqConfig.copy(enabled = true, trebleDb = it))
                                }
                                LabeledSliderRow("Vocal Reduction", state.eqConfig.vocalReductionPercent, 0f..100f, "%") {
                                    onUpdateEq(state.eqConfig.copy(enabled = true, vocalReductionPercent = it))
                                }
                                LabeledSliderRow("L / R Balance", state.eqConfig.balance, -100f..100f, "%") {
                                    onUpdateEq(state.eqConfig.copy(balance = it))
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text("Peak Limiter", style = MaterialTheme.typography.bodyLarge)
                                    Switch(
                                        checked = state.eqConfig.limiterEnabled,
                                        onCheckedChange = { onUpdateEq(state.eqConfig.copy(limiterEnabled = it)) }
                                    )
                                }
                            }
                        }
                    }

                    // Presets Manager (10 Built-ins + Custom Save/Rename/Edit/Delete/Restore)
                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Presets (${state.presets.size})", style = MaterialTheme.typography.titleMedium)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                TextButton(onClick = onRestoreBuiltIns) { Text("Restore defaults") }
                                FilledTonalButton(onClick = {
                                    presetNameDraft = ""
                                    saveDialogOpen = true
                                }) {
                                    Icon(Icons.Default.Add, null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Save preset")
                                }
                            }
                        }
                    }

                    items(state.presets, key = { it.id }) { preset ->
                        val active = state.activePresetId == preset.id
                        Card(
                            colors = CardDefaults.cardColors(
                                containerColor = if (active) MaterialTheme.colorScheme.secondaryContainer else MaterialTheme.colorScheme.surfaceContainerLow
                            ),
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onApplyPreset(preset) }
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(preset.name, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        preset.description,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                Row {
                                    IconButton(onClick = { onOverwritePreset(preset.id) }) {
                                        Icon(Icons.Default.Save, contentDescription = "Update preset with current settings")
                                    }
                                    if (!preset.isBuiltIn) {
                                        IconButton(onClick = {
                                            presetNameDraft = preset.name
                                            renamePresetTarget = preset
                                        }) {
                                            Icon(Icons.Default.Edit, contentDescription = "Rename preset")
                                        }
                                        IconButton(onClick = { onDeletePreset(preset.id) }) {
                                            Icon(Icons.Default.DeleteOutline, contentDescription = "Delete preset")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                AudioStudioSubTab.DEVICES -> {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
                            shape = RoundedCornerShape(20.dp)
                        ) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text("Detected output", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    state.systemInspection?.let { "${it.deviceName} (${it.deviceType}) · ${it.sampleRateHz} Hz" }
                                        ?: "Inspecting audio output route...",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }

                    items(DeviceProfileId.entries) { id ->
                        val selected = state.activeDeviceProfileId == id
                        Card(
                            colors = CardDefaults.cardColors(
                                containerColor = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerLow
                            ),
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onSelectDeviceProfile(id) }
                        ) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(id.displayName, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        id.description,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                if (selected) {
                                    Icon(Icons.Default.CheckCircle, contentDescription = "Selected")
                                }
                            }
                        }
                    }

                    if (state.activeDeviceProfileId == DeviceProfileId.CUSTOM) {
                        item {
                            val custom = state.customDeviceProfile
                            Card(
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
                                shape = RoundedCornerShape(20.dp)
                            ) {
                                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text("Custom device calibration", style = MaterialTheme.typography.titleMedium)
                                    LabeledSliderRow("Bass trim", custom.bassTrimDb, -6f..6f, "dB") {
                                        onUpdateCustomDeviceProfile(custom.copy(bassTrimDb = it))
                                    }
                                    LabeledSliderRow("Mid trim", custom.midTrimDb, -6f..6f, "dB") {
                                        onUpdateCustomDeviceProfile(custom.copy(midTrimDb = it))
                                    }
                                    LabeledSliderRow("Treble trim", custom.trebleTrimDb, -6f..6f, "dB") {
                                        onUpdateCustomDeviceProfile(custom.copy(trebleTrimDb = it))
                                    }
                                    LabeledSliderRow("Width scale", custom.widthScale, 0.6f..1.25f, "x") {
                                        onUpdateCustomDeviceProfile(custom.copy(widthScale = it))
                                    }
                                }
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(16.dp)) }
        }
    }

    if (saveDialogOpen) {
        AlertDialog(
            onDismissRequest = { saveDialogOpen = false },
            title = { Text("Save audio preset") },
            text = {
                OutlinedTextField(
                    value = presetNameDraft,
                    onValueChange = { presetNameDraft = it },
                    placeholder = { Text("Preset name") },
                    singleLine = true
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (presetNameDraft.isNotBlank()) {
                        onSaveNewPreset(presetNameDraft)
                        saveDialogOpen = false
                    }
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { saveDialogOpen = false }) { Text("Cancel") }
            }
        )
    }

    val targetRename = renamePresetTarget
    if (targetRename != null) {
        AlertDialog(
            onDismissRequest = { renamePresetTarget = null },
            title = { Text("Rename preset") },
            text = {
                OutlinedTextField(
                    value = presetNameDraft,
                    onValueChange = { presetNameDraft = it },
                    singleLine = true
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    if (presetNameDraft.isNotBlank()) {
                        onRenamePreset(targetRename.id, presetNameDraft)
                        renamePresetTarget = null
                    }
                }) { Text("Save") }
            },
            dismissButton = {
                TextButton(onClick = { renamePresetTarget = null }) { Text("Cancel") }
            }
        )
    }
}

@Composable
private fun LabeledSliderRow(
    label: String,
    value: Float,
    range: ClosedFloatingPointRange<Float>,
    unit: String,
    onChange: (Float) -> Unit
) {
    Column {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, style = MaterialTheme.typography.bodyMedium)
            Text(
                text = if (unit == "x") "${"%.2f".format(value)} x" else "${(value * 10).roundToInt() / 10f} $unit",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.primary
            )
        }
        Slider(value = value, onValueChange = onChange, valueRange = range)
    }
}
