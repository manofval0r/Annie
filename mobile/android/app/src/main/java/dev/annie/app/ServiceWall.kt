package dev.annie.app

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Action
import uniffi.annie_core.Section
import uniffi.annie_core.Row as RowData

private class Look(val art: Int, val colour: Color, val ink: Color = Color.White)

private fun look(name: String) = when (name) {
    "Google" -> Look(R.drawable.svc_google, Color(0xFF1C4587))
    "GitHub" -> Look(R.drawable.svc_github, Color(0xFF101820))
    "Discord" -> Look(R.drawable.svc_discord, Color(0xFF454FBF))
    "Treg" -> Look(R.drawable.svc_treg, Color(0xFF101820))
    else -> Look(R.drawable.svc_calendar, Color(0xFFF1E7D8), Color(0xFF1B1E26))
}

/** The core says a service is connected by offering to disconnect it (Google: to reconnect). */
private fun connected(row: RowData) = row.buttons.any { it.label == "Disconnect" || it.label == "Reconnect" }

/** Services as a wall of blocks: in colour when connected, only an outline when not. A block opens its buttons. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ServiceWall(section: Section, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    var open by rememberSaveable { mutableStateOf("") }
    Column(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(bottom = 20.dp)) {
        // Google across the top, the rest in pairs.
        (section.rows.take(1).map { listOf(it) } + section.rows.drop(1).chunked(2)).forEach { pair ->
            Row { pair.forEach { row -> Block(row, pair.size == 1, Modifier.weight(1f)) { open = row.title } } }
        }
    }
    section.rows.firstOrNull { it.title == open }?.let { row ->
        ModalBottomSheet(onDismissRequest = { open = "" }) {
            Column(Modifier.navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 20.dp)) {
                Text(row.title, Modifier.semantics { heading() }, fontSize = 22.sp, fontWeight = FontWeight.Black)
                Text(row.detail, Modifier.padding(top = 4.dp, bottom = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
                Buttons(row.buttons, enabled, { open = ""; onAction(it) })
            }
        }
    }
}

@Composable
private fun Block(row: RowData, wide: Boolean, modifier: Modifier, open: () -> Unit) {
    val look = look(row.title)
    val on = connected(row)
    val ink = if (on) look.ink else MaterialTheme.colorScheme.onSurface
    Surface(
        open,
        modifier.heightIn(min = 190.dp),
        shape = RoundedCornerShape(0.dp),
        color = if (on) look.colour else MaterialTheme.colorScheme.surface,
        contentColor = ink,
        border = if (on) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Box(Modifier.heightIn(min = 190.dp)) {
            Column(Modifier.align(Alignment.TopStart).padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(row.title, fontSize = 19.sp, fontWeight = FontWeight.Black)
                Text(row.detail, fontSize = 12.sp, color = ink.copy(alpha = 0.8f))
            }
            Image(
                painterResource(look.art), null,
                Modifier.align(Alignment.BottomEnd).padding(bottom = 36.dp, end = 8.dp).fillMaxWidth(if (wide) 0.45f else 0.6f).heightIn(max = 100.dp),
                alpha = if (on) 1f else 0.4f,
                colorFilter = if (on) null else ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }),
            )
            Text(if (on) "Connected" else "Connect", Modifier.align(Alignment.BottomStart).padding(14.dp), fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
        }
    }
}
