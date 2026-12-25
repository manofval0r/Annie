package dev.annie.app

import androidx.compose.ui.graphics.luminance
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RangeSlider
import androidx.compose.material3.Surface
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt
import uniffi.annie_core.Action
import uniffi.annie_core.Screen
import uniffi.annie_core.Row as RowData

/** The colour of "all is well"; her eyes smile in it. */
val BADGE_OK = Color(0xFF4ADE80)
/** At work on it: her eyes read along. Waiting its turn: they are closed. */
val BADGE_BUSY = Color(0xFF8FB8FF)
val BADGE_OFF = Color(0xFFA8B0B9)

/** Two square eyes that glance about and blink; her state is their colour. */
@Composable
fun BadgeEyes(colour: Color, modifier: Modifier = Modifier.padding(end = 7.dp)) {
    val t = loop(if (colour == BADGE_BUSY) 1600 else 5000)
    Canvas(modifier.size(17.dp, 7.dp)) {
        val u = size.height / 8f
        val shut = t.value in 0.93f..0.97f
        // Busy, she reads: left to right, over and over.
        val look = if (colour == BADGE_BUSY) -2f + 4f * ((t.value * 4).toInt() / 3f) else when { t.value < 0.45f -> 0f; t.value < 0.7f -> 1.5f; else -> -1.5f }
        for (x in listOf(0f, 12f)) {
            if (colour == BADGE_OK) for ((dx, dy) in listOf(0f to 5f, 2f to 3f, 4f to 1f, 6f to 3f, 8f to 5f)) drawRect(colour, Offset((x + dx * 0.8f) * u, dy * u), Size(1.9f * u, 2.6f * u))
            else if (colour == BADGE_OFF || (shut && colour != BADGE_BUSY)) drawRect(colour, Offset(x * u, 4 * u), Size(8 * u, 2 * u))
            else {
                drawRect(colour, Offset(x * u, 0f), Size(8 * u, 8 * u))
                drawRect(Color(0xFF0D0E11), Offset((x + 2.5f + look) * u, 2 * u), Size(3 * u, 5 * u))
            }
        }
    }
}

