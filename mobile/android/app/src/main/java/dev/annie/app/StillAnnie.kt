package dev.annie.app

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlin.math.max
import kotlin.math.roundToInt

/** Annie in one place, sitting (or asleep when offline): the roaming sheet, scaled by a whole number so she stays crisp.
 * `alone`: roaming Annie steps aside for her. Not on a card that scrolls by, or she would blink out as it passes. */
@Composable
fun StillAnnie(height: Dp, asleep: Boolean = false, alone: Boolean = true) {
    if (!Prefs.showCat) {
        Spacer(Modifier.size(height))
        return
    }
    val sheet = ImageBitmap.imageResource(R.drawable.annie_roam)
    val k = with(LocalDensity.current) { max(1, (height.toPx() / 70f).toInt()) }
    var frame by remember { mutableIntStateOf(0) }
    val alive = Prefs.animate
    LaunchedEffect(alive, asleep) {
        frame = 0
        while (alive) { delay(if (asleep) 500L else 333L); frame = (frame + 1) % 4 }
    }
    val size = with(LocalDensity.current) { Pair((64 * k).toDp(), (70 * k).toDp()) }
    Canvas(Modifier.size(size.first, size.second).then(if (alone) Modifier.otherCat() else Modifier).semantics { contentDescription = "Annie" }) {
        val x = frame * 168 + if (asleep) 56 else 46
        val y = if (asleep) 4 * 124 + 32 else 124 + 28
        drawImage(sheet, IntOffset(x, y), IntSize(64, 70), IntOffset.Zero, IntSize(64 * k, 70 * k), filterQuality = FilterQuality.None)
    }
}
