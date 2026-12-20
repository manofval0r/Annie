package dev.annie.app

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Card

private class Scene(val top: Long, val bottom: Long, val art: DrawScope.(Float) -> Unit, val ink: Long = 0xFFFFFFFF)

private val CREAM = Color(0xFFFFF8EE)
private val GOLD = Color(0xFFFFC24D)
private val INK = Color(0xFF14161B)

private fun DrawScope.u() = size.width / 100f

/** A smooth there-and-back over one loop. */
private fun wave(t: Float) = kotlin.math.sin(t * 2 * Math.PI).toFloat()

private fun DrawScope.coins(t: Float) {
    val u = u()
    for (i in 0..3) {
        val at = Offset(18 * u, (66 - i * 12) * u)
        drawOval(Color(0xFFB97F14), at.copy(y = at.y + 5 * u), Size(46 * u, 18 * u))
        drawOval(GOLD, at, Size(46 * u, 18 * u))
    }
    val y = 30 + 4 * wave(t)
    drawCircle(GOLD, 22 * u, Offset(74 * u, y * u))
    drawCircle(Color(0xFFB97F14), 16 * u, Offset(74 * u, y * u), style = Stroke(3 * u))
    drawLine(Color(0xFFB97F14), Offset(74 * u, (y - 10) * u), Offset(74 * u, (y + 10) * u), 3.5f * u, StrokeCap.Round)
}

private fun DrawScope.document(t: Float) {
    val u = u()
    translate(top = 2.5f * u * wave(t)) {
        drawPath(Path().apply { moveTo(24 * u, 10 * u); lineTo(62 * u, 10 * u); lineTo(80 * u, 28 * u); lineTo(80 * u, 90 * u); lineTo(24 * u, 90 * u); close() }, CREAM)
        drawPath(Path().apply { moveTo(62 * u, 10 * u); lineTo(62 * u, 28 * u); lineTo(80 * u, 28 * u); close() }, Color(0xFFFFC24D))
        for (i in 0..2) drawLine(Color(0xFF14161B), Offset(34 * u, (42 + i * 12) * u), Offset((if (i == 2) 56f else 68f) * u, (42 + i * 12) * u), 5 * u, StrokeCap.Round)
    }
}

private fun DrawScope.envelope(t: Float) {
    val u = u()
    translate(top = 2.5f * u * wave(t)) {
        drawRoundRect(CREAM, Offset(10 * u, 26 * u), Size(78 * u, 54 * u), CornerRadius(8 * u))
        drawPath(Path().apply { moveTo(12 * u, 30 * u); lineTo(49 * u, 60 * u); lineTo(86 * u, 30 * u) }, Color(0xFFE0533F), style = Stroke(5 * u, cap = StrokeCap.Round))
        drawCircle(GOLD, (11 + 2 * wave(t * 2)) * u, Offset(84 * u, 26 * u))
    }
}

private fun DrawScope.watchingEye(t: Float) {
    val u = u()
    // A cat's eye, keeping watch: it looks about, and blinks.
    if (t in 0.92f..0.95f) {
        drawPath(Path().apply { moveTo(6 * u, 50 * u); quadraticTo(50 * u, 72 * u, 94 * u, 50 * u) }, CREAM, style = Stroke(6 * u, cap = StrokeCap.Round))
        return
    }
    val look = when { t < 0.45f -> 0f; t < 0.7f -> 6f; else -> -6f }
    drawPath(Path().apply { moveTo(6 * u, 50 * u); quadraticTo(50 * u, 4 * u, 94 * u, 50 * u); quadraticTo(50 * u, 96 * u, 6 * u, 50 * u); close() }, CREAM)
    drawCircle(GOLD, 24 * u, Offset((50 + look) * u, 50 * u))
    drawOval(INK, Offset((43 + look) * u, 28 * u), Size(14 * u, 44 * u))
    drawCircle(Color.White, 5 * u, Offset((56 + look) * u, 40 * u))
}

private fun DrawScope.sun(t: Float) {
    val u = u()
    val c = Offset(62 * u, 36 * u)
    for (i in 0 until 8) {
        // One eighth of a turn each loop, so the loop has no seam.
        val a = (i + t) * Math.PI / 4
        val dx = kotlin.math.cos(a).toFloat()
        val dy = kotlin.math.sin(a).toFloat()
        drawLine(GOLD, c + Offset(dx * 24 * u, dy * 24 * u), c + Offset(dx * 32 * u, dy * 32 * u), 4 * u, StrokeCap.Round)
    }
    drawCircle(GOLD, 18 * u, c)
    translate(left = 4 * u * wave(t)) { cloud(70f) }
}

private fun DrawScope.cloud(y: Float) {
    val u = u()
    drawCircle(Color.White, 15 * u, Offset(34 * u, y * u))
    drawCircle(Color.White, 20 * u, Offset(54 * u, (y - 8) * u))
    drawRoundRect(Color.White, Offset(20 * u, y * u), Size(64 * u, 17 * u), CornerRadius(9 * u))
}

