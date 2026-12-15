package dev.annie.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Notifications from Annie's server. They arrive as data and are drawn here, so the app decides how they look. */
object Push {
    private const val CHANNEL = "annie_alerts"
    private const val PREFS = "push"

    /** This phone's Firebase address, or null if Firebase isn't set up in this build. */
    fun token(onToken: (String) -> Unit) {
        runCatching { FirebaseMessaging.getInstance().token.addOnSuccessListener { if (!it.isNullOrBlank()) onToken(it) } }
    }

    fun savedToken(context: Context): String? = prefs(context).getString("token", null)
    fun saveToken(context: Context, token: String) = prefs(context).edit().putString("token", token).apply()

    /** Who the server was last told this phone belongs to, so it is told again only when that changes. */
    fun registeredFor(context: Context): String? = prefs(context).getString("registered", null)
    fun setRegisteredFor(context: Context, who: String?) = prefs(context).edit().putString("registered", who).apply()

    fun canShow(context: Context) =
        Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    /** Android 13 and later need the person to say yes. Ask once. */
    fun shouldAsk(context: Context) =
        Build.VERSION.SDK_INT >= 33 && !canShow(context) && !prefs(context).getBoolean("asked", false)

    fun markAsked(context: Context) = prefs(context).edit().putBoolean("asked", true).apply()

    fun show(context: Context, title: String, body: String, tag: String?) {
        if (!canShow(context)) return
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders and alerts", NotificationManager.IMPORTANCE_HIGH))
        val open = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val note = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        // Same tag, same slot: a newer alert replaces the older one instead of stacking.
        manager.notify(tag, 0, note)
    }

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}

class AnnieMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        Push.saveToken(this, token)
        Annie.get(this).registerPush()
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val title = message.data["title"] ?: return
        Push.show(this, title, message.data["body"].orEmpty(), message.data["tag"])
    }
}
