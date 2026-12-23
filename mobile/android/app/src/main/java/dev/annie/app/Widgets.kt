package dev.annie.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import uniffi.annie_core.Action
import uniffi.annie_core.Section
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date

/** What the home screen needs to know. Weather and [Next.leaveBy] stay empty until the server gives them. */
data class Glance(val next: Next? = null, val asks: List<Ask> = emptyList(), val place: String? = null, val temp: String? = null, val sky: Sky? = null) {
    data class Next(val title: String, val at: Instant, val place: String = "", val leaveBy: Instant? = null)
    data class Ask(val yes: String, val no: String, val what: String)
}

enum class Sky { CLEAR, CLOUD, RAIN }

/** From what Autopilot already holds: the soonest reminder still to come, and what waits for a yes. */
fun glanceOf(sections: List<Section>, now: Instant): Glance {
    fun rows(title: String) = sections.firstOrNull { it.title == title }?.rows.orEmpty()
    val next = rows("Reminders").mapNotNull { r ->
        val at = r.at?.let { runCatching { java.time.OffsetDateTime.parse(it).toInstant() }.getOrNull() } ?: return@mapNotNull null
        if (at.isAfter(now)) Glance.Next(r.title, at, r.detail) else null
    }.minByOrNull { it.at }
    val asks = rows("Waiting for your OK").mapNotNull { r ->
        val said = r.buttons.mapNotNull { (it.action as? Action.Send)?.text }
        val yes = said.firstOrNull { it.startsWith("YES ") }; val no = said.firstOrNull { it.startsWith("NO ") }
        if (yes != null && no != null) Glance.Ask(yes, no, r.title) else null
    }
    return Glance(next, asks)
}

object Widgets {
    /** The last thing known, so a widget is never blank while the phone is offline. */
    @Volatile private var known = Glance()
    // A yes from the home screen takes two taps: the first only arms it. This is what is armed, and until when.
    @Volatile private var armed: Pair<String, Long>? = null
    @Volatile private var sending: String? = null

    fun update(context: Context, sections: List<Section>) { known = glanceOf(sections, Instant.now()); draw(context) }

    fun any(context: Context): Boolean = AppWidgetManager.getInstance(context).let { m -> KINDS.any { m.getAppWidgetIds(ComponentName(context, it)).isNotEmpty() } }

    fun draw(context: Context) {
        val m = AppWidgetManager.getInstance(context)
        for (kind in KINDS) for (id in m.getAppWidgetIds(ComponentName(context, kind))) m.updateAppWidget(id, views(context, kind, m.getAppWidgetOptions(id)))
    }

    private val KINDS = listOf(WindowWidget::class.java, LeaveWidget::class.java, AskWidget::class.java)

