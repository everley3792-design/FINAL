package app.ocshimeji

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test

class PetPackTest {
    private fun anims() = JSONObject().apply {
        listOf("idle", "walk", "run", "sit", "sleep", "hop", "pet", "wave", "drag", "sad").forEachIndexed { i, k ->
            put(k, JSONObject().put("row", i).put("frames", 4).put("fps", 8).put("loop", k != "hop"))
        }
    }

    private fun pet(id: String = "yuzu") = JSONObject()
        .put("v", 1).put("id", id).put("name", "柚子")
        .put("cell", JSONArray(listOf(194, 202))).put("anchor", JSONArray(listOf(97, 194)))
        .put("cols", 8).put("anims", anims())
        .put("img", "data:image/webp;base64,AAAA")
        .put("traits", JSONObject().put("energy", 0.4).put("social", 2.0).put("shy", true))

    private fun pack(vararg pets: JSONObject) = JSONObject().put("v", 1).put("size", "l").put("pets", JSONArray(pets.toList())).toString()

    private fun rejects(json: String, code: String) {
        try { PetPack.parse(json); fail("accepted: $code") } catch (e: PetPack.Invalid) { assertEquals(code, e.message) }
    }

    @Test fun parsesAValidPack() {
        val p = PetPack.parse(pack(pet(), pet("sora")))
        assertEquals('l', p.size)
        assertEquals(2, p.pets.size)
        val y = p.pets[0]
        assertEquals("yuzu", y.id)
        assertEquals(194, y.cellW)
        assertEquals("AAAA", y.imageB64)
        assertEquals(1f, y.traits.social) // clamped
        assertEquals(true, y.traits.shy)
        assertEquals(10, PetPack.rowsNeeded(y))
    }

    @Test fun rejectsBadInput() {
        rejects("nope", "bad-json")
        rejects(JSONObject().put("v", 2).toString(), "bad-version")
        rejects(pack(), "pet-count")
        rejects(pack(pet(), pet(), pet(), pet()), "pet-count")
        rejects(pack(pet(), pet()), "dup-id")
        rejects(pack(pet("../etc")), "bad-id")
        rejects(pack(pet().put("cell", JSONArray(listOf(5000, 10)))), "bad-cell")
        rejects(pack(pet().put("anchor", JSONArray(listOf(500, 10)))), "bad-anchor")
        rejects(pack(pet().put("img", "https://evil.example/x.png")), "bad-img")
        rejects(pack(pet().put("img", "data:image/svg+xml;base64,AAAA")), "bad-img")
        rejects(pack(pet().put("anims", JSONObject().put("idle", JSONObject().put("row", 0).put("frames", 2).put("fps", 4)))), "missing-anim")
        rejects(pack(pet().put("anims", anims().put("idle", JSONObject().put("row", 0).put("frames", 99).put("fps", 4)))), "bad-anim")
    }

    @Test fun ignoresUnknownAnimationsAndTrimsName() {
        val p = PetPack.parse(pack(pet().put("name", "x".repeat(100)).put("anims", anims().put("explode", JSONObject().put("row", 1)))))
        assertEquals(24, p.pets[0].name.length)
        assertEquals(false, p.pets[0].anims.containsKey("explode"))
    }
}
