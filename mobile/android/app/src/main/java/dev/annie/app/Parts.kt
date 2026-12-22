package dev.annie.app

import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenu
import androidx.compose.foundation.clickable
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.Box
import android.text.format.DateUtils
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import java.time.Instant
import uniffi.annie_core.Action
import uniffi.annie_core.Block
import uniffi.annie_core.BlockKind
import uniffi.annie_core.Button
import uniffi.annie_core.Card
import uniffi.annie_core.FieldKind
import uniffi.annie_core.Form
import uniffi.annie_core.Row as RowData
import uniffi.annie_core.Span
import uniffi.annie_core.Style

/** Runs a button's action, after asking first when the button says so. */
@Composable
fun Buttons(buttons: List<Button>, enabled: (Action) -> Boolean, onAction: (Action) -> Unit, modifier: Modifier = Modifier, fill: Boolean = false) {
    var asking by remember { mutableStateOf<Button?>(null) }
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        buttons.forEach { b ->
            val go = { if (b.confirm == null) onAction(b.action) else asking = b }
            val primary = b.style == Style.PRIMARY
            val colors = when (b.style) {
                Style.PRIMARY -> ButtonDefaults.buttonColors()
                Style.PLAIN -> ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.onSurface)
                Style.DANGER -> ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
            }
            androidx.compose.material3.Button(
                onClick = go,
                enabled = enabled(b.action),
                colors = colors,
                border = if (primary) null else BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                modifier = (if (fill) Modifier.weight(1f) else Modifier).heightIn(min = 48.dp).padding(vertical = 4.dp).ledge("b-${b.label}-${uniqueKey()}"),
            ) { Text(b.label) }
        }
    }
    asking?.let { b ->
        AlertDialog(
            onDismissRequest = { asking = null },
            text = { Text(b.confirm.orEmpty(), style = MaterialTheme.typography.bodyLarge) },
            confirmButton = { TextButton({ asking = null; onAction(b.action) }) { Text(b.label, color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton({ asking = null }) { Text("Keep it") } },
        )
    }
}

@Composable
fun RowView(row: RowData, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    // One button sits beside the words; several go underneath.
    val beside = row.buttons.singleOrNull()
    Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            if (row.title.isNotEmpty()) Text(row.title, style = MaterialTheme.typography.titleMedium)
            val under = listOfNotNull(row.at?.let { whenText(it) }, row.detail.takeIf { it.isNotEmpty() }).joinToString("\n")
            if (under.isNotEmpty()) Text(under, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (beside == null && row.buttons.isNotEmpty()) Buttons(row.buttons, enabled, onAction, Modifier.padding(top = 4.dp))
        }
        if (beside != null) Buttons(row.buttons, enabled, onAction, Modifier.padding(start = 12.dp))
    }
}

/** "Tomorrow, 6:00 PM" in the phone's language, clock and time zone. */
@Composable
private fun whenText(iso: String): String {
    val context = LocalContext.current
    return remember(iso) {
        runCatching {
            val at = Instant.parse(iso).toEpochMilli()
            DateUtils.getRelativeDateTimeString(context, at, DateUtils.DAY_IN_MILLIS, DateUtils.WEEK_IN_MILLIS, 0).toString()
        }.getOrDefault(iso)
    }
}

