package com.shakebugs.react.example

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.uimanager.ViewManager

/**
 * Test hooks of the example app: crashes and freezes that happen in native code, outside the
 * JavaScript code, so the crash reporting and ANR detection of the Android SDK can be tried.
 */
class ShakeExampleNativeModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ShakeExampleNative"

  /** Blocks the main thread, reported as an ANR once it is longer than the threshold. */
  @ReactMethod
  fun blockMainThread(seconds: Double) {
    UiThreadUtil.runOnUiThread { Thread.sleep((seconds * 1000).toLong()) }
  }

  /**
   * Throws on the main thread. Posted rather than thrown here, so React Native does not catch it
   * as an error of this module call.
   */
  @ReactMethod
  fun crashOnMainThread() {
    UiThreadUtil.runOnUiThread {
      throw IllegalStateException("Native crash on the main thread of the React Native example app")
    }
  }

  /** Throws on a thread started by the app. */
  @ReactMethod
  fun crashOnBackgroundThread() {
    Thread({
      throw IllegalStateException("Native crash on a background thread of the React Native example app")
    }, "ShakeExampleCrash").start()
  }
}

class ShakeExampleNativePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(ShakeExampleNativeModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<in Nothing, in Nothing>> = emptyList()
}
