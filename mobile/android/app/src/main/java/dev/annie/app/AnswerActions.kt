package dev.annie.app

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Typeface
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/** Draws an answer as a picture and opens the share sheet with it. */
suspend fun sharePicture(context: Context, answer: String) {
    val uri = withContext(Dispatchers.IO) {
        val width = 1080
        val pad = 80f
        val paint = TextPaint(TextPaint.ANTI_ALIAS_FLAG).apply { color = 0xFFF4F6F8.toInt(); textSize = 40f }
        val text = answer.take(1500)
        val layout = StaticLayout.Builder.obtain(text, 0, text.length, paint, width - 2 * pad.toInt()).setLineSpacing(8f, 1f).build()
        val bitmap = Bitmap.createBitmap(width, layout.height + (2 * pad).toInt() + 80, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(0xFF14161B.toInt())
        canvas.save()
        canvas.translate(pad, pad)
        layout.draw(canvas)
        canvas.restore()
        paint.color = 0xFFFFC24D.toInt()
        paint.typeface = Typeface.DEFAULT_BOLD
        canvas.drawText("Annie", pad, bitmap.height - 40f, paint)
        val file = File(File(context.cacheDir, "export").apply { mkdirs() }, "annie.png")
        file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        FileProvider.getUriForFile(context, "${context.packageName}.camera", file)
    }
    val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri("Annie", uri)
    context.startActivity(Intent.createChooser(send, "Share this answer"))
}
