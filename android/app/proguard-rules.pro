# AURA Spatial Audio ProGuard / R8 release rules
-keep class com.aura.spatialaudio.bridge.** { *; }
-keepclassmembers class com.aura.spatialaudio.bridge.** {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
