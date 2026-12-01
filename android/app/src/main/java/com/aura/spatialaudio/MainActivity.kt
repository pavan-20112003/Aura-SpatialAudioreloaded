package com.aura.spatialaudio

import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.getValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.aura.spatialaudio.ui.AuraAndroidAppShell

class MainActivity : ComponentActivity() {

    private val viewModel: AuraViewModel by viewModels()

    private val audioPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            viewModel.onPermissionResult(granted)
            if (!granted) {
                Toast.makeText(
                    this,
                    "Media audio permission denied. You can still open individual audio files.",
                    Toast.LENGTH_LONG
                ).show()
            }
        }

    private val pickAudioLauncher =
        registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
            if (uri != null) {
                val title = uri.lastPathSegment?.substringAfterLast('/') ?: "Local Audio Track"
                viewModel.playPickedUri(uri, title)
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        setContent {
            val uiState by viewModel.uiState.collectAsStateWithLifecycle()
            AuraAndroidAppShell(
                viewModel = viewModel,
                state = uiState,
                onRequestMediaPermission = {
                    audioPermissionLauncher.launch(viewModel.requiredAudioPermission())
                },
                onPickSingleAudioFile = {
                    pickAudioLauncher.launch(arrayOf("audio/*"))
                },
                onOpenDeviceSoundSettings = {
                    if (!viewModel.openDeviceSoundSettings()) {
                        Toast.makeText(this, "Sound settings / Dolby panel unavailable on this ROM.", Toast.LENGTH_SHORT).show()
                    }
                }
            )
        }
    }
}
