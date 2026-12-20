package dev.annie.app

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Action
import uniffi.annie_core.Row as RowData

private val FACES = listOf(Color(0xFF2F6BD6), Color(0xFFC0602B), Color(0xFF7B4FC9), Color(0xFF2E9E6B), Color(0xFFB4364E))

/** The core gives the subject as the title, and "sender, then the first words" as the detail. */
@Composable
fun MailRow(row: RowData, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    var open by rememberSaveable(row.title, row.detail) { mutableStateOf(false) }
    val parts = row.detail.split(" · ", limit = 2)
    val from = parts[0].substringBefore('<').trim().trim('"').ifEmpty { parts[0] }
    Column(Modifier.fillMaxWidth().animateContentSize().clickable(onClickLabel = if (open) "Hide actions" else "Show actions") { open = !open }.padding(vertical = 10.dp)) {
        Row(verticalAlignment = Alignment.Top) {
            Box(Modifier.size(40.dp).clip(CircleShape).background(FACES[(from.hashCode() and 0x7fffffff) % FACES.size]), contentAlignment = Alignment.Center) {
                Text(from.firstOrNull { it.isLetterOrDigit() }?.uppercase() ?: "@", color = Color.White, fontWeight = FontWeight.Black, fontSize = 17.sp)
            }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(from, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(row.title, fontWeight = FontWeight.Bold, fontSize = 14.sp, maxLines = if (open) 3 else 1, overflow = TextOverflow.Ellipsis)
                parts.getOrNull(1)?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, maxLines = if (open) 5 else 1, overflow = TextOverflow.Ellipsis) }
            }
        }
        if (open && row.buttons.isNotEmpty()) Buttons(row.buttons, enabled, onAction, Modifier.padding(start = 52.dp, top = 8.dp))
    }
}
