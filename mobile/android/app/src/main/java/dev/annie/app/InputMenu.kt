package dev.annie.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import uniffi.annie_core.Shortcut
import uniffi.annie_core.Tag

/** One selectable line in the menu. */
sealed interface MenuRow {
    data class Cmd(val s: Shortcut) : MenuRow
    data class Hash(val t: Tag) : MenuRow
    data class More(val count: Int) : MenuRow
}

/** What is open: its rows, the headings above some of them (row index to text), and a title. */
data class Menu(val rows: List<MenuRow>, val heads: Map<Int, String>, val title: String, val slash: Boolean)

/** Which character opened the menu, what was typed after it, and where the `#` word starts. */
data class Trigger(val slash: Boolean, val query: String, val start: Int)

object InputMenu {
    private val cmdGroups = listOf("Today", "Get done", "Memory", "Control Annie")
    private val families = listOf("when", "send", "answer", "repeat", "place", "private")

    private val slashRe = Regex("^/([a-z0-9_-]*)$", RegexOption.IGNORE_CASE)
    private val hashRe = Regex("(^|\\s)#([a-z0-9_-]*)$", RegexOption.IGNORE_CASE)

    /** `/` opens shortcuts only as the first character and only when no shortcut chip is set; `#` opens tags at the start or after a space. */
    fun trigger(text: String, hasCmd: Boolean): Trigger? {
        if (!hasCmd) slashRe.find(text)?.let { return Trigger(true, it.groupValues[1].lowercase(), 0) }
        hashRe.find(text)?.let { val q = it.groupValues[2].lowercase(); return Trigger(false, q, text.length - q.length - 1) }
        return null
    }

    /** Names that start with what you typed, then names that contain it, then (from 3 letters) descriptions. At most 6. */
    fun <T> rank(all: List<T>, q: String, name: (T) -> String, desc: (T) -> String): List<T> {
        val a = all.filter { name(it).startsWith(q) }
        val b = all.filter { it !in a && name(it).contains(q) }
        val c = if (q.length >= 3) all.filter { it !in a && it !in b && desc(it).lowercase().contains(q) } else emptyList()
        return (a + b + c).take(6)
    }

    fun slash(all: List<Shortcut>, q: String, expanded: Boolean): Menu {
        if (q.isNotEmpty()) return Menu(rank(all, q, { it.command }, { it.description }).map { MenuRow.Cmd(it) }, emptyMap(), "Do something", true)
        if (expanded) {
            val rows = ArrayList<MenuRow>(); val heads = HashMap<Int, String>()
            for (g in cmdGroups) {
                val inG = all.filter { it.group == g }
                if (inG.isEmpty()) continue
                heads[rows.size] = g
                inG.forEach { rows += MenuRow.Cmd(it) }
            }
            return Menu(rows, heads, "Do something", true)
        }
        val pins = all.filter { it.pinned }
        return Menu(pins.map { MenuRow.Cmd(it) } + MenuRow.More(all.size - pins.size), emptyMap(), "Do something", true)
    }

    /** The tag board: every tag that does something here, grouped by the question it answers. */
    fun hash(all: List<Tag>, taken: List<String>, q: String, cmd: Shortcut?): Menu {
        val free = all.filter { it.live && it.tag !in taken && (cmd == null || it.family in cmd.takes) }
        val title = "Change how this goes"
        if (q.isNotEmpty()) return Menu(rank(free, q, { it.tag }, { it.description }).map { MenuRow.Hash(it) }, emptyMap(), title, false)
        val rows = ArrayList<MenuRow>(); val heads = HashMap<Int, String>()
        for (f in families) {
            val inF = free.filter { it.family == f }
            if (inF.isEmpty()) continue
            heads[rows.size] = inF.first().group
            inF.forEach { rows += MenuRow.Hash(it) }
        }
        return Menu(rows, heads, title, false)
    }

    /** Adds a tag, replacing whatever it cannot sit beside. */
    fun addTag(taken: List<String>, tag: Tag, all: List<Tag>): List<String> = taken.filter { name ->
        val other = all.firstOrNull { it.tag == name }
        name != tag.tag && (other == null || !((tag.onePerFamily && other.family == tag.family) || (tag.excludes.isNotEmpty() && other.excludes == tag.excludes)))
    } + tag.tag

    /** The tags that still mean something once this command is chosen. */
    fun keepTaken(taken: List<String>, cmd: Shortcut, all: List<Tag>): List<String> =
        taken.filter { name -> all.firstOrNull { it.tag == name }?.let { it.family in cmd.takes } ?: true }

    /** The sentence under the bar: what will happen if this is sent. */
    fun willDo(cmd: Shortcut?, tags: List<Tag>): String {
        if (cmd == null && tags.isEmpty()) return ""
        val head = cmd?.will ?: "Answer you"
        val all = listOf(head.replaceFirstChar { it.lowercase() }) + tags.map { it.will }
        return "I\u2019ll " + (if (all.size > 1) all.dropLast(1).joinToString(", ") + " and " + all.last() else all[0]) + "."
    }

    /** What Annie receives: `/remind #urgent call Tobi at 5`. */
    fun compose(cmd: String?, tags: List<String>, body: String): String =
        listOfNotNull(cmd?.let { "/$it" }, tags.takeIf { it.isNotEmpty() }?.joinToString(" ") { "#$it" }, body.trim().takeIf { it.isNotEmpty() }).joinToString(" ")

