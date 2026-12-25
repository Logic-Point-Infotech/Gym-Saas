# VyayamAI Production R8 / ProGuard Rules

# Preserve annotations, generics & reflection metadata required by React Native
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,Exceptions

# React Native @DoNotStrip & @ReactMethod / @ReactProp / ViewManager / NativeModule
-keep,includedescriptorclasses @com.facebook.proguard.annotations.DoNotStrip class * { *; }
-keepclassmembers class * {
    @com.facebook.proguard.annotations.DoNotStrip *;
    @com.facebook.react.uimanager.annotations.ReactProp <methods>;
    @com.facebook.react.uimanager.annotations.ReactPropGroup <methods>;
    @com.facebook.react.bridge.ReactMethod <methods>;
}
-keep class * extends com.facebook.react.bridge.NativeModule { *; }
-keep class * extends com.facebook.react.bridge.BaseJavaModule { *; }
-keep class * extends com.facebook.react.bridge.ReactContextBaseJavaModule { *; }
-keep class * extends com.facebook.react.uimanager.ViewManager { *; }
-keep class * implements com.facebook.react.ReactPackage { *; }
-keep class * implements com.facebook.react.bridge.JavaScriptModule { *; }

# React Native Core, Hermes, Yoga JNI, Fresco Image Pipeline, SoLoader & OkHttp
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.yoga.** { *; }
-keep class com.facebook.soloader.** { *; }
-keep class com.facebook.fresco.** { *; }
-keep class com.facebook.drawee.** { *; }
-keep class com.facebook.imagepipeline.** { *; }
-keep class com.facebook.datasource.** { *; }
-keep class com.facebook.common.** { *; }
-keep class com.facebook.cache.** { *; }
-keep class com.facebook.crypto.** { *; }
-keep class okhttp3.** { *; }
-keep class okio.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn com.facebook.react.**
-dontwarn com.facebook.fresco.**
-dontwarn com.facebook.imagepipeline.**

# ONNX Runtime Mobile & React Native JSI Bridge
-keep class ai.onnxruntime.** { *; }
-dontwarn ai.onnxruntime.**

# Linked Native Modules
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

# Keep App Entrypoints & AndroidX Biometric / AppCompat
-keep class com.vyayamaiclientapp.** { *; }
-keep class androidx.biometric.** { *; }
