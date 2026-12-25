# VyayamAI Production R8 / ProGuard Rules

# React Native & Hermes
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.jni.** { *; }

# ONNX Runtime Mobile & React Native JSI Bridge
-keep class ai.onnxruntime.** { *; }
-dontwarn ai.onnxruntime.**

# Native Modules
-keep class com.oblador.vectoricons.** { *; }
-keep class com.imagepicker.** { *; }
-keep class com.rnfs.** { *; }
-keep class com.reactnativeimageresizer.** { *; }
-keep class com.horcrux.svg.** { *; }
-keep class com.swmansion.rnscreens.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }
-keep class com.reactnativecommunity.asyncstorage.** { *; }
-keep class com.reactnativecommunity.clipboard.** { *; }
-keep class com.oblador.keychain.** { *; }

# Strip Kotlin coroutines debug probes & verbose logs in release
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
