package dev.annie.app

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.pulltorefresh.PullToRefreshState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/**
 * A new page or tab comes in from the side it lives on, as in the design: a short slide with a fade.
 * [place] is where it sits from left to right. Nothing moves the first time.
 */
fun Modifier.arrive(place: Int): Modifier = composed {
    var last by remember { mutableIntStateOf(place) }
    var from by remember { mutableIntStateOf(0) }
    val t = remember { Animatable(1f) }
    LaunchedEffect(place) {
        if (place == last) return@LaunchedEffect
        from = if (place < last) -1 else 1
        last = place
        t.snapTo(0f)
        t.animateTo(1f, tween(340, easing = CubicBezierEasing(0.2f, 0.8f, 0.3f, 1f)))
    }
    graphicsLayer {
        alpha = t.value
        translationX = (1f - t.value) * from * 26.dp.toPx()
    }
}

/** Where a finger tapped, so Annie can go there. Watches only: every touch still reaches what was tapped. */
fun Modifier.watchTaps(book: LedgeBook): Modifier = composed {
    var origin by remember { mutableStateOf(Offset.Zero) }
    onGloballyPositioned { origin = it.positionInRoot() }.pointerInput(book) {
        awaitEachGesture {
            val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
            while (true) {
                val c = awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.id == down.id } ?: break
                if ((c.position - down.position).getDistance() > viewConfiguration.touchSlop) break
                if (!c.pressed) { book.tapped = origin + c.position; break }
            }
        }
    }
}

/** Pull to refresh, in Annie's way: paw prints walk in as you pull, and keep walking while she fetches. */
@Composable
fun PawRefresh(state: PullToRefreshState, refreshing: Boolean, modifier: Modifier = Modifier) {
    val walk = loop(900)
    if (!refreshing && state.distanceFraction <= 0f) return
    val ink = MaterialTheme.colorScheme.onSurface
    Surface(
        modifier.graphicsLayer {
            val d = if (refreshing) 1f else state.distanceFraction.coerceIn(0f, 1.3f)
            translationY = (d - 1f) * 40.dp.toPx()
            alpha = d.coerceAtMost(1f)
        }.semantics { if (refreshing) contentDescription = "Refreshing" },
        RoundedCornerShape(22.dp), MaterialTheme.colorScheme.surfaceContainerHighest, shadowElevation = 6.dp,
    ) {
        Canvas(Modifier.size(92.dp, 44.dp)) {
            val u = 1.dp.toPx()
            for (i in 0..2) {
                val lit = if (refreshing) ((walk.value * 3).toInt() % 3) == i else state.distanceFraction >= (i + 1) / 3f
                val c = ink.copy(alpha = if (lit) 1f else 0.22f)
                val at = Offset((18 + i * 28) * u, (if (i == 1) 19 else 25) * u)
                drawOval(c, at + Offset(-7 * u, 0f), Size(14 * u, 11 * u))
                for ((dx, dy) in listOf(-9f to -5f, -3f to -9f, 3f to -9f, 9f to -5f)) drawCircle(c, 2.6f * u, at + Offset(dx * u, dy * u))
            }
        }
    }
}
