package app.ocshimeji

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.File
import java.util.Base64

/**
 * Contract test: a pack produced by the real game (tools/e2e-p5.mjs writes it
 * and sets OCS_PACK) must pass the native validator unchanged.
 */
class RealPackTest {
    @Test fun gamePackPassesNativeValidation() {
        val path = System.getenv("OCS_PACK")
        assumeTrue("OCS_PACK not set (run tools/e2e-p5.mjs)", path != null && File(path).exists())
        val pack = PetPack.parse(File(path!!).readText())
        assertTrue(pack.pets.isNotEmpty())
        for (p in pack.pets) {
            assertEquals(PetPack.KNOWN, p.anims.keys)
            val bytes = Base64.getMimeDecoder().decode(p.imageB64)
            // RIFF....WEBP or PNG signature; dimensions checked by the game side
            val webp = String(bytes, 0, 4) == "RIFF" && String(bytes, 8, 4) == "WEBP"
            val png = bytes[1] == 'P'.code.toByte() && bytes[2] == 'N'.code.toByte()
            assertTrue("image is webp/png", webp || png)
            assertTrue(p.anchorY <= p.cellH && p.anchorX <= p.cellW)
        }
    }
}
