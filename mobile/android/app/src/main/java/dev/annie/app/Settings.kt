package dev.annie.app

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
import androidx.compose.material3.Switch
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

/** The mockup's status badge: a dark tag with two ears. */
@Composable
fun EarBadge(text: String, dot: Color? = null, modifier: Modifier = Modifier) {
    val tag = Color(0xFF0D0E11)
    Column(modifier) {
        Canvas(Modifier.padding(start = 10.dp).size(28.dp, 8.dp)) {
            val w = size.width
            val h = size.height
            drawPath(Path().apply { moveTo(0f, h); lineTo(w * 0.14f, 0f); lineTo(w * 0.36f, h); close(); moveTo(w * 0.64f, h); lineTo(w * 0.86f, 0f); lineTo(w, h); close() }, tag)
        }
        Surface(shape = RoundedCornerShape(10.dp), color = tag, contentColor = Color.White) {
            Row(Modifier.padding(horizontal = 12.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
                if (dot != null) Surface(Modifier.padding(end = 7.dp).size(8.dp), shape = RoundedCornerShape(4.dp), color = dot) {}
                Text(text, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
            }
        }
    }
}

private fun preferences(annie: Annie): List<RowData> =
    annie.screens[Screen.INTEGRATIONS]?.sections?.firstOrNull { it.title == "Preferences" }?.rows.orEmpty()

private fun clock(hour: Int) = "${if (hour % 12 == 0) 12 else hour % 12}" to if (hour < 12) "AM" else "PM"

/** Quiet hours as one line from noon to noon, so a night is a single unbroken stretch. */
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
            Switch(on, { on = it; save() }, Modifier.semantics { contentDescription = "Quiet hours" }, enabled = annie.online)
        }
        RangeSlider(range, { range = it; moved = true }, valueRange = 0f..23f, steps = 22, enabled = on && annie.online, onValueChangeFinished = { save() })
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
