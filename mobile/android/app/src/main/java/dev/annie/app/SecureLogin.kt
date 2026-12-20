package dev.annie.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

/**
 * Username and password for a site, straight to the vault. The password is only ever in this box's own
 * memory: not saved with the screen, not in the chat, not in any message.
 */
@Composable
private fun LoginBox(annie: Annie, site: String?, onSaved: (String) -> Unit) {
    val scope = rememberCoroutineScope()
    var name by remember { mutableStateOf(site.orEmpty()) }
    var user by remember { mutableStateOf("") }
    var pass by remember { mutableStateOf("") }
    var shown by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (site == null) OutlinedTextField(name, { name = it.take(80) }, Modifier.fillMaxWidth(), label = { Text("Site") }, singleLine = true, keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Uri))
        OutlinedTextField(user, { user = it }, Modifier.fillMaxWidth(), label = { Text("Username or email") }, singleLine = true, keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Email))
        OutlinedTextField(
            pass, { pass = it }, Modifier.fillMaxWidth(), label = { Text("Password") }, singleLine = true,
            visualTransformation = if (shown) VisualTransformation.None else PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Password),
            trailingIcon = { TextButton({ shown = !shown }) { Text(if (shown) "Hide" else "Show") } },
        )
        Text("Goes straight to your vault. Annie never reads it.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Button(
            {
                busy = true
                scope.launch {
                    val ok = annie.saveLogin(name, user, pass)
                    pass = ""
                    busy = false
                    if (ok) { user = ""; onSaved(name.trim()) }
                }
            },
            Modifier.heightIn(min = 48.dp), enabled = !busy && annie.online && name.isNotBlank() && user.isNotBlank() && pass.isNotEmpty(),
        ) { Text(if (busy) "Saving…" else "Save") }
    }
}

/** The chat card: save the login, then carry on with what was being done. */
@Composable
fun SecureLoginCard(site: String, then: String, annie: Annie, modifier: Modifier = Modifier) {
    var done by remember { mutableStateOf(false) }
    Surface(modifier.fillMaxWidth(), RoundedCornerShape(20.dp), MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(16.dp)) {
            Text("Log in to $site", fontWeight = FontWeight.Black, fontSize = 18.sp, modifier = Modifier.padding(bottom = 10.dp))
            if (done) Text("Saved. Carrying on…", fontWeight = FontWeight.Bold)
            else LoginBox(annie, site) { done = true; annie.send("Yes, use my saved login for $it and continue: $then") }
        }
    }
}

/** Settings: what is saved, never the passwords. */
@Composable
fun SavedLogins(annie: Annie) {
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<List<uniffi.annie_core.SavedLogin>?>(null) }
    var adding by remember { mutableStateOf(false) }
    suspend fun load() { annie.savedLogins()?.let { list = it } }
    LaunchedEffect(annie.online) { if (list == null) load() }
    val shown = list ?: return
    Surface(Modifier.fillMaxWidth().padding(top = 12.dp), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(16.dp)) {
            Text("Saved logins", fontWeight = FontWeight.Black, fontSize = 18.sp)
            if (shown.isEmpty()) Text("Nothing saved. Annie never sees what you save.", Modifier.padding(top = 6.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
            shown.forEach { l ->
                Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(l.site, fontWeight = FontWeight.ExtraBold, maxLines = 1)
                        Text(l.username, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                    }
                    TextButton({ scope.launch { annie.deleteLogin(l.site); load() } }, Modifier.heightIn(min = 48.dp)) { Text("Delete") }
                }
            }
            TextButton({ adding = true }, Modifier.heightIn(min = 48.dp), enabled = annie.online) { Text("Add a login") }
        }
    }
    if (adding) AlertDialog(
        onDismissRequest = { adding = false },
        title = { Text("Add a login") },
        text = { LoginBox(annie, null) { adding = false; scope.launch { load() } } },
        confirmButton = { TextButton({ adding = false }) { Text("Close") } },
    )
}
