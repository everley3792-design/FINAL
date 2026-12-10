package app.ocshimeji

import org.json.JSONObject

/**
 * The pet pack the game sends over the bridge: per character a sprite sheet
 * plus an animation table. Everything is validated here before it is stored
 * or decoded — the bridge is a trust boundary even though we wrote both sides.
 */
data class AnimSpec(val row: Int, val frames: Int, val fps: Int, val loop: Boolean)

data class PetSpec(
    val id: String,
    val name: String,
    val cellW: Int,
    val cellH: Int,
    val anchorX: Int,
    val anchorY: Int,
    val cols: Int,
    val anims: Map<String, AnimSpec>,
    /** base64 payload (no data: prefix) */
    val imageB64: String,
    val traits: Traits,
)

data class Pack(val size: Char, val pets: List<PetSpec>)

object PetPack {
    const val MAX_BYTES = 12 * 1024 * 1024
    val REQUIRED = setOf("idle", "walk", "sit", "sleep", "drag")
    val KNOWN = setOf("idle", "walk", "run", "sit", "sleep", "hop", "pet", "wave", "drag", "sad")
    private val ID = Regex("^[A-Za-z0-9_\\-]{1,64}$")
    private val IMG = Regex("^data:image/(webp|png);base64,")

    class Invalid(msg: String) : Exception(msg)

    fun parse(json: String): Pack {
        if (json.length > MAX_BYTES) throw Invalid("too-big")
        val o = try { JSONObject(json) } catch (e: Exception) { throw Invalid("bad-json") }
        if (o.optInt("v") != 1) throw Invalid("bad-version")
        val size = when (o.optString("size", "m")) { "s" -> 's'; "l" -> 'l'; else -> 'm' }
        val arr = o.optJSONArray("pets") ?: throw Invalid("no-pets")
        if (arr.length() !in 1..3) throw Invalid("pet-count")
        val seen = HashSet<String>()
        val pets = (0 until arr.length()).map { i -> pet(arr.optJSONObject(i) ?: throw Invalid("bad-pet")) }
        for (p in pets) if (!seen.add(p.id)) throw Invalid("dup-id")
        return Pack(size, pets)
    }

    private fun pet(p: JSONObject): PetSpec {
        val id = p.optString("id")
        if (!ID.matches(id)) throw Invalid("bad-id")
        val name = p.optString("name").take(24)
        val cell = p.optJSONArray("cell") ?: throw Invalid("bad-cell")
        val anchor = p.optJSONArray("anchor") ?: throw Invalid("bad-anchor")
        val cw = cell.optInt(0); val ch = cell.optInt(1)
        if (cw !in 16..512 || ch !in 16..512) throw Invalid("bad-cell")
        val ax = anchor.optInt(0, -1); val ay = anchor.optInt(1, -1)
        if (ax !in 0..cw || ay !in 0..ch) throw Invalid("bad-anchor")
        val cols = p.optInt("cols")
        if (cols !in 1..16) throw Invalid("bad-cols")
        val a = p.optJSONObject("anims") ?: throw Invalid("no-anims")
        val anims = HashMap<String, AnimSpec>()
        for (k in a.keys()) {
            if (k !in KNOWN) continue
            val s = a.optJSONObject(k) ?: continue
            val row = s.optInt("row", -1); val frames = s.optInt("frames"); val fps = s.optInt("fps")
            if (row !in 0..31 || frames !in 1..cols || fps !in 1..30) throw Invalid("bad-anim")
            anims[k] = AnimSpec(row, frames, fps, s.optBoolean("loop", true))
        }
        if (!anims.keys.containsAll(REQUIRED)) throw Invalid("missing-anim")
        val img = p.optString("img")
        val m = IMG.find(img) ?: throw Invalid("bad-img")
        val b64 = img.substring(m.range.last + 1)
        if (b64.isEmpty() || b64.length > MAX_BYTES) throw Invalid("bad-img")
        val t = p.optJSONObject("traits")
        val traits = Traits(
            energy = (t?.optDouble("energy", 0.5) ?: 0.5).toFloat().coerceIn(0f, 1f).let { if (it.isNaN()) 0.5f else it },
            social = (t?.optDouble("social", 0.5) ?: 0.5).toFloat().coerceIn(0f, 1f).let { if (it.isNaN()) 0.5f else it },
            shy = t?.optBoolean("shy", false) ?: false,
        )
        return PetSpec(id, name, cw, ch, ax, ay, cols, anims, b64, traits)
    }

    /** Rows the sheet must have at least. */
    fun rowsNeeded(p: PetSpec) = (p.anims.values.maxOfOrNull { it.row } ?: 0) + 1
}
