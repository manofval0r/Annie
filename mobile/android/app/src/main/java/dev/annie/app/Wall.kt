package dev.annie.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// The moving drawings of the Integrations screen: one for each built-in block, the two places to
// talk to her elsewhere, and the town with her paw prints walking between the saved places.

private val SOFT = Color.White.copy(alpha = 0.34f)
private val HARD = Color.White.copy(alpha = 0.6f)

private fun wave(t: Float) = kotlin.math.sin(t * 2 * Math.PI).toFloat()

private fun DrawScope.art(name: String, t: Float) {
    val u = size.width / 100f
    fun at(x: Float, y: Float) = Offset(x * u, y * u)
    fun box(x: Float, y: Float, w: Float, h: Float, c: Color, r: Float = 6f) = drawRoundRect(c, at(x, y), Size(w * u, h * u), CornerRadius(r * u))
    fun line(x1: Float, y1: Float, x2: Float, y2: Float, c: Color = HARD, w: Float = 6f) = drawLine(c, at(x1, y1), at(x2, y2), w * u, StrokeCap.Round)
    val n = name.lowercase()
    when {
        "brief" in n -> {
            for (i in 0 until 8) {
                val a = (i + t) * Math.PI / 4
                val dx = kotlin.math.cos(a).toFloat(); val dy = kotlin.math.sin(a).toFloat()
                line(60 + dx * 28, 55 + dy * 28, 60 + dx * 40, 55 + dy * 40, SOFT)
            }
            drawCircle(HARD, 19 * u, at(60f, 55f))
        }
        "plan" in n || "week" in n -> for (i in 0..3) {
            box(18f + i * 20, 24f, 14f, 66f, SOFT)
            val top = 34f + ((i * 17) % 30) + 6 * wave(t + i * 0.25f)
            box(18f + i * 20, top, 14f, 20f, HARD)
        }
        "browser" in n -> {
            box(14f, 20f, 76f, 64f, SOFT, 8f)
            line(22f, 33f, 40f, 33f)
            val y = 44 + 30 * t
            for (i in 0..2) line(22f, 48f + i * 12, 74f - i * 10, 48f + i * 12, SOFT, 5f)
            line(18f, y, 86f, y, HARD, 2.5f)
        }
        "search" in n -> {
            val dx = 8 * wave(t); val dy = 5 * wave(t * 2)
            drawCircle(HARD, 22 * u, at(52 + dx, 46 + dy), style = Stroke(8 * u))
            line(68 + dx, 62 + dy, 86 + dx, 80 + dy, HARD, 10f)
        }
        "table" in n || "seat" in n -> rotate(-12 + 4 * wave(t), at(56f, 56f)) {
            box(14f, 34f, 84f, 44f, SOFT, 8f)
            for (i in 0..5) line(68f, 37f + i * 7, 68f, 40f + i * 7, HARD, 2.5f)
            drawCircle(HARD, 9 * u, at(40f, 56f))
        }
        "curr" in n -> {
            for (i in 0..2) drawOval(SOFT, at(20f, 72f - i * 12), Size(46 * u, 18 * u))
            drawCircle(HARD, 19 * u, at(72f, 36f + 6 * wave(t)))
        }
        "news" in n -> {
            box(16f, 22f, 70f, 66f, SOFT)
            box(24f, 32f, 26f, 22f, HARD, 3f)
            for (i in 0..4) {
                val long = 0.6f + 0.4f * kotlin.math.abs(wave(t + i * 0.13f))
                line(56f.takeIf { i < 2 } ?: 24f, listOf(36f, 48f, 64f, 73f, 82f)[i], (56f.takeIf { i < 2 } ?: 24f) + (if (i < 2) 20f else 52f) * long, listOf(36f, 48f, 64f, 73f, 82f)[i], HARD, 4f)
            }
        }
        "place" in n || "route" in n -> {
            val path = Path().apply { moveTo(14 * u, 84 * u); cubicTo(44 * u, 92 * u, 30 * u, 40 * u, 70 * u, 50 * u) }
            drawPath(path, SOFT, style = Stroke(7 * u, cap = StrokeCap.Round))
            val m = PathMeasure().apply { setPath(path, false) }
            drawCircle(HARD, 6 * u, m.getPosition(m.length * t))
            drawCircle(HARD, 13 * u, at(72f, 32f - 3 * wave(t)))
            drawCircle(SOFT, 5 * u, at(72f, 32f - 3 * wave(t)))
        }
        "memory" in n -> for (i in 2 downTo 0) box(18f + i * 9, 34f - i * 9 + 3 * wave(t + i * 0.2f), 58f, 46f, if (i == 0) HARD else SOFT, 9f)
        "watch" in n -> {
            val look = 7 * wave(t)
            drawPath(Path().apply { moveTo(12 * u, 56 * u); quadraticTo(52 * u, 14 * u, 92 * u, 56 * u); quadraticTo(52 * u, 98 * u, 12 * u, 56 * u); close() }, SOFT)
            drawCircle(HARD, 18 * u, at(52 + look, 56f))
            box(48 + look, 40f, 8f, 32f, Color(0x99000000), 4f)
        }
        "subscri" in n -> rotate(360 * t, at(56f, 56f)) {
            drawArc(HARD, 20f, 290f, false, at(28f, 28f), Size(56 * u, 56 * u), style = Stroke(8 * u, cap = StrokeCap.Round))
            drawCircle(HARD, 8 * u, at(82f, 45f))
        }
        else -> {
            fun spark(x: Float, y: Float, r: Float) {
                drawPath(Path().apply { moveTo(x * u, (y - r) * u); quadraticTo(x * u, y * u, (x + r) * u, y * u); quadraticTo(x * u, y * u, x * u, (y + r) * u); quadraticTo(x * u, y * u, (x - r) * u, y * u); quadraticTo(x * u, y * u, x * u, (y - r) * u); close() }, HARD)
            }
            spark(56f, 52f, 26 + 6 * wave(t))
            spark(82f, 28f, 12 - 5 * wave(t))
        }
    }
}

