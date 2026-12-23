package dev.annie.app

import androidx.compose.ui.graphics.Path
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import uniffi.annie_core.Screen
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.LaunchedEffect
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Calendar
import kotlin.math.max
import kotlinx.coroutines.launch
import uniffi.annie_core.Account
import uniffi.annie_core.Message

// ---- what hangs off the chat ----

/** What the drawer does to the conversation. The chat screen owns the state. */
class DrawerState {
    var open by mutableStateOf(false)
    var fold by mutableStateOf(false)
    var blank by mutableStateOf(false)
    var query by mutableStateOf("")
}


@Composable
fun ChatDrawer(annie: Annie, state: DrawerState, grouping: Grouping, index: Int, onIndex: (Int) -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    var sure by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf<Boolean?>(null) }
    val tool = @Composable { m: Modifier, icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, on: Boolean, danger: Boolean, go: () -> Unit ->
        Surface(
            go, m.heightIn(min = 74.dp), shape = RoundedCornerShape(Corner.card),
            color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceContainerHigh,
            contentColor = when { on -> MaterialTheme.colorScheme.onPrimary; danger -> MaterialTheme.colorScheme.error; else -> MaterialTheme.colorScheme.onSurface },
        ) {
            Column(Modifier.padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                Icon(icon, null, Modifier.size(26.dp))
                Text(label, fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 4.dp))
            }
        }
    }
    Column(modifier.fillMaxWidth().padding(horizontal = 10.dp).padding(bottom = 16.dp)) {
        Row(Modifier.padding(end = 62.dp)) {
            Surface(Modifier.weight(1f).heightIn(min = 50.dp), shape = RoundedCornerShape(26.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Line.Search, null, Modifier.size(22.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    BasicTextField(
                        state.query, { state.query = it }, Modifier.weight(1f).padding(start = 10.dp, top = 12.dp, bottom = 12.dp), singleLine = true,
                        textStyle = MaterialTheme.typography.bodyLarge.copy(color = LocalContentColor.current), cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                        decorationBox = { f -> if (state.query.isEmpty()) Text("Find something you said", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge); f() },
                    )
                }
            }
        }
        // Typing narrows the dial to the messages that match.
        val shown = remember(state.query, grouping) { grouping.items.withIndex().filter { state.query.isBlank() || it.value.text.contains(state.query.trim(), true) || it.value.group.contains(state.query.trim(), true) } }
        Dial(shown.map { it.value }.ifEmpty { grouping.items }, shown.indexOfFirst { it.index == index }.coerceAtLeast(0), { onIndex(shown.getOrNull(it)?.index ?: it) }, Modifier.padding(top = 18.dp))
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            if (sure) {
                Text("Clear every message?", Modifier.weight(1f).padding(start = 10.dp).align(Alignment.CenterVertically), fontWeight = FontWeight.ExtraBold)
                Button({ annie.clearMessages(); sure = false; state.open = false }, colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = MaterialTheme.colorScheme.onError)) { Text("Clear") }
                OutlinedButton({ sure = false }) { Text("Keep") }
            } else {
                tool(Modifier.weight(1f), Line.Json, "Export", false, false) { saving = false }
                tool(Modifier.weight(1f), Line.Copy, "Copy", false, false) { saving = true }
                tool(Modifier.weight(1f), Line.Fold, "Fold", state.fold, false) { state.fold = !state.fold }
                tool(Modifier.weight(1f), Line.Page, "New", false, false) { state.blank = true; state.open = false }
                tool(Modifier.weight(1f), Line.Bin, "Clear", false, true) { sure = true }
            }
        }
        PlanCard(annie, Modifier.padding(top = 10.dp), compact = true)
        saving?.let { copying -> ChatExportSheet(annie, copying) { saving = null } }
    }
}

/** A line with Annie's ears on the name, where one subject ends and the next begins. */
@Composable
fun GroupHeading(name: String) {
    Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.weight(1f).height(1.5.dp).background(MaterialTheme.colorScheme.outlineVariant))
        Surface(Modifier.padding(horizontal = 12.dp).ledge("g-$name"), shape = RoundedCornerShape(6.dp), color = MaterialTheme.colorScheme.background, border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant)) {
            Text(name, Modifier.padding(horizontal = 10.dp, vertical = 5.dp), fontSize = 14.sp, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Box(Modifier.weight(1f).height(1.5.dp).background(MaterialTheme.colorScheme.outlineVariant))
    }
}

