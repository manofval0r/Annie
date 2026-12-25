package dev.annie.app

import androidx.compose.ui.graphics.luminance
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.currentCompositeKeyHash
import uniffi.annie_core.Action
import uniffi.annie_core.Section
import uniffi.annie_core.Row as RowData

private class Tile(val key: String, val name: String, val line: String, val on: Boolean, val art: Int, val colour: Color, val ink: Color = Color.White, val sheet: Section)

private val NIGHT = Color(0xFF101820)

/** The core says a service is connected by offering to disconnect it (Google: to reconnect). */
private fun connected(row: RowData) = row.buttons.any { it.label == "Disconnect" || it.label == "Reconnect" }

private fun tile(row: RowData): Tile {
    val sheet = Section(row.title, row.detail, emptyList(), row.buttons)
    fun of(name: String, art: Int, colour: Color, ink: Color = Color.White) = Tile(row.title, name, row.detail, connected(row), art, colour, ink, sheet)
    return when (row.title) {
        "Google" -> of("Google", R.drawable.svc_google, Color(0xFF1C4587))
        "GitHub" -> of("GitHub", R.drawable.svc_github, NIGHT)
        "Discord" -> of("Discord", R.drawable.svc_discord, Color(0xFF454FBF))
        "Treg" -> of("Treg", R.drawable.svc_treg, Color(0xFF8A5A0B))
        else -> of("Apple Calendar", R.drawable.svc_calendar, Color(0xFFF1E7D8), Color(0xFF1B1E26))
    }
}

private val BUILT_COLOURS = listOf(0xFFB4540A, 0xFF5B3A8E, 0xFF0F5E73, 0xFF2F5D9E, 0xFF9B2C48, 0xFF7A4A2B, 0xFF1F6B45, 0xFF3D4652, 0xFF4E6B1F, 0xFF8A3B2A, 0xFF6D3A6E, 0xFF17433A).map { Color(it) }

