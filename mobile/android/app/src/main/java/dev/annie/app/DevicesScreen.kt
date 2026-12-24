package dev.annie.app

import android.text.format.DateUtils
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import uniffi.annie_core.Action
import uniffi.annie_core.Screen
import java.time.Instant

/** A device drawn in lines, on nothing: a phone, a laptop, a browser window or a paper plane. */
@Composable
fun DeviceArt(kind: DeviceKind, size: Dp, ink: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.size(size)) {
        val u = this.size.width / 24f
        val pen = Stroke(1.8f * u, cap = StrokeCap.Round, join = StrokeJoin.Round)
        fun box(x: Float, y: Float, w: Float, h: Float, r: Float) = drawRoundRect(ink, Offset(x * u, y * u), Size(w * u, h * u), CornerRadius(r * u), style = pen)
        fun line(x1: Float, y1: Float, x2: Float, y2: Float) = drawLine(ink, Offset(x1 * u, y1 * u), Offset(x2 * u, y2 * u), 1.8f * u, StrokeCap.Round)
        when (kind) {
            DeviceKind.PHONE -> { box(7f, 2.5f, 10f, 19f, 2.5f); line(10.5f, 18.5f, 13.5f, 18.5f) }
            DeviceKind.COMPUTER -> { box(4.5f, 5f, 15f, 10.5f, 1.5f); line(2f, 19f, 22f, 19f) }
            DeviceKind.BROWSER -> { box(3f, 4f, 18f, 16f, 2.5f); line(3f, 9f, 21f, 9f); line(6f, 6.5f, 6.2f, 6.5f) }
            DeviceKind.CHAT -> drawPath(Path().apply { moveTo(21f * u, 4f * u); lineTo(3f * u, 11f * u); lineTo(10f * u, 14f * u); lineTo(13f * u, 21f * u); close(); moveTo(10f * u, 14f * u); lineTo(21f * u, 4f * u) }, ink, style = pen)
        }
    }
}

private fun colourOf(device: LinkedDevice) = when {
    device.name.equals("Telegram", true) -> Color(0xFF1D7FB8)
    device.name.equals("Whatsapp", true) -> Color(0xFF1F7A4C)
    device.name.equals("Discord", true) -> Color(0xFF454FBF)
    device.kind == DeviceKind.BROWSER -> Color(0xFF2F6B4F)
    device.kind == DeviceKind.COMPUTER -> Color(0xFF5B3A8E)
    device.kind == DeviceKind.PHONE -> Color(0xFFA8491A)
    else -> Color(0xFF1F6FD1)
}

/** "Active now", "Lagos, Nigeria · 2 hours ago", or just what it is. */
fun seen(device: LinkedDevice): String {
    val ago = device.lastActiveAt?.let { iso -> runCatching { DateUtils.getRelativeTimeSpanString(Instant.parse(iso).toEpochMilli()).toString() }.getOrNull() }
    val time = if (device.current) "Active now" else ago
    return listOfNotNull(device.place, time).joinToString(" · ").ifEmpty { device.detail }
}

/** The peek in Settings: one line per device, at most three. */
@Composable
fun DeviceLine(device: LinkedDevice) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        DeviceArt(device.kind, 30.dp, MaterialTheme.colorScheme.onSurface)
        Column(Modifier.weight(1f).padding(start = 14.dp)) {
            Text(device.name, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
            Text(seen(device), color = MaterialTheme.colorScheme.onSurfaceVariant, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
        }
        if (device.current || device.lastActiveAt == null) Box(Modifier.size(9.dp).background(Color(0xFF4ADE80), RoundedCornerShape(5.dp)))
    }
}

@Composable
private fun Block(device: LinkedDevice, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    Surface(Modifier.fillMaxWidth().padding(top = 8.dp), shape = RoundedCornerShape(Corner.card), color = colourOf(device), contentColor = Color.White) {
        Box {
            DeviceArt(device.kind, 112.dp, Color.White.copy(alpha = 0.22f), Modifier.align(Alignment.TopEnd).padding(top = 6.dp, end = 6.dp))
            Column(Modifier.padding(16.dp)) {
                Text(device.name, fontWeight = FontWeight.Black, fontSize = 22.sp)
                Text(if (device.current) "This phone" else device.detail, fontSize = 13.sp, color = Color.White.copy(alpha = 0.85f))
                Text(seen(device), Modifier.padding(top = 22.dp), fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
                device.remove?.let { Surface(Modifier.padding(top = 8.dp), shape = RoundedCornerShape(20.dp), color = Color.White) { Box(Modifier.padding(horizontal = 6.dp)) { Buttons(listOf(it), enabled, onAction) } } }
            }
        }
    }
}

@Composable
fun DevicesScreen(annie: Annie, onBack: () -> Unit) {
    BackHandler(onBack = onBack)
    LaunchedEffect(Unit) { annie.load(Screen.INTEGRATIONS) }
    val devices = linkedDevices(annie)
    val enabled: (Action) -> Boolean = { annie.online }
    val onAction: (Action) -> Unit = { if (it is Action.Call) annie.perform(it, Screen.INTEGRATIONS) }
    val chats = devices.all.filter { it.kind == DeviceKind.CHAT }
    val machines = devices.all.filter { it.kind != DeviceKind.CHAT }
    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 720.dp).fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(horizontal = 10.dp).padding(bottom = 28.dp)) {
            TextButton(onBack, Modifier.padding(top = 6.dp).heightIn(min = 48.dp)) { Text("‹ Settings", fontWeight = FontWeight.ExtraBold, fontSize = 16.sp) }
            Text("Devices", Modifier.padding(horizontal = 8.dp).semantics { heading() }, fontWeight = FontWeight.Black, fontSize = 42.sp, letterSpacing = (-1.5).sp)
            // Dusk over the card: the one thing to do here is take her somewhere else.
            Column(
                Modifier.fillMaxWidth().padding(top = 14.dp).background(Brush.verticalGradient(listOf(Color(0xFF141B3C), Color(0xFF3B2A63), Color(0xFFC0604F))), RoundedCornerShape(Corner.card)).padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                StillAnnie(110.dp, alone = false)
                Text("Take me with you", fontWeight = FontWeight.Black, fontSize = 28.sp, color = Color.White)
                Text("Same memory, same reminders, wherever you are.", color = Color.White.copy(alpha = 0.85f), fontSize = 14.sp)
                devices.link?.let { Surface(Modifier.padding(top = 14.dp), shape = RoundedCornerShape(24.dp), color = Color.White) { Box(Modifier.padding(horizontal = 8.dp)) { Buttons(listOf(it), enabled, onAction) } } }
            }
            Head("Chats")
            if (chats.isEmpty()) Note("No chats linked yet. Get a code above and send it to Annie on Telegram.")
            chats.forEach { Block(it, enabled, onAction) }
            Head("Phones and computers")
            machines.forEach { Block(it, enabled, onAction) }
            if (machines.size == 1) Note("Your other phones and computers will show here, with where and when they were last used.")
            devices.signOutOthers?.let { Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.Center) { Buttons(listOf(it), enabled, onAction) } }
        }
    }
}

@Composable
private fun Head(text: String) = Text(text, Modifier.padding(start = 8.dp, top = 24.dp, bottom = 2.dp).semantics { heading() }, fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)

@Composable
private fun Note(text: String) = Text(text, Modifier.padding(horizontal = 8.dp, vertical = 8.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
