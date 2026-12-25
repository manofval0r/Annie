package dev.annie.app

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp

/** A switch whose knob is Annie's head: eyes open when on, shut when off. */
@Composable
fun CatSwitch(on: Boolean, set: (Boolean) -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    val track by animateColorAsState(if (on) Color(0xFF2FB88A) else MaterialTheme.colorScheme.outlineVariant, label = "track")
    val x by animateDpAsState(if (on) 30.dp else 4.dp, label = "knob")
    Box(modifier.size(62.dp, 36.dp).toggleable(on, enabled, Role.Switch, onValueChange = set).alpha(if (enabled) 1f else 0.5f)) {
        Box(Modifier.offset(y = 4.dp).size(62.dp, 30.dp).background(track, RoundedCornerShape(15.dp)))
        Canvas(Modifier.offset(x = x, y = 2.dp).size(28.dp, 30.dp)) {
            val u = size.width / 28f
            val white = Color.White
            val ink = Color(0xFF14161B)
            drawPath(Path().apply { moveTo(3 * u, 13 * u); lineTo(5 * u, 1 * u); lineTo(13 * u, 8 * u); close(); moveTo(25 * u, 13 * u); lineTo(23 * u, 1 * u); lineTo(15 * u, 8 * u); close() }, white)
            drawCircle(white, 12.5f * u, Offset(14 * u, 17 * u))
            for (ex in listOf(8.5f, 16.5f)) {
                if (on) drawRect(ink, Offset(ex * u, 14 * u), Size(3 * u, 6 * u)) else drawRect(ink, Offset((ex - 0.5f) * u, 17 * u), Size(4 * u, 2 * u))
            }
        }
    }
}

private fun DrawScope.paw(cx: Float, cy: Float, r: Float, colour: Color) {
    drawOval(colour, Offset(cx - r * 0.62f, cy - r * 0.1f), Size(r * 1.24f, r * 0.95f))
    for ((dx, dy) in listOf(-0.72f to -0.28f, -0.26f to -0.66f, 0.26f to -0.66f, 0.72f to -0.28f)) drawCircle(colour, r * 0.22f, Offset(cx + dx * r, cy + dy * r))
}

/** What is left, as a trail of ten paw prints: each is a tenth of the allowance, and red means nearly out. */
@Composable
fun PawTrail(left: Float, modifier: Modifier = Modifier) {
    val done = if (left < 0.1f) MaterialTheme.colorScheme.error else Color(0xFFF2A93B)
    val rest = MaterialTheme.colorScheme.outlineVariant
    Canvas(modifier.fillMaxWidth().height(34.dp)) {
        val step = size.width / 10f
        val r = minOf(step * 0.46f, size.height * 0.45f)
        repeat(10) { i ->
            val cx = step * (i + 0.5f)
            val cy = size.height / 2f + if (i % 2 == 0) r * 0.22f else -r * 0.22f
            paw(cx, cy, r, rest)
            // The paw she is on fills from the left, so small use still shows.
            val part = (left * 10f - i).coerceIn(0f, 1f)
            if (part > 0f) clipRect(right = cx - r + 2 * r * part) { paw(cx, cy, r, done) }
        }
    }
}
