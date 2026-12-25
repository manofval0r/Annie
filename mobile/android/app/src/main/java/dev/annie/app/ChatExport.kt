package dev.annie.app

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.time.LocalDate

private class Format(val id: String, val name: String, val line: String, val sample: String, val mime: String)

private val FORMATS = listOf(
    Format("txt", "Plain text", "Reads anywhere", "[20 Dec, 9:14] You: …", "text/plain"),
    Format("md", "Markdown", "Keeps headings and lists", "**You** · 9:14", "text/markdown"),
    Format("json", "JSON", "For other tools", "{ \"at\": \"…\" }", "application/json"),
)

/** Writes the chat to a file and opens the share sheet with it. */
private suspend fun share(context: Context, format: Format, text: String) {
    val uri = withContext(Dispatchers.IO) {
        val dir = File(context.cacheDir, "export").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
        val file = File(dir, "annie-chat-${LocalDate.now()}.${format.id}").apply { writeText(text) }
        FileProvider.getUriForFile(context, "${context.packageName}.camera", file)
    }
    val send = Intent(Intent.ACTION_SEND).setType(format.mime).putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_SUBJECT, "Annie chat").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri("Annie chat", uri)
    context.startActivity(Intent.createChooser(send, "Export this chat"))
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatExportSheet(annie: Annie, copying: Boolean, onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.widthIn(max = 640.dp).fillMaxWidth().align(Alignment.CenterHorizontally).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp)) {
            Text(if (copying) "Copy this chat" else "Export this chat", Modifier.semantics { heading() }, fontSize = 24.sp, fontWeight = FontWeight.Black)
            Text("Every message has its date and time.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            // JSON is for files; copying offers the two you would paste.
            FORMATS.filter { !copying || it.id != "json" }.forEach { f ->
                Surface(
                    {
                        if (busy != null) return@Surface
                        busy = f.id
                        scope.launch {
                            annie.chatExport(f.id)?.let { text ->
                                if (copying) {
                                    (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("Annie chat", text))
                                    annie.notice = "Chat copied"
                                } else {
                                    share(context, f, text)
                                }
                            }
                            busy = null
                            onClose()
                        }
                    },
                    Modifier.fillMaxWidth().padding(top = 10.dp).heightIn(min = 72.dp), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh,
                ) {
                    Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(if (f.id == "json") Line.Json else Line.Page, null, Modifier.size(28.dp))
                        Column(Modifier.weight(1f).padding(start = 14.dp)) {
                            Text(if (busy == f.id) "Getting it…" else f.name, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                            Text(f.line, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                            Text(f.sample, Modifier.padding(top = 4.dp), fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }
}