// ---- the empty chat ----

internal val SUN = listOf("....y....", ".y.....y.", "...ooo...", "..ooooo..", "y.ooooo.y", "..ooooo..", "...ooo...", ".y.....y.", "....y....")
internal val CAL = listOf(".c.....c.", "ccccccccc", "ccccccccc", "w.w.w.w.w", "wwwwwwwww", "w.w.c.w.w", "wwwwwwwww", "w.w.w.w.w", "wwwwwwwww")
internal val BELL = listOf("....y....", "...ooo...", "..yoooo..", "..yoooo..", "..yoooo..", ".yoooooo.", ".ooooooo.", ".........", "....s....")
internal val COIN = listOf("..ooooo..", ".oyyyyyo.", "oyyoooyyo", "oyoyyyyyo", "oyyoooyyo", "oyyyyyoyo", "oyyoooyyo", ".oyyyyyo.", "..ooooo..")
private val INK = mapOf('y' to Color(0xFFFFD166), 'o' to Color(0xFFFFB02E), 'c' to Color(0xFFE5685F), 'w' to Color(0xFFF4F6F8), 's' to Color(0xFFAEB9C8))

@Composable
internal fun Pixels(rows: List<String>, size: androidx.compose.ui.unit.Dp) {
    Canvas(Modifier.size(size)) {
        val s = this.size.width / 9
        rows.forEachIndexed { y, r -> r.forEachIndexed { x, c -> INK[c]?.let { drawRect(it, Offset(x * s, y * s), Size(s + .5f, s + .5f)) } } }
    }
}

@Composable
fun EmptyChat(online: Boolean, earlier: Int, showEarlier: () -> Unit, modifier: Modifier, send: (String) -> Unit) {
    val h = remember { Calendar.getInstance().get(Calendar.HOUR_OF_DAY) }
    val hello = when { h < 5 -> "Still up?"; h < 12 -> "Good morning"; h < 17 -> "Good afternoon"; h < 22 -> "Good evening"; else -> "Late one?" }
    val asks = listOf(SUN to "Brief me for today", CAL to "What's on this week?", BELL to "Remind me to call mum at 6", COIN to "Convert \$100 to naira")
    Box(modifier.fillMaxWidth()) {
        Column(
            Modifier.align(Alignment.Center).widthIn(max = 560.dp).verticalScroll(rememberScrollState()).padding(horizontal = 12.dp, vertical = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            StillAnnie(140.dp, asleep = !online)
            Text(hello, Modifier.padding(top = 14.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold, fontSize = 17.sp)
            Text("What should I handle?", Modifier.semantics { heading() }, fontWeight = FontWeight.Black, fontSize = 32.sp, lineHeight = 33.sp, textAlign = TextAlign.Center)
            Column(Modifier.padding(top = 20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                asks.chunked(2).forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        pair.forEach { (icon, text) ->
                            Surface({ send(text) }, Modifier.weight(1f).heightIn(min = 104.dp), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                                Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.SpaceBetween) {
                                    Pixels(icon, 36.dp)
                                    Text(text, Modifier.padding(top = 10.dp), fontWeight = FontWeight.ExtraBold, fontSize = 15.sp, lineHeight = 19.sp)
                                }
                            }
                        }
                    }
                }
            }
        }
        if (earlier > 0) Surface(showEarlier, Modifier.align(Alignment.TopStart).padding(10.dp).statusBarsPadding().heightIn(min = 50.dp), shape = RoundedCornerShape(26.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant)) {
            Text("$earlier earlier messages", Modifier.padding(horizontal = 18.dp, vertical = 14.dp), fontWeight = FontWeight.ExtraBold)
        }
    }
}

// ---- files ----

class Pick(val name: String, val uri: Uri)

