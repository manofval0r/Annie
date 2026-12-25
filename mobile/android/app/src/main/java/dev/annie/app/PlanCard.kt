package dev.annie.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.ui.unit.Dp
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import uniffi.annie_core.Account
import uniffi.annie_core.Allowance
import uniffi.annie_core.Usage
import uniffi.annie_core.Waiting

private fun planName(plan: String) = plan.replaceFirstChar { it.uppercase() }

private fun short(n: UInt): String = when {
    n >= 1_000_000u -> "%.1fM".format(n.toDouble() / 1_000_000).replace(".0M", "M")
    n >= 1_000u -> "%.1fk".format(n.toDouble() / 1_000).replace(".0k", "k")
    else -> "$n"
}

/** What is left, said large, over as many paws. They are walked off as it is used, as on the web. */
@Composable
private fun Meter(label: String, a: Allowance) {
    val part = (a.used.toFloat() / a.limit.toFloat().coerceAtLeast(1f)).coerceIn(0f, 1f)
    Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}) {
        Row(verticalAlignment = Alignment.Bottom) {
            Text(label, Modifier.weight(1f), fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
            Text("%.1f%% left".format((1f - part) * 100), fontWeight = FontWeight.Black, fontSize = 20.sp)
        }
        PawTrail(1f - part, Modifier.padding(vertical = 4.dp))
        Text("${short(a.used)} of ${short(a.limit)} tokens used", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** How much of the plan is used, and the way to a bigger one for anyone not already on the biggest. */
@Composable
fun PlanCard(annie: Annie, modifier: Modifier = Modifier, compact: Boolean = false) {
    var usage by remember { mutableStateOf<Usage?>(null) }
    var upgrading by remember { mutableStateOf(false) }
    var listing by remember { mutableStateOf(false) }
    LaunchedEffect(annie.account, annie.messages.size) { annie.quietly { usage() }?.let { usage = it } }
    val u = usage ?: return

    Surface(modifier.fillMaxWidth(), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        // In the chat menu: today only. The rest lives in Settings.
        if (compact) {
            Box(Modifier.padding(horizontal = 16.dp, vertical = 12.dp)) { Meter("Today", u.day) }
            return@Surface
        }
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text("${planName(u.plan)} plan", fontWeight = FontWeight.Black, fontSize = 22.sp)
            Meter("Today", u.day)
            Meter("This week", u.week)
            Column {
                Text("Rules Annie always keeps", fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                Text(
                    if (u.plan == "base") "Part of Pro and Max. Rules you already have still apply." else "In the chat, type /rule and then what she should always do.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp,
                )
            }
            if (offers(u.plan).isNotEmpty()) Surface({ upgrading = true }, Modifier.fillMaxWidth().heightIn(min = 54.dp), shape = RoundedCornerShape(27.dp), color = Color.Transparent, contentColor = Color.White) {
                Box(Modifier.background(Brush.horizontalGradient(listOf(Color(0xFF3B2A63), Color(0xFFC0604F)))).heightIn(min = 54.dp), contentAlignment = Alignment.Center) {
                    Text("Upgrade to ${if (u.plan == "pro") "Max" else "Pro"}", fontWeight = FontWeight.Black, fontSize = 16.sp)
                }
            }
            if (u.owner) TextButton({ listing = true }, Modifier.heightIn(min = 48.dp)) { Text("Owner: see the waitlist") }
        }
    }
    if (upgrading) Upgrade(annie, u.plan) { upgrading = false }
    if (listing) Waitlist(annie) { listing = false }
}

/** The plans above this one. */
internal fun offers(plan: String): List<String> = when (plan) {
    "max" -> emptyList()
    "pro" -> listOf("max")
    else -> listOf("pro", "max")
}

/** Only the plans above the one held, each saying what it gives. The figures are the server's own limits. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Upgrade(annie: Annie, held: String, onClose: () -> Unit) {
    var email by remember { mutableStateOf((annie.account as? Account.SignedIn)?.user?.email.orEmpty()) }
    var note by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    fun join(plan: String) {
        note = "Adding you…"
        scope.launch {
            note = annie.tried { joinWaitlist(email, plan) } ?: "You're on the ${planName(plan)} waitlist. We'll write when it opens."
        }
    }
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 16.dp).padding(bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("More of Annie", fontWeight = FontWeight.Black, fontSize = 30.sp)
            Text("Upgrades aren't open yet. Join a waitlist and you'll hear first.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (held == "base") PlanOffer("Pro", "2.5×", "200k tokens a day, 1M a week", listOf(Color(0xFF3B2A63), Color(0xFFC0604F)), email.isNotBlank()) { join("pro") }
            PlanOffer("Max", if (held == "pro") "2.5×" else "6×", "500k tokens a day, 2.5M a week", listOf(Color(0xFF0B1430), Color(0xFF8A5A0B)), email.isNotBlank()) { join("max") }
            if (email.isBlank() || annie.account !is Account.SignedIn) OutlinedTextField(
                email, { email = it }, Modifier.fillMaxWidth(), label = { Text("Your email") }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            )
            if (note.isNotEmpty()) Text(note, fontWeight = FontWeight.ExtraBold)
        }
    }
}

@Composable
private fun PlanOffer(name: String, times: String, limits: String, sky: List<Color>, ready: Boolean, join: () -> Unit) {
    Column(Modifier.fillMaxWidth().background(Brush.linearGradient(sky), RoundedCornerShape(Corner.card)).padding(18.dp)) {
        Text(name, fontWeight = FontWeight.Black, fontSize = 22.sp, color = Color.White)
        Text("$times what you have now", fontWeight = FontWeight.Black, fontSize = 30.sp, color = Color.White, lineHeight = 34.sp)
        Text(limits, fontSize = 14.sp, color = Color.White.copy(alpha = 0.85f))
        Surface(join, Modifier.padding(top = 14.dp).heightIn(min = 48.dp), enabled = ready, shape = RoundedCornerShape(24.dp), color = Color.White, contentColor = Color(0xFF0D0E11)) {
            Box(Modifier.heightIn(min = 48.dp).padding(horizontal = 20.dp), contentAlignment = Alignment.Center) { Text("Join the $name waitlist", fontWeight = FontWeight.ExtraBold) }
        }
    }
}

@Composable
private fun Waitlist(annie: Annie, onClose: () -> Unit) {
    var entries by remember { mutableStateOf<List<Waiting>?>(null) }
    var problem by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { problem = annie.tried { entries = waitlist() } }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Waitlist" + (entries?.let { " (${it.size})" } ?: "")) },
        text = {
            Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState())) {
                val list = entries
                when {
                    problem != null -> Text(problem!!)
                    list == null -> Text("Loading…")
                    list.isEmpty() -> Text("Nobody yet.")
                    else -> list.forEach {
                        Row(Modifier.padding(vertical = 6.dp)) {
                            Text(it.email, Modifier.weight(1f))
                            Spacer(Modifier.width(8.dp))
                            Text("${it.plan} · ${it.createdAt.take(10)}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClose) { Text("Close") } },
    )
}
