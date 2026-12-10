package app.ocshimeji

import android.content.Intent
import androidx.core.net.toUri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONObject

/**
 * `window.OCNative`. Exposed only to our own page (navigation is locked to the
 * asset origin in MainActivity). Every method validates its arguments; the web
 * side validates everything that comes back. Keep the method list in sync with
 * src/bridge/native.ts.
 */
class Bridge(private val act: MainActivity) {

    @JavascriptInterface
    fun version(): String = JSONObject()
        .put("app", BuildConfig.VERSION_NAME)
        .put("api", 1)
        .put("sdk", Build.VERSION.SDK_INT)
        .toString()

    @JavascriptInterface
    fun canOverlay(): Boolean = Settings.canDrawOverlays(act)

    @JavascriptInterface
    fun requestOverlay() {
        act.runOnUiThread {
            act.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, "package:${act.packageName}".toUri()))
        }
    }

    /** Validates the pack, stores it, (re)starts the overlay. Returns "ok" or an error code. */
    @JavascriptInterface
    fun startPets(json: String?): String {
        if (json == null) return "bad-json"
        if (!Settings.canDrawOverlays(act)) return "no-permission"
        try { PetPack.parse(json) } catch (e: PetPack.Invalid) { return e.message ?: "invalid" }
        return try {
            PackStore.save(act, json)
            act.runOnUiThread {
                act.askNotificationPermission()
                OverlayService.start(act)
            }
            "ok"
        } catch (e: Exception) { "io" }
    }

    @JavascriptInterface
    fun stopPets() { act.runOnUiThread { OverlayService.stop(act) } }

    @JavascriptInterface
    fun petsRunning(): Boolean = OverlayService.instance != null

    @JavascriptInterface
    fun drainEvents(): String = EventLog.drain(act)

    @JavascriptInterface
    fun saveFile(name: String?, mime: String?, base64: String?) {
        if (name == null || base64 == null || !Regex("^[\\w.\\- ]{1,80}$").matches(name)) return
        if (base64.length > 64 * 1024 * 1024) return
        val m = if (mime == "application/json") mime else "application/octet-stream"
        val bytes = try { Base64.decode(base64, Base64.DEFAULT) } catch (e: IllegalArgumentException) { return }
        act.runOnUiThread { act.saveAs(name, m, bytes) }
    }

    @JavascriptInterface
    fun vibrate(ms: Int) {
        val v = act.getSystemService(Vibrator::class.java) ?: return
        val d = ms.coerceIn(1, 200).toLong()
        v.vibrate(VibrationEffect.createOneShot(d, VibrationEffect.DEFAULT_AMPLITUDE))
    }
}
