package dev.annie.app

import androidx.compose.ui.geometry.Offset
import androidx.compose.foundation.Canvas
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
import androidx.compose.ui.graphics.Brush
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
    Surface(Modifier.fillMaxWidth().padding(top = 8.dp).ledge("job-$section-${row.title}"), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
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

/** The mockup's filter pill: filled when it is the one showing. */
@Composable
fun Pill(label: String, on: Boolean, count: Int = 0, pick: () -> Unit) {
    Surface(pick, Modifier.padding(vertical = 4.dp).ledge("pill-$label").heightIn(min = 44.dp), shape = RoundedCornerShape(22.dp), color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant) {
        Box(Modifier.padding(horizontal = 16.dp), contentAlignment = Alignment.Center) { Text(if (count > 0) "$label  $count" else label, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp) }
    }
}

/** How much is running and what comes next, over an evening field with a low sun. */
@Composable
fun RunningHero(sections: List<Section>) {
    val rows = sections.flatMap { it.rows }
    val next = rows.filter { r -> r.at?.let { runCatching { Instant.parse(it).isAfter(Instant.now()) }.getOrDefault(false) } == true }.minByOrNull { it.at.orEmpty() }
    Box(
        Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(bottom = 20.dp).ledge("hero").clip(RoundedCornerShape(Corner.card))
            .background(Brush.verticalGradient(listOf(Color(0xFF3B2A63), Color(0xFFC0604F), Color(0xFFE9A24A), Color(0xFF5A4A22), Color(0xFF2A2714)))),
    ) {
        // Evening: the sun settles and lifts, fireflies come and go.
        val t = loop(8000)
        Canvas(Modifier.matchParentSize()) {
            val u = 1.dp.toPx()
            val swell = kotlin.math.sin(t.value * 2 * Math.PI).toFloat()
            drawCircle(Color(0x33FFE3A3), (25 + 4 * swell) * u, Offset(size.width - 87 * u, (52 + 4 * swell) * u))
            drawCircle(Color(0xFFFFE3A3), 17 * u, Offset(size.width - 87 * u, (52 + 4 * swell) * u))
            for (i in 0 until 7) {
                val at = (t.value + i * 0.143f) % 1f
                val glow = kotlin.math.sin(at * Math.PI).toFloat()
                drawCircle(Color(0xFFFFF1B8).copy(alpha = glow), 2 * u, Offset(size.width * (0.08f + 0.13f * i) + 8 * u * swell, size.height - (10 + 46 * at + (i % 3) * 8) * u))
            }
        }
        Box(Modifier.align(Alignment.BottomEnd).padding(end = 12.dp)) { StillAnnie(96.dp, alone = false) }
        Column(Modifier.heightIn(min = 160.dp).padding(16.dp)) {
            Text(when (rows.size) { 0 -> "Nothing running yet"; 1 -> "1 thing running"; else -> "${rows.size} things running" }, Modifier.semantics { heading() }, fontSize = 26.sp, fontWeight = FontWeight.Black, color = Color.White)
            next?.let { Text("Next, ${it.title}", Modifier.widthIn(max = 220.dp), fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = Color.White) }
        }
    }
}

private fun daysUntil(iso: String?): Long = runCatching {
    java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), Instant.parse(iso).atZone(ZoneId.systemDefault()).toLocalDate())
}.getOrDefault(0L)

/** What a group says about itself, in her eyes' colour. */
private fun say(section: Section): Pair<String, Color?>? = when {
    section.title.startsWith("Waiting") || section.title.startsWith("Plans") -> "Waiting for your answer" to Color(0xFFF2A93B)
    section.title == "Watching" -> "On the lookout" to Color(0xFF8FB8FF)
    section.title == "Automations" -> "Runs by itself" to Color(0xFF4ADE80)
    section.title == "Reminders" -> "Keeping time" to null
    else -> null
}

/** The mockup's countdown tile: the days left, large, over ten pips that run out. */
@Composable
private fun Countdown(row: RowData, hue: Color, enabled: (Action) -> Boolean, onAction: (Action) -> Unit, modifier: Modifier) {
    var open by rememberSaveable("count", row.title) { mutableStateOf(false) }
    val days = daysUntil(row.at)
    Surface({ open = !open }, modifier.ledge("count-${row.title}"), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(14.dp)) {
            Text("$days", fontSize = 46.sp, lineHeight = 48.sp, fontWeight = FontWeight.Black, color = hue)
            Text("days", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(row.title, Modifier.padding(top = 6.dp), fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, maxLines = 2)
            row.at?.let { Text(shortWhen(it), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            Row(Modifier.padding(top = 10.dp).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                val left = (days * 10 / 14).toInt().coerceIn(1, 10)
                for (i in 0 until 10) Box(Modifier.weight(1f).height(5.dp).clip(RoundedCornerShape(3.dp)).background(if (i < left) hue else MaterialTheme.colorScheme.outlineVariant))
            }
            if (open && row.buttons.isNotEmpty()) Buttons(row.buttons, enabled, onAction, Modifier.padding(top = 6.dp))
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
        if (section.title.isNotEmpty()) Text(section.title, Modifier.padding(start = 8.dp).semantics { heading() }, fontSize = 19.sp, fontWeight = FontWeight.ExtraBold)
        if (section.note.isNotEmpty()) Text(section.note, Modifier.padding(start = 8.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (!money && section.rows.isNotEmpty()) say(section)?.let { (text, colour) -> EarBadge(text, colour, Modifier.padding(start = 8.dp, top = 6.dp)) }
        // Things with a day ahead of them count down, two to a line; the rest are cards.
        val name = if (money) "Renewals" else section.title
        val (counting, cards) = section.rows.partition { name == "Reminders" && daysUntil(it.at) >= 2 }
        cards.forEach { Job(it, name, enabled, onAction) }
        counting.chunked(2).forEach { pair ->
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                pair.forEachIndexed { i, row -> Countdown(row, HUES[(counting.indexOf(row)) % HUES.size], enabled, onAction, Modifier.weight(1f)) }
                if (pair.size == 1) Box(Modifier.weight(1f))
            }
        }
        if (section.buttons.isNotEmpty()) Buttons(section.buttons, enabled, onAction, Modifier.padding(top = 8.dp))
    }
}