/** The mockup's status badge: a dark tag with two ears. */
@Composable
fun EarBadge(text: String, dot: Color? = null, modifier: Modifier = Modifier, tag: Color = Color(0xFF0D0E11)) {
    val ink = if (tag.luminance() > 0.5f) Color(0xFF14161B) else Color.White
    // A badge that waits on an answer is worth a longer look.
    Column(modifier.ledge((if (text.contains("OK") || text.startsWith("Waiting")) "ok-" else "tag-") + uniqueKey())) {
        // Her ears, in the same square steps as the rest of her.
        Canvas(Modifier.padding(start = 5.dp).size(36.dp, 8.dp)) {
            val u = size.width / 36f
            for ((i, top) in listOf(2, 0, 2, 4, 6).withIndex()) {
                drawRect(tag, Offset(i * 2 * u, top * u), Size(2 * u + 0.5f, (8 - top) * u + 0.5f))
                drawRect(tag, Offset((34 - i * 2) * u, top * u), Size(2 * u + 0.5f, (8 - top) * u + 0.5f))
            }
        }
        Surface(shape = RoundedCornerShape(4.dp), color = tag, contentColor = ink) {
            Row(Modifier.padding(horizontal = 12.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
                BadgeEyes(dot ?: Color(0xFFF4F6F8))
                Text(text, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
            }
        }
    }
}

private fun preferences(annie: Annie): List<RowData> =
    annie.screens[Screen.INTEGRATIONS]?.sections?.firstOrNull { it.title == "Preferences" }?.rows.orEmpty()

private fun clock(hour: Int) = "${if (hour % 12 == 0) 12 else hour % 12}" to if (hour < 12) "AM" else "PM"

/** Quiet hours as one line from noon to noon, so a night is a single unbroken stretch. */
/** The two ends of the night: the moon where it starts, the sun where it ends. */
@Composable
private fun Orb(night: Boolean) = Canvas(Modifier.size(38.dp)) {
    drawCircle(Color.White)
    val r = size.width * 0.26f
    if (night) {
        drawCircle(Color(0xFF141B3C), r)
        drawCircle(Color.White, r * 0.85f, center + Offset(r * 0.55f, -r * 0.3f))
    } else drawCircle(Color(0xFFF2A93B), r)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun QuietDial(annie: Annie) {
    val form = preferences(annie).firstNotNullOfOrNull { row -> row.buttons.firstNotNullOfOrNull { (it.action as? Action.Form)?.form?.takeIf { f -> f.path.endsWith("quiet-hours") } } }
    Column(Modifier.fillMaxWidth().padding(18.dp)) {
        if (form == null) {
            Text("Quiet hours load when you are online.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            return@Column
        }
        val saved = form.fields.associate { it.key to it.value }
        fun place(key: String, or: Int) = (((saved[key]?.toIntOrNull() ?: or) + 12) % 24).toFloat()
        var on by remember(saved) { mutableStateOf(saved["quietEnabled"] == "true") }
        var range by remember(saved) {
            val a = place("quietStart", 22)
            val b = place("quietEnd", 7)
            mutableStateOf(minOf(a, b)..maxOf(a, b))
        }
        // Until the line is dragged, keep the saved hours: a stretch across noon can't be drawn on it.
        var moved by remember(saved) { mutableStateOf(false) }
        val from = if (moved) (range.start.roundToInt() + 12) % 24 else saved["quietStart"]?.toIntOrNull() ?: 22
        val until = if (moved) (range.endInclusive.roundToInt() + 12) % 24 else saved["quietEnd"]?.toIntOrNull() ?: 7
        fun save() = annie.submit(form, saved + mapOf("quietEnabled" to on.toString(), "quietStart" to from.toString(), "quietEnd" to until.toString()), Screen.INTEGRATIONS) {}
        Row(verticalAlignment = Alignment.Bottom) {
            val (a, am) = clock(from)
            val (b, pm) = clock(until)
            Row(Modifier.weight(1f), verticalAlignment = Alignment.Bottom) {
                Text(a, fontSize = 34.sp, fontWeight = FontWeight.Black)
                Text("$am to ", Modifier.padding(start = 2.dp, bottom = 6.dp), fontSize = 13.sp, fontWeight = FontWeight.ExtraBold)
                Text(b, fontSize = 34.sp, fontWeight = FontWeight.Black)
                Text(pm, Modifier.padding(start = 2.dp, bottom = 6.dp), fontSize = 13.sp, fontWeight = FontWeight.ExtraBold)
            }
            CatSwitch(on, { on = it; save() }, Modifier.semantics { contentDescription = "Quiet hours" }, enabled = annie.online)
        }
        RangeSlider(
            range, { range = it; moved = true }, Modifier.padding(top = 10.dp), valueRange = 0f..23f, steps = 22, enabled = on && annie.online, onValueChangeFinished = { save() },
            startThumb = { Orb(night = true) }, endThumb = { Orb(night = false) },
            track = { state ->
                val rest = MaterialTheme.colorScheme.outlineVariant
                Canvas(Modifier.fillMaxWidth().height(30.dp)) {
                    val a = size.width * state.activeRangeStart / 23f
                    val b = size.width * state.activeRangeEnd / 23f
                    for (h in 0..23) {
                        val x = size.width * h / 23f
                        val tall = if (h % 6 == 0) 22.dp.toPx() else 12.dp.toPx()
                        drawRect(rest, Offset(x - 1.dp.toPx(), (size.height - tall) / 2), Size(2.dp.toPx(), tall))
                    }
                    if (b > a) drawRoundRect(Brush.horizontalGradient(listOf(Color(0xFF0B1430), Color(0xFF3B2A63), Color(0xFFC0604F)), a, b), Offset(a, 0f), Size(b - a, size.height), CornerRadius(size.height / 2), alpha = if (on) 1f else 0.35f)
                }
            },
        )
        Row(Modifier.fillMaxWidth()) {
            listOf("Noon", "6 PM", "Midnight", "6 AM", "11 AM").forEachIndexed { i, label ->
                if (i > 0) Box(Modifier.weight(1f).height(1.dp).width(1.dp))
                Text(label, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold)
            }
        }
    }
}

/** What goes into the daily brief: filled is in, outlined is left out. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BriefChips(annie: Annie) {
    val rows = preferences(annie).filter { it.title.endsWith(" in your daily brief") }
    Column(Modifier.fillMaxWidth().padding(18.dp)) {
        Text(if (rows.isEmpty()) "Your brief loads when you are online." else "What she puts in your brief", color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        FlowRow(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            rows.forEach { row ->
                val call = row.buttons.firstOrNull()?.action as? Action.Call ?: return@forEach
                Pill(row.title.removeSuffix(" in your daily brief"), row.detail == "Shown") { if (annie.online) annie.perform(call, Screen.INTEGRATIONS) }
            }
        }
    }
}
