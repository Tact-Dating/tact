package dating.tact.screenguard

import android.annotation.SuppressLint
import android.app.Activity
import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.function.Consumer

/**
 * Leaves the app out of screenshots and recordings, which Android does for us, and tells
 * when the screen is recorded. Phones before Android 15 can't tell.
 */
class ScreenGuardModule : Module() {
  private var hidden = false
  private var recorded = false

  /** The one that is being asked about recordings now. */
  private var watched: Activity? = null
  private val onRecording = Consumer<Int> { state -> tell(state) }

  override fun definition() = ModuleDefinition {
    Name("ScreenGuard")

    Events("onRecording", "onScreenshot")

    AsyncFunction("isRecorded") { recorded }

    AsyncFunction("hide") { hide: Boolean ->
      hidden = hide
      applyToWindow()
    }.runOnQueue(Queues.MAIN)

    OnActivityEntersForeground {
      // Android can have made a new one.
      if (hidden) applyToWindow()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) watch()
    }

    OnActivityEntersBackground {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) stopWatching()
    }

    OnActivityDestroys {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) stopWatching()
    }
  }

  private fun applyToWindow() {
    val window = appContext.currentActivity?.window ?: return
    if (hidden) {
      window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    } else {
      window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }
  }

  @SuppressLint("NewApi")
  private fun watch() {
    val activity = appContext.currentActivity ?: return
    if (watched === activity) return
    stopWatching()
    watched = activity
    tell(activity.windowManager.addScreenRecordingCallback(activity.mainExecutor, onRecording))
  }

  @SuppressLint("NewApi")
  private fun stopWatching() {
    watched?.windowManager?.removeScreenRecordingCallback(onRecording)
    watched = null
  }

  private fun tell(state: Int) {
    // The number of WindowManager.SCREEN_RECORDING_STATE_VISIBLE, which older phones don't know.
    val now = state == 1
    if (now == recorded) return
    recorded = now
    sendEvent("onRecording", mapOf("recorded" to now))
  }
}
