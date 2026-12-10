package app.ocshimeji

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.os.SystemClock
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import androidx.core.graphics.withTranslation
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot

/**
 * One pet = one overlay window holding this view. The window's screen rect is
 * computed from the pet's opaque bounds after mirroring and the climb
 * rotation, so it always hugs the character.
 */
@SuppressLint("ViewConstructor")
class PetView(
    ctx: Context,
    val player: AtlasPlayer,
    val brain: PetBrain,
    /** atlas px → screen px */
    private val scale: Float,
    private val onTouched: () -> Unit,
) : View(ctx) {

    private val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val dst = RectF()
    /** window rect in screen px (what the service applies to LayoutParams) */
    val win = Rect()
    private var lastKey = Long.MIN_VALUE

    private val spec = player.spec
    private val density = ctx.resources.displayMetrics.density

    /** Pet size on screen, used by the brain. */
    val halfW get() = (player.crop.width() * scale) / 2f
    val heightPx get() = (spec.anchorY - player.crop.top) * scale

    /** Recompute the window rect for the current pose. Returns true if it changed. */
    fun layoutWindow(): Boolean {
        val c = player.crop
        var l = (c.left - spec.anchorX) * scale
        var r = (c.right - spec.anchorX) * scale
        val t = (c.top - spec.anchorY) * scale
        val b = (c.bottom - spec.anchorY) * scale
        if (brain.facing < 0) { val nl = -r; r = -l; l = nl }
        val x0: Float; val x1: Float; val y0: Float; val y1: Float
        when (brain.rotation) {
            90f -> { x0 = -b; x1 = -t; y0 = l; y1 = r }       // clockwise: (dx,dy) → (-dy, dx)
            -90f -> { x0 = t; x1 = b; y0 = -r; y1 = -l }      // counter-clockwise: (dx,dy) → (dy, -dx)
            else -> { x0 = l; x1 = r; y0 = t; y1 = b }
        }
        val nl = floor(brain.x + x0).toInt(); val nt = floor(brain.y + y0).toInt()
        val nr = ceil(brain.x + x1).toInt(); val nb = ceil(brain.y + y1).toInt()
        if (nl == win.left && nt == win.top && nr == win.right && nb == win.bottom) return false
        win.set(nl, nt, nr, nb)
        return true
    }

    /** Invalidate only when the frame or pose changed (the window move is separate). */
    fun refresh() {
        val key = player.index(brain.anim, brain.stateT).toLong() * 1_000_003L +
            brain.facing * 7L + brain.rotation.toLong() * 31L + win.left * 13L + win.top
        if (key != lastKey) { lastKey = key; invalidate() }
    }

    override fun onDraw(canvas: Canvas) {
        val src = player.frame(brain.anim, brain.stateT)
        canvas.withTranslation(brain.x - win.left, brain.y - win.top) {
            rotate(brain.rotation)
            scale(brain.facing.toFloat(), 1f)
            dst.set(-spec.anchorX * scale, -spec.anchorY * scale, (spec.cellW - spec.anchorX) * scale, (spec.cellH - spec.anchorY) * scale)
            drawBitmap(player.bitmap, src, dst, paint)
        }
    }

    // ------------------------------------------------------------- touch

    private var vt: VelocityTracker? = null
    private var downX = 0f
    private var downY = 0f
    private var downT = 0L
    private var dragging = false
    private var petting = false
    private var extX = 0f
    private var extY = 0f
    private var dirX = 0
    private var dirY = 0
    private var reversals = 0
    private val slop get() = 22 * density
    private val dragSlop get() = 40 * density
    private val rub get() = 7 * density

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        val x = e.rawX; val y = e.rawY
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                vt?.recycle(); vt = VelocityTracker.obtain().also { it.addMovement(e) }
                downX = x; downY = y; downT = SystemClock.uptimeMillis()
                dragging = false; petting = false
                extX = x; extY = y; dirX = 0; dirY = 0; reversals = 0
                onTouched()
            }
            MotionEvent.ACTION_MOVE -> {
                vt?.addMovement(e)
                val d = hypot(x - downX, y - downY)
                if (!dragging && d > dragSlop) {
                    if (petting) { brain.strokeEnd(); petting = false }
                    brain.grab(downX, downY)
                    dragging = true
                }
                if (dragging) { brain.dragTo(x, y); onTouched(); return true }
                // a rub: the finger goes back and forth near where it started
                if (track(x, true) or track(y, false)) {
                    reversals++
                    if (!petting && reversals >= 2) { brain.strokeStart(); petting = true; onTouched() }
                    if (petting) brain.stroke()
                }
            }
            MotionEvent.ACTION_UP -> {
                vt?.addMovement(e)
                when {
                    dragging -> {
                        vt?.computeCurrentVelocity(1000)
                        brain.release(vt?.xVelocity ?: 0f, vt?.yVelocity ?: 0f, OverlayService.bounds)
                    }
                    petting -> brain.strokeEnd()
                    SystemClock.uptimeMillis() - downT < 350 && hypot(x - downX, y - downY) < slop -> brain.tap()
                }
                dragging = false; petting = false
                vt?.recycle(); vt = null
                onTouched()
            }
            MotionEvent.ACTION_CANCEL -> {
                if (dragging) brain.release(0f, 0f, OverlayService.bounds)
                if (petting) brain.strokeEnd()
                dragging = false; petting = false
                vt?.recycle(); vt = null
            }
        }
        return true
    }

    /** Direction reversal on one axis with at least [rub] of travel. */
    private fun track(v: Float, isX: Boolean): Boolean {
        val ext = if (isX) extX else extY
        var dir = if (isX) dirX else dirY
        var rev = false
        val delta = v - ext
        if (dir == 0) {
            if (abs(delta) > rub) { dir = if (delta > 0) 1 else -1; setExt(isX, v) }
        } else if ((dir > 0 && v > ext) || (dir < 0 && v < ext)) {
            setExt(isX, v)
        } else if (abs(delta) > rub) {
            dir = -dir; setExt(isX, v); rev = true
        }
        if (isX) dirX = dir else dirY = dir
        return rev
    }

    private fun setExt(isX: Boolean, v: Float) { if (isX) extX = v else extY = v }
}
