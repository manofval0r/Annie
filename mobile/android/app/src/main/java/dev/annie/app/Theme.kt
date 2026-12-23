package dev.annie.app

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// The web app's colours: near-black, brushed steel and white.
private val Dark = darkColorScheme(
    primary = Color(0xFFF4F6F8), onPrimary = Color(0xFF0D0E11),
    background = Color(0xFF0D0E11), onBackground = Color(0xFFF4F6F8),
    surface = Color(0xFF0D0E11), onSurface = Color(0xFFF4F6F8),
    // One step off surfaceContainerHigh on purpose: were they equal, Material would dim the text on every card.
    surfaceVariant = Color(0xFF1A1C21), onSurfaceVariant = Color(0xFFA8B0B8),
    surfaceContainer = Color(0xFF14161A), surfaceContainerHigh = Color(0xFF1A1C20), surfaceContainerHighest = Color(0xFF23262C),
    secondary = Color(0xFFF4F6F8), secondaryContainer = Color(0xFF2A2E35), onSecondaryContainer = Color(0xFFF4F6F8),
    outline = Color(0xFF4A515C), outlineVariant = Color(0xFF2A2E35),
    error = Color(0xFFFF9A8F), onError = Color(0xFF3A1F1E),
)
private val Light = lightColorScheme(
    primary = Color(0xFF14161C), onPrimary = Color(0xFFFFFFFF),
    background = Color(0xFFFFFFFF), onBackground = Color(0xFF14161C),
    surface = Color(0xFFFFFFFF), onSurface = Color(0xFF14161C),
    surfaceVariant = Color(0xFFECEEF2), onSurfaceVariant = Color(0xFF545C69),
    surfaceContainer = Color(0xFFF5F6F8), surfaceContainerHigh = Color(0xFFECEEF1), surfaceContainerHighest = Color(0xFFE2E5EA),
    secondary = Color(0xFF14161C), secondaryContainer = Color(0xFFDFE3E8), onSecondaryContainer = Color(0xFF14161C),
    outline = Color(0xFF8A929E), outlineVariant = Color(0xFFDADEE4),
    error = Color(0xFFB3261E), onError = Color(0xFFFFFFFF),
)

/** Nunito (SIL Open Font License), one variable file for every weight. */
@OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)
private val Nunito = androidx.compose.ui.text.font.FontFamily(
    listOf(100, 200, 300, 400, 500, 600, 700, 800, 900).map { w ->
        androidx.compose.ui.text.font.Font(R.font.nunito, FontWeight(w), variationSettings = androidx.compose.ui.text.font.FontVariation.Settings(androidx.compose.ui.text.font.FontVariation.weight(w)))
    },
)

private val Type = Typography(
    headlineMedium = TextStyle(fontSize = 26.sp, lineHeight = 30.sp, fontWeight = FontWeight.Bold),
    titleLarge = TextStyle(fontSize = 20.sp, lineHeight = 25.sp, fontWeight = FontWeight.Bold),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold),
    labelMedium = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
).let { base ->
    fun TextStyle.n() = copy(fontFamily = Nunito)
    base.copy(
        displayLarge = base.displayLarge.n(), displayMedium = base.displayMedium.n(), displaySmall = base.displaySmall.n(),
        headlineLarge = base.headlineLarge.n(), headlineMedium = base.headlineMedium.n(), headlineSmall = base.headlineSmall.n(),
        titleLarge = base.titleLarge.n(), titleMedium = base.titleMedium.n(), titleSmall = base.titleSmall.n(),
        bodyLarge = base.bodyLarge.n(), bodyMedium = base.bodyMedium.n(), bodySmall = base.bodySmall.n(),
        labelLarge = base.labelLarge.n(), labelMedium = base.labelMedium.n(), labelSmall = base.labelSmall.n(),
    )
}

@Composable
fun AnnieTheme(content: @Composable () -> Unit) {
    val dark = when (Prefs.theme) { "dark" -> true; "light" -> false; else -> isSystemInDarkTheme() }
    val d = LocalDensity.current
    // One rule for corners: cards 18, what sits inside them 10, pills and bubbles round.
    val shapes = androidx.compose.material3.Shapes(
        extraSmall = RoundedCornerShape(10.dp), small = RoundedCornerShape(10.dp), medium = RoundedCornerShape(18.dp),
        large = RoundedCornerShape(18.dp), extraLarge = RoundedCornerShape(28.dp),
    )
    // The phone's clock and battery icons follow the theme chosen here, not the phone's own.
    val view = androidx.compose.ui.platform.LocalView.current
    androidx.compose.runtime.SideEffect {
        (view.context as? android.app.Activity)?.window?.let { w ->
            val bars = androidx.core.view.WindowCompat.getInsetsController(w, view)
            bars.isAppearanceLightStatusBars = !dark
            bars.isAppearanceLightNavigationBars = !dark
        }
    }
    CompositionLocalProvider(LocalDensity provides Density(d.density, d.fontScale * Prefs.text)) {
        MaterialTheme(if (dark) Dark else Light, shapes = shapes, typography = Type, content = content)
    }
}

/** Shapes from Google's Material Icons (Apache 2.0), without the 30 MB library. */
object Icons {
    private fun icon(path: String) = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        .addPath(addPathNodes(path), fill = SolidColor(Color.Black))
        .build()

    val Chat = icon("M20,2H4C2.9,2 2,2.9 2,4v18l4,-4h14c1.1,0 2,-0.9 2,-2V4C22,2.9 21.1,2 20,2z")
    val Bolt = icon("M11,21h-1l1,-7H7.5c-0.88,0 -0.33,-0.75 -0.31,-0.78C8.48,10.94 10.42,7.54 13.01,3h1l-1,7h3.51c0.4,0 0.62,0.19 0.4,0.66C12.97,17.55 11,21 11,21z")
    val Grid = icon("M4,4h7v7H4zM13,4h7v7h-7zM4,13h7v7H4zM13,13h7v7h-7z")
    val Send = icon("M4,12l1.41,1.41L11,7.83V20h2V7.83l5.58,5.59L20,12l-8,-8 -8,8z")
    val Stop = icon("M6,6h12v12H6z")
    val Close = icon("M19,6.41L17.59,5 12,10.59 6.41,5 5,6.41 10.59,12 5,17.59 6.41,19 12,13.41 17.59,19 19,17.59 13.41,12z")
    val More = icon("M12,8c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM12,10c-1.1,0 -2,0.9 -2,2s0.9,2 2,2 2,-0.9 2,-2 -0.9,-2 -2,-2zM12,16c-1.1,0 -2,0.9 -2,2s0.9,2 2,2 2,-0.9 2,-2 -0.9,-2 -2,-2z")
}
