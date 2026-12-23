package dev.annie.app

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Card
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.TextStyle
import java.time.temporal.TemporalAdjusters
import java.util.Date
import java.util.Locale

// The parts of a chat card the mockup draws its own way.

private val PAPER_INK = Color(0xFF14161B)
private val EVENT = Color(0xFF5E9CF0)

/** Title, badge, the one big figure. Clear of the object on the corner. */
@Composable
fun CardHead(card: Card, art: Boolean) {
    if (card.title.isEmpty() && card.figure.isEmpty()) return
    val mute = MaterialTheme.colorScheme.onSurfaceVariant
    val clear = if (art) Modifier.padding(end = 130.dp) else Modifier
    val context = LocalContext.current
    val time = card.at?.let { runCatching { DateFormat.getTimeFormat(context).format(Date(Instant.parse(it).toEpochMilli())) }.getOrNull() }
    val figure = time ?: card.figure
    Column(Modifier.heightIn(min = if (art) 92.dp else 0.dp).padding(start = 18.dp, end = 18.dp, top = 18.dp)) {
        if (card.title.isNotEmpty()) Text(card.title, clear.semantics { heading() }, fontSize = 22.sp, lineHeight = 26.sp, letterSpacing = (-0.3).sp, fontWeight = FontWeight.ExtraBold)
        // The letter below says who it is to.
        if (card.meta.isNotEmpty() && card.kind != "email_draft") Text(card.meta, clear, color = mute, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
        if (card.status.isNotEmpty()) EarBadge(card.status, if (card.approval) Color(0xFFFDD663) else null, Modifier.padding(top = 6.dp), MaterialTheme.colorScheme.outlineVariant)
        if (figure.isNotEmpty()) {
            val half = Regex("^(.*?)\\s?([AaPp]\\.?[Mm]\\.?)$").find(figure)
            val size = when { figure.length > 14 -> 30.sp; figure.length > 9 -> 40.sp; else -> 54.sp }
            Text(
                buildAnnotatedString {
                    append(half?.groupValues?.get(1) ?: figure)
                    half?.let { withStyle(SpanStyle(fontSize = size * 0.42f, letterSpacing = 0.sp)) { append(" " + it.groupValues[2].uppercase()) } }
                },
                Modifier.padding(top = 16.dp), fontSize = size, lineHeight = size * 1.05f, letterSpacing = (-1.8).sp, fontWeight = FontWeight.ExtraBold,
            )
        }
        if (card.note.isNotEmpty() && card.kind != "email_detail") Text(card.note, if (figure.isEmpty()) clear.padding(top = 2.dp) else Modifier, color = mute, fontSize = 15.sp, lineHeight = 21.sp, fontWeight = FontWeight.SemiBold)
    }
}

/** The letter itself, on white paper. */
@Composable
fun MailPaper(card: Card) {
    val row = card.rows.firstOrNull() ?: return
    val mute = Color(0xFF5B6270)
    Column(Modifier.padding(top = 14.dp).fillMaxWidth().background(Color(0xFFFFFDF9), RoundedCornerShape(12.dp)).padding(horizontal = 14.dp, vertical = 4.dp)) {
        listOf("To" to card.meta.removePrefix("To "), "Subject" to row.title).forEach { (k, v) ->
            Row(Modifier.padding(vertical = 10.dp)) {
                Text(k, Modifier.width(66.dp), color = mute, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                Text(v, color = PAPER_INK, fontSize = 14.sp, fontWeight = FontWeight.ExtraBold)
            }
            HorizontalDivider(color = PAPER_INK.copy(alpha = 0.1f))
        }
        Text(row.detail, Modifier.padding(vertical = 12.dp), color = PAPER_INK, fontSize = 15.sp, lineHeight = 22.sp, fontWeight = FontWeight.SemiBold)
    }
    Text("Nothing is sent until you tap Send.", Modifier.padding(start = 4.dp, top = 12.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
}

/** What a watched page said before, struck through, and what it says now. */
@Composable
fun WasNow(card: Card) {
    val was = card.rows.firstOrNull { it.title == "Was" }?.detail
    val now = card.rows.firstOrNull { it.title == "Now" }?.detail
    Column(Modifier.padding(top = 10.dp)) {
        was?.let { Text(buildAnnotatedString { append("Was "); withStyle(SpanStyle(textDecoration = TextDecoration.LineThrough)) { append(it) } }, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 15.sp, fontWeight = FontWeight.SemiBold) }
        now?.let { Text("Now $it", fontSize = 24.sp, lineHeight = 30.sp, fontWeight = FontWeight.ExtraBold) }
    }
}

/** The day of an ISO time in this phone's zone. An all-day event has only a date. */
fun dayOf(iso: String?): LocalDate? = iso?.let {
    runCatching { java.time.OffsetDateTime.parse(it).atZoneSameInstant(ZoneId.systemDefault()).toLocalDate() }.getOrNull()
        ?: runCatching { LocalDate.parse(it.take(10)) }.getOrNull()
}

/** The week as a strip with a dot where something is on, then each day with its things. */
@Composable
fun WeekOf(card: Card) {
    if (card.rows.isEmpty()) return
    val days = card.rows.groupBy { dayOf(it.at) }.toSortedMap(compareBy(nullsLast()) { it })
    val today = LocalDate.now()
    val monday = (days.keys.firstOrNull { it != null } ?: today).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
    val mute = MaterialTheme.colorScheme.onSurfaceVariant
    val white = Color(0xFFF4F6F8)
    Row(Modifier.padding(top = 14.dp).fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerHighest, RoundedCornerShape(12.dp)).padding(5.dp)) {
        for (i in 0L..6L) {
            val d = monday.plusDays(i)
            val on = d == today
            Column(Modifier.weight(1f).then(if (on) Modifier.background(white, RoundedCornerShape(8.dp)) else Modifier).padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(d.dayOfWeek.getDisplayName(TextStyle.NARROW, Locale.getDefault()), color = if (on) PAPER_INK else mute, fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Bold)
                Text("${d.dayOfMonth}", color = if (on) PAPER_INK else MaterialTheme.colorScheme.onSurface, fontSize = 18.sp, lineHeight = 22.sp, fontWeight = FontWeight.ExtraBold)
                Row(Modifier.height(5.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) { repeat(minOf(3, days[d]?.size ?: 0)) { Box(Modifier.size(5.dp).background(EVENT)) } }
            }
        }
    }
    days.entries.forEachIndexed { n, (d, rows) ->
        if (n > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        Row(Modifier.padding(vertical = 12.dp)) {
            Column(Modifier.width(50.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                if (d != null) {
                    Text(d.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.getDefault()), fontSize = 13.sp, fontWeight = FontWeight.ExtraBold)
                    Text("${d.dayOfMonth}", Modifier.fillMaxWidth().background(white, RoundedCornerShape(8.dp)), color = PAPER_INK, fontSize = 22.sp, lineHeight = 36.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
                    if (d == today) Text("Today", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
                }
            }
            Column(Modifier.weight(1f).padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                rows.forEach { r ->
                    // The core joins the time and the place with a dot.
                    val parts = r.detail.split(" · ", limit = 2)
                    Row {
                        Text(parts[0], Modifier.width(74.dp), fontSize = 14.sp, fontWeight = FontWeight.ExtraBold)
                        Column(Modifier.weight(1f)) {
                            Text(r.title, fontSize = 15.sp, lineHeight = 19.sp, fontWeight = FontWeight.ExtraBold)
                            parts.getOrNull(1)?.let { Text(it, color = mute, fontSize = 13.sp, fontWeight = FontWeight.SemiBold) }
                        }
                    }
                }
            }
        }
    }
}
