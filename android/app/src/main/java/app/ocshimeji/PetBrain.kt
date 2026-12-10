package app.ocshimeji

import java.util.Random
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * Lightweight desktop-pet behaviour. Pure Kotlin (no Android types) so it is
 * unit-tested on the JVM. Positions are screen px; (x, y) is the point where
 * the feet touch the surface the pet stands on (floor or, when climbing, wall).
 *
 * The game owns the real simulation (needs, moods, relationships); the
 * overlay only *plays* the character and records what the player did, which
 * the game applies when it comes back to the foreground.
 */
enum class PetState { IDLE, WALK, RUN, SIT, SLEEP, HOP, WAVE, PET, DRAG, FALL, CLIMB, DIZZY }

data class Bounds(val left: Float, val top: Float, val right: Float, val floor: Float)

data class Traits(val energy: Float, val social: Float, val shy: Boolean)

class PetBrain(
    val id: String,
    private val traits: Traits,
    /** half the pet's width and its full height, in screen px */
    private val halfW: Float,
    private val height: Float,
    private val rng: Random = Random(),
) {
    var x = 0f; private set
    var y = 0f; private set
    var vx = 0f; private set
    var vy = 0f; private set
    /** 1 right, -1 left (sprite faces right) */
    var facing = 1; private set
    var state = PetState.FALL; private set
    /** -1 on the left wall, 1 on the right wall, 0 on the floor/air */
    var wall = 0; private set
    /** time spent in the current state (s) — drives one-shot animations */
    var stateT = 0f; private set

    private var dur = 0f
    private var targetX = 0f
    private var grabDX = 0f
    private var grabDY = 0f
    private var lastHop = 0f
    private val g get() = height * 9f
    private val walkV get() = height * (0.45f + 0.2f * traits.energy)
    private val runV get() = height * (1.2f + 0.4f * traits.energy)
    private val climbV get() = height * 0.32f

    /** Interactions for the game (pet / toss / drop / wake), merged per session by the caller. */
    val events = ArrayList<Pair<String, Int>>()

    val anim: String
        get() = when (state) {
            PetState.IDLE -> "idle"
            PetState.WALK -> "walk"
            PetState.RUN -> "run"
            PetState.SIT -> "sit"
            PetState.SLEEP -> "sleep"
            PetState.HOP -> "hop"
            PetState.WAVE -> "wave"
            PetState.PET -> "pet"
            PetState.DRAG, PetState.FALL -> "drag"
            PetState.CLIMB -> "walk"
            PetState.DIZZY -> "sad"
        }

    /** Degrees, clockwise, around the feet: the feet point at the wall while climbing. */
    val rotation: Float get() = if (state == PetState.CLIMB) 90f * -wall else 0f

    fun place(px: Float, py: Float, b: Bounds) {
        x = px.coerceIn(b.left + halfW, b.right - halfW)
        y = min(py, b.floor)
        vx = 0f; vy = 0f; wall = 0
        set(if (y < b.floor - 1) PetState.FALL else PetState.IDLE)
    }

    private fun set(s: PetState, d: Float = 0f) {
        state = s; stateT = 0f; dur = d
    }

    private fun rand(a: Float, b: Float) = a + rng.nextFloat() * (b - a)

    fun step(dtIn: Float, b: Bounds) {
        val dt = min(dtIn, 0.05f)
        stateT += dt
        when (state) {
            PetState.DRAG, PetState.PET -> { /* driven by touch */ }
            PetState.FALL -> fall(dt, b)
            PetState.CLIMB -> climb(dt, b)
            PetState.WALK, PetState.RUN -> walk(dt, b)
            PetState.HOP -> if (stateT > 0.55f) set(PetState.IDLE, rand(0.6f, 1.6f))
            else -> if (stateT > dur) next(b)
        }
        // keep inside the screen after rotation / resize
        if (state != PetState.DRAG && state != PetState.CLIMB) {
            x = x.coerceIn(b.left + halfW, b.right - halfW)
            if (y > b.floor) y = b.floor
            if (state != PetState.FALL && y < b.floor - 1) set(PetState.FALL)
        }
    }

    /** Pick the next activity; energetic pets move more, low-energy ones nap more. */
    private fun next(b: Bounds) {
        val e = traits.energy
        val from = state
        val r = rng.nextFloat()
        val wWalk = 0.34f + 0.2f * e
        val wRun = 0.06f + 0.1f * e
        val wSit = 0.2f
        val wSleep = if (from == PetState.SIT) 0.22f + 0.2f * (1 - e) else 0.05f * (1 - e)
        val wHop = 0.04f + 0.06f * e
        val total = wWalk + wRun + wSit + wSleep + wHop
        var acc = r * total
        acc -= wWalk; if (acc < 0) return startWalk(b, false)
        acc -= wRun; if (acc < 0) return startWalk(b, true)
        acc -= wSit; if (acc < 0) return set(PetState.SIT, rand(4f, 12f))
        acc -= wSleep; if (acc < 0) return set(PetState.SLEEP, rand(18f, 50f) * (1.4f - 0.6f * e))
        set(PetState.HOP); lastHop = 0f
    }

    private fun startWalk(b: Bounds, run: Boolean) {
        val span = (b.right - b.left) - 2 * halfW
        targetX = if (rng.nextFloat() < 0.25f) {
            // head for a wall (maybe to climb it)
            if (rng.nextBoolean()) b.left + halfW else b.right - halfW
        } else (b.left + halfW + rng.nextFloat() * span)
        facing = if (targetX >= x) 1 else -1
        set(if (run) PetState.RUN else PetState.WALK)
    }

    private fun walk(dt: Float, b: Bounds) {
        val v = if (state == PetState.RUN) runV else walkV
        val d = targetX - x
        if (abs(d) <= v * dt) {
            x = targetX
            val atWall = x <= b.left + halfW + 1 || x >= b.right - halfW - 1
            if (atWall && rng.nextFloat() < 0.3f + 0.3f * traits.energy) return startClimb(if (x < (b.left + b.right) / 2) -1 else 1, b)
            return set(PetState.IDLE, rand(1.5f, 5f))
        }
        facing = if (d > 0) 1 else -1
        x += facing * v * dt
    }

    private fun startClimb(side: Int, b: Bounds) {
        wall = side
        x = if (side < 0) b.left else b.right
        // feet on the wall, standing out from it by the body: y is the feet height
        y = b.floor - halfW
        facing = if (side < 0) -1 else 1 // after the ±90° turn, this walks "up"
        set(PetState.CLIMB, rand(2.5f, 7f))
    }

    private fun climb(dt: Float, b: Bounds) {
        y -= climbV * dt
        val top = b.top + height * 0.6f
        if (y <= top || stateT > dur) {
            y = max(y, top)
            // push off the wall
            val away = -wall
            x = if (wall < 0) b.left + halfW else b.right - halfW
            wall = 0
            vx = away * height * rand(0.6f, 1.1f)
            vy = -height * rand(0.3f, 0.7f)
            facing = away
            set(PetState.FALL)
        }
    }

    private fun fall(dt: Float, b: Bounds) {
        vy += g * dt
        x += vx * dt
        y += vy * dt
        if (x < b.left + halfW) { x = b.left + halfW; vx = abs(vx) * 0.5f }
        if (x > b.right - halfW) { x = b.right - halfW; vx = -abs(vx) * 0.5f }
        if (y < b.top + height) { y = b.top + height; vy = abs(vy) * 0.3f }
        if (y >= b.floor) {
            y = b.floor
            val impact = vy
            if (impact > height * 2.2f) {
                vy = -impact * 0.32f; vx *= 0.7f // bounce
            } else {
                vy = 0f; vx = 0f
                if (impact > height * 1.4f) set(PetState.DIZZY, rand(1.2f, 2f)) else set(PetState.IDLE, rand(0.8f, 2f))
            }
        }
    }

    // ------------------------------------------------------------- touch

    fun grab(px: Float, py: Float) {
        if (state == PetState.SLEEP) events += "wake" to 1
        wall = 0
        grabDX = x - px; grabDY = y - py
        vx = 0f; vy = 0f
        set(PetState.DRAG)
    }

    fun dragTo(px: Float, py: Float) {
        if (state != PetState.DRAG) return
        val nx = px + grabDX
        if (abs(nx - x) > 2f) facing = if (nx > x) 1 else -1
        x = nx; y = py + grabDY
    }

    /** Release with the finger's velocity (px/s). A real flick counts as a toss. */
    fun release(fvx: Float, fvy: Float, b: Bounds) {
        if (state != PetState.DRAG) return
        val cap = height * 9f
        vx = fvx.coerceIn(-cap, cap); vy = fvy.coerceIn(-cap, cap)
        val speed = hypot(vx, vy)
        events += (if (speed > height * 3f) "toss" else "drop") to 1
        if (abs(vx) > 10) facing = if (vx > 0) 1 else -1
        x = x.coerceIn(b.left + halfW, b.right - halfW)
        set(PetState.FALL)
    }

    fun tap() {
        when (state) {
            PetState.SLEEP -> { events += "wake" to 1; set(PetState.SIT, rand(2f, 4f)) }
            PetState.FALL, PetState.DRAG, PetState.CLIMB -> {}
            else -> if (traits.shy) set(PetState.SIT, rand(1.5f, 3f)) else set(PetState.HOP)
        }
    }

    private var strokes = 0
    fun strokeStart() {
        if (state == PetState.FALL || state == PetState.CLIMB || state == PetState.DRAG) return
        if (state == PetState.SLEEP) events += "wake" to 1
        strokes = 0
        set(PetState.PET)
    }

    fun stroke() { if (state == PetState.PET) strokes++ }

    fun strokeEnd() {
        if (state != PetState.PET) return
        if (strokes > 0) events += "pet" to strokes
        strokes = 0
        set(PetState.SIT, rand(1.5f, 3f))
    }

    /** Two pets meet: both turn and wave. */
    fun greet(otherX: Float) {
        if (state != PetState.IDLE && state != PetState.WALK) return
        facing = if (otherX >= x) 1 else -1
        set(PetState.WAVE, rand(1.2f, 2f))
    }

    val sociable get() = state == PetState.IDLE || state == PetState.WALK
    val socialTrait get() = traits.social
}
