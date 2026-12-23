package dev.annie.app

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.OpenableColumns
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.view.CameraController
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.lifecycle.compose.LocalLifecycleOwner
import kotlinx.coroutines.launch
import java.io.File

const val MAX_PICKS = 4
private val TEXTY = Regex("\\.(txt|eml|json|ics|md|csv)$", RegexOption.IGNORE_CASE)

/** Photos, PDF, Word and plain text: what the server reads. */
private fun readable(name: String, type: String) =
    type.startsWith("image/") || type.startsWith("text/") || type == "application/pdf" || type == "application/json" ||
        name.endsWith(".pdf", true) || name.endsWith(".docx", true) || TEXTY.containsMatchIn(name)

/** Adds what was picked and says, in plain words, what was left out and why. */
private fun take(context: Context, uris: List<Uri>, picks: MutableList<Pick>): String? {
    val odd = mutableListOf<String>(); val over = mutableListOf<String>()
    for (u in uris) {
        val name = runCatching { context.contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null } }.getOrNull() ?: "File"
        when {
            !readable(name, context.contentResolver.getType(u).orEmpty()) -> odd.add(name)
            picks.size >= MAX_PICKS -> over.add(name)
            else -> picks.add(Pick(name, u))
        }
    }
    return listOfNotNull(
        if (odd.isEmpty()) null else "${odd.joinToString()} ${if (odd.size == 1) "isn't a photo, PDF, Word or text file" else "aren't photos, PDFs, Word or text files"}, so Annie can't read ${if (odd.size == 1) "it" else "them"}.",
        if (over.isEmpty()) null else "Four at a time. ${over.joinToString()} ${if (over.size == 1) "was" else "were"} left out.",
    ).joinToString(" ").ifEmpty { null }
}

