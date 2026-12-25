package dev.annie.app

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

/** The line icon of each command, the same paths as the design's cmd.js. */
object MenuIcons {
    internal val paths: Map<String, String> = mapOf(
        "brief" to "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z",
        "cal" to "M5 6h14v14H5zM5 10.5h14M9 3.5v4M15 3.5v4",
        "mail" to "M4 6h16v12H4zM4 7.5l8 5.5 8-5.5",
        "remind" to "M6 17h12l-1.6-2.2V10a4.4 4.4 0 0 0-8.8 0v4.8zM10 20h4",
        "watch" to "M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
        "automate" to "M4 11V9a3 3 0 0 1 3-3h11l-3-3M20 13v2a3 3 0 0 1-3 3H6l3 3",
        "ask-friend" to "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16.5 10.5a2.5 2.5 0 1 0 0-5M18 14.2c1.9.5 3 2 3 4.3",
        "browse" to "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.2 3 3.2 15 0 18M12 3c-3.2 3-3.2 15 0 18",
        "remember" to "M7 4h10v16l-5-4-5 4z",
        "rule" to "M5 4h14v16H5zM9 9h6M9 13h6",
        "recall" to "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5",
        "subs" to "M3 7h18v11H3zM3 11h18M7 15h3",
        "focus" to "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
        "quiet" to "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z",
        "autopilot" to "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l6-6",
        "pause" to "M8 6v12M16 6v12",
        "undo" to "M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6",
        "look" to "M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18",
        "cat" to "M5 10V4l4 3h6l4-3v6a7 7 0 0 1-14 0zM9.5 11v1M14.5 11v1",
        "clean" to "M4 16l8-9 6 6-6 6H7zM12 19h8",
        "stop" to "M7 7h10v10H7z",
    )

    private val built = HashMap<String, ImageVector>()

    /** A command this app does not know yet gets the spark, so a newer server list still draws. */
    fun of(command: String): ImageVector = built.getOrPut(command) {
        ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
            .addPath(
                addPathNodes(paths[command] ?: paths.getValue("brief")), fill = null, stroke = SolidColor(Color.Black),
                strokeLineWidth = 1.9f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
            )
            .build()
    }
}