@Composable
fun CardView(card: Card, enabled: (Action) -> Boolean, onAction: (Action) -> Unit, modifier: Modifier = Modifier) {
    Surface(modifier.fillMaxWidth(), RoundedCornerShape(20.dp), MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.colorScheme.onSurface) {
        Column {
        val scene = hasScene(card)
        if (scene) CardScene(card)
        Column(Modifier.padding(16.dp)) {
            if (scene && (card.kind == "email_detail" || card.kind == "browser") && card.note.isNotEmpty()) Text(card.note, style = MaterialTheme.typography.bodyLarge)
            if (!scene) CardHeader(card)
            if (!scene && card.figure.isNotEmpty()) Text(card.figure, fontSize = 36.sp, lineHeight = 40.sp, fontWeight = FontWeight.Black, modifier = Modifier.padding(top = 8.dp))
            if (!scene && card.note.isNotEmpty()) Text(card.note, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
            card.tiles.chunked(2).forEach { pair ->
                Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    pair.forEach { tile ->
                        Surface(Modifier.weight(1f).heightIn(min = 48.dp), RoundedCornerShape(14.dp), MaterialTheme.colorScheme.surfaceContainerHighest) {
                            Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
                                Text(tile.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                                Text(tile.detail, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
            card.rows.forEachIndexed { i, row ->
                if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                if (card.kind == "emails") MailRow(row, enabled, onAction) else RowView(row, enabled, onAction)
            }
            if (card.buttons.isNotEmpty()) Buttons(card.buttons, enabled, onAction, Modifier.fillMaxWidth().padding(top = 8.dp), fill = true)
        }
        }
    }
}

/** Icon, title, the small line under it, and where it stands. */
@Composable
private fun CardHeader(card: Card) {
    if (card.title.isEmpty()) return
    val art = when (card.kind) {
        "weather", "briefing" -> SUN
        "calendar", "plan" -> CAL
        "automation" -> BELL
        "currency", "subscriptions" -> COIN
        else -> null
    }
    Row(Modifier.fillMaxWidth().heightIn(min = 40.dp), verticalAlignment = Alignment.CenterVertically) {
        if (art != null) {
            Surface(Modifier.padding(end = 12.dp).size(36.dp), RoundedCornerShape(10.dp), MaterialTheme.colorScheme.surfaceContainerHighest) {
                Box(contentAlignment = Alignment.Center) { Pixels(art, 20.dp) }
            }
        }
        Column(Modifier.weight(1f)) {
            Text(card.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
            if (card.meta.isNotEmpty()) Text(card.meta, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (card.status.isNotEmpty()) {
            Surface(Modifier.padding(start = 8.dp), CircleShape, MaterialTheme.colorScheme.surfaceContainerHighest) {
                Text(card.status, Modifier.padding(horizontal = 10.dp, vertical = 4.dp), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.ExtraBold)
            }
        }
    }
}

@Composable
fun FormattedText(blocks: List<Block>, modifier: Modifier = Modifier, onSend: ((String) -> Unit)? = null) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var chosen by remember { mutableStateOf<Int?>(null) }
    SelectionContainer(modifier) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            blocks.forEachIndexed { index, block ->
              val line = block.spans.joinToString("") { it.text }.trim().take(200)
              val tap = if (onSend == null || block.kind == BlockKind.CODE) Modifier else Modifier.clickable(onClickLabel = "Act on this line") { chosen = index }
              Box(tap) {
                if (chosen == index && onSend != null) DropdownMenu(true, { chosen = null }) {
                    fun pick(action: () -> Unit) { chosen = null; action() }
                    DropdownMenuItem({ Text("Remind me") }, { pick { onSend("Remind me about $line") } })
                    DropdownMenuItem({ Text("Book") }, { pick { onSend("Book $line") } })
                    block.spans.firstNotNullOfOrNull { it.link }?.let { url ->
                        DropdownMenuItem({ Text("Open") }, { pick { context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url))) } })
                    }
                    DropdownMenuItem({ Text("Share as picture") }, { pick { scope.launch { sharePicture(context, blocks.joinToString("\n") { b -> (if (b.marker.isEmpty()) "" else b.marker + " ") + b.spans.joinToString("") { it.text } }) } } })
                }
                when (block.kind) {
                    BlockKind.CODE -> Text(
                        block.spans.joinToString("") { it.text },
                        Modifier
                            .fillMaxWidth()
                            .background(MaterialTheme.colorScheme.surfaceContainerHigh, RoundedCornerShape(12.dp))
                            .horizontalScroll(rememberScrollState())
                            .padding(12.dp),
                        style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace),
                    )
                    BlockKind.ITEM -> Row {
                        Text(block.marker, Modifier.widthIn(min = 22.dp), style = MaterialTheme.typography.bodyLarge)
                        Spans(block.spans, MaterialTheme.typography.bodyLarge)
                    }
                    BlockKind.HEADING -> Spans(block.spans, MaterialTheme.typography.titleLarge, Modifier.semantics { heading() })
                    BlockKind.TEXT -> Spans(block.spans, MaterialTheme.typography.bodyLarge)
                }
              }
            }
        }
    }
}

@Composable
private fun Spans(spans: List<Span>, style: TextStyle, modifier: Modifier = Modifier) {
    val codeBack = MaterialTheme.colorScheme.surfaceContainerHighest
    val text = buildAnnotatedString {
        spans.forEach { s ->
            val look = SpanStyle(
                fontWeight = if (s.bold) FontWeight.Bold else null,
                fontStyle = if (s.italic) FontStyle.Italic else null,
                fontFamily = if (s.code) FontFamily.Monospace else null,
                background = if (s.code) codeBack else androidx.compose.ui.graphics.Color.Unspecified,
            )
            val url = s.link
            if (url == null) {
                withStyle(look) { append(s.text) }
            } else {
                withLink(LinkAnnotation.Url(url, TextLinkStyles(look.copy(textDecoration = TextDecoration.Underline)))) { append(s.text) }
            }
        }
    }
    Text(text, modifier, style = style)
}

@Composable
fun FormDialog(form: Form, busy: Boolean, onDismiss: () -> Unit, onSubmit: (Map<String, String>) -> Unit) {
    val values = remember(form) { mutableStateMapOf<String, String>().apply { form.fields.forEach { put(it.key, it.value) } } }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text(form.title, style = MaterialTheme.typography.titleLarge) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (form.note.isNotEmpty()) Text(form.note, style = MaterialTheme.typography.bodyMedium)
                form.fields.forEach { f ->
                    when (f.kind) {
                        FieldKind.HIDDEN -> Unit
                        FieldKind.SWITCH -> Row(
                            Modifier.fillMaxWidth().toggleable(values[f.key] == "true", role = Role.Switch) { values[f.key] = it.toString() },
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(f.label, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                            Switch(values[f.key] == "true", null)
                        }
                        else -> OutlinedTextField(
                            values[f.key].orEmpty(),
                            { values[f.key] = it },
                            Modifier.fillMaxWidth(),
                            label = { Text(f.label) },
                            singleLine = true,
                            visualTransformation = if (f.kind == FieldKind.SECRET) PasswordVisualTransformation() else VisualTransformation.None,
                            keyboardOptions = KeyboardOptions(
                                autoCorrectEnabled = false,
                                keyboardType = when (f.kind) {
                                    FieldKind.NUMBER -> KeyboardType.Decimal
                                    FieldKind.SECRET -> KeyboardType.Password
                                    else -> KeyboardType.Text
                                },
                            ),
                        )
                    }
                }
                Spacer(Modifier.height(1.dp))
            }
        },
        confirmButton = { TextButton({ onSubmit(values.toMap()) }, enabled = !busy) { Text(if (busy) "Saving…" else form.submit) } },
        dismissButton = { TextButton(onDismiss, enabled = !busy) { Text("Cancel") } },
    )
}
