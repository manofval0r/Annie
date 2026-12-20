package dev.annie.app

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Where she is and where she likes to watch films. */
@Composable
fun AboutMe(annie: Annie) {
    var city by remember { mutableStateOf<String?>(null) }
    var cinema by remember { mutableStateOf("") }
    LaunchedEffect(annie.online) {
        if (city == null) annie.about()?.let { (c, n) -> city = c; cinema = n }
    }
    val shown = city ?: return
    Surface(Modifier.fillMaxWidth().padding(top = 12.dp), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(16.dp)) {
            Text("About me", fontWeight = FontWeight.Black, fontSize = 18.sp)
            OutlinedTextField(shown, { city = it.take(80) }, Modifier.fillMaxWidth().padding(top = 8.dp), label = { Text("City") }, singleLine = true)
            OutlinedTextField(cinema, { cinema = it.take(80) }, Modifier.fillMaxWidth().padding(top = 8.dp), label = { Text("Favourite cinema") }, singleLine = true)
            TextButton({ annie.saveAbout(shown, cinema) }, Modifier.align(Alignment.End), enabled = annie.online) { Text("Save") }
        }
    }
}
