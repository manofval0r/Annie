package dev.annie.app

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Action
import uniffi.annie_core.Section
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date
import java.util.Locale
import uniffi.annie_core.Row as RowData

// Autopilot and Money as the mockup draws them: each thing a card the size of a notification, the fact that
// matters on the right, its buttons one tap away. The words and actions still come from the core.

private val HUES = listOf(Color(0xFF5E9CF0), Color(0xFFF2A93B), Color(0xFF52B788), Color(0xFFE5685F), Color(0xFFA78BFA))

private fun picture(title: String) = when (title) {
    "Reminders", "Watching" -> BELL
    "Renewals" -> COIN
    "Automations" -> SUN
    else -> CAL
}

private fun amount(text: String) = text.substringBefore(' ').replace(",", "").toFloatOrNull()

/** "6:00 PM" for today, "Fri 18" for another day. */
@Composable
private fun shortWhen(iso: String): String {
    val context = LocalContext.current
    return runCatching {
        val at = Instant.parse(iso)
        val date = at.atZone(ZoneId.systemDefault()).toLocalDate()
        if (date == LocalDate.now()) DateFormat.getTimeFormat(context).format(Date(at.toEpochMilli()))
        else DateFormat.format(DateFormat.getBestDateTimePattern(Locale.getDefault(), "EEEd"), at.toEpochMilli()).toString()
    }.getOrDefault("")
}

@Composable
private fun Job(row: RowData, section: String, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    // What waits on an answer shows its buttons without being asked.
    var open by rememberSaveable(section, row.title) { mutableStateOf(section.startsWith("Waiting") || section.startsWith("Plans")) }
    Surface(Modifier.fillMaxWidth().padding(top = 8.dp), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.clickable(enabled = row.buttons.isNotEmpty(), onClickLabel = if (open) "Hide actions" else "Show actions") { open = !open }.padding(10.dp)) {
            Row(Modifier.heightIn(min = 48.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Pixels(picture(section), 32.dp)
                Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                    Text(row.title, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                    if (row.detail.isNotEmpty()) Text(row.detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                row.at?.let { Text(shortWhen(it), fontWeight = FontWeight.Black, fontSize = 15.sp) }
            }
            if (open && row.buttons.isNotEmpty()) Buttons(row.buttons, enabled, onAction, Modifier.padding(top = 4.dp))
        }
    }
}

/** One group of Autopilot, or of Money. The first Money section carries the month's total as its title. */
@Composable
fun JobSection(section: Section, money: Boolean, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    Column(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(bottom = 20.dp)) {
        if (money && section.note == "spent this month") {
            Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                Column(Modifier.padding(16.dp)) {
                    Text("Spent this month", fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(section.title, Modifier.semantics { heading() }, fontSize = 34.sp, fontWeight = FontWeight.Black)
                    val shares = section.rows.mapNotNull { amount(it.detail) }.filter { it > 0f }
                    if (shares.isNotEmpty()) Row(Modifier.padding(top = 12.dp).fillMaxWidth().height(12.dp).clip(RoundedCornerShape(6.dp)), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                        shares.forEachIndexed { i, v -> Box(Modifier.weight(v).fillMaxHeight().background(HUES[i % HUES.size])) }
                    }
                    section.rows.forEachIndexed { i, row ->
                        Row(Modifier.padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.size(8.dp).clip(RoundedCornerShape(4.dp)).background(HUES[i % HUES.size]))
                            Text(row.title, Modifier.weight(1f).padding(start = 8.dp), fontWeight = FontWeight.Bold)
                            Text(row.detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                    Buttons(section.buttons, enabled, onAction, Modifier.padding(top = 8.dp))
                }
            }
            Text("This is what you tell Annie you spent, plus receipts she finds in Gmail. She never sees your bank.", Modifier.padding(top = 10.dp), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            return@Column
        }
        if (section.title.isNotEmpty()) Text(section.title, Modifier.semantics { heading() }, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (section.note.isNotEmpty()) Text(section.note, color = MaterialTheme.colorScheme.onSurfaceVariant)
        section.rows.forEach { Job(it, if (money) "Renewals" else section.title, enabled, onAction) }
        if (section.buttons.isNotEmpty()) Buttons(section.buttons, enabled, onAction, Modifier.padding(top = 8.dp))
    }
}
