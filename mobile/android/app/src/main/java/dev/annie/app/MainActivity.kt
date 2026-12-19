package dev.annie.app

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import uniffi.annie_core.Account

class MainActivity : ComponentActivity() {
    private val annie by lazy { Annie.get(this) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Prefs.init(this)
        enableEdgeToEdge()
        setContent {
            Revealing {
            AnnieTheme {
                AnnieApp(annie)
                // Ask for notifications once, after the person has chosen how to start.
                val askForNotifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
                LaunchedEffect(annie.account) {
                    if (annie.account !is Account.Nobody && Push.shouldAsk(this@MainActivity)) {
                        Push.markAsked(this@MainActivity)
                        askForNotifications.launch(android.Manifest.permission.POST_NOTIFICATIONS)
                    }
                }
                LaunchedEffect(annie.toOpen) {
                    annie.toOpen?.let {
                        annie.toOpen = null
                        open(it)
                    }
                }
            }
            }
        }
        // Reopening from the recent apps list hands over the old link again.
        val fromRecents = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        if (savedInstanceState == null && !fromRecents) intent.data?.let { annie.finishSignIn(it.toString()) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.data?.let { annie.finishSignIn(it.toString()) }
    }

    override fun onStart() {
        super.onStart()
        annie.catchUp()
    }

    private fun open(url: String) {
        // This extra asks the browser for a tab that closes back into the app.
        val tab = Intent(Intent.ACTION_VIEW, Uri.parse(url)).putExtras(
            Bundle().apply { putBinder("android.support.customtabs.extra.SESSION", null) },
        )
        try {
            startActivity(tab)
        } catch (_: ActivityNotFoundException) {
            annie.notice = "Install or turn on a web browser to open this."
        }
    }
}
