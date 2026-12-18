package dev.annie.app

import android.annotation.SuppressLint
import android.graphics.Color
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

/**
 * The splash and onboarding: the page the web shows too (web/onboarding), packed into the app as an asset.
 * It only ever loads that one file, so the bridge it gets is reachable by nothing else.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun Onboarding(onDone: (google: Boolean) -> Unit) {
    AndroidView(
        factory = { context ->
            WebView(context).apply {
                setBackgroundColor(Color.parseColor("#e7a39a")) // the splash's own colour, before it draws
                settings.javaScriptEnabled = true
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
                }
                addJavascriptInterface(object {
                    @JavascriptInterface
                    fun done(go: String) { post { onDone(go == "google") } }
                }, "AnnieHost")
                loadUrl("file:///android_asset/index.html")
            }
        },
        onRelease = { it.destroy() },
        modifier = Modifier.fillMaxSize().navigationBarsPadding(),
    )
}
