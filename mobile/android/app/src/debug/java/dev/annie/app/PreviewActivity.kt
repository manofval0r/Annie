package dev.annie.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import uniffi.annie_core.Action
import uniffi.annie_core.Button
import uniffi.annie_core.Card
import uniffi.annie_core.Row
import uniffi.annie_core.Step
import uniffi.annie_core.StepState
import uniffi.annie_core.Style
import java.time.LocalDate
import java.time.ZoneId

/**
 * Debug builds only: every chat card with sample data, to hold against the mockup.
 * adb shell am start -n dev.annie.app/.PreviewActivity --ei at 3   (0 and 1 are a long job, 2 is a long answer)
 */
class PreviewActivity : ComponentActivity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        Prefs.init(this)
        enableEdgeToEdge()
        intent.getStringExtra("theme")?.let { Prefs.theme = it }   // --es theme light
        val at = intent.getIntExtra("at", 0)
        // --es pin 1 : asks the launcher for the Yes or no widget, with a made-up request on it. Nothing is sent: it is not a real id.
        if (intent.hasExtra("pin")) {
            Widgets.update(this, listOf(uniffi.annie_core.Section("Waiting for your OK", "", listOf(row("Email Ife: running late, there by 1:30.", "", null, Button("Approve", Style.PRIMARY, Action.Send("YES apr-preview"), null), Button("Don't", Style.PLAIN, Action.Send("NO apr-preview"), null))), emptyList())))
            android.appwidget.AppWidgetManager.getInstance(this).requestPinAppWidget(android.content.ComponentName(this, AskWidget::class.java), null, null)
        }
        if (intent.hasExtra("widgets")) return setContentView(widgets())
        setContent {
            AnnieTheme {
                Surface(color = MaterialTheme.colorScheme.background) { LazyColumn(Modifier.fillMaxSize(), rememberLazyListState(at), contentPadding = PaddingValues(14.dp, 56.dp), verticalArrangement = Arrangement.spacedBy(20.dp)) {
                    item { ProgressSteps(listOf(Step("Checking your calendar", StepState.DONE), Step("Finding related emails", StepState.DOING), Step("Making the document", StepState.WAITING))) }
                    item { ProgressSteps(listOf(Step("Searching the web", StepState.DONE))) }
                    item { FormattedText(uniffi.annie_core.formatText(ANSWER), onSend = {}) }
                    items(cards()) { CardView(it, { true }, {}) }
                } }
            }
        }
    }

    /** --es widgets 1 : the home-screen widgets at their usual sizes, over a plain wall. */
    private fun widgets(): android.view.View {
        val k = resources.displayMetrics.density
        val dinner = Glance.Next("Dinner with Ada", java.time.LocalDate.now().atTime(19, 0).atZone(ZoneId.systemDefault()).toInstant(), "Terra Kulture")
        val mail = Glance.Ask("YES apr-1", "NO apr-1", "Email Ife: running late, there by 1:30. Go ahead and order.")
        fun art(w: Int, h: Int, hour: Int = 12) = WidgetArt(this, (w * k).toInt(), (h * k).toInt(), k, hour)
        val pictures = listOf(
            listOf(art(370, 150, 13).window(Glance(dinner, place = "Lagos", temp = "31°", sky = Sky.CLEAR))),
            listOf(art(370, 150, 18).window(Glance(dinner))),
            listOf(art(370, 150, 22).window(Glance(dinner, place = "Lagos", temp = "24°", sky = Sky.CLOUD))),
            listOf(art(180, 180).leave(Glance(dinner.copy(leaveBy = dinner.at.minusSeconds(2700)))), art(180, 180).leave(Glance())),
            listOf(art(370, 170).ask(mail, 2, false)),
            listOf(art(370, 130).ask(null, 0, false)),
        )
        return android.widget.ScrollView(this).apply {
            setBackgroundColor(0xFF5B6B7C.toInt())
            addView(android.widget.LinearLayout(this@PreviewActivity).apply {
                orientation = android.widget.LinearLayout.VERTICAL
                setPadding((20 * k).toInt(), (44 * k).toInt(), 0, 0)
                pictures.forEach { line -> addView(android.widget.LinearLayout(this@PreviewActivity).apply { setPadding(0, 0, 0, (10 * k).toInt()); line.forEach { b -> addView(android.widget.ImageView(this@PreviewActivity).apply { setImageBitmap(b); setPadding(0, 0, (10 * k).toInt(), 0) }) } }) }
            })
        }
    }

    private fun b(label: String, style: Style = Style.PLAIN) = Button(label, style, Action.Send(label), null)
    private fun on(hour: Int, day: Long = 0) = LocalDate.now().plusDays(day).atTime(hour, 0).atZone(ZoneId.systemDefault()).toInstant().toString()
    private fun row(title: String, detail: String, at: String? = null, vararg buttons: Button) = Row(title, detail, at, buttons.toList())
    private fun card(kind: String, title: String, meta: String = "", status: String = "", note: String = "", figure: String = "", rows: List<Row> = emptyList(), buttons: List<Button> = emptyList(), approval: Boolean = false, at: String? = null, tiles: List<Row> = emptyList()) =
        Card(kind, meta, status, tiles, title, note, figure, rows, buttons, approval, at)

    private fun cards() = listOf(
        card("todo", "Shopping list", meta = "Google Tasks", rows = listOf("Milk", "Eggs", "Mac and cheese").map { row(it, "", null, b("Done")) }),
        card("reminder", "Call mum", status = "On the lookout", note = "Today, in 8 hours", at = on(18), buttons = listOf(b("Undo"), b("Change"))),
        card("email_draft", "Send this email?", meta = "To ife@example.com", status = "Needs your OK", rows = listOf(row("Running late", "Hi Ife, I'm stuck in traffic and will be there by 1:30. Sorry! Go ahead and order.")), buttons = listOf(b("Send", Style.PRIMARY), b("Don't")), approval = true),
        card("calendar", "This week", rows = listOf(row("Design review", "10:00 AM · Studio B", on(10)), row("Lunch with Ife", "1:00 PM · Terra Kulture", on(13)), row("Dentist", "9:00 AM", on(9, 1))), buttons = listOf(b("Add event"))),
        card("currency", "USD to NGN", figure = "₦154,320", note = "for $100"),
        card("currency", "EUR to GBP", figure = "£86.20", note = "for €100"),
        card("search", "", rows = listOf("eatdrinklagos.com", "guardian.ng", "tripadvisor.com", "timeout.com", "pulse.ng").map { row("Five suya spots worth the queue, says $it", "$it · Five places.", null, Button("Open", Style.PLAIN, Action.Open("https://$it"), null), b("Read for me")) }),
        card("emails", "6 unread", rows = listOf("Your flight to Abuja" to "Air Peace", "Invoice 204" to "Ada Obi", "Lunch on Friday?" to "Ife", "Your order has shipped" to "Jumia", "Minutes from Monday" to "Tunde Bello", "Password changed" to "GitHub").map { (subject, from) -> row(subject, "$from\nTue 22 Dec, 9:14 AM", null, b("Open")) }),
        card("email_detail", "Your flight to Abuja", meta = "Air Peace · Tue 22 Dec, 9:14 AM", note = "Your flight to Abuja leaves at 7:10 AM from the domestic terminal.\nBoarding is at 6:30 AM. Bring the card you paid with.\nBags close 45 minutes before.\nThank you for flying with us.", buttons = listOf(b("Reply"), b("Open link"), b("Search the web"))),
        named(card("automation", "Every weekday at 8am send me", meta = "Cron routine", status = "Active", rows = listOf(row("Next run", "", on(8, 1))), buttons = listOf(b("All automations"))), "Every weekday at 8am send me the news"),
        card("watcher", "Watching jumia.com.ng", note = "PS5", rows = listOf(row("Was", "₦612,000"), row("Now", "₦589,000")), buttons = listOf(b("Open page"))),
        card("file", "Trip plan.pdf", note = "Ready to download. The link works for 7 days.", buttons = listOf(b("Open"))),
        card("automation", "Morning news", status = "Running", rows = listOf(row("Next run", "", on(8, 1))), buttons = listOf(b("All automations"))),
        card("weather", "Lagos", figure = "31°C", note = "Sunny, 10% chance of rain"),
        card("briefing", "Today", meta = "Your brief", figure = "31°C", note = "mostly dry, 0% chance of rain", rows = listOf(row("Call mum", "Today at 5:00 PM")), buttons = listOf(b("Plan my day", Style.PRIMARY))),
    )
}

private const val ANSWER = """## Weekend in Lagos

Here's a plan that keeps Sunday **free**. It's *mostly dry* both days.

1. **Friday evening**
   - Dinner at [Terra Kulture](https://terrakulture.com), 7 PM
   - Walk along the marina
     - Bring a light jacket

2. **Saturday**
Start early, before the traffic.

3. **Sunday**: rest

| Place | Opens | Price |
|---|---|---|
| **Nike Gallery** | 10 AM | Free |
| Lekki Conservation Centre | 8:30 AM | ₦2,000 |

> The canopy walk closes when it rains.

### Before you go
- Charge your `power bank`
- Save the [map](https://maps.google.com/?q=(Lekki))

Shall I put this in your calendar?"""
