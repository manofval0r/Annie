package dev.annie.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import kotlin.random.Random
import kotlinx.coroutines.delay

private const val WIDTH = 32
private const val HEIGHT = 29

/** The strip holds three tail positions for each of these, then one frame of her asleep. */
private enum class Eyes { Open, Closed, Happy }
private const val ASLEEP = 9
private val TAIL = intArrayOf(0, 1, 2, 1)

/**
 * Annie, in the web mascot's own pixels. She blinks, moves her tail faster when busy, and likes
 * being tapped. `height` is rounded so each pixel covers whole screen pixels and stays sharp.
 */
@Composable
fun Cat(height: Dp, modifier: Modifier = Modifier, busy: Boolean = false, asleep: Boolean = false) {
    if (!Prefs.showCat) {
        androidx.compose.foundation.layout.Spacer(modifier.size(height))
        return
    }
    val frames = ImageBitmap.imageResource(R.drawable.annie_frames)
    val density = LocalDensity.current
    val scale = with(density) { (height.toPx() / HEIGHT).toInt().coerceAtLeast(1) }
    val haptics = LocalHapticFeedback.current
    val context = LocalContext.current
    // The phone's "remove animations" setting.
    val system = remember { android.provider.Settings.Global.getFloat(context.contentResolver, android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
    val still = system || !Prefs.animate
    var tail by remember { mutableIntStateOf(0) }
    var eyes by remember { mutableStateOf(Eyes.Open) }
    var petted by remember { mutableLongStateOf(0) }

    if (!still && !asleep) LaunchedEffect(busy) {
        while (true) {
            delay(if (busy) 210 else 820)
            tail = (tail + 1) % TAIL.size
        }
    }
    LaunchedEffect(petted, still, asleep) {
        if (petted > 0) {
            eyes = Eyes.Happy
            delay(1400)
        }
        eyes = Eyes.Open
        while (!still && !asleep) {
            delay(Random.nextLong(2500, 6000))
            eyes = Eyes.Closed
            delay(140)
            eyes = Eyes.Open
        }
    }

    Canvas(
        // A working Annie does not count: the roaming one is busy with her.
        (if (busy) modifier else modifier.otherCat())
            .size(with(density) { (WIDTH * scale).toDp() }, with(density) { (HEIGHT * scale).toDp() })
            .clickable(remember { MutableInteractionSource() }, null, onClickLabel = "Pet Annie") {
                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                petted++
            },
    ) {
        val frame = if (asleep) ASLEEP else eyes.ordinal * 3 + TAIL[tail]
        drawImage(frames, IntOffset(frame * WIDTH, 0), IntSize(WIDTH, HEIGHT), IntOffset.Zero, IntSize(WIDTH * scale, HEIGHT * scale), filterQuality = FilterQuality.None)
    }
}