    /** Red for now, blue send-to, purple answers, orange repeat and places, grey the rest. */
    fun tone(t: Tag): String = when {
        t.tag == "now" -> "err"
        t.family == "send" -> "work"
        t.family == "answer" -> "fam"
        t.family == "repeat" || t.family == "place" -> "home"
        else -> "mute"
    }
    fun groupTone(g: String): String = when (g) { "Get done" -> "work"; "Today" -> "home"; "Memory" -> "fam"; else -> "mute" }
}

@Composable
private fun toneColor(tone: String): Color {
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    return when (tone) {
        "err" -> MaterialTheme.colorScheme.error
        "work" -> if (dark) Color(0xFF8FB8FF) else Color(0xFF245FCB)
        "home" -> if (dark) Color(0xFFFFB27A) else Color(0xFFA04A10)
        "fam" -> if (dark) Color(0xFFC4A8FF) else Color(0xFF6B3FC4)
        else -> MaterialTheme.colorScheme.onSurfaceVariant
    }
}

/** The menu card above the bar. Rows are 56 dp; tapping one never takes focus from the text field. */
@Composable
fun MenuCard(menu: Menu, query: String, onPick: (MenuRow) -> Unit, modifier: Modifier = Modifier, none: String? = null) {
    Surface(modifier.fillMaxWidth().padding(bottom = 8.dp), shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, tonalElevation = 2.dp) {
        Column(Modifier.heightIn(max = 380.dp).verticalScroll(rememberScrollState()).padding(6.dp)) {
            Row(Modifier.padding(start = 12.dp, top = 8.dp, bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(if (menu.slash) "/" else "#", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Black)
                Text(menu.title, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (menu.rows.isEmpty()) Text(
                none ?: "No ${if (menu.slash) "command" else "tag"} called \"$query\". Keep typing to ask Annie directly.",
                Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (!menu.slash) TagBoard(menu, onPick)
            else menu.rows.forEachIndexed { i, row ->
                menu.heads[i]?.let { Text(it, Modifier.padding(start = 12.dp, top = 12.dp, bottom = 4.dp), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                when (row) {
                    is MenuRow.More -> Box(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button) { onPick(row) },
                        contentAlignment = Alignment.Center,
                    ) { Text("${row.count} more commands", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    is MenuRow.Cmd -> MenuLine(MenuIcons.of(row.s.command), "/" + row.s.command, row.s.description, InputMenu.groupTone(row.s.group), if (row.s.runsNow) "runs now" else null) { onPick(row) }
                    is MenuRow.Hash -> Unit // tags are drawn as a board
                }
            }
        }
    }
}

/** Tags as pills under the question each group answers. A long press is not needed: the words are plain. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TagBoard(menu: Menu, onPick: (MenuRow) -> Unit) {
    val starts = menu.heads.keys.sorted().ifEmpty { listOf(0) }
    starts.forEachIndexed { n, from ->
        menu.heads[from]?.let { Text(it, Modifier.padding(start = 12.dp, top = 8.dp, bottom = 2.dp), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        FlowRow(Modifier.fillMaxWidth().padding(horizontal = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            menu.rows.subList(from, starts.getOrElse(n + 1) { menu.rows.size }).filterIsInstance<MenuRow.Hash>().forEach { row ->
                val c = toneColor(InputMenu.tone(row.t))
                Box(
                    Modifier.heightIn(min = 44.dp).clip(CircleShape).clickable(role = Role.Button) { onPick(row) }
                        .semantics { contentDescription = "#${row.t.tag}: ${row.t.description}" }.padding(horizontal = 14.dp),
                    contentAlignment = Alignment.Center,
                ) { Text("#${row.t.tag}", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.ExtraBold, color = c) }
            }
        }
    }
}

@Composable
private fun MenuLine(icon: ImageVector, name: String, desc: String, tone: String, note: String?, onClick: () -> Unit) {
    val c = toneColor(tone)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(42.dp), contentAlignment = Alignment.Center) { Icon(icon, null, Modifier.size(22.dp), tint = c) }
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
            Text(desc, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (note != null) Text(note, Modifier.padding(end = 4.dp), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** A chip in the bar. The whole chip is a 44 dp tall tap target; tapping it removes it. */
@Composable
fun BarChip(label: String, tone: String?, onRemove: () -> Unit) {
    val c = if (tone == null) MaterialTheme.colorScheme.onPrimary else toneColor(tone)
    val bg = if (tone == null) MaterialTheme.colorScheme.primary else c.copy(alpha = 0.18f)
    Row(
        Modifier.heightIn(min = 44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onRemove).semantics { contentDescription = "Remove $label" }.background(bg).padding(start = 14.dp, end = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Text(label, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.ExtraBold, color = c)
        Icon(Icons.Close, null, Modifier.size(16.dp), tint = c)
    }
}

@Composable
fun BarChips(chips: List<Triple<String, String?, () -> Unit>>) {
    Row(Modifier.horizontalScroll(rememberScrollState()).padding(start = 14.dp, top = 6.dp, end = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        chips.forEach { (label, tone, remove) -> BarChip(label, tone, remove) }
    }
}
