package com.aura.spatialaudio.ui.screens

import android.os.Build
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.aura.spatialaudio.AuraUiState
import com.aura.spatialaudio.BuildConfig
import com.aura.spatialaudio.data.AppThemeMode
import com.aura.spatialaudio.data.AuraAppSettings
import com.aura.spatialaudio.dsp.DeviceProfileId
import com.aura.spatialaudio.dsp.SpatialProfiles
import com.aura.spatialaudio.system.SupportState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(
    state: AuraUiState,
    onBack: () -> Unit,
    onUpdateSettings: (AuraAppSettings) -> Unit,
    onRescanLibrary: () -> Unit,
    onRefreshSystemInspection: () -> Unit,
    onOpenDeviceSoundSettings: () -> Unit,
    onToggleExperimentalSession: (Boolean) -> Unit
) {
    val s = state.settings
    var showSystemDialog by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Settings") },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                }
            )
        }
    ) { padding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Appearance (Theme & Material You)
            item {
                SettingsGroupCard("Appearance") {
                    Text("Theme", style = MaterialTheme.typography.labelLarge)
                    SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                        AppThemeMode.entries.forEachIndexed { idx, mode ->
                            SegmentedButton(
                                selected = s.themeMode == mode,
                                onClick = { onUpdateSettings(s.copy(themeMode = mode)) },
                                shape = SegmentedButtonDefaults.itemShape(idx, AppThemeMode.entries.size)
                            ) {
                                Text(mode.label)
                            }
                        }
                    }

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        SettingSwitchRow(
                            title = "Material You dynamic colors",
                            subtitle = "Match wallpaper palette on Android 12+",
                            checked = s.dynamicColorEnabled,
                            onCheckedChange = { onUpdateSettings(s.copy(dynamicColorEnabled = it)) }
                        )
                    }
                }
            }

            // Defaults (Spatial, Preset, Device)
            item {
                SettingsGroupCard("Default Audio & Playback") {
                    Text("Default spatial profile", style = MaterialTheme.typography.labelLarge)
                    var spatialMenu by remember { mutableStateOf(false) }
                    Box {
                        OutlinedButton(onClick = { spatialMenu = true }, modifier = Modifier.fillMaxWidth()) {
                            val name = SpatialProfiles.ALL_13.find { it.id == s.defaultSpatialProfileId }?.name ?: "Natural Spatial"
                            Text(name)
                        }
                        DropdownMenu(expanded = spatialMenu, onDismissRequest = { spatialMenu = false }) {
                            SpatialProfiles.ALL_13.forEach { prof ->
                                DropdownMenuItem(
                                    text = { Text(prof.name) },
                                    onClick = {
                                        spatialMenu = false
                                        onUpdateSettings(s.copy(defaultSpatialProfileId = prof.id))
                                    }
                                )
                            }
                        }
                    }

                    SettingSwitchRow(
                        title = "Start in Stationary mode",
                        subtitle = "Preserve stable stereo placement by default",
                        checked = s.defaultStationaryMode,
                        onCheckedChange = { onUpdateSettings(s.copy(defaultStationaryMode = it)) }
                    )

                    Text("Default EQ preset", style = MaterialTheme.typography.labelLarge)
                    var presetMenu by remember { mutableStateOf(false) }
                    Box {
                        OutlinedButton(onClick = { presetMenu = true }, modifier = Modifier.fillMaxWidth()) {
                            val pName = state.presets.find { it.id == s.defaultEqPresetId }?.name ?: "Balanced"
                            Text(pName)
                        }
                        DropdownMenu(expanded = presetMenu, onDismissRequest = { presetMenu = false }) {
                            state.presets.forEach { preset ->
                                DropdownMenuItem(
                                    text = { Text(preset.name) },
                                    onClick = {
                                        presetMenu = false
                                        onUpdateSettings(s.copy(defaultEqPresetId = preset.id))
                                    }
                                )
                            }
                        }
                    }

                    Text("Default audio device profile", style = MaterialTheme.typography.labelLarge)
                    var devMenu by remember { mutableStateOf(false) }
                    Box {
                        OutlinedButton(onClick = { devMenu = true }, modifier = Modifier.fillMaxWidth()) {
                            Text(s.defaultDeviceProfileId.displayName)
                        }
                        DropdownMenu(expanded = devMenu, onDismissRequest = { devMenu = false }) {
                            DeviceProfileId.entries.forEach { devId ->
                                DropdownMenuItem(
                                    text = { Text(devId.displayName) },
                                    onClick = {
                                        devMenu = false
                                        onUpdateSettings(s.copy(defaultDeviceProfileId = devId))
                                    }
                                )
                            }
                        }
                    }

                    SettingSwitchRow(
                        title = "Auto-match connected output device",
                        subtitle = "Select matching calibration profile when headphones connect",
                        checked = s.autoMatchOutputDevice,
                        onCheckedChange = { onUpdateSettings(s.copy(autoMatchOutputDevice = it)) }
                    )

                    SettingSwitchRow(
                        title = "Gapless playback",
                        subtitle = "Keep ExoPlayer audio pipeline active across tracks",
                        checked = s.gaplessPlaybackEnabled,
                        onCheckedChange = { onUpdateSettings(s.copy(gaplessPlaybackEnabled = it)) }
                    )
                }
            }

            // Library Scanning
            item {
                SettingsGroupCard("Library") {
                    Column {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Ignore clips shorter than", style = MaterialTheme.typography.bodyLarge)
                            Text("${s.minTrackDurationSec} s", style = MaterialTheme.typography.labelLarge)
                        }
                        Slider(
                            value = s.minTrackDurationSec.toFloat(),
                            onValueChange = { onUpdateSettings(s.copy(minTrackDurationSec = it.toInt())) },
                            valueRange = 1f..30f
                        )
                    }
                    FilledTonalButton(onClick = onRescanLibrary, modifier = Modifier.fillMaxWidth()) {
                        Text("Rescan Device Music Library")
                    }
                }
            }

            // System Audio Compatibility Inspector (secondary diagnostic utility)
            item {
                SettingsGroupCard("System Audio & Compatibility") {
                    Text(
                        text = "Inspect hardware AudioEffect support, Spatializer API, Motorola Dolby Atmos panel, and external app session limits.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                onRefreshSystemInspection()
                                showSystemDialog = true
                            },
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Compatibility Report")
                        }
                        OutlinedButton(
                            onClick = onOpenDeviceSoundSettings,
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("Device Sound UI")
                        }
                    }
                }
            }

            // About & Privacy
            item {
                SettingsGroupCard("About AURA") {
                    Text("AURA Music & Spatial Audio v${BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.bodyLarge)
                    Text(
                        "All music scanning, DSP spatial processing, EQ, and playlists run 100% locally on your device. No audio files or listening history are ever uploaded.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }

    if (showSystemDialog) {
        val inspection = state.systemInspection
        AlertDialog(
            onDismissRequest = { showSystemDialog = false },
            title = { Text("System Audio Compatibility") },
            text = {
                if (inspection == null) {
                    Text("Inspecting device audio routing...")
                } else {
                    LazyColumn(modifier = Modifier.heightIn(max = 380.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item {
                            Text(
                                "${inspection.deviceModelLabel} · ${inspection.androidVersionLabel}",
                                style = MaterialTheme.typography.labelLarge
                            )
                            Text(
                                "Output: ${inspection.deviceName} (${inspection.deviceType})",
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                        items(inspection.capabilityProbeRows.size) { idx ->
                            val row = inspection.capabilityProbeRows[idx]
                            val tag = when (row.status) {
                                SupportState.SUPPORTED -> "Supported"
                                SupportState.UNSUPPORTED -> "Unsupported"
                                SupportState.UNVERIFIED -> "Unverified"
                            }
                            Column {
                                Text("${row.title} [$tag]", style = MaterialTheme.typography.labelLarge)
                                Text(row.summary, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                        item {
                            SettingSwitchRow(
                                title = "Experimental session EQ hook",
                                subtitle = state.experimentalSessionStatus.label,
                                checked = state.experimentalSessionEnabled,
                                onCheckedChange = onToggleExperimentalSession
                            )
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showSystemDialog = false }) { Text("Close") }
            }
        )
    }
}

@Composable
private fun SettingsGroupCard(title: String, content: @Composable ColumnScope.() -> Unit) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        shape = RoundedCornerShape(20.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
            content()
        }
    }
}

@Composable
private fun SettingSwitchRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, style = MaterialTheme.typography.bodyLarge)
            Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
