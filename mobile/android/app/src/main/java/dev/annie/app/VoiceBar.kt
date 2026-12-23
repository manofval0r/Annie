package dev.annie.app

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

/** Voice for one chat: hears into the message box, or carries a conversation. Gone from the screen, it is silent. */
@Composable
fun rememberVoice(annie: Annie): Voice {
    val context = LocalContext.current
    val voice = remember { Voice(context.applicationContext) }
    val owner = LocalLifecycleOwner.current
    var before by remember { androidx.compose.runtime.mutableStateOf("") }
    // How many messages there were when the last thing was said, to know her answer when it comes.
    var asked by remember { mutableIntStateOf(0) }
    voice.say = { annie.notice = it }
    voice.tapNeeded = { needsTap(annie.messages.lastOrNull()) }
    voice.onHeard = { text, send ->
        if (send) { asked = annie.messages.size; annie.send(text) } else annie.draft = if (before.isBlank()) text else "$before $text"
    }
    LaunchedEffect(voice.talk) { if (voice.talk == Talk.OFF) before = "" else if (voice.talk == Talk.DICTATE && before.isEmpty()) before = annie.draft.trim() }
    // Her answer is in: she says it.
    LaunchedEffect(voice.talk, annie.working, annie.messages) {
        if (voice.talk != Talk.THINK || annie.working != null) return@LaunchedEffect
        val last = annie.messages.lastOrNull() ?: return@LaunchedEffect
        if (last.mine && last.waiting && !annie.online) { voice.say("You're offline. That will be sent later."); voice.stop() }
        else if (!last.mine && annie.messages.size > asked) voice.answer(spoken(last.blocks), needsTap(last))
    }
    // The tap that was asked for has been made: carry on.
    LaunchedEffect(annie.messages.size) { if (voice.talk == Talk.TAP && !needsTap(annie.messages.lastOrNull()) && annie.messages.lastOrNull()?.mine == false) voice.poke() }
    DisposableEffect(owner) {
        val watch = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_PAUSE) voice.stop() }
        owner.lifecycle.addObserver(watch)
        onDispose { owner.lifecycle.removeObserver(watch); voice.destroy() }
    }
    val view = LocalView.current
    DisposableEffect(voice.talk == Talk.OFF) { view.keepScreenOn = voice.talk != Talk.OFF; onDispose { view.keepScreenOn = false } }
    return voice
}

/** Asks for the microphone the first time, then does [go]. */
@Composable
fun withMicrophone(refused: () -> Unit, go: () -> Unit): () -> Unit {
    val context = LocalContext.current
    val now by rememberUpdatedState(go)
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { if (it) now() else refused() }
    return { if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) now() else ask.launch(Manifest.permission.RECORD_AUDIO) }
}

/** What is happening while talking, above the message box: her eyes, the words, and a way out. */
@Composable
fun VoiceBar(voice: Voice, modifier: Modifier = Modifier) {
    val talk = voice.talk
    if (talk == Talk.OFF) return
    val (title, line) = when (talk) {
        Talk.DICTATE -> "Listening" to "It goes in the box, for you to send"
        Talk.LISTEN -> "Listening" to voice.heard.ifEmpty { "Say it, then pause" }
        Talk.THINK -> "Thinking" to voice.heard
        Talk.SPEAK -> "Speaking" to "Tap to interrupt"
        else -> "Your tap, please" to "Yes and no are always a tap. Tap here to keep talking"
    }
    val mute = MaterialTheme.colorScheme.onSurfaceVariant
    Surface(voice::poke, modifier.fillMaxWidth().padding(bottom = 8.dp).ledge("voice").animateContentSize(), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(46.dp, 32.dp).background(MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(4.dp)), contentAlignment = Alignment.Center) {
                    BadgeEyes(when (talk) { Talk.THINK -> BADGE_BUSY; Talk.SPEAK -> BADGE_OK; Talk.TAP -> androidx.compose.ui.graphics.Color(0xFFFDD663); else -> androidx.compose.ui.graphics.Color(0xFFF4F6F8) }, Modifier)
                }
                Column(Modifier.weight(1f).padding(horizontal = 12.dp).semantics { liveRegion = LiveRegionMode.Polite }) {
                    Text(title, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                    Text(line, color = mute, fontSize = 14.sp, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold, maxLines = 3, overflow = TextOverflow.Ellipsis)
                }
                if (talk == Talk.DICTATE || talk == Talk.LISTEN) Hearing(voice.level)
                SmallButton("Stop", go = voice::stop)
            }
            if (talk == Talk.DICTATE) Row(Modifier.padding(top = 10.dp)) { SmallButton("Have a conversation instead", go = voice::converse) }
        }
    }
}

/** Five bars that rise with the voice, so it is plain that she hears. */
@Composable
private fun Hearing(level: Float) {
    val l by animateFloatAsState(level, label = "level")
    val ink = MaterialTheme.colorScheme.onSurface
    Canvas(Modifier.padding(end = 12.dp).size(30.dp, 26.dp)) {
        val w = 3.5.dp.toPx(); val gap = (size.width - 5 * w) / 4
        listOf(0.45f, 0.8f, 1f, 0.7f, 0.4f).forEachIndexed { i, k ->
            val h = (size.height * (0.16f + 0.84f * l * k)).coerceAtLeast(w)
            drawRoundRect(ink, Offset(i * (w + gap), (size.height - h) / 2), Size(w, h), CornerRadius(w / 2))
        }
    }
}
