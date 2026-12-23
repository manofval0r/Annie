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

private fun sceneFor(card: Card): Scene? = when (card.kind) {
    "weather" -> {
        val wet = Regex("(\\d+)% chance").find(card.note)?.groupValues?.get(1)?.toIntOrNull()?.let { it >= 50 } == true
        if (wet) Scene(0xFF232B3D, 0xFF4A5B7A, { rain(it) }) else Scene(0xFF2F6FB5, 0xFF79B4E8, { sun(it) })
    }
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