@Composable
fun AttachButton(picks: MutableList<Pick>) {
    val context = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    val add = { uris: List<Uri> ->
        uris.forEach { u ->
            val name = context.contentResolver.query(u, null, null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(c.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)) else null } ?: "File"
            if (picks.size < 4) picks.add(Pick(name, u))
        }
    }
    val photo = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { add(it) }
    var shot by remember { mutableStateOf<Uri?>(null) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        shot?.let { if (ok && picks.size < 4) picks.add(Pick("Photo.jpg", it)) else if (!ok) context.contentResolver.delete(it, null, null) }
        shot = null
    }
    val takePhoto = {
        val dir = java.io.File(context.cacheDir, "camera").apply { mkdirs() }
        val uri = androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.camera", java.io.File.createTempFile("shot", ".jpg", dir))
        shot = uri
        camera.launch(uri)
    }
    val file = rememberLauncherForActivityResult(ActivityResultContracts.GetMultipleContents()) { add(it) }
    Box {
        Surface({ menu = true }, Modifier.size(52.dp), shape = CircleShape, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
            Box(contentAlignment = Alignment.Center) { Icon(Line.Clip, "Attach a file", Modifier.size(24.dp)) }
        }
        DropdownMenu(menu, { menu = false }) {
            DropdownMenuItem({ Text("Camera", fontWeight = FontWeight.ExtraBold) }, { menu = false; takePhoto() }, leadingIcon = { Icon(Line.Photo, null) })
            DropdownMenuItem({ Text("Photo", fontWeight = FontWeight.ExtraBold) }, { menu = false; photo.launch("image/*") }, leadingIcon = { Icon(Line.Photo, null) })
            DropdownMenuItem({ Text("File", fontWeight = FontWeight.ExtraBold) }, { menu = false; file.launch("*/*") }, leadingIcon = { Icon(Line.File, null) })
        }
    }
}

@Composable
fun PickedFiles(picks: MutableList<Pick>) {
    if (picks.isEmpty()) return
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        picks.toList().forEach { p ->
            Surface(Modifier.weight(1f, false), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                Row(Modifier.padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Line.Page, null, Modifier.size(20.dp))
                    Text(p.name, Modifier.weight(1f, false).padding(horizontal = 8.dp), maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                    TextButton({ picks.remove(p) }, Modifier.size(44.dp), contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp)) { Text("✕") }
                }
            }
        }
    }
}

// ---- settings ----

@Composable
private fun SkySwitch(dark: Boolean, set: (Boolean) -> Unit) {
    val k by animateFloatAsState(if (dark) 1f else 0f, label = "sky")
    val reveal = LocalReveal.current
    var bounds by remember { mutableStateOf(androidx.compose.ui.geometry.Rect.Zero) }
    // The new theme grows out of wherever the sun or moon is standing.
    fun to(night: Boolean) {
        if (night == dark) return
        val at = Offset(bounds.left + bounds.width * (if (dark) 0.82f else 0.18f), bounds.top + bounds.height * 0.44f)
        reveal(at) { set(night) }
    }
    Surface(Modifier.fillMaxWidth().height(148.dp).onGloballyPositioned { bounds = it.boundsInRoot() }, shape = RoundedCornerShape(Corner.card), color = Color.Transparent) {
        Box(
            Modifier.pointerInput(dark) { detectTapGestures { to(!dark) } }.pointerInput(dark) { var x = 0f; detectHorizontalDragGestures({ x = 0f }, { to(x > 0) }) { _, d -> x += d } },
        ) {
            Canvas(Modifier.fillMaxSize()) {
                drawRect(Brush.verticalGradient(listOf(lerp(Color(0xFF7FA9C8), Color(0xFF070B18), k), lerp(Color(0xFFE9DCC4), Color(0xFF1D2F55), k))))
                if (k > .1f) for ((sx, sy) in listOf(.12f to .3f, .24f to .62f, .37f to .22f, .48f to .48f, .6f to .18f, .7f to .55f, .92f to .26f)) drawCircle(Color.White.copy(alpha = k), 1.5.dp.toPx(), Offset(size.width * sx, size.height * sy))
                val x = size.width * (.18f + .64f * k); val y = size.height * (.44f - (k - k * k) * .64f)
                drawCircle(lerp(Color(0xFFFFC04A), Color(0xFFE6ECFA), k), 32.dp.toPx(), Offset(x, y))
                if (k > .5f) for ((cx, cy, r) in listOf(Triple(-10f, -6f, 7f), Triple(8f, 9f, 9f), Triple(10f, -12f, 4f))) drawCircle(Color(0xFFB9C4D8).copy(alpha = k), r.dp.toPx(), Offset(x + cx.dp.toPx(), y + cy.dp.toPx()))
                // Two rows of hills, drawn on the mockup's 372 by 60 strip.
                val w = size.width / 372f; val h = 56.dp.toPx() / 60f; val top = size.height - 56.dp.toPx()
                fun hill(day: Long, night: Long, shape: Path.() -> Unit) = drawPath(Path().apply(shape), lerp(Color(day), Color(night), k))
                hill(0xFF93AA92, 0xFF16254A) { moveTo(0f, top + 34 * h); cubicTo(60 * w, top + 8 * h, 120 * w, top + 20 * h, 176 * w, top + 30 * h); cubicTo(232 * w, top + 40 * h, 296 * w, top + 8 * h, size.width, top + 24 * h); lineTo(size.width, size.height); lineTo(0f, size.height); close() }
                hill(0xFF5F7F58, 0xFF0C1830) { moveTo(0f, top + 46 * h); cubicTo(70 * w, top + 28 * h, 130 * w, top + 50 * h, 196 * w, top + 42 * h); cubicTo(262 * w, top + 34 * h, 306 * w, top + 30 * h, size.width, top + 46 * h); lineTo(size.width, size.height); lineTo(0f, size.height); close() }
            }
            Text(if (dark) "Dark" else "Light", Modifier.align(Alignment.BottomStart).padding(18.dp, 0.dp, 0.dp, 22.dp), color = Color.White, fontWeight = FontWeight.Black, fontSize = 24.sp)
        }
    }
}

