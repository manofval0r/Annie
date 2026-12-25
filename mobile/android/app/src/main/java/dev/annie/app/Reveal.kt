package dev.annie.app

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import kotlin.math.hypot
import kotlin.math.max
import kotlinx.coroutines.launch

/** Changes the theme from a point on screen: the new one grows out of it as a circle. */
val LocalReveal = staticCompositionLocalOf<(Offset, () -> Unit) -> Unit> { { _, change -> change() } }

/**
 * Keeps a picture of the screen as it was, switches underneath it, then cuts a growing hole in the
 * picture around where the sun or moon was touched.
 */
@Composable
fun Revealing(content: @Composable () -> Unit) {
    val layer = rememberGraphicsLayer()
    val scope = rememberCoroutineScope()
    var old by remember { mutableStateOf<ImageBitmap?>(null) }
    var centre by remember { mutableStateOf(Offset.Zero) }
    val grow = remember { Animatable(0f) }
    val change: (Offset, () -> Unit) -> Unit = { at, apply ->
        if (!Prefs.animate || old != null) apply() else scope.launch {
            old = layer.toImageBitmap()
            centre = at
            grow.snapTo(0f)
            apply()
            grow.animateTo(1f, tween(700, easing = FastOutSlowInEasing))
            old = null
        }
    }
    Box(Modifier.fillMaxSize()) {
        Box(Modifier.fillMaxSize().drawWithContent { layer.record { this@drawWithContent.drawContent() }; drawLayer(layer) }) {
            CompositionLocalProvider(LocalReveal provides change, content = content)
        }
        old?.let { picture ->
            Canvas(Modifier.fillMaxSize()) {
                val reach = hypot(max(centre.x, size.width - centre.x), max(centre.y, size.height - centre.y))
                val hole = Path().apply { addOval(Rect(centre, max(1f, grow.value * reach))) }
                clipPath(hole, ClipOp.Difference) { drawImage(picture) }
            }
        }
    }
}
