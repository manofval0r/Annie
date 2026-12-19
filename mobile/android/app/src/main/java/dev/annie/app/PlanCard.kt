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
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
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
    n >= 1_000u -> "${(n.toDouble() / 1000).toInt()}k"
    else -> "$n"
}

@Composable
private fun Dial(label: String, a: Allowance, size: Dp = 48.dp) {
    val part = (a.used.toFloat() / a.limit.toFloat().coerceAtLeast(1f)).coerceIn(0f, 1f)
    Row(
        Modifier.clearAndSetSemantics { contentDescription = "$label: ${a.used} of ${a.limit} tokens used" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(contentAlignment = Alignment.Center) {
        CircularProgressIndicator(
            progress = { part },
            modifier = Modifier.size(size),
            color = if (part >= 1f) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
            trackColor = MaterialTheme.colorScheme.outlineVariant,
            strokeWidth = if (size > 60.dp) 10.dp else 6.dp,
        )
            if (size > 60.dp) Text("${(part * 100).toInt()}%", fontWeight = FontWeight.Black, fontSize = 18.sp)
        }
        Column(Modifier.padding(start = 10.dp)) {
            Text(label, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
            Text("${short(a.used)} of ${short(a.limit)} tokens", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** How much of the plan is used, the way to ask for more, and for the owner who has asked. */
@Composable
fun PlanCard(annie: Annie, modifier: Modifier = Modifier, compact: Boolean = false) {
    var usage by remember { mutableStateOf<Usage?>(null) }
    var upgrading by remember { mutableStateOf(false) }
    var listing by remember { mutableStateOf(false) }
    LaunchedEffect(annie.account, annie.messages.size) { annie.quietly { usage() }?.let { usage = it } }
    val u = usage ?: return

    // In the chat menu: today only, small. The rest lives in Settings.
    if (compact) {
        Surface(modifier.fillMaxWidth(), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
            Box(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) { Dial("Today", u.day) }
        }
        return
    }

    Surface(modifier.fillMaxWidth(), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(16.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${planName(u.plan)} plan", Modifier.weight(1f), fontWeight = FontWeight.ExtraBold, fontSize = 19.sp)
                if (u.owner) TextButton({ listing = true }, Modifier.heightIn(min = 48.dp)) { Text("Waitlist") }
                if (offers(u.plan).isNotEmpty()) OutlinedButton({ upgrading = true }, Modifier.heightIn(min = 48.dp)) { Text("Upgrade") }
            }
            Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Dial("Today", u.day, 92.dp)
                Dial("This week", u.week, 92.dp)
            }
        }
    }
    if (upgrading) Upgrade(annie, offers(u.plan)) { upgrading = false }
    if (listing) Waitlist(annie) { listing = false }
}

/** The plans above this one. */
internal fun offers(plan: String): List<String> = when (plan) {
    "max" -> emptyList()
    "pro" -> listOf("max")
    else -> listOf("pro", "max")
}

@Composable
private fun Upgrade(annie: Annie, plans: List<String>, onClose: () -> Unit) {
    var email by remember { mutableStateOf((annie.account as? Account.SignedIn)?.user?.email.orEmpty()) }
    var note by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    fun join(plan: String) {
        note = "Adding you…"
        scope.launch {
            note = annie.tried { joinWaitlist(email, plan) } ?: "You're on the ${planName(plan)} waitlist."
        }
    }
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text("Upgrades aren't open yet") },
        text = {
            Column {
                Text("Join the waitlist and we'll write when they are.")
                OutlinedTextField(
                    email, { email = it }, Modifier.fillMaxWidth().padding(top = 12.dp),
                    label = { Text("Your email") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                )
                Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    plans.forEach { plan ->
                        OutlinedButton({ join(plan) }, Modifier.weight(1f).heightIn(min = 48.dp), enabled = email.isNotBlank()) { Text("Join for ${planName(plan)}") }
                    }
                }
                if (note.isNotEmpty()) Text(note, Modifier.padding(top = 10.dp), fontWeight = FontWeight.ExtraBold)
            }
        },
        confirmButton = { TextButton(onClose) { Text("Close") } },
    )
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