/** The drawing in the corner of a built-in block. */
@Composable
fun BuiltArt(name: String, modifier: Modifier = Modifier) {
    val t = loop(5000)
    Canvas(modifier.size(72.dp)) { art(name, t.value) }
}

/** The paper plane that loops for Telegram, or the two bubbles for Discord. */
@Composable
fun LinkArt(discord: Boolean) {
    val t = loop(4000)
    Canvas(Modifier.fillMaxWidth().height(92.dp).clip(RoundedCornerShape(14.dp)).background(if (discord) Color(0xFF454FBF) else Color(0xFF2F8FD0))) {
        val u = size.height / 92f
        val cx = size.width / 2
        if (!discord) {
            val bob = 6 * u * wave(t.value)
            for (i in 0..2) drawLine(Color.White.copy(alpha = 0.45f - i * 0.12f), Offset(cx - (30 + i * 14) * u, 62 * u + bob + i * 3 * u), Offset(cx - (44 + i * 14) * u, 66 * u + bob + i * 3 * u), 3 * u, StrokeCap.Round)
            drawPath(Path().apply { moveTo(cx - 24 * u, 46 * u + bob); lineTo(cx + 30 * u, 22 * u + bob); lineTo(cx + 12 * u, 72 * u + bob); lineTo(cx - 2 * u, 56 * u + bob); close() }, Color.White)
            drawLine(Color(0xFF2F8FD0), Offset(cx - 2 * u, 56 * u + bob), Offset(cx + 30 * u, 22 * u + bob), 3 * u)
        } else {
            val a = 4 * u * wave(t.value)
            drawRoundRect(Color.White, Offset(cx - 44 * u, 16 * u + a), Size(58 * u, 30 * u), CornerRadius(12 * u))
            drawRoundRect(Color(0xFF2C3494), Offset(cx - 8 * u, 48 * u - a), Size(58 * u, 30 * u), CornerRadius(12 * u))
            for (i in 0..2) {
                val on = ((t.value * 6).toInt() % 3) == i
                drawCircle(Color.White.copy(alpha = if (on) 1f else 0.4f), 3.5f * u, Offset(cx + (6 + i * 14) * u, 63 * u - a))
            }
        }
    }
}

private val PINS = listOf(Offset(0.20f, 0.30f), Offset(0.66f, 0.74f), Offset(0.16f, 0.78f), Offset(0.80f, 0.32f))
private val PIN_HUES = listOf(Color(0xFFC0602B), Color(0xFF2F6BD6), Color(0xFF7B4FC9), Color(0xFF2E9E6B))