/**
 * Integrations as the mockup draws it: a wall of flush blocks, each in its own colour whether or not it is
 * connected, then what she can already do, then talking to her elsewhere, places and preferences.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun IntegrationsWall(sections: List<Section>, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    var open by rememberSaveable { mutableStateOf("") }
    fun find(start: String) = sections.firstOrNull { it.title.startsWith(start) }
    val tools = find("Tool servers")
    val friends = find("Friends")
    val tiles = find("Services")?.rows.orEmpty().map(::tile) + listOfNotNull(
        tools?.let { Tile("tools", "Tool servers", if (it.rows.isEmpty()) "Add your own" else "${it.rows.size} added", it.rows.isNotEmpty(), R.drawable.svc_tools, Color(0xFF17433A), sheet = it) },
        friends?.let { Tile("friends", "Friends’ Annies", if (it.rows.isEmpty()) "Plan together" else it.rows.joinToString(limit = 2) { r -> r.title }, it.rows.isNotEmpty(), R.drawable.svc_friends, Color(0xFF8A3B2A), sheet = it) },
    )
    Column(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        // Edge to edge: the blocks are the screen.
        Column {
            // Google across the top, the rest in pairs.
            (tiles.take(1).map { listOf(it) } + tiles.drop(1).chunked(2)).forEach { pair ->
                Row { pair.forEach { t -> Block(t, pair.size == 1, Modifier.weight(1f)) { open = t.key } } }
            }
            find("Already built in")?.let { built ->
                Text("Already built in. Tap one to try it.", Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceContainerHigh).padding(horizontal = 16.dp, vertical = 12.dp).semantics { heading() }, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                built.rows.withIndex().chunked(2).forEach { pair ->
                    Row(Modifier.height(IntrinsicSize.Min)) {
                        pair.forEach { (i, row) ->
                            val action = row.buttons.firstOrNull()?.action
                            Surface({ action?.let(onAction) }, Modifier.weight(1f).fillMaxHeight(), enabled = action != null && enabled(action), shape = RoundedCornerShape(0.dp), color = BUILT_COLOURS[i % BUILT_COLOURS.size], contentColor = Color.White) {
                                Box(Modifier.heightIn(min = 140.dp)) {
                                    BuiltArt(row.title, Modifier.align(Alignment.BottomEnd).padding(end = 6.dp, bottom = 4.dp))
                                    Column(Modifier.padding(14.dp)) {
                                        Text(row.title, fontWeight = FontWeight.Black, fontSize = 17.sp)
                                        Text(row.detail, Modifier.padding(top = 2.dp), fontSize = 12.sp, color = Color.White.copy(alpha = 0.85f))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        find("Linked chats")?.let { chats ->
            val linked = { name: String -> chats.rows.firstOrNull { it.title.equals(name, true) } }
            Title("Talk to Annie elsewhere")
            Row(Modifier.padding(horizontal = 10.dp).height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("Telegram" to "Same Annie, same memory", "Discord" to "In your DMs or a server").forEach { (name, line) ->
                    Surface(Modifier.weight(1f).fillMaxHeight().ledge("link-$name"), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                        Column(Modifier.padding(10.dp)) {
                            LinkArt(name == "Discord")
                            Text(name, Modifier.padding(top = 10.dp, start = 4.dp), fontWeight = FontWeight.Black, fontSize = 18.sp)
                            Text(line, Modifier.padding(horizontal = 4.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                            Spacer(Modifier.weight(1f))
                            val row = linked(name)
                            if (row != null) {
                                EarBadge("Linked", Color(0xFF4ADE80), Modifier.padding(top = 8.dp, start = 4.dp))
                                Buttons(row.buttons, enabled, onAction, Modifier.padding(top = 4.dp))
                            } else if (name == "Telegram") {
                                Buttons(chats.buttons, enabled, onAction, Modifier.fillMaxWidth().padding(top = 8.dp), fill = true)
                            } else {
                                Text("Connect it from the Discord block above.", Modifier.padding(start = 4.dp, top = 10.dp), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
            // Anything else linked, such as a browser extension, still gets its line.
            val others = chats.rows.filterNot { it.title.equals("Telegram", true) || it.title.equals("Discord", true) }
            if (others.isNotEmpty()) Box(Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) { Card { others.forEach { RowLine(it, enabled, onAction) } } }
        }
        find("Places")?.let { places ->
            Title("Places", if (places.rows.isEmpty()) "" else "${places.rows.size} saved")
            Box(Modifier.padding(horizontal = 10.dp)) {
                Card {
                    StreetMap(places.rows.map { it.title to it.detail }, MaterialTheme.colorScheme.surface.luminance() < 0.5f)
                    places.rows.forEach { RowLine(it, enabled, onAction) }
                    Buttons(places.buttons, enabled, onAction, Modifier.fillMaxWidth().padding(top = 8.dp), fill = true)
                }
            }
        }
    }
    tiles.firstOrNull { it.key == open }?.let { t ->
        ModalBottomSheet(onDismissRequest = { open = "" }) {
            Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 20.dp)) {
                Text(t.name, Modifier.semantics { heading() }, fontSize = 22.sp, fontWeight = FontWeight.Black)
                Text(t.sheet.note, Modifier.padding(top = 4.dp, bottom = 8.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
                t.sheet.rows.forEach { RowLine(it, enabled) { a -> open = ""; onAction(a) } }
                Buttons(t.sheet.buttons, enabled, { open = ""; onAction(it) })
            }
        }
    }
}

@Composable
private fun Title(text: String, right: String = "") = Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, top = 24.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(text, Modifier.weight(1f).semantics { heading() }, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
    Text(right, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun Card(content: @Composable () -> Unit) =
    Surface(Modifier.fillMaxWidth().ledge("ic-${currentCompositeKeyHash}"), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) { Column(Modifier.padding(14.dp)) { content() } }

@Composable
private fun RowLine(row: RowData, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) = Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
    Column(Modifier.weight(1f)) {
        Text(row.title, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
        if (row.detail.isNotEmpty()) Text(row.detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    Buttons(row.buttons, enabled, onAction)
}

@Composable
private fun Block(t: Tile, wide: Boolean, modifier: Modifier, open: () -> Unit) {
    Surface(open, modifier.ledge("w-${t.key}").heightIn(min = 196.dp), shape = RoundedCornerShape(0.dp), color = t.colour, contentColor = t.ink) {
        Box(Modifier.heightIn(min = 196.dp)) {
            Column(Modifier.align(Alignment.TopStart).padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(t.name, fontSize = if (wide) 25.sp else 19.sp, fontWeight = FontWeight.Black)
                Text(t.line, fontSize = 12.sp, color = t.ink.copy(alpha = 0.85f))
            }
            Image(painterResource(t.art), null, Modifier.align(Alignment.BottomEnd).padding(bottom = 44.dp, end = 8.dp).fillMaxWidth(if (wide) 0.48f else 0.62f).heightIn(max = 96.dp))
            EarBadge(if (t.on) "Connected" else "Connect", if (t.on) Color(0xFF4ADE80) else null, Modifier.align(Alignment.BottomStart).padding(12.dp))
        }
    }
}
