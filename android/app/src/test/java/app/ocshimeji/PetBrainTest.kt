package app.ocshimeji

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Random

class PetBrainTest {
    private val b = Bounds(0f, 80f, 1080f, 2200f)
    private fun brain(seed: Long, energy: Float = 0.5f, shy: Boolean = false) =
        PetBrain("p", Traits(energy, 0.5f, shy), 60f, 220f, Random(seed))

    @Test fun staysOnScreenForAnHour() {
        for (seed in 1L..20L) {
            val p = brain(seed, energy = seed % 3 / 2f)
            p.place(540f, 2200f, b)
            val seen = HashSet<PetState>()
            repeat(60 * 60 * 30) {
                p.step(1f / 30f, b)
                seen += p.state
                if (p.state == PetState.CLIMB) {
                    assertTrue("climbing pet stays on a wall", p.x == b.left || p.x == b.right)
                    assertTrue(p.y in b.top..b.floor)
                } else {
                    assertTrue("x in bounds ($seed) ${p.x}", p.x >= b.left + 60f - 0.01f && p.x <= b.right - 60f + 0.01f)
                    assertTrue("y in bounds ($seed) ${p.y}", p.y <= b.floor + 0.01f && p.y >= b.top)
                }
            }
            assertTrue("does several things: $seen", seen.size >= 5)
        }
    }

    @Test fun droppedPetFallsAndLands() {
        val p = brain(3)
        p.place(500f, 900f, b)
        assertEquals(PetState.FALL, p.state)
        repeat(120) { p.step(1f / 30f, b) }
        assertEquals(b.floor, p.y, 0.01f)
        assertTrue(p.state != PetState.FALL)
    }

    @Test fun flickIsATossAndBouncesOffWalls() {
        val p = brain(4)
        p.place(500f, 2200f, b)
        p.grab(500f, 2100f)
        p.dragTo(700f, 1500f)
        p.release(6000f, -3000f, b)
        assertEquals("toss" to 1, p.events.last())
        var maxX = 0f
        repeat(200) { p.step(1f / 60f, b); maxX = maxOf(maxX, p.x) }
        assertTrue(maxX <= b.right - 60f + 0.01f)
        assertEquals(b.floor, p.y, 0.01f)
    }

    @Test fun gentleReleaseIsADrop() {
        val p = brain(5)
        p.place(500f, 2200f, b)
        p.grab(500f, 2100f)
        p.release(20f, 10f, b)
        assertEquals("drop" to 1, p.events.last())
    }

    @Test fun strokesCountAsOnePettingSession() {
        val p = brain(6)
        p.place(500f, 2200f, b)
        p.step(0.1f, b)
        p.strokeStart()
        repeat(9) { p.stroke() }
        p.strokeEnd()
        assertEquals(listOf("pet" to 9), p.events)
        assertEquals(PetState.SIT, p.state)
    }

    @Test fun tappingASleeperWakesIt() {
        val p = brain(7, energy = 0f)
        p.place(500f, 2200f, b)
        var guard = 0
        while (p.state != PetState.SLEEP && guard++ < 500_000) p.step(1f / 30f, b)
        assertEquals(PetState.SLEEP, p.state)
        p.tap()
        assertEquals("wake" to 1, p.events.last())
    }

    @Test fun climbsAndPushesOff() {
        val p = brain(8, energy = 1f)
        p.place(500f, 2200f, b)
        var climbed = false
        var guard = 0
        while (guard++ < 200_000) {
            p.step(1f / 30f, b)
            if (p.state == PetState.CLIMB) { climbed = true; assertTrue(p.rotation == 90f || p.rotation == -90f) }
            if (climbed && p.state == PetState.FALL) break
        }
        assertTrue("an energetic pet climbs a wall eventually", climbed)
        assertEquals(PetState.FALL, p.state)
        assertEquals(0f, p.rotation)
    }

    @Test fun shyPetSitsInsteadOfHopping() {
        val p = brain(9, shy = true)
        p.place(500f, 2200f, b)
        p.step(0.1f, b)
        p.tap()
        assertEquals(PetState.SIT, p.state)
    }

    @Test fun resizeKeepsPetInside() {
        val p = brain(10)
        p.place(1000f, 2200f, b)
        val small = Bounds(0f, 80f, 720f, 1500f)
        p.step(0.016f, small)
        assertTrue(p.x <= 720f - 60f + 0.01f)
        assertTrue(p.y <= 1500f)
    }
}
