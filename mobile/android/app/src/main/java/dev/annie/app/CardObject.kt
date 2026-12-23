package dev.annie.app

import android.content.Context
import android.graphics.ImageDecoder
import android.graphics.drawable.Animatable2
import android.graphics.drawable.AnimatedImageDrawable
import android.graphics.drawable.Drawable
import android.widget.ImageView
import androidx.annotation.RawRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import uniffi.annie_core.Card
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

/**
 * The mockup's 3D objects. The web draws them live; here they are the same scenes, filmed: an entrance that
 * plays once, then a calm loop (web/scripts/render-objects.mjs). The calendar is a still with a blank page,
 * so it can carry the real date.
 */
enum class CardArtwork(@param:RawRes val enter: Int, @param:RawRes val loop: Int) {
    LIST(R.raw.object_list_enter, R.raw.object_list_loop),
    BELL(R.raw.object_bell_enter, R.raw.object_bell_loop),
    MAIL(R.raw.object_mail_enter, R.raw.object_mail_loop),
    COIN(R.raw.object_coin_enter, R.raw.object_coin_loop),
    NAIRA(R.raw.object_naira_enter, R.raw.object_naira_loop),
    PAGE(R.raw.object_page_enter, R.raw.object_page_loop),
    CLOCK(R.raw.object_clock_enter, R.raw.object_clock_loop),
    CALENDAR(R.raw.object_calendar, R.raw.object_calendar),
}

fun objectFor(card: Card): CardArtwork? = when (card.kind) {
    "todo" -> CardArtwork.LIST
    "reminder" -> CardArtwork.BELL
    "emails", "email_detail", "email_draft" -> CardArtwork.MAIL
    "currency" -> if (card.title.contains("NGN") || card.figure.contains("₦")) CardArtwork.NAIRA else CardArtwork.COIN
    "subscriptions" -> CardArtwork.COIN
    "watcher", "browser", "search", "file" -> CardArtwork.PAGE
    "calendar", "plan", "briefing" -> CardArtwork.CALENDAR
    "automation" -> CardArtwork.CLOCK
    else -> null
}

private suspend fun load(context: Context, id: Int): Drawable? = withContext(Dispatchers.IO) {
    runCatching { ImageDecoder.decodeDrawable(ImageDecoder.createSource(context.resources, id)) }.getOrNull()
}

/** Stands on the card's top-right corner, 46 dp above its edge, and takes no touches. */
@Composable
fun CardObject(art: CardArtwork, modifier: Modifier = Modifier) {
    // The picture is wider than the object on every side, so nothing is cut while it moves.
    Box(modifier.requiredSize(158.dp).offset(x = (-2).dp, y = (-2).dp).clearAndSetSemantics {}) {
        if (art == CardArtwork.CALENDAR) Today() else Film(art, Modifier.align(Alignment.Center).requiredSize(226.dp))
    }
}

@Composable
private fun Film(art: CardArtwork, modifier: Modifier) {
    var entered by rememberSaveable(art) { mutableStateOf(false) }
    val move = Prefs.animate
    var view by remember { mutableStateOf<ImageView?>(null) }
    LaunchedEffect(view, art, move) {
        val v = view ?: return@LaunchedEffect
        val loop = load(v.context, art.loop) ?: return@LaunchedEffect
        val rest = { v.setImageDrawable(loop); if (move) (loop as? AnimatedImageDrawable)?.start() }
        val enter = if (move && !entered) load(v.context, art.enter) as? AnimatedImageDrawable else null
        if (enter == null) { rest(); return@LaunchedEffect }
        enter.registerAnimationCallback(object : Animatable2.AnimationCallback() {
            override fun onAnimationEnd(d: Drawable) { entered = true; rest() }
        })
        v.setImageDrawable(enter)
        enter.start()
    }
    AndroidView({ ImageView(it).also { v -> view = v } }, modifier, onRelease = { (it.drawable as? AnimatedImageDrawable)?.stop(); it.setImageDrawable(null) })
}

/** The desk calendar with today on it, swaying a little. */
@Composable
private fun BoxScope.Today() {
    val pop = remember { Animatable(if (Prefs.animate) 0f else 1f) }
    LaunchedEffect(Unit) { pop.animateTo(1f, spring(0.55f, Spring.StiffnessLow)) }
    val t = loop(9000)
    val today = remember { LocalDate.now() }
    var page by remember { mutableStateOf<ImageView?>(null) }
    LaunchedEffect(page) { page?.let { it.setImageDrawable(load(it.context, R.raw.object_calendar)) } }
    Box(
        Modifier.align(Alignment.Center).requiredSize(226.dp).graphicsLayer {
            val w = kotlin.math.sin(t.value * 2 * Math.PI).toFloat()
            scaleX = pop.value; scaleY = pop.value
            rotationY = w * 4f - (1 - pop.value) * 60f
            rotationZ = w * 0.8f
            cameraDistance = 12f * density
        },
    ) {
        AndroidView({ ImageView(it).also { v -> page = v } }, Modifier.fillMaxSize())
        // Written with the tilt the picture was filmed at.
        Box(Modifier.fillMaxSize().graphicsLayer { rotationY = 20f; rotationX = -7f; rotationZ = -1.7f; cameraDistance = 14f * density }, contentAlignment = Alignment.TopCenter) {
            Text(today.month.getDisplayName(TextStyle.FULL, Locale.getDefault()).uppercase(), Modifier.padding(top = 73.dp), color = Color(0xFFFFF4EE), fontSize = 10.sp, lineHeight = 14.sp, fontWeight = FontWeight.Black, letterSpacing = 0.8.sp, maxLines = 1)
            Text(today.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.getDefault()).uppercase(), Modifier.padding(top = 92.dp), color = Color(0xFF7C8593), fontSize = 10.sp, lineHeight = 12.sp, fontWeight = FontWeight.ExtraBold)
            Text("${today.dayOfMonth}", Modifier.padding(top = 103.dp), color = Color(0xFF15171D), fontSize = 38.sp, lineHeight = 40.sp, fontWeight = FontWeight.Black)
        }
    }
}
