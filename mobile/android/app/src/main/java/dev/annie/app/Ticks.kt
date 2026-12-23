package dev.annie.app

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Action
import uniffi.annie_core.Card

/** A list to tick off. Each tick is her paw print, and tells Annie in an ordinary message. */
@Composable
fun Ticks(card: Card, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    var done by rememberSaveable(card.rows.joinToString("|") { it.title }) { mutableStateOf(listOf<Int>()) }
    val mute = MaterialTheme.colorScheme.onSurfaceVariant
    val left = card.rows.size - done.size
    if (left > 0) {
        Text("$left", Modifier.padding(top = 10.dp), fontSize = 54.sp, lineHeight = 56.sp, letterSpacing = (-1.8).sp, fontWeight = FontWeight.ExtraBold)
        Text("left to do", color = mute, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
    } else EarBadge("All done", BADGE_OK, Modifier.padding(top = 6.dp), MaterialTheme.colorScheme.outlineVariant)
    Column(Modifier.padding(top = 8.dp)) {
        card.rows.forEachIndexed { i, row ->
            val action = row.buttons.firstOrNull()?.action
            val ticked = i in done
            val pop by animateFloatAsState(if (ticked) 1f else 0f, spring(0.5f, Spring.StiffnessMedium), label = "tick")
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(ticked, !ticked && action != null && enabled(action), Role.Checkbox) { done = done + i; action?.let(onAction) },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(Modifier.size(28.dp), CircleShape, if (ticked) Color(0xFF2FB58A) else Color.Transparent, border = if (ticked) null else BorderStroke(2.dp, mute.copy(alpha = 0.6f))) {
                    Canvas(Modifier.fillMaxSize()) {
                        val r = size.width * 0.3f * pop; val ink = Color(0xFF14161B)
                        drawOval(ink, Offset(center.x - r * 0.62f, center.y - r * 0.1f), Size(r * 1.24f, r * 0.95f))
                        for ((x, y) in listOf(-0.72f to -0.28f, -0.26f to -0.66f, 0.26f to -0.66f, 0.72f to -0.28f)) drawCircle(ink, r * 0.24f, Offset(center.x + x * r, center.y + y * r))
                    }
                }
                Text(row.title, Modifier.padding(start = 12.dp), color = if (ticked) mute else MaterialTheme.colorScheme.onSurface, fontSize = 16.sp, fontWeight = FontWeight.Bold, textDecoration = if (ticked) TextDecoration.LineThrough else null)
            }
        }
    }
}
