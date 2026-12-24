package dev.annie.app

import androidx.compose.ui.graphics.Color
import android.provider.Settings
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.changedToUp
import androidx.compose.ui.input.pointer.changedToUpIgnoreConsumed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlin.math.roundToInt

/**
 * The places roaming Annie can stand. Each key composable adds its own with [ledge]; the layout keeps
 * them current as the page scrolls. Read on the main thread only.
 */
class LedgeBook {
    val all = ArrayList<Ledge>()
    private val byKey = HashMap<String, Ledge>()
    /** How many big drawings of Annie are on screen. While there are any, this one steps aside. */
    var others by androidx.compose.runtime.mutableIntStateOf(0)
    /** Where the big one's feet were last, so roaming Annie carries on from there. */
    var feet: Offset? = null
    /** The last place a finger tapped, until Annie has taken note. */
    var tapped: Offset? = null

    fun put(key: String, left: Float, top: Float, right: Float) {
        val l = byKey.getOrPut(key) { Ledge(key).also { all.add(it) } }
        l.alive = true; l.pxLeft = left; l.pxTop = top; l.pxRight = right
    }

    fun remove(key: String) {
        byKey.remove(key)?.let { it.alive = false; all.remove(it) }
    }
}

val LocalLedges = staticCompositionLocalOf<LedgeBook?> { null }

private var ledgeCount = 0

/** A key of its own for each place this is called, kept while it stays on screen. */
@Composable
fun uniqueKey(): Int = remember { ++ledgeCount }

/** Marks the top edge of this composable as somewhere Annie can stand. A key starting "ok-" is a "Needs your OK" badge. */
@Composable
fun Modifier.ledge(key: String): Modifier {
    val book = LocalLedges.current ?: return this
    DisposableEffect(book, key) { onDispose { book.remove(key) } }
    return this.onGloballyPositioned { c ->
        if (c.isAttached) {
            val r = c.boundsInRoot()
            if (r.width > 0f && r.height > 0f) book.put(key, r.left, r.top, r.right) else book.remove(key)
        }
    }
}

/** Marks another drawing of Annie, so there is only ever one of her to see. */
@Composable
fun Modifier.otherCat(): Modifier {
    val book = LocalLedges.current ?: return this
    var seen by remember { mutableStateOf(false) }
    DisposableEffect(book) { onDispose { if (seen) { seen = false; book.others-- } } }
    return this.onGloballyPositioned { c ->
        val r = if (c.isAttached) c.boundsInRoot() else androidx.compose.ui.geometry.Rect.Zero
        val now = r.width > 0f && r.height > 0f
        if (now) book.feet = r.bottomCenter
        if (now != seen) { seen = now; book.others += if (now) 1 else -1 }
    }
}

/**
 * Annie, climbing the screen. She is drawn over everything and only takes touches on her own body.
 * Tap: she purrs. Hold or drag: she is picked up by the scruff. "Show the cat" off draws nothing; "Let her
 * move" off, or the phone's "Remove animations" on, shows her sitting still. One clock drives her, and it
 * stops when the app is in the background.
 */
