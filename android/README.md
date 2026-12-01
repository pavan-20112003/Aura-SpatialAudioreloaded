# AURA – Native Android Music Player & Spatial Audio Studio (`com.aura.spatialaudio`)

Native Kotlin + Jetpack Compose + Material 3 + Media3 ExoPlayer Android music player targeting **Android 10+ (`minSdk = 29`, `targetSdk = 35`)**.

## Architecture Overview

1. **Material 3 Pixel-Inspired UI (`ui/`)**
   - `AuraTheme`: Light, Dark, and System themes with Material You Dynamic Colors (`Android 12+`).
   - 4 bottom navigation destinations (`Home`, `Library`, `Player`, `Audio`), Top App Bar `Settings`, and a persistent `AuraMiniPlayer`.
   - `LibraryScreen`: Android `MediaStore` discovery (MP3, FLAC, WAV, OGG, M4A/AAC), search, sorting, Albums, Artists, Folders, Favorites, and Playlists (Create, Rename, Delete, Add/Remove songs).
   - `NowPlayingScreen`: Album art, seek bar, Play/Pause/Previous/Next, Shuffle/Repeat, Favorite toggle, reorderable Queue bottom sheet, output device/preset indicators, and integrated real-time spatial audio controls.
   - `AudioStudioScreen`: All 13 spatial profiles (`Original` through `8000D` + `Custom Studio`, Stationary default, L->R / R->L / Ping-Pong motion), 5/10/20-band EQ + Bass/Midrange/Treble/Vocal Reduction/L-R Balance/Preamp/Limiter, all 10 built-in presets + custom preset CRUD & restore defaults, and all 7 Device Profiles.

2. **Real-Time Media3 ExoPlayer + DSP Pipeline (`player/`, `dsp/`)**
   - `AuraMediaService` (`MediaSessionService`) decodes local audio via ExoPlayer and streams PCM directly through `AuraExoAudioProcessor` -> `AuraDspEngine` -> `DefaultAudioSink`.
   - Supports background/screen-locked playback, notification & lock-screen controls, AudioFocus handling, and automatic headphone/Bluetooth disconnect pause (`ACTION_AUDIO_BECOMING_NOISY`).

3. **System Audio Compatibility (`system/`)**
   - `SystemAudioInspector` & `PlaybackCaptureGuard` remain available in **Settings -> System Audio & Compatibility** with honest reporting for Motorola Dolby Atmos and external apps (Apple Music, Spotify, YouTube Music, Amazon Music).

## Building & Running in Android Studio / Gradle

> **Environment Note**: This workspace container does not include JDK 17 or the Android SDK, so no `.apk` binary is compiled here.

1. Open `/android` in **Android Studio** (JDK 17 + Android SDK Platform 35).
2. Run JVM unit tests:
   ```bash
   ./gradlew testDebugUnitTest
   ```
3. Build and install on your Android device (with USB debugging enabled):
   ```bash
   ./gradlew assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```
4. Build a signed release APK / Play Store App Bundle (`.aab`):
   ```bash
   ./gradlew assembleRelease bundleRelease
   ```
