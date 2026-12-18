package dev.annie.app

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
        Column(Modifier.clip(RoundedCornerShape(Corner.card))) {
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
                                Column(Modifier.heightIn(min = 96.dp).padding(14.dp)) {
                                    Text(row.title, fontWeight = FontWeight.Black, fontSize = 16.sp)
                                    Text(row.detail, Modifier.padding(top = 2.dp), fontSize = 12.sp, color = Color.White.copy(alpha = 0.82f))
                                }
                            }
                        }
                    }
                }
            }
        }
        find("Linked chats")?.let { chats ->
            Title("Talk to Annie elsewhere")
            Card {
                Text("Telegram", fontWeight = FontWeight.Black, fontSize = 20.sp)
                Text("Same Annie, same memory", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                chats.rows.forEach { RowLine(it, enabled, onAction) }
                Buttons(chats.buttons, enabled, onAction, Modifier.padding(top = 8.dp))
            }
        }
        find("Places")?.let { places ->
            Title("Places", if (places.rows.isEmpty()) "" else "${places.rows.size} saved")
            Card {
                StreetMap(places.rows.map { it.title })
                places.rows.forEach { RowLine(it, enabled, onAction) }
                Buttons(places.buttons, enabled, onAction, Modifier.padding(top = 8.dp))
            }
        }
        find("Preferences")?.let { prefs ->
            Title("Preferences")
            Card { prefs.rows.forEach { RowLine(it, enabled, onAction) } }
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
private fun Title(text: String, right: String = "") = Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = 8.dp, top = 24.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(text, Modifier.weight(1f).semantics { heading() }, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
    Text(right, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

@Composable
private fun Card(content: @Composable () -> Unit) =
    Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) { Column(Modifier.padding(14.dp)) { content() } }

@Composable
private fun RowLine(row: RowData, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) = Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
    Column(Modifier.weight(1f)) {
        Text(row.title, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
        if (row.detail.isNotEmpty()) Text(row.detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
    Buttons(row.buttons, enabled, onAction)
}

/** A drawn town, not a real map: land, the lagoon, two roads and a pin for each saved place. */
@Composable
private fun StreetMap(names: List<String>) {
    val pins = listOf(Offset(0.2f, 0.3f), Offset(0.68f, 0.72f), Offset(0.14f, 0.76f), Offset(0.82f, 0.28f))
    val colours = listOf(Color(0xFFC0602B), Color(0xFF2F6BD6), Color(0xFF7B4FC9), Color(0xFF2E9E6B))
    Canvas(Modifier.fillMaxWidth().height(170.dp).clip(RoundedCornerShape(16.dp)).background(Color(0xFFF1EDE4))) {
        val w = size.width
        val h = size.height
        fun curve(x0: Float, y0: Float, x1: Float, y1: Float, x2: Float, y2: Float, x3: Float, y3: Float) = Path().apply { moveTo(x0 * w, y0 * h); cubicTo(x1 * w, y1 * h, x2 * w, y2 * h, x3 * w, y3 * h) }
        for (i in 0 until 14) drawRoundRect(Color(0xFFE2DCCD), Offset((i % 7) * w / 7 + w * 0.02f, if (i < 7) h * 0.07f else h * 0.78f), Size(w * 0.09f, h * 0.14f), CornerRadius(6f))
        drawPath(curve(-0.05f, 0.62f, 0.35f, 0.35f, 0.55f, 0.75f, 1.05f, 0.42f), Color(0xFFBFD8EE), style = Stroke(h * 0.24f))
        drawPath(curve(-0.05f, 0.24f, 0.4f, 0.3f, 0.6f, 0.1f, 1.05f, 0.2f), Color.White, style = Stroke(h * 0.06f, cap = StrokeCap.Round))
        drawPath(curve(0.4f, -0.05f, 0.45f, 0.4f, 0.7f, 0.6f, 0.74f, 1.05f), Color.White, style = Stroke(h * 0.06f, cap = StrokeCap.Round))
        names.take(pins.size).forEachIndexed { i, _ ->
            val at = Offset(pins[i].x * w, pins[i].y * h)
            drawCircle(colours[i], h * 0.065f, at)
            drawCircle(Color.White, h * 0.025f, at)
        }
    }
}

@Composable
private fun Block(t: Tile, wide: Boolean, modifier: Modifier, open: () -> Unit) {
    Surface(open, modifier.heightIn(min = 196.dp), shape = RoundedCornerShape(0.dp), color = t.colour, contentColor = t.ink) {
        Box(Modifier.heightIn(min = 196.dp)) {
            Column(Modifier.align(Alignment.TopStart).padding(14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(t.name, fontSize = if (wide) 25.sp else 19.sp, fontWeight = FontWeight.Black)
                Text(t.line, fontSize = 12.sp, color = t.ink.copy(alpha = 0.85f))
            }
            Image(painterResource(t.art), null, Modifier.align(Alignment.BottomEnd).padding(bottom = 44.dp, end = 8.dp).fillMaxWidth(if (wide) 0.48f else 0.62f).heightIn(max = 96.dp))
            Surface(Modifier.align(Alignment.BottomStart).padding(12.dp), shape = RoundedCornerShape(16.dp), color = if (t.on) Color(0xFF0D0E11) else Color.White, contentColor = if (t.on) Color.White else Color(0xFF0D0E11)) {
                Row(Modifier.padding(horizontal = 14.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (t.on) Box(Modifier.padding(end = 7.dp).size(8.dp).background(Color(0xFF4ADE80), RoundedCornerShape(4.dp)))
                    Text(if (t.on) "Connected" else "Connect", fontSize = 12.sp, fontWeight = FontWeight.ExtraBold)
                }
            }
        }
    }
}