@Composable
fun RoamingAnnie(book: LedgeBook, working: Boolean, covered: Boolean, modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var systemOff by remember { mutableStateOf(false) }
    DisposableEffect(lifecycle) {
        val watch = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_RESUME) systemOff = Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
        }
        lifecycle.addObserver(watch)
        onDispose { lifecycle.removeObserver(watch) }
    }
    val mode = Quiet.mode(Prefs.showCat, Prefs.animate, systemOff)
    if (mode == Mode.HIDDEN) return

    val density = LocalDensity.current
    val sheet = ImageBitmap.imageResource(R.drawable.annie_roam)
    // One art pixel is a whole number of device pixels, so the drawing stays crisp.
    val art = (density.density * 1.5f).roundToInt().coerceAtLeast(2)
    val s = art / 2f                    // device pixels per sprite pixel
    val uPx = 18.6f * art               // her unit, in device pixels
    val bodyW = (2.4f * uPx).roundToInt()
    val bodyH = (2.6f * uPx).roundToInt()
    val brain = remember { RoamBrain() }
    val ceilingPx = WindowInsets.statusBars.getTop(density) + with(density) { 64.dp.toPx() }
    brain.u = uPx.toDouble()
    brain.ceiling = ceilingPx / uPx.toDouble()
    brain.ledges = book.all
    var origin by remember { mutableStateOf(Offset.Zero) }
    val clock = remember { mutableLongStateOf(0L) }
    val workingNow by rememberUpdatedState(working)
    // A page over the big Annie hides that one, so this one stays out.
    val coveredNow by rememberUpdatedState(covered)
    val haptics = LocalHapticFeedback.current
    // Where her box was last put, in screen pixels, so a finger's place in the box maps to the screen.
    val placed = remember { FloatArray(2) }

    if (mode == Mode.STILL) brain.stillAt(2.5)

    LaunchedEffect(mode, lifecycle) {
        if (mode != Mode.ALIVE) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            var last = 0L
            // To check she is never missing: adb shell setprop log.tag.AnnieCat DEBUG, then read the log.
            val told = android.util.Log.isLoggable("AnnieCat", android.util.Log.DEBUG)
            while (true) {
                androidx.compose.runtime.withFrameNanos { now ->
                    val dt = if (last == 0L) 0.0 else (now - last) / 1e9
                    last = now
                    brain.working = workingNow
                    brain.aside = book.others > 0 && !coveredNow
                    if (brain.aside) book.feet?.let { brain.waitAt((it.x / uPx).toDouble(), (it.y / uPx).toDouble()) }
                    brain.sync()
                    book.tapped?.let { brain.pounce((it.x / uPx).toDouble(), (it.y / uPx).toDouble()); book.tapped = null }
                    brain.tick(dt)
                    if (told) android.util.Log.d("AnnieCat", "${now / 1_000_000} ${if (brain.aside) "big" else "small"} ${(brain.x * uPx).toInt()} ${(brain.y * uPx).toInt()} ${brain.on?.key}")
                    clock.longValue = now
                }
            }
        }
    }

    Box(modifier.fillMaxSize().onGloballyPositioned { origin = it.positionInRoot() }) {
        Box(
            Modifier
                .offset {
                    clock.longValue
                    // Read here and where she is drawn, so one Annie takes over from the other in the same frame.
                    if (book.others > 0 && !coveredNow) return@offset IntOffset(-9999, -9999)
                    placed[0] = (brain.x * uPx - bodyW / 2).toFloat(); placed[1] = (brain.y * uPx - bodyH).toFloat()
                    IntOffset((brain.x * uPx - origin.x - bodyW / 2).roundToInt(), (brain.y * uPx - origin.y - bodyH).roundToInt())
                }
                .size(with(density) { bodyW.toDp() }, with(density) { bodyH.toDp() })
                .semantics(mergeDescendants = true) {
                    contentDescription = "Annie"
                    onClick("Pet Annie") { if (mode == Mode.ALIVE) brain.tap(); true }
                }
                .then(if (mode == Mode.ALIVE) Modifier.pointerInput(brain, uPx) { gestures(brain, uPx, placed) { if (Prefs.vibrate) haptics.performHapticFeedback(HapticFeedbackType.LongPress) } } else Modifier)
                .drawBehind {
                    clock.longValue
                    val cx = size.width / 2f
                    val foot = size.height
                    // A soft shadow where her paws meet the ledge, smaller and fainter the higher she is.
                    if (!brain.held) {
                        val lift = brain.shadowLift.toFloat()
                        val k = 1f / (1f + lift * 0.45f)
                        val sy = foot + lift * uPx
                        val w = uPx * 1.25f * k
                        drawOval(Color.Black.copy(alpha = 0.30f * k), Offset(cx - w / 2, sy - uPx * 0.04f * k), androidx.compose.ui.geometry.Size(w, uPx * 0.2f * k))
                    }
                    val src = IntOffset(brain.frame * 168, brain.row * 124)
                    val dstOff = IntOffset((cx - 84 * s).roundToInt(), (foot - 96 * s).roundToInt())
                    val dstSize = IntSize((168 * s).roundToInt(), (124 * s).roundToInt())
                    if (brain.flip) scale(-1f, 1f, Offset(cx, foot)) {
                        drawImage(sheet, src, IntSize(168, 124), dstOff, dstSize, filterQuality = FilterQuality.None)
                    } else drawImage(sheet, src, IntSize(168, 124), dstOff, dstSize, filterQuality = FilterQuality.None)
                },
        )
    }
}

/** Tap, or hold for a third of a second (or drag past 9 dp) to pick her up. */
private suspend fun androidx.compose.ui.input.pointer.PointerInputScope.gestures(brain: RoamBrain, uPx: Float, placed: FloatArray, buzz: () -> Unit) {
    val slop = 9.dp.toPx()
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false)
        // 1 = tap, 2 = dragged, 0 = cancelled, null = held long enough.
        val first = withTimeoutOrNull(Pauses.HOLD_MS) {
            var out = -1
            while (out < 0) {
                val e = awaitPointerEvent()
                val c = e.changes.firstOrNull { it.id == down.id }
                out = when {
                    c == null -> 0
                    c.changedToUp() -> 1
                    (c.position - down.position).getDistance() > slop -> 2
                    else -> -1
                }
            }
            out
        }
        if (first == 1) { buzz(); brain.tap(); return@awaitEachGesture }
        if (first == 0) return@awaitEachGesture
        down.consume()
        brain.grab(); buzz()
        // Her place on screen is the finger's place plus where her box was drawn.
        fun root(p: Offset) = Offset(placed[0] + p.x, placed[1] + p.y)
        var last = root(down.position)
        while (true) {
            val e = awaitPointerEvent()
            val c = e.changes.firstOrNull { it.id == down.id } ?: break
            if (c.changedToUpIgnoreConsumed()) { c.consume(); break }
            val now = root(c.position)
            brain.dragBy(((now.x - last.x) / uPx).toDouble(), ((now.y - last.y) / uPx).toDouble())
            last = now
            c.consume()
        }
        brain.release()
    }
}