private fun DrawScope.rain(t: Float) {
    val u = u()
    cloud(44f)
    for (i in 0..3) {
        val fall = (t * 4 + i * 0.27f) % 1f
        val x = 30 + i * 14 - fall * 6
        val y = 66 + fall * 18
        drawLine(Color(0xFF9CD2FF).copy(alpha = 1f - fall * 0.7f), Offset(x * u, y * u), Offset((x - 4) * u, (y + 12) * u), 4 * u, StrokeCap.Round)
    }
}

private fun DrawScope.page(t: Float) {
    val u = u()
    drawRoundRect(CREAM, Offset(14 * u, 16 * u), Size(72 * u, 70 * u), CornerRadius(8 * u))
    drawRoundRect(Color(0xFFE5533F), Offset(14 * u, 16 * u), Size(72 * u, 20 * u), CornerRadius(8 * u))
    for (r in 0..2) for (c in 0..3) {
        // Today breathes.
        val today = r == 1 && c == 2
        val grow = if (today) 1.2f * (1 + wave(t * 2)) else 0f
        drawRoundRect(if (today) INK else Color(0xFFD9CFBE), Offset((22 + c * 15 - grow) * u, (44 + r * 13 - grow) * u), Size((10 + 2 * grow) * u, (8 + 2 * grow) * u), CornerRadius(2 * u))
    }
}

private fun DrawScope.lens(t: Float) {
    val u = u()
    translate(6 * u * wave(t), 4 * u * wave(t * 2)) {
        drawCircle(CREAM, 26 * u, Offset(44 * u, 42 * u), style = Stroke(9 * u))
        drawLine(CREAM, Offset(63 * u, 61 * u), Offset(86 * u, 84 * u), 11 * u, StrokeCap.Round)
    }
}

private fun sceneFor(card: Card): Scene? = when (card.kind) {
    "currency" -> Scene(0xFF0F3D2E, 0xFF1F6B45, { coins(it) })
    "emails", "email_detail", "email_draft" -> Scene(0xFF1C4587, 0xFF3B6FD1, { envelope(it) })
    "watcher", "browser" -> Scene(0xFF2A1B47, 0xFF5B3A8E, { watchingEye(it) })
    "weather" -> {
        val wet = Regex("(\\d+)% chance").find(card.note)?.groupValues?.get(1)?.toIntOrNull()?.let { it >= 50 } == true
        if (wet) Scene(0xFF232B3D, 0xFF4A5B7A, { rain(it) }) else Scene(0xFF2F6FB5, 0xFF79B4E8, { sun(it) })
    }
    "calendar", "plan", "briefing", "reminder" -> Scene(0xFF7A3B10, 0xFFC0604F, { page(it) })
    "search" -> Scene(0xFF0F4757, 0xFF1D7F95, { lens(it) })
    "file" -> Scene(0xFF163F3A, 0xFF2C7A6B, { document(it) })
    "subscriptions" -> Scene(0xFF5A3A08, 0xFF8A5A0B, { coins(it) })
    else -> null
}

/** Runs 0 to 1 over and over while "Let her move" is on, and rests at 0 otherwise. */
@Composable
fun loop(millis: Int): State<Float> {
    if (!Prefs.animate) return remember { mutableFloatStateOf(0f) }
    return rememberInfiniteTransition(label = "loop").animateFloat(0f, 1f, infiniteRepeatable(tween(millis, easing = LinearEasing)), label = "loop")
}

/** True when this kind of card has its own coloured top, which then carries the title and the figure. */
fun hasScene(card: Card) = sceneFor(card) != null

/** The card's top: its colour, its drawing in the corner, and the one thing worth reading, large. */
@Composable
fun CardScene(card: Card) {
    val scene = sceneFor(card) ?: return
    val ink = Color(scene.ink)
    val t = loop(5000)
    Box(Modifier.fillMaxWidth().background(Brush.verticalGradient(listOf(Color(scene.top), Color(scene.bottom)))).heightIn(min = 118.dp)) {
        Canvas(Modifier.align(Alignment.TopEnd).padding(top = 14.dp, end = 14.dp).size(84.dp)) { scene.art(this, t.value) }
        Column(Modifier.padding(16.dp)) {
            val narrow = Modifier.padding(end = 96.dp)
            Text(card.title, narrow.semantics { heading() }, color = ink, fontSize = 18.sp, lineHeight = 22.sp, fontWeight = FontWeight.Black, maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (card.meta.isNotEmpty()) Text(card.meta, narrow, color = ink.copy(alpha = 0.8f), fontSize = 12.sp, fontWeight = FontWeight.Bold)
            if (card.status.isNotEmpty()) Box(Modifier.padding(top = 6.dp)) { EarBadge(card.status, Color(0xFFF2A93B)) }
            if (card.figure.isNotEmpty()) Text(card.figure, Modifier.padding(top = 10.dp), color = ink, fontSize = if (card.figure.length > 11) 26.sp else 38.sp, lineHeight = 40.sp, fontWeight = FontWeight.Black)
            // A long email excerpt is for reading, so it stays on the plain card below.
            if (card.note.isNotEmpty() && card.kind != "email_detail" && card.kind != "browser") Text(card.note, color = ink.copy(alpha = 0.9f), fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}
