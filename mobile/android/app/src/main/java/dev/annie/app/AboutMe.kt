package dev.annie.app

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Her face as a small picture: the mockup's faceSvg, square by square. */
@Composable
fun CatFace(width: Dp, modifier: Modifier = Modifier) = Canvas(modifier.size(width, width * 13 / 14)) {
    val u = size.width / 14f
    fun box(c: Long, vararg r: Int) { for (i in r.indices step 4) drawRect(Color(c), Offset(r[i] * u, r[i + 1] * u), Size(r[i + 2] * u + 0.6f, r[i + 3] * u + 0.6f)) }
    // x, y, width, height: the rim, her fur, the lit tips, her eyes.
    box(0xFF6F7A8A, 2, 0, 1, 1, 1, 1, 3, 1, 1, 2, 4, 1, 11, 0, 1, 1, 10, 1, 3, 1, 9, 2, 4, 1, 0, 3, 14, 8, 1, 11, 12, 1, 4, 12, 6, 1)
    box(0xFF14161C, 1, 4, 12, 6, 2, 10, 10, 1, 4, 11, 6, 1, 2, 2, 1, 2, 11, 2, 1, 2)
    box(0xFFC3CBD6, 2, 1, 1, 1, 11, 1, 1, 1, 5, 4, 4, 1, 6, 9, 2, 1)
    box(0xFFF4F6F8, 3, 6, 3, 2, 8, 6, 3, 2)
    box(0xFF14161C, 4, 7, 1, 1, 9, 7, 1, 1)
}

/** The mockup's small button at the end of a row. */
@Composable
fun SmallButton(label: String, danger: Boolean = false, enabled: Boolean = true, go: () -> Unit) {
    Surface(go, Modifier.heightIn(min = 44.dp), enabled, RoundedCornerShape(22.dp), Color.Transparent, if (danger) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface, border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant)) {
        Row(Modifier.padding(horizontal = 18.dp), verticalAlignment = Alignment.CenterVertically) { Text(label, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp) }
    }
}

/** Where you are and where you like to watch films: what is set, and a field only while it is being changed. */
@Composable
fun AboutMe(annie: Annie) {
    var city by remember { mutableStateOf<String?>(null) }
    var cinema by remember { mutableStateOf("") }
    var editing by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(annie.online) {
        if (city == null) annie.about()?.let { (c, n) -> city = c; cinema = n }
    }
    val shown = city ?: return
    Group("About me") {
        Row2(shown.ifEmpty { "City" }, if (shown.isEmpty()) "For weather, places and times" else "City") { SmallButton(if (shown.isEmpty()) "Add" else "Change", enabled = annie.online) { editing = "City" } }
        Row2(cinema.ifEmpty { "Favourite cinema" }, if (cinema.isEmpty()) "Where she looks for tickets first" else "Favourite cinema", last = true) { SmallButton(if (cinema.isEmpty()) "Add" else "Change", enabled = annie.online) { editing = "Favourite cinema" } }
    }
    editing?.let { what ->
        var text by remember(what) { mutableStateOf(if (what == "City") shown else cinema) }
        AlertDialog(
            { editing = null },
            title = { Text(what, fontWeight = FontWeight.Black) },
            text = { OutlinedTextField(text, { text = it.take(80) }, Modifier.fillMaxWidth(), singleLine = true) },
            confirmButton = {
                TextButton({
                    if (what == "City") city = text.trim() else cinema = text.trim()
                    annie.saveAbout(city.orEmpty(), cinema)
                    editing = null
                }) { Text("Save", fontWeight = FontWeight.ExtraBold) }
            },
            dismissButton = { TextButton({ editing = null }) { Text("Cancel") } },
        )
    }
}
