package app.ocshimeji

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** The last validated pet pack, kept so the overlay survives process death and reboots of the service. */
object PackStore {
    private fun file(ctx: Context) = File(ctx.filesDir, "pets/pack.json")

    fun save(ctx: Context, json: String) {
        val f = file(ctx)
        f.parentFile?.mkdirs()
        val tmp = File(f.parentFile, "pack.json.tmp")
        tmp.writeText(json)
        if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f) }
    }

    fun load(ctx: Context): String? = file(ctx).takeIf { it.exists() && it.length() <= PetPack.MAX_BYTES }?.readText()
}

/**
 * What the player did on the desktop, waiting for the game. Written by the
 * overlay, drained (read + cleared) by the game through the bridge. Merged
 * per (id, kind) so a long petting session is one row, and capped.
 */
object EventLog {
    private const val MAX = 200
    private val lock = Any()
    private fun file(ctx: Context) = File(ctx.filesDir, "pets/events.json")

    fun append(ctx: Context, id: String, kind: String, n: Int, now: Long = System.currentTimeMillis()) = synchronized(lock) {
        val arr = read(ctx)
        // merge into the newest row for the same pet + kind if it is recent
        for (i in arr.length() - 1 downTo 0) {
            val o = arr.getJSONObject(i)
            if (o.optString("id") == id && o.optString("kind") == kind && now - o.optLong("t") < 30 * 60_000L) {
                o.put("n", (o.optInt("n") + n).coerceAtMost(500)); o.put("t", now)
                write(ctx, arr); return@synchronized
            }
        }
        arr.put(JSONObject().put("kind", kind).put("id", id).put("n", n.coerceIn(1, 500)).put("t", now))
        val out = if (arr.length() > MAX) JSONArray().also { a -> for (i in arr.length() - MAX until arr.length()) a.put(arr.get(i)) } else arr
        write(ctx, out)
    }

    fun drain(ctx: Context): String = synchronized(lock) {
        val s = read(ctx).toString()
        file(ctx).delete()
        s
    }

    private fun read(ctx: Context): JSONArray = try {
        file(ctx).takeIf { it.exists() }?.readText()?.let { JSONArray(it) } ?: JSONArray()
    } catch (e: Exception) { JSONArray() }

    private fun write(ctx: Context, arr: JSONArray) {
        val f = file(ctx)
        f.parentFile?.mkdirs()
        val tmp = File(f.parentFile, "events.json.tmp")
        tmp.writeText(arr.toString())
        if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f) }
    }
}
