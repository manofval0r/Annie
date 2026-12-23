package dev.annie.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

private const val LONG_SIDE = 2048
/** Below this a photo goes as it is: making it again would only lose detail. */
private const val SMALL = 1024 * 1024L

/** How much to scale a picture so its long side is at most [limit]. Never makes one bigger. */
fun fit(width: Int, height: Int, limit: Int): Pair<Int, Int> {
    val k = (limit.toDouble() / max(width, height)).coerceAtMost(1.0)
    return max(1, (width * k).roundToInt()) to max(1, (height * k).roundToInt())
}

/** The picture at [uri], the right way up and no longer than [side]; null when it is not one this phone can read. */
fun smallPicture(context: Context, uri: Uri, side: Int): Bitmap? {
    if (context.contentResolver.getType(uri)?.startsWith("image/") != true) return null
    return runCatching {
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { d, info, _ ->
            val (w, h) = fit(info.size.width, info.size.height, side)
            d.setTargetSize(w, h)
            d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
    }.getOrNull()
}

/** A photo as a JPEG small enough to send, or null for a small one, or for anything that is not a photo. */
fun shrunk(context: Context, uri: Uri): ByteArray? {
    val type = context.contentResolver.getType(uri).orEmpty()
    if (!type.startsWith("image/") || type == "image/gif") return null
    val size = runCatching { context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { it.length } }.getOrNull() ?: -1L
    if (size in 0..SMALL && type in setOf("image/jpeg", "image/png", "image/webp")) return null
    val picture = smallPicture(context, uri, LONG_SIDE) ?: return null
    return ByteArrayOutputStream().also { picture.compress(Bitmap.CompressFormat.JPEG, 85, it); picture.recycle() }.toByteArray()
}
