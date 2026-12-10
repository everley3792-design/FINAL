package app.ocshimeji

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Rect
import android.util.Base64
import kotlin.math.max
import kotlin.math.min

/**
 * One character's sprite sheet. Decoding and the opaque-bounds scan happen
 * once, off the main thread. `crop` is the union of every used frame's
 * opaque pixels in cell coordinates — the overlay window is sized to it, so
 * the transparent margin of a cell never swallows taps meant for other apps.
 */
class AtlasPlayer private constructor(val spec: PetSpec, val bitmap: Bitmap, val crop: Rect) {

    private val src = Rect()

    /** Source rect of the frame for [anim] at [t] seconds into it. */
    fun frame(anim: String, t: Float): Rect {
        val a = spec.anims[anim] ?: spec.anims.getValue("idle")
        val i = (t * a.fps).toInt().let { if (a.loop) it % a.frames else min(it, a.frames - 1) }
        src.set(i * spec.cellW, a.row * spec.cellH, (i + 1) * spec.cellW, (a.row + 1) * spec.cellH)
        return src
    }

    /** Frame index only (to skip redraws when nothing changed). */
    fun index(anim: String, t: Float): Int {
        val a = spec.anims[anim] ?: spec.anims.getValue("idle")
        val i = (t * a.fps).toInt().let { if (a.loop) it % a.frames else min(it, a.frames - 1) }
        return a.row * 64 + i
    }

    fun recycle() = bitmap.recycle()

    companion object {
        private const val MAX_PIXELS = 4096 * 4096

        fun decode(spec: PetSpec): AtlasPlayer {
            val bytes = Base64.decode(spec.imageB64, Base64.DEFAULT)
            val probe = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, probe)
            val needW = spec.cols * spec.cellW
            val needH = PetPack.rowsNeeded(spec) * spec.cellH
            if (probe.outWidth < needW || probe.outHeight < needH || probe.outWidth.toLong() * probe.outHeight > MAX_PIXELS) {
                throw PetPack.Invalid("bad-sheet")
            }
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply {
                inPreferredConfig = Bitmap.Config.ARGB_8888
                inPremultiplied = true
            }) ?: throw PetPack.Invalid("bad-sheet")
            return AtlasPlayer(spec, bmp, opaqueBounds(spec, bmp))
        }

        private fun opaqueBounds(spec: PetSpec, bmp: Bitmap): Rect {
            val cw = spec.cellW; val ch = spec.cellH
            val px = IntArray(cw * ch)
            var l = cw; var t = ch; var r = 0; var b = 0
            for (a in spec.anims.values) for (f in 0 until a.frames) {
                bmp.getPixels(px, 0, cw, f * cw, a.row * ch, cw, ch)
                for (y in 0 until ch) {
                    val row = y * cw
                    for (x in 0 until cw) {
                        if ((px[row + x] ushr 24) > 12) {
                            if (x < l) l = x; if (x > r) r = x
                            if (y < t) t = y; if (y > b) b = y
                        }
                    }
                }
            }
            if (r < l) return Rect(0, 0, cw, ch)
            return Rect(max(0, l - 2), max(0, t - 2), min(cw, r + 3), min(ch, b + 3))
        }
    }
}