/** The paperclip, and the drawer it opens: take a picture right there, or choose photos or files. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttachButton(picks: MutableList<Pick>, say: (String) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var open by remember { mutableStateOf(false) }
    var shooting by remember { mutableStateOf(false) }
    var refused by remember { mutableStateOf(false) }
    val close: () -> Unit = { scope.launch { sheet.hide() }.invokeOnCompletion { open = false; shooting = false } }
    val got: (List<Uri>) -> Unit = { uris -> if (uris.isNotEmpty()) { take(context, uris, picks)?.let(say); close() } }
    val photos = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(MAX_PICKS)) { got(it) }
    val files = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { got(it) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> shooting = ok; refused = !ok }
    val camera = remember { context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) }

    Surface({ if (picks.size >= MAX_PICKS) say("Four at a time. Remove one to add another.") else { refused = false; open = true } }, Modifier.size(52.dp).ledge("clip"), shape = CircleShape, color = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurface) {
        Box(contentAlignment = Alignment.Center) { Icon(Line.Clip, "Attach a photo or file", Modifier.size(24.dp)) }
    }
    if (open) ModalBottomSheet({ open = false; shooting = false }, sheetState = sheet, containerColor = MaterialTheme.colorScheme.surfaceContainer) {
        AnimatedContent(shooting, transitionSpec = { fadeIn(tween(220)) togetherWith fadeOut(tween(120)) }, label = "drawer") { live ->
            Column(Modifier.fillMaxWidth().widthIn(max = 640.dp).padding(horizontal = 12.dp).padding(bottom = 20.dp)) {
                if (live) {
                    AnnieCamera({ shooting = false }, { uri -> picks.add(Pick("Photo ${picks.size + 1}.jpg", uri)); close() }) { say(it); shooting = false }
                    return@Column
                }
                Text("Add to your message", Modifier.padding(start = 6.dp, bottom = 14.dp).semantics { heading() }, fontSize = 22.sp, fontWeight = FontWeight.Black)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (camera) Tile("Camera", Line.Camera, Color(0xFF2F6BD6), Modifier.weight(1f)) {
                        if (ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) shooting = true else ask.launch(Manifest.permission.CAMERA)
                    }
                    Tile("Photos", Line.Photo, Color(0xFF7B4FC9), Modifier.weight(1f)) { photos.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }
                    Tile("Files", Line.File, Color(0xFF1F7A5C), Modifier.weight(1f)) { files.launch(arrayOf("*/*")) }
                }
                if (refused) Row(Modifier.padding(top = 14.dp, start = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Annie can't see through the camera until you allow it. Photos and Files still work.", Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    SmallButton("Allow") { context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))) }
                }
                Text("Up to four at a time: photos, PDF, Word or text, 5 MB each.", Modifier.padding(start = 6.dp, top = 14.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun Tile(name: String, icon: ImageVector, colour: Color, modifier: Modifier, go: () -> Unit) {
    Surface(go, modifier.heightIn(min = 112.dp), shape = RoundedCornerShape(Corner.card), color = colour, contentColor = Color.White) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Icon(icon, null, Modifier.size(34.dp))
            Text(name, Modifier.padding(top = 18.dp), fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
        }
    }
}

/** Annie's own camera, live in the drawer. The picture goes straight onto the message. */
@Composable
private fun AnnieCamera(back: () -> Unit, shot: (Uri) -> Unit, failed: (String) -> Unit) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val camera = remember { LifecycleCameraController(context).apply { setEnabledUseCases(CameraController.IMAGE_CAPTURE) } }
    var both by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    DisposableEffect(owner) {
        camera.bindToLifecycle(owner)
        camera.initializationFuture.addListener({
            both = runCatching { camera.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) && camera.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) }.getOrDefault(false)
            // A tablet may only have the one that faces you.
            if (!both && runCatching { camera.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) }.getOrDefault(false)) camera.cameraSelector = CameraSelector.DEFAULT_FRONT_CAMERA
        }, ContextCompat.getMainExecutor(context))
        // The camera is let go the moment the drawer closes or turns back.
        onDispose { camera.unbind() }
    }
    val snap = {
        busy = true
        val file = File.createTempFile("shot", ".jpg", File(context.cacheDir, "camera").apply { mkdirs() })
        camera.takePicture(ImageCapture.OutputFileOptions.Builder(file).build(), ContextCompat.getMainExecutor(context), object : ImageCapture.OnImageSavedCallback {
            override fun onImageSaved(out: ImageCapture.OutputFileResults) = shot(FileProvider.getUriForFile(context, "${context.packageName}.camera", file))
            override fun onError(e: ImageCaptureException) { file.delete(); failed("The camera didn't take that one. Try again, or choose from Photos.") }
        })
    }
    val flash by animateFloatAsState(if (busy) 0.7f else 0f, tween(90), label = "flash")
    Box(Modifier.fillMaxWidth().aspectRatio(3f / 4f).clip(RoundedCornerShape(Corner.card)).background(Color.Black)) {
        AndroidView({ PreviewView(it).apply { implementationMode = PreviewView.ImplementationMode.COMPATIBLE; scaleType = PreviewView.ScaleType.FILL_CENTER; controller = camera } }, Modifier.fillMaxSize())
        Box(Modifier.fillMaxSize().graphicsLayer { alpha = flash }.background(Color.White))
        Row(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(18.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Round(Line.Back, "Back to photos and files", back)
            Surface(snap, Modifier.size(78.dp).semantics { contentDescription = "Take the picture" }, enabled = !busy, shape = CircleShape, color = Color.Transparent) {
                // The shutter is her paw.
                Canvas(Modifier.fillMaxSize()) {
                    drawCircle(Color.White, size.width / 2 - 3.dp.toPx(), style = Stroke(4.dp.toPx()))
                    drawCircle(Color.White, size.width / 2 - 10.dp.toPx())
                    val r = size.width * 0.21f; val ink = Color(0xFF14161B)
                    drawOval(ink, Offset(center.x - r * 0.62f, center.y - r * 0.1f), androidx.compose.ui.geometry.Size(r * 1.24f, r * 0.95f))
                    for ((x, y) in listOf(-0.72f to -0.28f, -0.26f to -0.66f, 0.26f to -0.66f, 0.72f to -0.28f)) drawCircle(ink, r * 0.22f, Offset(center.x + x * r, center.y + y * r))
                }
            }
            if (both) Round(Line.Flip, "Turn the camera around") { camera.cameraSelector = if (camera.cameraSelector == CameraSelector.DEFAULT_BACK_CAMERA) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA }
            else Box(Modifier.size(52.dp))
        }
    }
}

@Composable
private fun Round(icon: ImageVector, label: String, go: () -> Unit) = Surface(go, Modifier.size(52.dp), shape = CircleShape, color = Color(0x99000000), contentColor = Color.White) {
    Box(contentAlignment = Alignment.Center) { Icon(icon, label, Modifier.size(24.dp)) }
}