@Composable
fun Choice(options: List<Pair<String, String>>, current: String, set: (String) -> Unit) {
    Surface(shape = RoundedCornerShape(24.dp), color = MaterialTheme.colorScheme.surfaceContainerHighest) {
        // One marker that moves, so the eye can follow it. Its leading edge arrives first and the
        // trailing edge catches up, which stretches it like a cat as it goes.
        val at = options.indexOfFirst { it.first == current }.coerceAtLeast(0)
        var was by remember { mutableIntStateOf(at) }
        val forward = at >= was
        SideEffect { was = at }
        val quick = tween<Float>(260, easing = CubicBezierEasing(0.3f, 0.9f, 0.4f, 1f))
        val slow = tween<Float>(440, easing = CubicBezierEasing(0.3f, 1.1f, 0.4f, 1f))
        val left by animateFloatAsState(at.toFloat(), if (forward) slow else quick, label = "left")
        val right by animateFloatAsState(at + 1f, if (forward) quick else slow, label = "right")
        val mark = MaterialTheme.colorScheme.primary
        Row(Modifier.padding(4.dp).drawBehind {
            val w = size.width / options.size
            drawRoundRect(mark, Offset(left * w, 0f), Size((right - left) * w, size.height), CornerRadius(20.dp.toPx()))
        }) {
            options.forEach { (v, label) ->
                val on = v == current
                Surface({ set(v) }, Modifier.weight(1f).heightIn(min = 44.dp), shape = RoundedCornerShape(20.dp), color = Color.Transparent, contentColor = if (on) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant) {
                    Box(contentAlignment = Alignment.Center) { Text(label, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp) }
                }
            }
        }
    }
}

