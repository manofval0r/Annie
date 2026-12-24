package dev.annie.app

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Action
import uniffi.annie_core.Button
import uniffi.annie_core.Card
import uniffi.annie_core.Row as RowData

// Search results and emails read as part of the answer: no box, no picture, no title of their own.

fun isQuiet(card: Card) = card.kind == "search" || card.kind == "emails" || card.kind == "email_detail"

@Composable
fun QuietCard(card: Card, enabled: (Action) -> Boolean, onAction: (Action) -> Unit, modifier: Modifier = Modifier) {
    if (card.rows.isEmpty() && card.kind != "email_detail") return      // the answer has already said so
    Column(modifier.fillMaxWidth().animateContentSize()) {
        when (card.kind) {
            "search" -> Sources(card.rows, enabled, onAction)
            "emails" -> Emails(card, enabled, onAction)
            else -> OpenEmail(card, enabled, onAction)
        }
    }
}

@Composable
private fun mute() = MaterialTheme.colorScheme.onSurfaceVariant

/** A line of plain words that does something. */
@Composable
private fun Word(text: String, enabled: Boolean = true, onClick: () -> Unit) =
    Text(text, Modifier.clickable(enabled, role = Role.Button, onClick = onClick).heightIn(min = 48.dp).padding(vertical = 14.dp), color = mute(), fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.Bold)

/** Where the answer came from: three sites, "+2", and the whole list on a tap. */
@Composable
private fun Sources(rows: List<RowData>, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    // The core puts the site first, then what the page says.
    val sites = rows.map { it.detail.substringBefore(" · ").removePrefix("www.") }.filter { it.isNotEmpty() }.distinct()
    if (sites.isEmpty()) return
    Row(
        Modifier.clickable(onClickLabel = if (open) "Hide sources" else "Show all sources") { open = !open }.heightIn(min = 48.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        sites.take(3).forEach { site ->
            Row(Modifier.weight(1f, fill = false).background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape).padding(horizontal = 10.dp, vertical = 5.dp)) {
                Text(site.take(1).uppercase(), Modifier.padding(end = 5.dp).clearAndSetSemantics {}, fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.Black)
                Text(site, color = mute(), fontSize = 13.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        if (sites.size > 3) Text("+${sites.size - 3}", color = mute(), fontSize = 13.sp, fontWeight = FontWeight.ExtraBold)
    }
    if (open) rows.forEachIndexed { i, r ->
        if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        val page = r.buttons.firstOrNull { it.action is Action.Open }
        val read = r.buttons.firstOrNull { it.action is Action.Send }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).clickable(page != null) { page?.let { onAction(it.action) } }.heightIn(min = 48.dp).padding(vertical = 9.dp)) {
                Text(r.title, fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(r.detail.substringBefore(" · "), color = mute(), fontSize = 13.sp, lineHeight = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            read?.let { b -> Row(Modifier.padding(start = 14.dp)) { Word(b.label, enabled(b.action)) { onAction(b.action) } } }
        }
    }
}

@Composable
private fun Emails(card: Card, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    var all by rememberSaveable { mutableStateOf(false) }
    Text(card.title, Modifier.semantics { heading() }, color = mute(), fontSize = 14.sp, fontWeight = FontWeight.ExtraBold)
    (if (all) card.rows else card.rows.take(3)).forEachIndexed { i, r ->
        if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        val open = r.buttons.firstOrNull()
        // The core gives the subject as the title, and who and when on two lines.
        val (from, date) = r.detail.split("\n", limit = 2).let { it[0] to it.getOrElse(1) { "" } }
        Column(Modifier.fillMaxWidth().clickable(open != null && enabled(open.action), onClickLabel = "Open email") { open?.let { onAction(it.action) } }.padding(vertical = 8.dp)) {
            Row {
                Text(from, Modifier.weight(1f).alignByBaseline(), fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.ExtraBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (date.isNotEmpty()) Text(date, Modifier.padding(start = 10.dp).alignByBaseline(), color = mute(), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
            }
            Text(r.title, color = mute(), fontSize = 14.sp, lineHeight = 20.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
    if (!all && card.rows.size > 3) Word("Show all ${card.rows.size}") { all = true }
}

@Composable
private fun OpenEmail(card: Card, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    Text(card.title, Modifier.semantics { heading() }, fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.ExtraBold)
    if (card.meta.isNotEmpty()) Text(card.meta, color = mute(), fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
    if (card.note.isNotEmpty()) {
        Text(card.note, Modifier.padding(top = 6.dp), fontSize = 15.sp, lineHeight = 22.sp, maxLines = if (open) Int.MAX_VALUE else 3, overflow = TextOverflow.Ellipsis)
        Word(if (open) "Less" else "Read the email") { open = !open }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
        card.buttons.forEach { b: Button -> Word(b.label, enabled(b.action)) { onAction(b.action) } }
    }
}

private val JOBS = mapOf("Commute" to "Time to go", "Cron routine" to "Repeating task", "Condition watch" to "Alert", "Agent task" to "Task for Annie", "Webhook routine" to "Webhook")

/** The server often names an automation with the start of the request, which is already on screen. The web does the same (cardWords.ts). */
fun named(card: Card, asked: String?): Card {
    if (card.kind != "automation") return card
    fun plain(s: String) = s.lowercase().replace(Regex("\\s+"), " ").trim()
    val name = if (card.title.isNotEmpty() && asked?.let { plain(it).startsWith(plain(card.title)) } != true) card.title else JOBS[card.meta] ?: card.meta
    return card.copy(title = name, meta = "")
}
