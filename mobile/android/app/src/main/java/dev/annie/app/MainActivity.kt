package dev.annie.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.util.concurrent.Executors
import uniffi.annie_core.AnnieException
import uniffi.annie_core.Session

/** One per process, so a rotation or a trip to the browser doesn't start again. */
private object Annie {
    private var session: Session? = null
    val network = Executors.newSingleThreadExecutor()

    @Synchronized
    fun session(context: Context): Session =
        session ?: Session("https://anny-bre.pages.dev", KeystoreStore(context.applicationContext)).also { session = it }
}

/** Sign-in, and who is signed in. Platform views for now; the Compose screens come with chat. */
class MainActivity : Activity() {
    private lateinit var session: Session
    private lateinit var title: TextView
    private lateinit var detail: TextView
    private lateinit var action: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        session = Annie.session(this)
        setContentView(buildScreen())
        show()
        val fromRecents = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        val link = intent.data.takeUnless { fromRecents || savedInstanceState != null }
        if (link != null) finishSignIn(link) else if (session.currentUser() != null) checkAccount()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.data?.let(::finishSignIn)
    }

    private fun show(message: String? = null) {
        val user = session.currentUser()
        action.isEnabled = true
        if (user == null) {
            title.text = "Annie"
            detail.text = message ?: "Sign in with the Google account you use with Annie on the web."
            action.text = "Continue with Google"
            action.setOnClickListener { startSignIn() }
        } else {
            title.text = "Hi, ${user.name ?: user.email}"
            detail.text = message ?: "Signed in as ${user.email}"
            action.text = "Sign out"
            action.setOnClickListener { signOut() }
        }
    }

    private fun busy(message: String) {
        detail.text = message
        action.isEnabled = false
    }

    private fun startSignIn() {
        // This extra asks the browser for a tab that closes back into the app.
        val tab = Intent(Intent.ACTION_VIEW, Uri.parse(session.beginSignIn())).putExtras(
            Bundle().apply { putBinder("android.support.customtabs.extra.SESSION", null) },
        )
        try {
            startActivity(tab)
        } catch (_: ActivityNotFoundException) {
            show("Install or turn on a web browser to sign in.")
        }
    }

    private fun finishSignIn(link: Uri) {
        busy("Signing you in…")
        onNetwork({ session.finishSignIn(link.toString()) }) { error ->
            when (error) {
                null -> checkAccount()
                is AnnieException.Cancelled -> show("Sign-in cancelled.")
                is AnnieException.Offline -> {
                    show("No connection. Check it, then try again.")
                    action.text = "Try again"
                    action.setOnClickListener { finishSignIn(link) }
                }
                // An old link opened again is nothing to worry someone about if they're signed in.
                else -> show(if (session.currentUser() == null) "Sign-in didn't finish. Please try again." else null)
            }
        }
    }

    /** Proves the sign-in works with the server, and picks up a changed name. */
    private fun checkAccount() {
        show()
        onNetwork({ session.refreshUser() }) { error ->
            show(
                when (error) {
                    null -> null
                    is AnnieException.SignedOut -> "You've been signed out. Please sign in again."
                    is AnnieException.Offline -> "You're offline. Annie will reconnect when you're back."
                    else -> "Annie's server isn't responding right now."
                },
            )
        }
    }

    private fun signOut() {
        busy("Signing out…")
        onNetwork({ session.signOut() }) { show("You're signed out.") }
    }

    private fun onNetwork(work: () -> Unit, then: (AnnieException?) -> Unit) {
        Annie.network.execute {
            val error = try {
                work()
                null
            } catch (e: AnnieException) {
                e
            }
            runOnUiThread { if (!isDestroyed) then(error) }
        }
    }

    private fun buildScreen(): View {
        val dp = resources.displayMetrics.density
        fun px(value: Int) = (value * dp).toInt()
        title = TextView(this).apply {
            textSize = 26f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(INK)
            gravity = Gravity.CENTER
        }
        detail = TextView(this).apply {
            textSize = 16f
            setTextColor(DIM)
            gravity = Gravity.CENTER
            setPadding(0, px(8), 0, px(28))
            accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        action = Button(this).apply {
            textSize = 16f
            isAllCaps = false
            setTextColor(ColorStateList(arrayOf(intArrayOf(android.R.attr.state_enabled), intArrayOf()), intArrayOf(GROUND, DIM)))
            val shape = GradientDrawable().apply {
                cornerRadius = px(26).toFloat()
                color = ColorStateList(arrayOf(intArrayOf(android.R.attr.state_enabled), intArrayOf()), intArrayOf(INK, Color.parseColor("#22262E")))
            }
            background = RippleDrawable(ColorStateList.valueOf(Color.parseColor("#33000000")), shape, null)
            stateListAnimator = null
            minHeight = px(52)
            setPadding(px(28), 0, px(28), 0)
        }
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(px(28), px(48), px(28), px(48))
            addView(ImageView(context).apply { setImageResource(R.drawable.annie) }, LinearLayout.LayoutParams(px(128), px(128)).apply { bottomMargin = px(20) })
            addView(title)
            addView(detail, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT))
            addView(action)
        }
        // Scrolls when large text doesn't fit.
        return ScrollView(this).apply {
            isFillViewport = true
            setBackgroundColor(GROUND)
            addView(column)
        }
    }

    private companion object {
        val GROUND = Color.parseColor("#0D0E11")
        val INK = Color.parseColor("#F4F6F8")
        val DIM = Color.parseColor("#A3ACB9")
    }
}
