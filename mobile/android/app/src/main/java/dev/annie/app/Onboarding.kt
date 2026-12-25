package dev.annie.app

import android.annotation.SuppressLint
import android.graphics.Color
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

/** Long enough for the splash to have opened on a slow phone, then time for the page to say so. */
private const val ASK_AFTER_MS = 20_000L
private const val GIVE_UP_AFTER_MS = 30_000L

/** True once the page has a real height and has moved past its splash. */
private const val PAGE_WORKS = "(function(){var p=document.getElementById('phone');return !!p&&p.offsetHeight>200&&!document.querySelector('.splash')})()"

/**
 * The splash and onboarding: the page the web shows too (web/onboarding), packed into the app as an asset.
 * It only ever loads that one file, so the bridge it gets is reachable by nothing else.
 *
 * This screen stands in front of the whole app, so it must never be able to trap anyone: [onSkip] is
 * called on Back, if the page has not come up in time, or if its renderer dies.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun Onboarding(onSkip: () -> Unit, onDone: (google: Boolean) -> Unit) {
    BackHandler(onBack = onSkip)
    AndroidView(
        factory = { context ->
            WebView(context).apply {
                // Without this the WebView counts as wrap-content, gives the page a height of zero and
                // shows nothing but its grey background.
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                setBackgroundColor(Color.parseColor("#e7a39a")) // the splash's own colour, before it draws
                settings.javaScriptEnabled = true
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
                    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                        onSkip()
                        return true
                    }
                }
                addJavascriptInterface(object {
                    @JavascriptInterface
                    fun done(go: String) { post { onDone(go == "google") } }
                }, "AnnieHost")
                loadUrl("file:///android_asset/index.html")
                // A page that is busy or hung never answers, so giving up must not depend on its answer.
                var works = false
                postDelayed({ if (isAttachedToWindow) evaluateJavascript(PAGE_WORKS) { works = it == "true" } }, ASK_AFTER_MS)
                postDelayed({ if (isAttachedToWindow && !works) onSkip() }, GIVE_UP_AFTER_MS)
            }
        },
        onRelease = { it.destroy() },
        modifier = Modifier.fillMaxSize().navigationBarsPadding(),
    )
}
