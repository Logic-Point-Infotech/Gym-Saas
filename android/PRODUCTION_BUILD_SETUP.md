# VyayamAI Android Production Release Build Guide

Because `/android` Gradle files are excluded from Git in `.gitignore`, apply these exact settings in your local/CI Android build environment before generating the Google Play `.aab`:

## 1. Upgrade Toolchain for Android 15/16 (16 KB Page Alignment & targetSdk 35/36)
- **React Native:** Upgrade `0.74.1` -> `0.79+` (fixes all 84 64-bit `.so` ELF `PT_LOAD` 16 KB alignment failures).
- **Android Gradle Plugin (AGP):** `8.7.3+` (fixes all 60 16 KB ZIP offset alignment failures).
- **NDK:** `r28+` (`28.0.12433566` or newer).
- **`onnxruntime-react-native`:** Upgrade to latest 16 KB-aligned release.
- **SDK Levels in `android/build.gradle`:**
  ```gradle
  ext {
      buildToolsVersion = "35.0.0"
      minSdkVersion = 24
      compileSdkVersion = 35 // or 36
      targetSdkVersion = 35  // or 36
      ndkVersion = "28.0.12433566"
  }
  ```

## 2. Production `android/app/build.gradle` Settings
```gradle
// Only bundle the 2 icon fonts actually used by VyayamAI (removes 17 unused fonts / ~2.3 MB)
project.ext.vectoricons = [
    iconFontNames: [ 'Ionicons.ttf', 'MaterialCommunityIcons.ttf' ]
]
apply from: file("../../node_modules/react-native-vector-icons/fonts.gradle")

android {
    defaultConfig {
        applicationId "com.vyayamai.app" // Confirm permanent ID before first Play Store publish!
        versionCode 6
        versionName "3.2.0"
        resourceConfigurations += ["en"] // Drops 80+ unused Material locale strings
    }

    signingConfigs {
        release {
            storeFile file(MYAPP_UPLOAD_STORE_FILE)
            storePassword MYAPP_UPLOAD_STORE_PASSWORD
            keyAlias MYAPP_UPLOAD_KEY_ALIAS
            keyPassword MYAPP_UPLOAD_KEY_PASSWORD
            enableV2Signing true
            enableV3Signing true
        }
    }

    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled true
            shrinkResources true
            proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"
        }
    }

    packaging {
        resources {
            excludes += [
                "DebugProbesKt.bin",
                "kotlin-tooling-metadata.json",
                "LICENSE-junit.txt",
                "junit/**",
                "org/mockito/**"
            ]
        }
        jniLibs {
            useLegacyPackaging = false
        }
    }
}
```

## 3. Remove Leaked Test Dependencies from Release Classpath
Run:
```bash
cd android && ./gradlew :app:dependencies --configuration releaseRuntimeClasspath
```
Ensure `junit`, `mockito`, `byte-buddy`, `hamcrest`, and `objenesis` are ONLY under `testImplementation` (never `implementation`).

## 4. Generate Production Upload Keystore & Build `.aab`
```bash
keytool -genkeypair -v -storetype PKCS12 -keystore vyayamai-upload-key.keystore -alias vyayamai-upload -keyalg RSA -keysize 2048 -validity 10000
cd android && ./gradlew bundleRelease
```
Upload `android/app/build/outputs/bundle/release/app-release.aab` to Google Play Console (with Play App Signing enabled).

## 5. Model Licensing & Size Optimization
- `assets/mealai/best.onnx` is Ultralytics YOLO11s (`AGPL-3.0`): purchase an Ultralytics Enterprise license or retrain on an Apache-2.0 detector (RT-DETR / RF-DETR / YOLOX) before commercial launch.
- Quantize `best.onnx` from FP32 (36.2 MB) to INT8 (~9 MB) and move both `.onnx` files to Google Play Asset Delivery (`fast-follow` or `on-demand`) to drop base install size under **45 MB**.