@Composable
fun Group(title: String, content: @Composable () -> Unit) {
    Text(title, Modifier.padding(start = 8.dp, top = 26.dp, bottom = 10.dp).semantics { heading() }, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
    Surface(Modifier.fillMaxWidth().ledge("set-$title"), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) { Column { content() } }
}

@Composable
fun Row2(name: String, line: String, last: Boolean = false, right: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(name, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
            Text(line, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        }
        right()
    }
    if (!last) Box(Modifier.fillMaxWidth().padding(horizontal = 0.dp).height(1.5.dp).background(MaterialTheme.colorScheme.outlineVariant))
}

@Composable
fun SettingsScreen(annie: Annie, onBack: () -> Unit, onPreferences: () -> Unit = {}) {
    var deleting by remember { mutableStateOf(false) }
    var devicesOpen by rememberSaveable { mutableStateOf(false) }
    if (devicesOpen) return DevicesScreen(annie) { devicesOpen = false }
    var naming by rememberSaveable { mutableStateOf(false) }
    var calledMe by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(naming) { if (!naming) annie.quietly { profile() }?.let { calledMe = it.callMe.orEmpty() } }
    if (naming) return CallMe(annie, calledMe) { naming = false }
    LaunchedEffect(Unit) { annie.load(Screen.INTEGRATIONS) }
    if (deleting) androidx.compose.material3.AlertDialog(
        onDismissRequest = { deleting = false },
        title = { Text("Delete your account?") },
        text = { Text("This removes everything Annie holds for you: chats, reminders, notes, connections and saved places. It cannot be undone.") },
        confirmButton = {
            Button({ deleting = false; annie.deleteAccount() }, colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = MaterialTheme.colorScheme.onError)) { Text("Delete everything") }
        },
        dismissButton = { TextButton({ deleting = false }) { Text("Keep my account") } },
    )
    val dark = when (Prefs.theme) { "dark" -> true; "light" -> false; else -> androidx.compose.foundation.isSystemInDarkTheme() }
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = 10.dp).padding(bottom = 28.dp)) {
            Spacer(Modifier.height(66.dp))
            Text("Settings", Modifier.padding(horizontal = 8.dp).semantics { heading() }, fontWeight = FontWeight.Black, fontSize = 42.sp, letterSpacing = (-1.5).sp)
            Surface(Modifier.fillMaxWidth().padding(top = 18.dp), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                Row(Modifier.padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
                    CatFace(78.dp)
                    Column(Modifier.weight(1f).padding(start = 16.dp)) {
                        val a = annie.account
                        // What they asked to be called, never the whole address.
                        val name = calledMe.ifEmpty { if (a is Account.SignedIn) a.user.email.substringBefore('@') else "Guest" }
                        Text(name, fontWeight = FontWeight.Black, fontSize = 26.sp, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                        Text(if (a is Account.SignedIn) a.user.email else "Sign in to keep your chats", color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                        EarBadge(if (a is Account.SignedIn) "Signed in" else "Guest for a week", if (a is Account.SignedIn) BADGE_OK else Color(0xFFFDD663), Modifier.padding(top = 6.dp), MaterialTheme.colorScheme.outlineVariant)
                    }
                }
            }
            Group("Look") {
                SkySwitch(dark) { Prefs.theme = if (it) "dark" else "light"; Prefs.save() }
                Row(Modifier.padding(top = 8.dp, start = 18.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) { Text("Theme", Modifier.width3(), fontWeight = FontWeight.ExtraBold); Box(Modifier.weight(1f)) { Choice(listOf("light" to "Light", "dark" to "Dark", "system" to "Phone"), Prefs.theme) { Prefs.theme = it; Prefs.save() } } }
                Row(Modifier.padding(vertical = 8.dp).padding(start = 18.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) { Text("Text", Modifier.width3(), fontWeight = FontWeight.ExtraBold); Box(Modifier.weight(1f)) { Choice(listOf("0.92" to "Small", "1.0" to "Normal", "1.3" to "Large"), Prefs.text.toString().let { s -> listOf("0.92", "1.0", "1.3").minByOrNull { kotlin.math.abs(it.toFloat() - Prefs.text) } ?: s }) { Prefs.text = it.toFloat(); Prefs.save() } } }
            }
            Text("Your plan", Modifier.padding(start = 8.dp, top = 26.dp, bottom = 10.dp).semantics { heading() }, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
            PlanCard(annie)
            AboutMe(annie)
            Group("Quiet hours") { QuietDial(annie) }
            Group("Your brief") { BriefChips(annie) }
            Group("Annie") {
                Row2("Show the cat", "Turn off for a quieter Annie, with no cat anywhere") { CatSwitch(Prefs.showCat, { Prefs.showCat = it; Prefs.save() }) }
                Row2("Let her move", "She blinks, waves her tail and gets about") { CatSwitch(Prefs.animate, { Prefs.animate = it; Prefs.save() }) }
                Row2("Vibrate", "When you pet her, or you answer her") { CatSwitch(Prefs.vibrate, { Prefs.vibrate = it; Prefs.save() }) }
                Row2("What she calls you", calledMe.ifEmpty { "Nothing yet" }) { SmallButton(if (calledMe.isEmpty()) "Add" else "Change") { naming = true } }
                Row2("Ask before sending", "Email and bookings", last = true) { EarBadge("Always", BADGE_OK, Modifier.padding(end = 6.dp), MaterialTheme.colorScheme.outlineVariant) }
            }
            SavedLogins(annie)
            Group("Devices") {
                val all = linkedDevices(annie).all
                all.take(3).forEach { DeviceLine(it) }
                Row2("All devices", if (all.size > 1) "${all.size} linked. See, add or remove them" else "Add Telegram, see where you are signed in", last = true) { SmallButton("Open") { devicesOpen = true } }
            }
            Group("Account") {
                Row2("Clear this chat", "Annie keeps what she has remembered") { SmallButton("Clear", danger = true) { annie.clearMessages(); onBack() } }
                if (annie.account !is Account.SignedIn) Row2("Sign in with Google", "Starts fresh. A guest's chats don't move across yet") { SmallButton("Sign in", go = annie::startSignIn) }
                if (annie.account is Account.SignedIn) Row2("Delete my account", "Removes your chats, reminders, notes and connections for good", last = true) {
                    SmallButton("Delete", danger = true) { deleting = true }
                }
            }
            Group("This app") {
                Column(Modifier.padding(18.dp)) {
                    Row(verticalAlignment = Alignment.Top) {
                        Text("Version", Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                        Text(BuildConfig.VERSION_NAME, fontWeight = FontWeight.Black, fontSize = 56.sp, letterSpacing = (-3).sp, lineHeight = 50.sp)
                    }
                    Text(
                        when { annie.checking -> "Looking for a newer one…"; annie.update != null -> "Version ${annie.update!!.versionName} is ready"; else -> "Tap to see if there is a newer version" },
                        Modifier.padding(top = 4.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold,
                    )
                    Button(
                        { if (annie.update != null) annie.installUpdate() else annie.checkNow() }, Modifier.fillMaxWidth().padding(top = 16.dp).heightIn(min = 54.dp),
                        enabled = !annie.checking && !annie.updating,
                    ) { Text(when { annie.updating -> "Updating…"; annie.checking -> "Checking"; annie.update != null -> "Restart to finish"; else -> "Check for updates" }, fontWeight = FontWeight.ExtraBold) }
                }
            }
            OutlinedButton(annie::signOut, Modifier.fillMaxWidth().padding(top = 22.dp).heightIn(min = 54.dp)) { Text(if (annie.account is Account.SignedIn) "Sign out" else "Leave guest mode", fontWeight = FontWeight.ExtraBold) }
        }
        Surface(onBack, Modifier.statusBarsPadding().padding(10.dp).size(50.dp), shape = CircleShape, color = MaterialTheme.colorScheme.surfaceContainerHigh, shadowElevation = 6.dp) {
            Box(contentAlignment = Alignment.Center) { Icon(Line.Back, "Back", Modifier.size(24.dp)) }
        }
    }
}

private fun Modifier.width3() = this.widthIn(min = 56.dp)

/**
 * "Chat cleared", with five seconds to take it back. The ring empties as the time runs out and the number
 * says how many seconds are left. The server is only told when it reaches zero.
 */
@Composable
fun UndoBar(visible: Boolean, endsAt: Long, onUndo: () -> Unit, modifier: Modifier = Modifier) {
    // The bar only draws the hold's own clock (`Annie.clearingEndsAt`); it keeps no timer of its own.
    var fraction by remember { androidx.compose.runtime.mutableFloatStateOf(1f) }
    androidx.compose.runtime.LaunchedEffect(visible, endsAt) {
        while (visible) {
            fraction = ((endsAt - System.currentTimeMillis()) / 5_000f).coerceIn(0f, 1f)
            androidx.compose.runtime.withFrameMillis { }
        }
    }
    val left = object { val value get() = fraction }
    AnimatedVisibility(visible, modifier, enter = androidx.compose.animation.slideInVertically { it / 2 } + androidx.compose.animation.fadeIn(), exit = androidx.compose.animation.slideOutVertically { it / 2 } + androidx.compose.animation.fadeOut()) {
        Surface(shape = RoundedCornerShape(30.dp), color = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary, shadowElevation = 10.dp) {
            Row(Modifier.padding(start = 22.dp, end = 8.dp).heightIn(min = 60.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Chat cleared", Modifier.weight(1f), fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                TextButton(onUndo, Modifier.heightIn(min = 48.dp)) { Text("Undo", fontWeight = FontWeight.Black, fontSize = 16.sp, color = MaterialTheme.colorScheme.onPrimary) }
                val seconds = kotlin.math.ceil(left.value * 5f).toInt().coerceIn(0, 5)
                val ink = MaterialTheme.colorScheme.onPrimary
                Box(Modifier.size(44.dp).semantics { stateDescription = "$seconds seconds left to undo" }, contentAlignment = Alignment.Center) {
                    Canvas(Modifier.fillMaxSize().padding(3.dp)) {
                        val w = 3.dp.toPx()
                        drawArc(ink.copy(alpha = .22f), 0f, 360f, false, style = androidx.compose.ui.graphics.drawscope.Stroke(w))
                        drawArc(ink, -90f, 360f * left.value, false, style = androidx.compose.ui.graphics.drawscope.Stroke(w, cap = androidx.compose.ui.graphics.StrokeCap.Round))
                    }
                    Text("$seconds", fontWeight = FontWeight.Black, fontSize = 15.sp)
                }
            }
        }
    }
}
