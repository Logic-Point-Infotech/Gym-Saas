# VyayamAI Production R8 / ProGuard Rules

# Preserve annotations & generics required for React Native runtime reflection
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Bulletproof React Native @ReactMethod / @ReactProp / ViewManager / NativeModule keep rules
-keep class * extends com.facebook.react.bridge.NativeModule { *; }
-keep class * extends com.facebook.react.bridge.BaseJavaModule { *; }
-keep class * extends com.facebook.react.bridge.ReactContextBaseJavaModule { *; }
-keep class * extends com.facebook.react.uimanager.ViewManager { *; }
-keep class * implements com.facebook.react.ReactPackage { *; }
-keepclassmembers class * {
    @com.facebook.react.uimanager.annotations.ReactProp <methods>;
    @com.facebook.react.uimanager.annotations.ReactPropGroup <methods>;
    @com.facebook.react.bridge.ReactMethod <methods>;
}

# React Native & Hermes
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.soloader.** { *; }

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
-keep class com.facebook.crypto.** { *; }

# Strip verbose logs in release
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
}
