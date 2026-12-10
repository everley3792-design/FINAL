package app.ocshimeji

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowInsetsCompat
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.webkit.WebViewAssetLoader

/**
 * The game: the Vite single-file build served from the APK's assets through
 * WebViewAssetLoader, so it runs on a real https origin (IndexedDB and
 * localStorage behave as on the web) without opening file:// access.
 */
class MainActivity : ComponentActivity() {

    private lateinit var web: WebView
    private val host = "appassets.androidplatform.net"

    private var fileCb: ValueCallback<Array<Uri>>? = null
    private val pickFile = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        fileCb?.onReceiveValue(uri?.let { arrayOf(it) })
        fileCb = null
    }

    private var pending: ByteArray? = null
    private val createJson = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri -> writePending(uri) }
    private val createBin = registerForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri -> writePending(uri) }
    private val notifPerm = registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        val loader = WebViewAssetLoader.Builder()
            .setDomain(host)
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            setBackgroundColor(0xFF9FD6D6.toInt())
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mediaPlaybackRequiresUserGesture = true
            settings.textZoom = 100
            settings.setSupportZoom(false)
            settings.builtInZoomControls = false
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    loader.shouldInterceptRequest(request.url)

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    if (request.url.host == host) return false
                    // anything else leaves the app (and never sees the bridge)
                    if (request.url.scheme == "https") runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                    return true
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                    fileCb?.onReceiveValue(null)
                    fileCb = cb
                    val type = params.acceptTypes.firstOrNull { it.contains('/') } ?: "*/*"
                    return try { pickFile.launch(type); true } catch (e: Exception) { fileCb = null; false }
                }
            }
            addJavascriptInterface(Bridge(this@MainActivity), "OCNative")
        }
        // Edge-to-edge is mandatory from Android 15/16: pad the page by the real system bars,
        // cutout and keyboard so the web UI never sits under them, on every version.
        enableEdgeToEdge()
        val frame = FrameLayout(this).apply { setBackgroundColor(0xFF9FD6D6.toInt()); addView(web) }
        ViewCompat.setOnApplyWindowInsetsListener(frame) { v, insets ->
            val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsetsCompat.CONSUMED
        }
        setContentView(frame)
        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        if (web.url == null) web.loadUrl("https://$host/assets/www/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // let the game close a sheet / menu first; otherwise go to the background (pets come out)
                web.evaluateJavascript("(window.OCS && window.OCS.back) ? window.OCS.back() : false") { r ->
                    if (r != "true") moveTaskToBack(true)
                }
            }
        })
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        OverlayService.setAppVisible(true)
        web.evaluateJavascript("window.OCS && window.OCS.ingestPetEvents && window.OCS.ingestPetEvents()", null)
    }

    override fun onPause() {
        OverlayService.setAppVisible(false)
        web.evaluateJavascript("window.OCS && window.OCS.flushNow && window.OCS.flushNow()", null)
        web.onPause()
        super.onPause()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    fun askNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            notifPerm.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    fun saveAs(name: String, mime: String, bytes: ByteArray) {
        pending = bytes
        if (mime == "application/json") createJson.launch(name) else createBin.launch(name)
    }

    private fun writePending(uri: Uri?) {
        val bytes = pending ?: return
        pending = null
        if (uri == null) return
        val ok = runCatching { contentResolver.openOutputStream(uri)?.use { it.write(bytes) } != null }.getOrDefault(false)
        Toast.makeText(this, if (ok) getString(R.string.saved) else getString(R.string.save_failed), Toast.LENGTH_SHORT).show()
    }
}
