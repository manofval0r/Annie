package dev.annie.app

import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlinx.coroutines.launch

// ---- line icons, one weight, with the moving parts of the design ----

private fun rr(x: Float, y: Float, s: Float = 7f, r: Float = 1.8f) =
    "M${x + r},${y}h${s - 2 * r}a$r,$r 0 0 1 $r,$r v${s - 2 * r} a$r,$r 0 0 1 -$r,$r h-${s - 2 * r} a$r,$r 0 0 1 -$r,-$r v-${s - 2 * r} a$r,$r 0 0 1 $r,-$r z"

private fun line(vararg paths: String, width: Float = 2.1f) = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f).apply {
    paths.forEach {
        addPath(addPathNodes(it), stroke = SolidColor(Color.Black), strokeLineWidth = width, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
    }
}.build()

/**
 * Each footer icon has its own small arrival when its page opens, as in the mockup: Chat dips as if sat on,
 * Autopilot goes once round, the blocks of Integrations fly in. Once, and only when picked.
 */
@Composable
private fun Modifier.arrival(on: Boolean, which: Int): Modifier {
    val t = remember { androidx.compose.animation.core.Animatable(1f) }
    var was by remember { androidx.compose.runtime.mutableStateOf(on) }
    androidx.compose.runtime.LaunchedEffect(on) {
        if (on && !was && Prefs.animate) { t.snapTo(0f); t.animateTo(1f, androidx.compose.animation.core.tween(if (which == 1) 850 else 380, 100, androidx.compose.animation.core.CubicBezierEasing(0.3f, 0f, 0.15f, 1f))) }
        was = on
    }
    return graphicsLayer {
        val k = t.value
        if (k == 1f) return@graphicsLayer
        val bump = sin(k * PI.toFloat())
        when (which) {
            0 -> { translationY = 4.dp.toPx() * bump; scaleX = 1f + 0.08f * bump; scaleY = 1f - 0.12f * bump }
            1 -> rotationZ = 360f * k
            else -> { val s = 0.6f + 0.4f * k + 0.12f * bump; scaleX = s; scaleY = s; rotationZ = 45f * (1 - k); alpha = (0.3f + k).coerceAtMost(1f) }
        }
    }
}

object Line {
    val Chat = line("M5,4h14a2,2 0,0 1,2,2v9a2,2 0,0 1,-2,2h-8l-5,4v-4H5a2,2 0,0 1,-2,-2V6a2,2 0,0 1,2,-2z", "M9,9v3M15,9v3")
    val Autopilot = line("M20.5,12a8.5,8.5 0,1 1,-2.6,-6.1", "M20.8,2.6v4.4h-4.4", "M8.2,12.2l2.7,2.7 4.9,-5.4")
    val Grid = line(rr(3.5f, 3.5f), rr(13.5f, 3.5f), rr(3.5f, 13.5f), rr(13.5f, 13.5f))
    val Menu = line("M4,8h16M4,16h16")
    val Gear = line("M12,2.8l1.3,2.6 2.9,-.5 .8,2.8 2.8,.8 -.5,2.9L21.5,12l-2.2,1.6 .5,2.9 -2.8,.8 -.8,2.8 -2.9,-.5L12,21.2l-1.3,-2.6 -2.9,.5 -.8,-2.8 -2.8,-.8 .5,-2.9L2.5,12l2.2,-1.6 -.5,-2.9 2.8,-.8 .8,-2.8 2.9,.5z", "M15.2,12a3.2,3.2 0,1 1,-6.4,0a3.2,3.2 0,1 1,6.4,0")
    val Camera = line("M4,7.5h3.2L9,5h6l1.8,2.5H20a1.5,1.5 0,0 1,1.5,1.5v9a1.5,1.5 0,0 1,-1.5,1.5H4A1.5,1.5 0,0 1,2.5,18V9A1.5,1.5 0,0 1,4,7.5z", "M15.8,13.2a3.8,3.8 0,1 1,-7.6,0a3.8,3.8 0,1 1,7.6,0")
    val Flip = line("M4,12a8,8 0,0 1,14,-5.3L20,9M20,4v5h-5M20,12a8,8 0,0 1,-14,5.3L4,15M4,20v-5h5")
    val Mic = line("M12,3a3,3 0,0 1,3,3v5a3,3 0,0 1,-6,0V6a3,3 0,0 1,3,-3z", "M5.5,11a6.5,6.5 0,0 0,13,0M12,17.5V21M8.5,21h7")
    val Clip = line("M20,11.5l-8.2,8.2a5,5 0,0 1,-7.1,-7.1l8.5,-8.5a3.4,3.4 0,0 1,4.8,4.8l-8.4,8.4a1.7,1.7 0,0 1,-2.4,-2.4l7.6,-7.6")
    val Back = line("M14.5,5l-7,7 7,7")
    val Search = line("M17,10.5a6.5,6.5 0,1 1,-13,0a6.5,6.5 0,1 1,13,0", "M15.5,15.5L21,21")
    val Json = line("M9,4C6.5,4 7,7 6.8,9c-.1,1.8 -1,3 -2.8,3 1.8,0 2.7,1.2 2.8,3 .2,2 -.3,5 2.2,5", "M15,4c2.5,0 2,3 2.2,5 .1,1.8 1,3 2.8,3 -1.8,0 -2.7,1.2 -2.8,3 -.2,2 .3,5 -2.2,5")
    val Copy = line("M8,8h10a2,2 0,0 1,2,2v9a2,2 0,0 1,-2,2H8a2,2 0,0 1,-2,-2V10a2,2 0,0 1,2,-2z", "M16,4.5A1.5,1.5 0,0 0,14.5,3h-9A1.5,1.5 0,0 0,4,4.5v11A1.5,1.5 0,0 0,5.5,17")
    val Fold = line("M4,5h16M4,19h16M12,8v3M12,16v-3M9.5,9.5L12,12l2.5,-2.5M9.5,14.5L12,12l2.5,2.5")
    val Page = line("M6,3h8l5,5v13H6zM14,3v5h5")
    val Bin = line("M4,7h16M9,7V4h6v3M6.5,7l1,13h9l1,-13")
    val Photo = line(rr(3f, 5f, 18f, 2f).replace("v14", "v10"), "M4,17l5,-5 4,4 2.5,-2.5L20,17")
    val File = line("M6,3h8l5,5v13H6zM14,3v5h5")
}

/** Every corner follows one rule: cards 18, what sits inside them 10, pills and bubbles round. */
object Corner {
    val card = 18.dp
    val inner = 10.dp
}

// ---- the bottom bar: Annie's ears sit on the chosen icon and hop to the next ----

class BarItem(val label: String, val icon: ImageVector)

@Composable
fun AnnieBar(selected: Int, items: List<BarItem>, onSelect: (Int) -> Unit) {
    val at by animateFloatAsState(selected.toFloat(), spring(0.55f, Spring.StiffnessMedium), label = "ears")
    val ink = MaterialTheme.colorScheme.onSurface
    Surface(Modifier.ledge("bar"), color = MaterialTheme.colorScheme.surfaceContainer) {
        Box(Modifier.navigationBarsPadding()) {
            Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 6.dp)) {
                items.forEachIndexed { i, it ->
                    val on = i == selected
                    Column(
                        Modifier.weight(1f).heightIn(min = 56.dp).clickable(onClickLabel = it.label) { onSelect(i) },
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Icon(it.icon, null, Modifier.size(26.dp).arrival(on, i), tint = if (on) ink else MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(it.label, fontSize = 12.sp, fontWeight = if (on) FontWeight.ExtraBold else FontWeight.Bold, color = if (on) ink else MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            Canvas(Modifier.fillMaxWidth().height(12.dp)) {
                val w = size.width / items.size
                val cx = (at + .5f) * w
                val hop = sin((at - at.toInt()) * PI.toFloat()) * 8.dp.toPx()
                val p = 2.dp.toPx()
                // Two ears, drawn in whole pixels like the mascot.
                for (s in listOf(-1, 1)) for (k in 0 until 3) drawRect(ink, Offset(cx + s * (11.dp.toPx() - k * p) - (if (s > 0) p else 0f), size.height - p * (3 - k) - hop), Size(p, p * (3 - k)))
            }
        }
    }
}

// ---- the pill at the top right ----

@Composable
fun TopPill(menu: Boolean, open: Boolean, onMenu: () -> Unit, onSettings: () -> Unit, modifier: Modifier = Modifier) {
    val k by animateFloatAsState(if (open) 1f else 0f, spring(0.7f, Spring.StiffnessMedium), label = "menu")
    val ink = MaterialTheme.colorScheme.onSurface
    Surface(modifier, shape = RoundedCornerShape(26.dp), color = if (open) Color.Transparent else MaterialTheme.colorScheme.surfaceContainerHigh, border = if (open) null else BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant), shadowElevation = if (open) 0.dp else 6.dp) {
        Row {
            if (menu) Box(Modifier.size(50.dp).clickable(onClickLabel = if (open) "Close menu" else "Open the chat menu", onClick = onMenu), contentAlignment = Alignment.Center) {
                Canvas(Modifier.size(24.dp)) {
                    val w = 2.1.dp.toPx(); val y = 4.dp.toPx() * (1 - k)
                    rotate(45f * k, center) { drawLine(ink, Offset(4.dp.toPx(), center.y - y), Offset(20.dp.toPx(), center.y - y), w, StrokeCap.Round) }
                    rotate(-45f * k, center) { drawLine(ink, Offset(4.dp.toPx(), center.y + y), Offset(20.dp.toPx(), center.y + y), w, StrokeCap.Round) }
                }
            }
            if (!open) Box(Modifier.size(50.dp).clickable(onClickLabel = "Settings", onClick = onSettings), contentAlignment = Alignment.Center) { Icon(Line.Gear, "Settings", Modifier.size(24.dp)) }
        }
    }
}

// ---- the dial: every message a notch, related ones one colour and one name ----

class DialItem(val group: String, val color: Color, val text: String, val whenText: String, val minor: Boolean)

@Composable
fun Dial(items: List<DialItem>, index: Int, onIndex: (Int) -> Unit, modifier: Modifier = Modifier) {
    if (items.isEmpty()) return
    val scope = rememberCoroutineScope()
    val pos = remember { Animatable(index.toFloat()) }
    var dragging by remember { mutableStateOf(false) }
    val ink = MaterialTheme.colorScheme.onSurface
    val density = LocalDensity.current
    val step = 7.2f
    LaunchedEffect(index) { if (!dragging && pos.value.roundToInt() != index) pos.animateTo(index.toFloat(), spring(0.8f, Spring.StiffnessMediumLow)) }
    val now = pos.value.roundToInt().coerceIn(0, items.size - 1)
    LaunchedEffect(now) { if (now != index) onIndex(now) }
    val item = items[now]
    val first = items.indexOfFirst { it.group == item.group }
    val last = items.indexOfLast { it.group == item.group }
    val prev = items.getOrNull(first - 1)
    val next = items.getOrNull(last + 1)
    val n = last - first + 1

    Box(modifier.fillMaxWidth().height(200.dp).semantics { contentDescription = "Message ${now + 1} of ${items.size}. ${item.group}. ${item.text}" }) {
        Canvas(
            Modifier.fillMaxWidth().height(110.dp).pointerInput(items.size) {
                var lastD = 0f
                detectHorizontalDragGestures(
                    onDragStart = { dragging = true },
                    onDragEnd = { scope.launch { pos.animateTo((pos.value - lastD / 40.dp.toPx() * 5f).roundToInt().coerceIn(0, items.size - 1).toFloat(), spring(0.8f, Spring.StiffnessLow)); dragging = false } },
                    onDragCancel = { dragging = false },
                ) { _, d -> lastD = d; scope.launch { pos.snapTo((pos.value - d / 40.dp.toPx()).coerceIn(-.4f, items.size - .6f)) } }
            },
        ) {
            val r = 330.dp.toPx(); val cx = size.width / 2; val cy = r + 16.dp.toPx()
            fun pt(i: Float, rad: Float): Offset { val a = (i - pos.value) * step * PI.toFloat() / 180f; return Offset(cx + rad * sin(a), cy - rad * cos(a)) }
            var gStart = 0
            for (i in 1..items.size) if (i == items.size || items[i].group != items[gStart].group) {
                val a0 = (gStart - .36f - pos.value) * step; val a1 = (i - 1 + .36f - pos.value) * step
                if (a1 > -70 && a0 < 70) drawArc(items[gStart].color, -90f + a0, a1 - a0, false, Offset(cx - r - 2.dp.toPx(), cy - r - 2.dp.toPx()), Size(2 * r + 4.dp.toPx(), 2 * r + 4.dp.toPx()), style = Stroke(5.dp.toPx(), cap = StrokeCap.Round))
                gStart = i
            }
            for (i in items.indices) {
                if (abs(i - pos.value) * step > 66) continue
                val it = items[i]; val on = i == now
                drawLine(it.color.copy(alpha = if (on) 1f else if (it.minor) .36f else .5f), pt(i.toFloat(), r - 12.dp.toPx()), pt(i.toFloat(), r - (if (on) 44 else if (it.minor) 25 else 40).dp.toPx()), if (on) 8.dp.toPx() else if (it.minor) 3.dp.toPx() else 4.dp.toPx(), StrokeCap.Round)
            }
            val p = 2.dp.toPx()
            drawRect(ink, Offset(cx - p / 2, 0f), Size(p, 12.dp.toPx()))
        }
        Column(Modifier.fillMaxWidth().padding(top = 72.dp, start = 40.dp, end = 40.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Text(item.group + if (n > 1) ", ${now - first + 1} of $n" else "", color = item.color, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
            Text(item.text, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center, fontWeight = FontWeight.Black, fontSize = 22.sp, lineHeight = 24.sp, modifier = Modifier.padding(vertical = 4.dp))
            Text(item.whenText, color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
        }
        prev?.let { Text("‹ ${it.group}", Modifier.align(Alignment.BottomStart).heightIn(min = 44.dp).clickable { onIndex(first - 1) }.padding(horizontal = 12.dp, vertical = 12.dp), fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        next?.let { Text("${it.group} ›", Modifier.align(Alignment.BottomEnd).heightIn(min = 44.dp).clickable { onIndex(last + 1) }.padding(horizontal = 12.dp, vertical = 12.dp), fontWeight = FontWeight.ExtraBold, fontSize = 14.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

// ---- grouping, until the server sends its own ----

private val HUES = listOf(Color(0xFF8FB8FF), Color(0xFFFFB08A), Color(0xFFC9A7FF), Color(0xFF6EE7B7), Color(0xFFFDD663), Color(0xFFFF9A8F))
private val SMALL = Regex("^(hi|hey|hello|thanks|thank you|ok|okay|cool|good (morning|night|evening)|how are you).{0,18}$", RegexOption.IGNORE_CASE)
private val TOPICS = listOf(
    Regex("remind|alarm", RegexOption.IGNORE_CASE) to "Reminders", Regex("week|calendar|event|schedule|meeting", RegexOption.IGNORE_CASE) to "Your week",
    Regex("mail|email|inbox|send", RegexOption.IGNORE_CASE) to "Mail", Regex("convert|naira|dollar|rate|spend|\\$|₦", RegexOption.IGNORE_CASE) to "Money",
    Regex("brief|weather|today|morning", RegexOption.IGNORE_CASE) to "This morning", Regex("watch|price|page|website", RegexOption.IGNORE_CASE) to "Watching",
    Regex("ticket|cinema|movie|seat|book", RegexOption.IGNORE_CASE) to "Booking",
)

/** For now Annie groups by kind of request. The server will group by subject and send the names. */
class Grouping(messages: List<uniffi.annie_core.Message>) {
    val questions = messages.mapIndexedNotNull { i, m -> if (m.mine) i to m else null }
    private val names = questions.map { (_, m) ->
        when {
            m.smallTalk -> "Just chatting"
            m.groupName.isNotBlank() -> m.groupName
            SMALL.matches(m.text.trim()) -> "Just chatting"
            else -> TOPICS.firstOrNull { it.first.containsMatchIn(m.text) }?.second ?: "General"
        }
    }
    private val colors = names.distinct().withIndex().associate { (i, n) -> n to HUES[i % HUES.size] }
    fun name(q: Int) = names[q]
    val items = questions.mapIndexed { q, (_, m) -> DialItem(names[q], colors.getValue(names[q]), m.text, android.text.format.DateUtils.getRelativeTimeSpanString(runCatching { java.time.Instant.parse(m.at).toEpochMilli() }.getOrDefault(System.currentTimeMillis())).toString(), names[q] == "Just chatting") }
}
