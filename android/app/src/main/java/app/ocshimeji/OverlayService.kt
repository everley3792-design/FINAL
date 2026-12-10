package app.ocshimeji

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import android.view.Choreographer
import android.view.Gravity
import android.view.WindowInsets
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.core.content.edit
import java.util.Random
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * Foreground service that owns the desktop pets: one TYPE_APPLICATION_OVERLAY
 * window per pet, a frame loop capped at 30 Hz (15 Hz in battery saver),
 * paused while the screen is off and while the app itself is open (the pets
 * are "at home" in the game then — the game is the one simulating them).
 */
class OverlayService : Service(), Choreographer.FrameCallback {

    private class Pet(val brain: PetBrain, val view: PetView, val lp: WindowManager.LayoutParams, var attached: Boolean = false)

    private lateinit var wm: WindowManager
    private val pets = ArrayList<Pet>()
    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private var looping = false
    private var lastNs = 0L
    private var acc = 0f
    private var screenOn = true
    private var lowPower = false
    private var permCheck = 0f
    private val rng = Random()

    companion object {
        private const val TAG = "OCSOverlay"
        private const val CHANNEL = "desktop_pets"
        private const val NOTE_ID = 17
        const val ACTION_STOP = "app.ocshimeji.STOP_PETS"
        const val ACTION_RELOAD = "app.ocshimeji.RELOAD_PETS"

        @Volatile var instance: OverlayService? = null; private set
        @Volatile var appVisible = false; private set
        @Volatile var bounds = Bounds(0f, 0f, 1080f, 2000f); private set

        fun start(ctx: Context) {
            ContextCompat.startForegroundService(ctx, Intent(ctx, OverlayService::class.java).setAction(ACTION_RELOAD))
        }

        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, OverlayService::class.java))
        }

        /** The app's activity reports whether it is on screen. */
        fun setAppVisible(v: Boolean) {
            appVisible = v
            instance?.main?.post { instance?.applyVisibility() }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        wm = getSystemService(WINDOW_SERVICE) as WindowManager
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        lowPower = pm.isPowerSaveMode
        screenOn = pm.isInteractive
        ContextCompat.registerReceiver(this, receiver, IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
        }, ContextCompat.RECEIVER_NOT_EXPORTED)
        startInForeground()
        bounds = screenBounds()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) { stopSelf(); return START_NOT_STICKY }
        if (!startInForeground() || !Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY }
        loadPets()
        return START_STICKY
    }

    private fun startInForeground(): Boolean {
        val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.channel_pets), NotificationManager.IMPORTANCE_MIN).apply {
                setShowBadge(false)
            })
        }
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 1, Intent(this, OverlayService::class.java).setAction(ACTION_STOP), PendingIntent.FLAG_IMMUTABLE)
        val note: Notification = NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_paw)
            .setContentTitle(getString(R.string.pets_running))
            .setContentText(getString(R.string.pets_running_text))
            .setContentIntent(open)
            .addAction(0, getString(R.string.pets_stop), stop)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .build()
        val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
        try {
            ServiceCompat.startForeground(this, NOTE_ID, note, type)
            return true
        } catch (e: Exception) {
            // e.g. a sticky restart from the background that the OS won't allow as foreground
            Log.w(TAG, "foreground start refused: ${e.message}")
            stopSelf()
            return false
        }
    }

    /** Decode off the main thread, then (re)create the windows. */
    private fun loadPets() {
        io.execute {
            val json = PackStore.load(this)
            if (json == null) { main.post { stopSelf() }; return@execute }
            val loaded = try {
                val pack = PetPack.parse(json)
                pack to pack.pets.map { AtlasPlayer.decode(it) }
            } catch (e: Exception) {
                Log.w(TAG, "pet pack rejected: ${e.message}")
                null
            }
            main.post {
                if (loaded == null) { stopSelf(); return@post }
                build(loaded.first, loaded.second)
            }
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun build(pack: Pack, players: List<AtlasPlayer>) {
        savePositions()
        clearPets()
        bounds = screenBounds()
        val density = resources.displayMetrics.density
        val heightDp = when (pack.size) { 's' -> 64f; 'l' -> 112f; else -> 86f }
        val prefs = getSharedPreferences("pets", MODE_PRIVATE)
        players.forEachIndexed { i, p ->
            val spec = p.spec
            val catH = (spec.anchorY - p.crop.top).coerceAtLeast(1)
            val scale = heightDp * density / catH
            lateinit var pet: Pet
            val brain = PetBrain(spec.id, spec.traits, (p.crop.width() * scale) / 2f, catH * scale, rng)
            val view = PetView(this, p, brain, scale) { onTouched(pet) }
            val lp = WindowManager.LayoutParams(
                1, 1,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT,
            ).apply {
                gravity = Gravity.TOP or Gravity.START
                title = "pet-${spec.id}"
                if (Build.VERSION.SDK_INT >= 28) layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
            pet = Pet(brain, view, lp)
            val b = bounds
            val fx = prefs.getFloat("x_${spec.id}", (i + 1f) / (players.size + 1f))
            // a fresh pet drops in from a little above the floor
            brain.place(b.left + fx.coerceIn(0f, 1f) * (b.right - b.left), b.floor - view.heightPx * 1.5f, b)
            pets += pet
        }
        applyVisibility()
    }

    private fun onTouched(p: Pet) {
        flushEvents(p)
        place(p)
    }

    private fun clearPets() {
        for (p in pets) {
            if (p.attached) try { wm.removeViewImmediate(p.view) } catch (_: Exception) {}
            p.view.player.recycle()
        }
        pets.clear()
    }

    /** Pets hide while the app is open or the screen is off; the loop stops with them. */
    private fun applyVisibility() {
        val show = !appVisible && screenOn
        for (p in pets) {
            if (show && !p.attached) {
                p.view.layoutWindow()
                applyRect(p)
                try { wm.addView(p.view, p.lp); p.attached = true } catch (e: Exception) {
                    Log.w(TAG, "overlay refused: ${e.message}")
                    stopSelf(); return
                }
            } else if (!show && p.attached) {
                try { wm.removeViewImmediate(p.view) } catch (_: Exception) {}
                p.attached = false
            }
        }
        if (show && pets.isNotEmpty()) startLoop() else looping = false
    }

    private fun startLoop() {
        if (looping) return
        looping = true
        lastNs = 0L
        Choreographer.getInstance().postFrameCallback(this)
    }

    override fun doFrame(now: Long) {
        if (!looping) return
        val dt = if (lastNs == 0L) 0f else (now - lastNs) / 1e9f
        lastNs = now
        acc += dt
        val step = if (lowPower) 1f / 15f else 1f / 30f
        if (acc >= step) {
            val t = acc.coerceAtMost(0.1f)
            acc = 0f
            tick(t)
        }
        Choreographer.getInstance().postFrameCallback(this)
    }

    private fun tick(dt: Float) {
        permCheck += dt
        if (permCheck > 5f) {
            permCheck = 0f
            if (!Settings.canDrawOverlays(this)) { stopSelf(); return }
        }
        val b = bounds
        for (p in pets) {
            p.brain.step(dt, b)
            flushEvents(p)
            place(p)
        }
        // pets that meet sometimes stop and wave at each other
        for (i in pets.indices) for (j in i + 1 until pets.size) {
            val a = pets[i].brain; val c = pets[j].brain
            if (!a.sociable || !c.sociable) continue
            if (abs(a.x - c.x) < (pets[i].view.halfW + pets[j].view.halfW) * 1.3f && abs(a.y - c.y) < 4f &&
                rng.nextFloat() < dt * 0.4f * (a.socialTrait + c.socialTrait) / 2f) {
                a.greet(c.x); c.greet(a.x)
            }
        }
    }

    private fun place(p: Pet) {
        if (!p.attached) return
        if (p.view.layoutWindow()) {
            applyRect(p)
            try { wm.updateViewLayout(p.view, p.lp) } catch (e: Exception) {
                Log.w(TAG, "overlay lost: ${e.message}")
                stopSelf(); return
            }
        }
        p.view.refresh()
    }

    private fun applyRect(p: Pet) {
        val w = p.view.win
        p.lp.x = w.left; p.lp.y = w.top
        p.lp.width = w.width().coerceAtLeast(1); p.lp.height = w.height().coerceAtLeast(1)
    }

    private fun flushEvents(p: Pet) {
        if (p.brain.events.isEmpty()) return
        val ev = ArrayList(p.brain.events)
        p.brain.events.clear()
        io.execute { for ((kind, n) in ev) EventLog.append(this, p.brain.id, kind, n) }
    }

    @Suppress("DEPRECATION")
    private fun screenBounds(): Bounds {
        if (Build.VERSION.SDK_INT >= 30) {
            val m = wm.currentWindowMetrics
            val ins = m.windowInsets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
            val r = m.bounds
            return Bounds(ins.left.toFloat(), ins.top.toFloat(), (r.width() - ins.right).toFloat(), (r.height() - ins.bottom).toFloat())
        }
        val dm = android.util.DisplayMetrics()
        wm.defaultDisplay.getRealMetrics(dm)
        // API 26–29 only: no WindowMetrics, so read the system bar sizes by name
        @SuppressLint("DiscouragedApi", "InternalInsetResource")
        fun dimen(name: String): Int {
            val id = resources.getIdentifier(name, "dimen", "android")
            return if (id > 0) resources.getDimensionPixelSize(id) else 0
        }
        val landscape = dm.widthPixels > dm.heightPixels
        val nav = if (landscape) 0 else dimen("navigation_bar_height")
        return Bounds(0f, dimen("status_bar_height").toFloat(), dm.widthPixels.toFloat(), (dm.heightPixels - nav).toFloat())
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // rotation / fold / resize: re-measure; pets in the air or on a wall fall back to the floor
        main.postDelayed({
            bounds = screenBounds()
            for (p in pets) { p.brain.place(p.brain.x.coerceIn(bounds.left, bounds.right), p.brain.y.coerceAtMost(bounds.floor), bounds); place(p) }
        }, 120)
    }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            when (i.action) {
                Intent.ACTION_SCREEN_OFF -> { screenOn = false; applyVisibility() }
                Intent.ACTION_SCREEN_ON -> { screenOn = true; applyVisibility() }
                PowerManager.ACTION_POWER_SAVE_MODE_CHANGED -> lowPower = (getSystemService(POWER_SERVICE) as PowerManager).isPowerSaveMode
            }
        }
    }

    private fun savePositions() {
        if (pets.isEmpty()) return
        val b = bounds
        getSharedPreferences("pets", MODE_PRIVATE).edit {
            for (p in pets) putFloat("x_${p.brain.id}", ((p.brain.x - b.left) / (b.right - b.left)).coerceIn(0f, 1f))
        }
    }

    override fun onDestroy() {
        looping = false
        savePositions()
        for (p in pets) flushEvents(p)
        clearPets()
        try { unregisterReceiver(receiver) } catch (_: Exception) {}
        io.shutdown()
        instance = null
        super.onDestroy()
    }
}
