package dev.annie.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

/** A "/" shortcut. The same list as docs/mobile/commands.json and GET /api/commands. */
data class Shortcut(val command: String, val description: String, val group: String, val args: String?, val pinned: Boolean, val runsNow: Boolean, val screenAction: Boolean = false)

/** A "#" tag: it changes how or where Annie answers, or what she looks at. */
data class Tag(val tag: String, val description: String, val group: String, val pinned: Boolean, val live: Boolean = true)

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
    val builtinShortcuts = listOf(
    Shortcut("brief", "Today at a glance", "Check", null, true, true),
    Shortcut("remind", "Set a reminder", "Plan", "what and when", true, false),
    Shortcut("cal", "Your calendar", "Check", "today, week or month", true, false),
    Shortcut("mail", "Your inbox, or search it", "Check", "what to find", true, false),
    Shortcut("watch", "Tell me when a page changes", "Plan", "a web address", true, false),
    Shortcut("automate", "Do something on repeat", "Plan", "what, and how often", false, false),
    Shortcut("ask-friend", "Plan with a friend’s Annie", "Plan", "friend and plan", false, false),
    Shortcut("browse", "Read a web page", "Plan", "a web address", false, false),
    Shortcut("autopilot", "What I’m watching for you", "Check", null, false, true),
    Shortcut("subs", "Subscriptions and costs", "Check", null, false, true),
    Shortcut("recall", "Find a saved note", "Check", "what to find", false, false),
    Shortcut("remember", "Keep a note", "Annie", "the note", false, false),
    Shortcut("quiet", "Quiet hours on or off", "Annie", "on or off", false, false),
    Shortcut("cat", "Play with the cat", "Annie", "nap or zoomies", false, false),
    Shortcut("clean", "Clear the screen", "Annie", null, false, false, screenAction = true),
    Shortcut("stop", "Stop what I’m doing", "Annie", null, false, true),
    )
    val builtinTags = listOf(
    Tag("urgent", "Tell me now, even in quiet hours", "How urgent", true, live = false),
    Tag("quiet", "Save it for the morning brief", "How urgent", true, live = false),
    Tag("telegram", "Answer me on Telegram", "Send it by", true),
    Tag("email", "Write it as an email", "Send it by", true),
    Tag("push", "Answer as a notification", "Send it by", false),
    Tag("discord", "Answer on Discord", "Send it by", false),
    Tag("calendar", "Only look in my calendar", "Only look in", false, live = false),
    Tag("gmail", "Only look in my mail", "Only look in", false, live = false),
    Tag("autopilot", "Only look at what I’m watching", "Only look in", false, live = false),
    Tag("home", "Your saved place: Home", "Where", true, live = false),
    Tag("school", "Your saved place: School", "Where", false, live = false),
    )
    private val cmdGroups = listOf("Plan", "Check", "Annie")
    private val tagGroups = listOf("How urgent", "Where", "Send it by", "Only look in", "Friends")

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
        if (q.isNotEmpty()) return Menu(rank(all, q, { it.command }, { it.description }).map { MenuRow.Cmd(it) }, emptyMap(), "Shortcuts", true)
        if (expanded) {
            val rows = ArrayList<MenuRow>(); val heads = HashMap<Int, String>()
            for (g in cmdGroups) {
                val inG = all.filter { it.group == g }
                if (inG.isEmpty()) continue
                heads[rows.size] = g
                inG.forEach { rows += MenuRow.Cmd(it) }
            }
            return Menu(rows, heads, "All shortcuts", true)
        }
        val pins = all.filter { it.pinned }
        return Menu(pins.map { MenuRow.Cmd(it) } + MenuRow.More(all.size - pins.size), emptyMap(), "Shortcuts", true)
    }

    fun hash(all: List<Tag>, taken: List<String>, q: String, expanded: Boolean): Menu {
        val free = all.filter { it.live && it.tag !in taken }
        val title = "Send it by"
        if (q.isNotEmpty()) return Menu(rank(free, q, { it.tag }, { it.description }).map { MenuRow.Hash(it) }, emptyMap(), title, false)
        if (expanded) {
            val rows = ArrayList<MenuRow>(); val heads = HashMap<Int, String>()
            for (g in tagGroups) {
                val inG = free.filter { it.group == g }
                if (inG.isEmpty()) continue
                heads[rows.size] = g
                inG.forEach { rows += MenuRow.Hash(it) }
            }
            return Menu(rows, heads, "All tags", false)
        }
        val pins = if (free.size <= 5) free else free.filter { it.pinned }.take(5)
        val rest = free.size - pins.size
        return Menu(pins.map { MenuRow.Hash(it) } + (if (rest > 0) listOf(MenuRow.More(rest)) else emptyList()), emptyMap(), title, false)
    }

    /** What Annie receives: `/remind #urgent call Tobi at 5`. */
    fun compose(cmd: String?, tags: List<String>, body: String): String =
        listOfNotNull(cmd?.let { "/$it" }, tags.takeIf { it.isNotEmpty() }?.joinToString(" ") { "#$it" }, body.trim().takeIf { it.isNotEmpty() }).joinToString(" ")

    /** Red urgent, blue send-by, orange places, purple friends, grey the rest. */
    fun tone(t: Tag): String = when {
        t.tag == "urgent" -> "err"
        t.group == "Send it by" -> "work"
        t.group == "Where" -> "home"
        t.group == "Friends" -> "fam"
        else -> "mute"
    }
    fun groupTone(g: String): String = when (g) { "Plan" -> "work"; "Check" -> "home"; else -> "fam" }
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
fun MenuCard(menu: Menu, query: String, onPick: (MenuRow) -> Unit, modifier: Modifier = Modifier) {
    Surface(modifier.fillMaxWidth().padding(bottom = 8.dp), shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, tonalElevation = 2.dp) {
        Column(Modifier.heightIn(max = 380.dp).verticalScroll(rememberScrollState()).padding(6.dp)) {
            Text(menu.title, Modifier.padding(start = 12.dp, top = 8.dp, bottom = 4.dp), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (menu.rows.isEmpty()) Text(
                "Nothing called \"$query\". Keep typing and I will send it as you wrote it.",
                Modifier.padding(12.dp), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            menu.rows.forEachIndexed { i, row ->
                menu.heads[i]?.let { Text(it, Modifier.padding(start = 12.dp, top = 12.dp, bottom = 4.dp), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                when (row) {
                    is MenuRow.More -> Box(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button) { onPick(row) },
                        contentAlignment = Alignment.Center,
                    ) { Text("${row.count} more " + if (menu.slash) "shortcuts" else "tags", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                    is MenuRow.Cmd -> MenuLine("/", "/" + row.s.command, row.s.description, InputMenu.groupTone(row.s.group), if (row.s.runsNow) "runs now" else null) { onPick(row) }
                    is MenuRow.Hash -> MenuLine("#", row.t.tag, row.t.description, InputMenu.tone(row.t), null) { onPick(row) }
                }
            }
        }
    }
}

@Composable
private fun MenuLine(glyph: String, name: String, desc: String, tone: String, note: String?, onClick: () -> Unit) {
    val c = toneColor(tone)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(10.dp)).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(42.dp).clip(RoundedCornerShape(10.dp)).background(c.copy(alpha = 0.18f)), contentAlignment = Alignment.Center) {
            Text(glyph, style = MaterialTheme.typography.titleLarge, color = c, fontWeight = FontWeight.Black)
        }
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
