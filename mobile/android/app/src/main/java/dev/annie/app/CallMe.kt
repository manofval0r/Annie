package dev.annie.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch

/** The last step of getting in: what Annie should call you. */
@Composable
fun CallMe(annie: Annie, suggestion: String, onDone: () -> Unit) {
    var name by rememberSaveable { mutableStateOf(suggestion) }
    var problem by rememberSaveable { mutableStateOf<String?>(null) }
    var saving by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val save = {
        if (name.isNotBlank() && !saving) {
            saving = true
            scope.launch {
                problem = annie.tried { setName(name) }
                saving = false
                if (problem == null) onDone()
            }
        }
    }
    BackHandler(onBack = onDone)
    Surface(Modifier.fillMaxSize()) {
        Column(
            Modifier.safeDrawingPadding().imePadding().verticalScroll(rememberScrollState()).padding(28.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            StillAnnie(140.dp)
            Text(
                "What should I call you?",
                Modifier.padding(top = 20.dp).semantics { heading() },
                fontWeight = FontWeight.Black, fontSize = 32.sp, lineHeight = 36.sp, textAlign = TextAlign.Center,
            )
            Text("You can change it later in Settings.", Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
            OutlinedTextField(
                name, { name = it.take(40) },
                Modifier.widthIn(max = 420.dp).fillMaxWidth().padding(top = 24.dp),
                placeholder = { Text("Your name or nickname") }, singleLine = true, shape = CircleShape,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
                keyboardActions = KeyboardActions(onDone = { save() }),
            )
            problem?.let { Text(it, Modifier.padding(top = 10.dp), color = MaterialTheme.colorScheme.error) }
            Button(save, Modifier.widthIn(max = 420.dp).fillMaxWidth().padding(top = 16.dp).heightIn(min = 52.dp), enabled = name.isNotBlank() && !saving) {
                Text(if (saving) "Saving…" else "That's me", fontWeight = FontWeight.ExtraBold)
            }
            TextButton(onDone, Modifier.padding(top = 4.dp).heightIn(min = 48.dp)) { Text("Skip for now") }
        }
    }
}