    private fun views(context: Context, kind: Class<*>, size: Bundle): RemoteViews {
        val d = context.resources.displayMetrics.density
        // The launcher gives dp, for both ways of holding the phone: upright it is the smallest width with the
        // greatest height, on its side the other two. Drawn at the screen's sharpness, but never too big to hand over.
        val upright = context.resources.configuration.orientation != android.content.res.Configuration.ORIENTATION_LANDSCAPE
        fun dp(key: String, or: Int) = size.getInt(key).takeIf { it > 0 } ?: or
        val w = dp(if (upright) AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH else AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 250)
        val h = dp(if (upright) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)
        val k = minOf(d, 900f / maxOf(w, h))
        val art = WidgetArt(context, (w * k).toInt(), (h * k).toInt(), k)
        val g = known
        val open = PendingIntent.getActivity(context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        if (kind != AskWidget::class.java) return RemoteViews(context.packageName, R.layout.widget_picture).apply {
            val window = kind == WindowWidget::class.java
            setImageViewBitmap(R.id.picture, if (window) art.window(g) else art.leave(g))
            setContentDescription(R.id.picture, listOfNotNull("Annie", g.temp.takeIf { window }, g.next?.let { "${it.title}, ${moment(context, it.at)}" } ?: "nothing planned").joinToString(". "))
            setOnClickPendingIntent(R.id.picture, open)
        }
        return RemoteViews(context.packageName, R.layout.widget_ask).apply {
            val ask = g.asks.firstOrNull()
            val sure = ask != null && armed?.let { it.first == ask.yes && it.second > System.currentTimeMillis() } == true
            val busy = ask != null && sending == ask.yes
            setImageViewBitmap(R.id.picture, art.ask(ask, g.asks.size, busy))
            setContentDescription(R.id.picture, ask?.let { "Annie needs your OK. ${it.what}" } ?: "Annie. Nothing needs you")
            setOnClickPendingIntent(R.id.picture, open)
            setViewVisibility(R.id.buttons, if (ask == null || busy) View.GONE else View.VISIBLE)
            if (ask == null) return@apply
            setTextViewText(R.id.yes, if (sure) "Tap again to say yes" else "Yes")
            setTextViewText(R.id.no, "No")
            setOnClickPendingIntent(R.id.yes, press(context, if (sure) "yes" else "arm", ask))
            setOnClickPendingIntent(R.id.no, press(context, "no", ask))
        }
    }

    /** Each press carries the very request that was on the widget, so an old one can never answer a new one. */
    private fun press(context: Context, what: String, ask: Glance.Ask) = PendingIntent.getBroadcast(
        context, 0, Intent(context, AnswerReceiver::class.java).setAction(what).setData(Uri.fromParts("annie-ask", ask.yes, what)).putExtra("yes", ask.yes).putExtra("no", ask.no),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    fun pressed(context: Context, what: String, yes: String, no: String, done: () -> Unit) {
        if (known.asks.none { it.yes == yes } || sending != null) { draw(context); return done() }
        if (what == "arm" || (what == "yes" && armed?.let { it.first == yes && it.second > System.currentTimeMillis() } != true)) {
            armed = yes to System.currentTimeMillis() + 8_000
            draw(context)
            return done()
        }
        armed = null; sending = yes; draw(context)
        CoroutineScope(Dispatchers.Default).launch {
            val sent = withTimeoutOrNull(25_000) { Annie.get(context).answerFromWidget(if (what == "yes") yes else no) } == true
            sending = null
            if (sent) known = known.copy(asks = known.asks.filterNot { it.yes == yes })
            draw(context)
            done()
        }
    }

    /** "6:00 PM" today, "Fri 6:00 PM" another day. */
    fun moment(context: Context, at: Instant): String {
        val time = DateFormat.getTimeFormat(context).format(Date(at.toEpochMilli()))
        val day = at.atZone(ZoneId.systemDefault()).toLocalDate()
        return if (day == LocalDate.now()) time else "${DateFormat.format("EEE", Date(at.toEpochMilli()))} $time"
    }
}

/** Each kind asks for fresh news when the launcher says so, about every half hour. */
abstract class AnnieWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, m: AppWidgetManager, ids: IntArray) {
        Widgets.draw(context)
        val hold = goAsync()
        CoroutineScope(Dispatchers.Default).launch { withTimeoutOrNull(20_000) { Annie.get(context).refreshWidgets() }; hold.finish() }
    }

    override fun onAppWidgetOptionsChanged(context: Context, m: AppWidgetManager, id: Int, o: Bundle) = Widgets.draw(context)
}

class WindowWidget : AnnieWidget()
class LeaveWidget : AnnieWidget()
class AskWidget : AnnieWidget()

/** Yes and No on the widget. Not exported: only our own buttons can send these. */
class AnswerReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, i: Intent) {
        val hold = goAsync()
        Widgets.pressed(context, i.action.orEmpty(), i.getStringExtra("yes").orEmpty(), i.getStringExtra("no").orEmpty()) { hold.finish() }
    }
}
