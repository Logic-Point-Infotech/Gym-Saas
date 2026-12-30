package com.vyayamaiclientapp

import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.core.view.WindowCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import dev.matinzd.healthconnect.permissions.HealthConnectPermissionDelegate

class MainActivity : ReactActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    // Required by react-native-screens to avoid Fragment restoration crashes
    super.onCreate(null)

    // Required by react-native-health-connect for runtime permission dialog results
    HealthConnectPermissionDelegate.setPermissionDelegate(this)

    val darkBg = Color.parseColor("#0A0A12")
    window.statusBarColor = darkBg
    window.navigationBarColor = darkBg
    window.decorView.setBackgroundColor(darkBg)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = false
      window.isStatusBarContrastEnforced = false
    }

    val insetsController = WindowCompat.getInsetsController(window, window.decorView)
    insetsController.isAppearanceLightStatusBars = false
    insetsController.isAppearanceLightNavigationBars = false
  }

  override fun getMainComponentName(): String = "Vyayamai"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