/** A drawn town: the lagoon, roads, a park, a named pin for each saved place and paws walking between them. */
@Composable
fun StreetMap(places: List<Pair<String, String>>, dark: Boolean) {
    val walk = loop(6000)
    val land = if (dark) Color(0xFF2B3038) else Color(0xFFF2EEE4)
    val water = if (dark) Color(0xFF1B3B5C) else Color(0xFF9FCBEA)
    val block = if (dark) Color(0xFF3A414D) else Color(0xFFE0D9CA)
    val road = if (dark) Color(0xFF59626F) else Color.White
    val park = if (dark) Color(0xFF2C5A43) else Color(0xFFBFE0B0)
    val paw = if (dark) Color(0xFFF4F6F8) else Color(0xFF14161C)
    BoxWithConstraints(Modifier.fillMaxWidth().height(230.dp).clip(RoundedCornerShape(16.dp))) {
        val w = maxWidth
        Canvas(Modifier.fillMaxWidth().height(230.dp).background(land)) {
            fun p(x: Float, y: Float) = Offset(x * size.width, y * size.height)
            fun curve(a: Offset, b: Offset, c: Offset, d: Offset) = Path().apply { moveTo(a.x, a.y); cubicTo(b.x, b.y, c.x, c.y, d.x, d.y) }
            for (i in 0 until 18) drawRoundRect(block, p((i % 6) / 6f + 0.02f, listOf(0.05f, 0.62f, 0.84f)[i / 6]), Size(size.width * 0.1f, size.height * (0.1f + (i % 3) * 0.02f)), CornerRadius(8f))
            drawPath(curve(p(-0.05f, 0.56f), p(0.3f, 0.36f), p(0.6f, 0.66f), p(1.05f, 0.44f)), water, style = Stroke(size.height * 0.2f))
            drawCircle(park, size.height * 0.1f, p(0.3f, 0.2f))
            drawPath(curve(p(-0.05f, 0.24f), p(0.4f, 0.3f), p(0.6f, 0.1f), p(1.05f, 0.18f)), road, style = Stroke(9f, cap = StrokeCap.Round))
            drawPath(curve(p(0.42f, -0.05f), p(0.46f, 0.4f), p(0.72f, 0.6f), p(0.76f, 1.05f)), road, style = Stroke(9f, cap = StrokeCap.Round))
            // Prints appear one after another from the first place to the second, then fade.
            val a = if (places.size > 1) PINS[0] else PINS[1]
            val b = if (places.size > 1) PINS[1] else PINS[0]
            val route = curve(p(a.x, a.y), p(a.x + 0.35f, a.y - 0.05f), p(b.x - 0.3f, b.y - 0.35f), p(b.x, b.y))
            val m = PathMeasure().apply { setPath(route, false) }
            val steps = 11
            for (i in 1 until steps) {
                val born = i / steps.toFloat() * 0.6f
                val age = walk.value - born
                val alpha = if (age < 0f) 0f else (0.85f - (age - 0.3f).coerceAtLeast(0f) * 2.5f).coerceAtLeast(0f)
                if (alpha <= 0f) continue
                val d = m.length * i / steps
                val here = m.getPosition(d); val dir = m.getTangent(d)
                val side = Offset(-dir.y, dir.x) * (if (i % 2 == 0) 9f else -9f)
                val c = paw.copy(alpha = alpha)
                drawCircle(c, 6f, here + side)
                for (k in -1..1) drawCircle(c, 2.6f, here + side + dir * 9f + Offset(-dir.y, dir.x) * (k * 5.5f))
            }
        }
        places.take(PINS.size).forEachIndexed { i, (name, detail) ->
            Row(Modifier.offset(w * PINS[i].x - 13.dp, 230.dp * PINS[i].y - 30.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Canvas(Modifier.size(26.dp, 34.dp)) {
                    val r = size.width / 2
                    drawPath(Path().apply { moveTo(r, size.height); quadraticTo(0f, r * 1.6f, 0f, r); lineTo(size.width, r); quadraticTo(size.width, r * 1.6f, r, size.height) }, PIN_HUES[i])
                    drawCircle(PIN_HUES[i], r, Offset(r, r))
                    drawCircle(Color.White, r * 0.42f, Offset(r, r))
                }
                Surface(shape = RoundedCornerShape(10.dp), color = MaterialTheme.colorScheme.surface, shadowElevation = 4.dp) {
                    Column(Modifier.padding(horizontal = 8.dp, vertical = 4.dp)) {
                        Text(name, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                        if (detail.isNotEmpty()) Text(detail.substringBefore(',').take(18), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                    }
                }
            }
        }
    }
}
