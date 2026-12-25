package dev.annie.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import java.time.LocalTime

/**
 * The home-screen widgets, drawn. A picture rather than the launcher's own text, so they keep her letters and
 * her pixels. [k] is pixels to a dp.
 */
class WidgetArt(private val context: Context, private val w: Int, private val h: Int, private val k: Float, private val hour: Int = LocalTime.now().hour) {
    private val bitmap = Bitmap.createBitmap(w.coerceAtLeast(1), h.coerceAtLeast(1), Bitmap.Config.ARGB_8888)
    private val c = Canvas(bitmap)
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val nunito = context.resources.getFont(R.font.nunito)
    private val W = w / k
    private val H = h / k

    private fun fill(colour: Long) = p.apply { reset(); isAntiAlias = true; color = colour.toInt() }

    private fun words(size: Float, colour: Long, weight: Int = 800) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = nunito; fontVariationSettings = "'wght' $weight"; textSize = size * k; color = colour.toInt(); letterSpacing = if (size > 24) -0.04f else 0f }

    /** Text from its top left, in dp. Gives back how tall it came out. */
    private fun text(s: String, x: Float, y: Float, wide: Float, paint: TextPaint, lines: Int = 1): Float {
        val l = StaticLayout.Builder.obtain(s, 0, s.length, paint, (wide * k).toInt().coerceAtLeast(1)).setMaxLines(lines).setEllipsize(TextUtils.TruncateAt.END).setIncludePad(false).setLineSpacing(0f, if (paint.textSize >= 20 * k) 0.86f else 1f).setAlignment(Layout.Alignment.ALIGN_NORMAL).build()
        c.save(); c.translate(x * k, y * k); l.draw(c); c.restore()
        return l.height / k
    }

    private fun card() {
        val round = Path().apply { addRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), 24 * k, 24 * k, Path.Direction.CW) }
        c.clipPath(round)
    }

    /** One frame from her sheet, feet on [ground], mirrored to look left. Whole pixels, so she stays crisp. */
    private fun cat(row: Int, x: Float, ground: Float, tall: Float, left: Boolean = false) {
        if (!Prefs.showCat) return
        val sheet = BitmapFactory.decodeResource(context.resources, R.drawable.annie_roam, BitmapFactory.Options().apply { inScaled = false }) ?: return
        val s = (tall * k / 64f).coerceAtLeast(0.5f)
        c.save(); c.translate(x * k, ground * k); if (left) c.scale(-1f, 1f)
        fill(0x55000000); c.drawOval(RectF(-20 * s, -3 * s, 20 * s, 4 * s), p)
        c.drawBitmap(sheet, Rect(0, row * 124, 168, row * 124 + 124), RectF(-84 * s, -96 * s, 84 * s, 28 * s), Paint().apply { isFilterBitmap = false })
        c.restore()
    }

    /** Her badge: ears and eyes, then a word. */
    private fun badge(s: String, x: Float, y: Float, eyes: Long, shut: Boolean = false) {
        val t = words(12.5f, 0xFFF4F6F8)
        val wide = t.measureText(s) / k + 52
        fill(0xFF3A414D)
        c.drawRoundRect(RectF(x * k, (y + 7) * k, (x + wide) * k, (y + 33) * k), 4 * k, 4 * k, p)
        for ((i, top) in listOf(2, 0, 2, 4, 6).withIndex()) {
            val u = k * 1.1f
            c.drawRect((x + 5) * k + i * 2 * u, y * k + top * u, (x + 5) * k + (i * 2 + 2) * u, (y + 8) * k, p)
            c.drawRect((x + 5) * k + (34 - i * 2) * u, y * k + top * u, (x + 5) * k + (36 - i * 2) * u, (y + 8) * k, p)
        }
        for (e in 0..1) {
            val ex = x + 10 + e * 14
            fill(eyes); if (shut) c.drawRect(ex * k, (y + 20) * k, (ex + 10) * k, (y + 22) * k, p) else c.drawRect(ex * k, (y + 16) * k, (ex + 9) * k, (y + 24) * k, p)
            if (!shut) { fill(0xFF0D0E11); c.drawRect((ex + 3) * k, (y + 18) * k, (ex + 6) * k, (y + 24) * k, p) }
        }
        text(s, x + 42, y + 12, wide, t)
    }

    /** Annie at her window: the sky as it is now over the bridge, the temperature, and what comes next. */
    fun window(g: Glance): Bitmap {
        card()
        val night = hour >= 19 || hour < 6
        val dusk = hour in 17..18 || hour in 6..7
        val wet = g.sky == Sky.RAIN
        val (top, low) = when { night -> 0xFF0B1330 to 0xFF2A4373; wet -> 0xFF4A5B73 to 0xFF9AABBD; dusk -> 0xFF4A3B78 to 0xFFF0A567; else -> 0xFF3F8FD8 to 0xFFCBE7F7 }
        p.reset(); p.shader = LinearGradient(0f, 0f, 0f, h * 0.85f, top.toInt(), low.toInt(), Shader.TileMode.CLAMP); c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), p)
        if (night) { fill(0xCCFFFFFF); for ((x, y) in listOf(.44f to .14f, .52f to .30f, .62f to .10f, .70f to .26f, .93f to .34f, .58f to .42f)) c.drawCircle(w * x, h * y, 1.1f * k, p) }
        // Sun or moon.
        if (!wet || night) { val x = W - 46; val y = if (dusk) H * 0.52f else 36f; fill(if (night) 0xFFE6ECFA else 0xFFFFD27A); c.drawCircle(x * k, y * k, 19 * k, p); if (night) { fill(0xFFC3CDE0); c.drawCircle((x - 6) * k, (y - 3) * k, 4 * k, p); c.drawCircle((x + 6) * k, (y + 6) * k, 5 * k, p) } }
        if (g.sky == Sky.CLOUD || wet) { fill(if (night) 0xFF3C4F78 else 0xF2FFFFFF); for ((x, y, r) in listOf(Triple(-30f, 0f, 9f), Triple(-16f, -5f, 13f), Triple(0f, 0f, 10f))) c.drawCircle((W - 40 + x) * k, (46 + y) * k, r * k, p); c.drawRoundRect(RectF((W - 79) * k, 44 * k, (W - 30) * k, 56 * k), 6 * k, 6 * k, p) }
        if (wet) { fill(0x99DCEBFA); p.strokeWidth = 1.4f * k; p.strokeCap = Paint.Cap.ROUND; for (i in 0 until 16) { val x = W * 0.42f + (i * 37 % 100) / 100f * W * 0.56f; val y = 58f + (i * 53 % 100) / 100f * (H - 90); c.drawLine(x * k, y * k, (x - 2) * k, (y + 8) * k, p) } }
        val ground = H - 30
        // The far city, and the bridge with its one tall mast.
        fill(if (night) 0xFF1A2A50 else if (dusk) 0xFF6B5480 else 0xFF9CC2D8)
        for ((x, t) in listOf(.40f to 24f, .47f to 34f, .53f to 20f, .82f to 40f, .88f to 28f, .95f to 46f)) c.drawRect(w * x, (ground - t) * k, w * (x + .055f), ground * k, p)
        if (night) { fill(0xFFFFD98A); for (i in 0 until 14) { val col = listOf(.415f, .485f, .835f, .965f)[i % 4]; c.drawRect(w * col, (ground - 8 - (i / 4) * 8) * k, w * col + 2.2f * k, (ground - 5.5f - (i / 4) * 8) * k, p) } }
        val mast = W * 0.68f
        fill(if (night) 0xFF31466F else if (dusk) 0xFF8D6A86 else 0xFFDCEBF2); p.strokeWidth = 1f * k
        for (i in 1..6) { c.drawLine(mast * k, (ground - 54) * k, (mast - i * 11) * k, (ground - 6) * k, p); c.drawLine(mast * k, (ground - 54) * k, (mast + i * 9) * k, (ground - 6) * k, p) }
        c.drawRect((mast - 1.6f) * k, (ground - 58) * k, (mast + 1.6f) * k, ground * k, p); c.drawRect(w * .36f, (ground - 7) * k, w.toFloat(), (ground - 4) * k, p)
        // The sill she sits on.
        fill(if (night) 0xFF16341F else if (dusk) 0xFF3E5A32 else 0xFF5E9A4B); c.drawRect(0f, ground * k, w.toFloat(), h.toFloat(), p)
        // Lying down she reaches a little below her feet line.
        cat(if (night) 3 else 1, W * 0.56f, if (night) ground - 3 else ground + 1, 46f, left = true)
        val left = W * 0.46f
        if (g.temp != null) { text(g.temp, 18f, 12f, left, words(42f, 0xFFFFFFFF, 900)); g.place?.let { text(it, 19f, 58f, left, words(14f, 0xFFFFFFFF)) } }
        else text(when (hour) { in 5..11 -> "Good\nmorning"; in 12..16 -> "Good\nafternoon"; else -> "Good\nevening" }, 18f, 14f, left, words(24f, 0xFFFFFFFF, 900), 2)
        fill(0x8C0B0E16); c.drawRect(0f, (H - 30) * k, w.toFloat(), h.toFloat(), p)
        text(g.next?.let { "${Widgets.moment(context, it.at)}  ${it.title}" } ?: "Nothing planned. Ask her anything", 18f, H - 24, W - 36, words(14f, 0xFFFFFFFF))
        return bitmap
    }

    /** When to go. Until the server works out the journey, it says when the thing itself is. */
    fun leave(g: Glance): Bitmap {
        card(); fill(0xFF1B1D22); c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), p)
        val next = g.next
        if (next == null) {
            text("Nothing to\nleave for", 16f, 16f, W - 30, words(20f, 0xFFF4F6F8, 900), 2); cat(4, W * 0.55f, H - 14, 46f); return bitmap
        }
        val time = Widgets.moment(context, next.leaveBy ?: next.at)
        text(if (next.leaveBy != null) "Leave by" else "Next", 16f, 14f, W - 30, words(13.5f, 0xFFA8B0B8))
        val half = Regex("^(.*?)\\s?([AaPp]\\.?[Mm]\\.?)$").find(time)
        val big = words(36f, 0xFFF4F6F8, 900)
        while (big.measureText(half?.groupValues?.get(1) ?: time) / k > W - (if (half != null) 62 else 32) && big.textSize > 18 * k) big.textSize -= k
        text(half?.groupValues?.get(1) ?: time, 15f, 30f, W - 20, big)
        half?.let { text(it.groupValues[2].uppercase(), 15f + big.measureText(it.groupValues[1]) / k + 5, 30f + big.textSize / k * 0.62f, 40f, words(15f, 0xFFF4F6F8, 900)) }
        val y = 36f + big.textSize / k * 1.25f
        val tall = text(next.title, 16f, y, W - 30, words(15f, 0xFFF4F6F8), 2)
        val under = listOfNotNull(next.place.ifEmpty { null }, next.leaveBy?.let { "Starts ${Widgets.moment(context, next.at)}" }).joinToString("\n")
        if (under.isNotEmpty() && y + tall + 16 < H - 22) text(under, 16f, y + tall + 1, W - 30, words(12.5f, 0xFFA8B0B8, 600), if (H - y - tall > 74) 2 else 1)
        // The way there, and her on it.
        fill(0xFF33383F); c.drawRoundRect(RectF(16 * k, (H - 15) * k, (W - 16) * k, (H - 11) * k), 2 * k, 2 * k, p)
        fill(0xFFF2A93B); c.drawCircle((W - 18) * k, (H - 13) * k, 5 * k, p)
        if (H > 130) cat(0, W * 0.42f, H - 13, 30f)
        return bitmap
    }

    /** What waits for an answer. The buttons are the launcher's, laid over the space at the bottom. */
    fun ask(a: Glance.Ask?, count: Int, busy: Boolean): Bitmap {
        card(); fill(0xFF1B1D22); c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), p)
        if (a == null) {
            badge("All clear", 16f, 12f, 0xFF6EE7B7, shut = true)
            text("Nothing needs you", 16f, 54f, W * 0.6f, words(18f, 0xFFF4F6F8, 900), 2)
            cat(3, W - 62, H - 14, 52f, left = true)
            return bitmap
        }
        badge(if (busy) "Telling her" else "Needs your OK", 16f, 12f, if (busy) 0xFF8FB8FF else 0xFFFDD663)
        if (count > 1) { val t = words(13f, 0xFFA8B0B8); val s = "1 of $count"; text(s, W - 18 - t.measureText(s) / k, 25f, 80f, t) }
        text(a.what, 16f, 53f, W - 32, words(16f, 0xFFF4F6F8), ((H - 53 - (if (busy) 12 else 62)) / 21).toInt().coerceIn(1, 4))
        return bitmap
    }
}
