package dev.annie.app

import androidx.compose.ui.unit.sp
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.foundation.layout.FlowRow
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.horizontalScroll
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.draw.clip
import kotlinx.coroutines.launch
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import uniffi.annie_core.Account
import uniffi.annie_core.Action
import uniffi.annie_core.Form
import uniffi.annie_core.Message
import uniffi.annie_core.Screen
import uniffi.annie_core.Section
import uniffi.annie_core.Update
import uniffi.annie_core.formatText

private enum class Tab(val label: String, val icon: ImageVector, val parts: List<Pair<String, Screen>>) {
    Chat("Chat", Icons.Chat, emptyList()),
    Autopilot("Autopilot", Icons.Bolt, listOf("Running" to Screen.AUTOPILOT, "Money" to Screen.SPENDING)),
    Integrations("Integrations", Icons.Grid, listOf("Services" to Screen.INTEGRATIONS, "Activity" to Screen.ACTIVITY)),
;
    val bar: ImageVector get() = when (this) { Chat -> Line.Chat; Autopilot -> Line.Autopilot; Integrations -> Line.Grid }
}

@Composable
fun AnnieApp(annie: Annie) {
    if (annie.account is Account.Nobody) return Welcome(annie)

    // Once for each account: ask what to call them, unless the server already knows.
    val context = LocalContext.current
    val who = (annie.account as? Account.SignedIn)?.user?.id ?: "guest"
    val asked = remember { context.getSharedPreferences("welcome", android.content.Context.MODE_PRIVATE) }
    var suggestion by remember(who) { mutableStateOf<String?>(null) }
    LaunchedEffect(who) {
        if (asked.getBoolean("named:$who", false)) return@LaunchedEffect
        annie.quietly { profile() }?.let {
            if (it.callMe == null) suggestion = it.suggestedName.orEmpty()
            else asked.edit().putBoolean("named:$who", true).apply()
        }
    }
    suggestion?.let { first ->
        return CallMe(annie, first) { asked.edit().putBoolean("named:$who", true).apply(); suggestion = null }
    }

    var tab by rememberSaveable { mutableStateOf(Tab.Chat) }
    var settings by rememberSaveable { mutableStateOf(false) }
    val drawer = remember { DrawerState() }
    val snackbar = remember { SnackbarHostState() }
    val ready = annie.update
    if (annie.askRestart && ready != null) androidx.compose.material3.AlertDialog(
        onDismissRequest = { annie.askRestart = false },
        title = { Text("Version ${ready.versionName} is ready") },
        text = { Text(if (ready.notes.isNotEmpty()) "${ready.notes}\n\nAnnie needs to restart to finish. Your chat is saved." else "Annie needs to restart to finish. Your chat is saved.") },
        confirmButton = { Button({ annie.askRestart = false; annie.installUpdate() }) { Text("Restart now") } },
        dismissButton = { TextButton({ annie.askRestart = false }) { Text("Later") } },
    )
    LaunchedEffect(annie.notice) {
        annie.notice?.let {
            snackbar.showSnackbar(it)
            annie.notice = null
        }
    }
    BackHandler(settings || drawer.open || tab != Tab.Chat) { if (settings) settings = false else if (drawer.open) drawer.open = false else tab = Tab.Chat }
    val toChat = { tab = Tab.Chat }
    val wide = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() } >= 600.dp
    val typing = WindowInsets.ime.getBottom(LocalDensity.current) > 0

    val ledges = remember { LedgeBook() }
    androidx.compose.runtime.CompositionLocalProvider(LocalLedges provides ledges) {
    Surface(Modifier.fillMaxSize()) {
      Box(Modifier.watchTaps(ledges)) {
        Row {
            if (wide) NavigationRail(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                Spacer(Modifier.weight(1f))
                Tab.entries.forEach { t -> NavigationRailItem(tab == t, { tab = t }, { Icon(t.icon, null) }, label = { Text(t.label) }) }
                Spacer(Modifier.weight(1f))
            }
            Column(Modifier.weight(1f)) {
                val bar = annie.downloading != null || annie.update != null
                annie.downloading?.let { UpdateProgress(it) } ?: annie.update?.let { UpdateBar(it, annie.updating, annie::installUpdate) }
                Box(Modifier.weight(1f).then(if (!bar) Modifier.statusBarsPadding() else Modifier).arrive(tab.ordinal)) {
                    when (tab) {
                        Tab.Chat -> ChatScreen(annie, drawer, if (wide || typing) Modifier.imePadding() else Modifier)
                        else -> ListScreen(annie, tab.parts, toChat)
                    }
                }
                // Out of the way while typing, where every line counts.
                if (!wide && !typing) AnnieBar(tab.ordinal, Tab.entries.map { BarItem(it.label, it.bar) }) { tab = Tab.entries[it] }
            }
        }
        UndoBar(annie.clearing, annie.clearingEndsAt, annie::undoClear, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 132.dp, start = 16.dp, end = 16.dp))
        androidx.compose.animation.AnimatedVisibility(
            settings,
            enter = androidx.compose.animation.slideInHorizontally(androidx.compose.animation.core.tween(340)) { it / 6 } + androidx.compose.animation.fadeIn(androidx.compose.animation.core.tween(340)),
            exit = androidx.compose.animation.slideOutHorizontally(androidx.compose.animation.core.tween(240)) { it / 6 } + androidx.compose.animation.fadeOut(androidx.compose.animation.core.tween(240)),
        ) { SettingsScreen(annie, { settings = false }, { settings = false; tab = Tab.Autopilot }) }
        if (!settings) TopPill(tab == Tab.Chat, drawer.open, { drawer.open = !drawer.open }, { drawer.open = false; settings = true }, Modifier.align(Alignment.TopEnd).statusBarsPadding().padding(10.dp))
        // Above Settings too, so what a tap there did is always said.
        SnackbarHost(snackbar, Modifier.align(Alignment.TopCenter).statusBarsPadding().widthIn(max = 560.dp))
        // Roaming Annie, over everything and on every screen. Not over the empty chat, where she already sits large.
        val emptyChat = tab == Tab.Chat && !settings && (drawer.blank || (annie.messages.isEmpty() && annie.working == null))
        if (!drawer.open && !emptyChat) RoamingAnnie(ledges, annie.working != null)
      }
    }
    }
}

/** While a new version arrives: Annie keeps busy and the bar fills as bytes come in. */
@Composable
private fun UpdateProgress(progress: Float) {
    val shown by androidx.compose.animation.core.animateFloatAsState(progress.coerceAtLeast(0f), androidx.compose.animation.core.tween(400), label = "update")
    Surface(color = MaterialTheme.colorScheme.secondaryContainer) {
        Column(Modifier.statusBarsPadding().fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Cat(34.dp, busy = true)
                Column(Modifier.weight(1f).padding(start = 10.dp)) {
                    Text("Getting the new version", style = MaterialTheme.typography.titleMedium)
                    Text(if (progress >= 0f) "${(shown * 100).toInt()}%" else "Downloading…", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            if (progress >= 0f) androidx.compose.material3.LinearProgressIndicator({ shown }, Modifier.fillMaxWidth().padding(top = 8.dp))
            else androidx.compose.material3.LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 8.dp))
        }
    }
}

@Composable
private fun UpdateBar(update: Update, updating: Boolean, install: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.secondaryContainer) {
        Row(Modifier.statusBarsPadding().fillMaxWidth().padding(start = 16.dp, end = 8.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("Version ${update.versionName} is ready", style = MaterialTheme.typography.titleMedium)
                if (update.notes.isNotEmpty()) Text(update.notes, style = MaterialTheme.typography.bodyMedium, maxLines = 2)
            }
            TextButton(install, enabled = !updating) { Text(if (updating) "Updating…" else "Restart") }
        }
    }
}

/** Between the onboarding's choice and the app: one waiting screen, not the same two buttons again. */
@Composable
private fun Entering(signingIn: Boolean, onBack: () -> Unit) {
    Surface(Modifier.fillMaxSize()) {
        Column(Modifier.safeDrawingPadding().padding(28.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            StillAnnie(140.dp)
            Text(
                if (signingIn) "Signing you in…" else "Letting you in…",
                Modifier.padding(top = 20.dp, bottom = 16.dp).semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.titleMedium,
            )
            CircularProgressIndicator()
            TextButton(onBack, Modifier.padding(top = 24.dp).heightIn(min = 48.dp)) { Text("Choose another way") }
        }
    }
}

@Composable
private fun Welcome(annie: Annie) {
    // Someone new meets Annie first. Once, then this screen.
    val store = LocalContext.current.getSharedPreferences("onboarding", android.content.Context.MODE_PRIVATE)
    var seen by remember { mutableStateOf(store.getBoolean("seen", false)) }
    // Set by a choice made in the onboarding: that choice is being carried out, so do not ask again.
    var chosen by rememberSaveable { mutableStateOf(false) }
    if (!seen) {
        val finish = {
            store.edit().putBoolean("seen", true).apply()
            seen = true
        }
        // Skipping lands on the plain welcome screen, which has the same two choices. It is not
        // remembered, so someone whose page failed to load meets Annie on a later launch.
        Onboarding(onSkip = { seen = true }) { google ->
            finish()
            chosen = true
            annie.notice = null
            if (google) annie.startSignIn() else annie.startAsGuest()
        }
        return
    }
    // A problem brings the two buttons back, with what went wrong.
    if (chosen && annie.notice == null) return Entering(signingIn = annie.signingIn) { chosen = false }
    Surface(Modifier.fillMaxSize()) {
        Column(
            Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(28.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // The same cat as the app's icon, not the small sprite blown up.
            if (Prefs.showCat) androidx.compose.foundation.Image(androidx.compose.ui.res.painterResource(R.drawable.icon_foreground), "Annie", Modifier.size(240.dp))
            Text("Annie", Modifier.padding(top = 20.dp).semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
            Text(
                annie.notice ?: "Reminders, calendar, email and bills, all in one chat.",
                Modifier.padding(top = 8.dp, bottom = 28.dp).semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
            Button({ annie.notice = null; annie.startSignIn() }, Modifier.heightIn(min = 52.dp), enabled = !annie.signingIn) {
                Text(if (annie.signingIn) "Signing you in…" else "Continue with Google")
            }
            TextButton({ annie.notice = null; annie.startAsGuest() }, Modifier.heightIn(min = 48.dp), enabled = !annie.signingIn) {
                Text("Try it without signing in")
            }
        }
    }
}

// ---- chat ----

@Composable
private fun ChatScreen(annie: Annie, drawer: DrawerState, modifier: Modifier) {
    val focus = remember { FocusRequester() }
    val haptics = LocalHapticFeedback.current
    val onAction: (Action) -> Unit = { action ->
        when (action) {
            is Action.Send -> {
                haptics.performHapticFeedback(HapticFeedbackType.Confirm)
                annie.send(action.text)
            }
            is Action.Draft -> {
                annie.draft = action.text
                focus.requestFocus()
            }
            is Action.Open -> annie.toOpen = action.url
            is Action.SignIn -> annie.startSignIn()
            is Action.Call, is Action.Form -> Unit // Only the list screens have these.
        }
    }
    // Only the newest reply can be waiting for an answer, and answering it removes it from here.
    val last = annie.messages.lastOrNull()
    val approval = last?.card?.takeIf { it.approval && annie.working == null }

    val list = rememberLazyListState()
    val voice = rememberVoice(annie)
    val scope = rememberCoroutineScope()
    val grouping = remember(annie.messages) { Grouping(annie.messages) }
    var dialAt by remember { mutableIntStateOf(0) }
    val picks = remember { mutableStateListOf<Pick>() }
    var drawerH by remember { mutableIntStateOf(0) }
    val density = LocalDensity.current
    val push by animateDpAsState(if (drawer.open) with(density) { drawerH.toDp() } else 0.dp, spring(0.82f, Spring.StiffnessMediumLow), label = "push")
    val send = { text: String -> drawer.blank = false; annie.send(text) }
    LaunchedEffect(drawer.open) { if (drawer.open) { drawer.blank = false; dialAt = grouping.items.lastIndex.coerceAtLeast(0) } }
    val rows = remember(annie.messages, drawer.fold) { chatRows(annie.messages, grouping, drawer.fold) }
    val empty = (annie.messages.isEmpty() && annie.working == null) || drawer.blank

    Box(modifier.fillMaxSize()) {
        if (drawer.open || push > 0.dp) ChatDrawer(annie, drawer, grouping, dialAt, { q ->
            dialAt = q
            val end = rows.turnEnd.getOrNull(q) ?: return@ChatDrawer
            val extra = if (annie.working?.text?.isNotEmpty() == true) 1 else 0
            scope.launch { list.animateScrollToItem((rows.list.size - 1 - end + extra).coerceAtLeast(0)) }
        }, Modifier.onSizeChanged { drawerH = it.height }.padding(top = 0.dp))
        Column(
            Modifier.fillMaxSize().offset(y = push).clip(RoundedCornerShape(topStart = if (push > 0.dp) 28.dp else 0.dp, topEnd = if (push > 0.dp) 28.dp else 0.dp)).background(MaterialTheme.colorScheme.background),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (empty) {
                EmptyChat(annie.online, if (drawer.blank) annie.messages.size else 0, { drawer.blank = false }, Modifier.weight(1f), send)
            } else {
                Conversation(annie, approval != null, onAction, rows.list, list, Modifier.weight(1f))
            }
            Column(Modifier.widthIn(max = 720.dp).padding(horizontal = 16.dp).padding(bottom = 10.dp).animateContentSize()) {
                annie.working?.let { w ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                        // There is one Annie: she comes to the message box to think. Her eyes read along here.
                        if (Prefs.showCat) Box(Modifier.size(38.dp, 26.dp).background(MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(4.dp)), contentAlignment = Alignment.Center) { BadgeEyes(BADGE_BUSY, Modifier) }
                        Text(w.steps.firstOrNull { it.state == uniffi.annie_core.StepState.DOING }?.label ?: w.step, Modifier.weight(1f).padding(horizontal = 12.dp).semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyMedium)
                        TextButton(annie::stop, enabled = w.runId != null) { Text("Stop") }
                    }
                }
                if (approval != null) {
                    // Long drafts scroll here, so the message box always stays in reach.
                    CardView(
                        approval, { annie.online || it !is Action.Send }, onAction,
                        Modifier.padding(bottom = 8.dp), ledge = "ok-approval", maxHeight = 340.dp,
                    )
                }
                if (!annie.online) Text(
                    if (approval != null) "You're offline. Connect to answer this." else "You're offline. Messages will wait and send later.",
                    Modifier.padding(bottom = 8.dp),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                VoiceBar(voice)
                PickedFiles(picks)
                Composer(annie, voice, focus, picks) { drawer.blank = false }
            }
        }
        if (push > 0.dp) Box(Modifier.fillMaxSize().offset(y = push).pointerInput(Unit) { detectTapGestures { drawer.open = false } })
    }
}

/** What the chat shows, oldest first: messages, with a heading where the subject changes. */
class ChatRows(val list: List<Any>, val turnEnd: List<Int>)

private fun chatRows(messages: List<uniffi.annie_core.Message>, grouping: Grouping, fold: Boolean): ChatRows {
    val out = mutableListOf<Any>(); val ends = MutableList(grouping.questions.size) { -1 }
    var q = -1; var group = ""; var last = ""
    messages.forEach { m ->
        if (m.mine) { q++; group = grouping.name(q); if (group != last) { if (!(fold && group == "Just chatting")) out.add(group); last = group } }
        if (fold && group == "Just chatting") return@forEach
        out.add(m); if (q >= 0) ends[q] = out.size - 1
    }
    return ChatRows(out, ends.map { if (it < 0) 0 else it })
}

/** One key for each row. A topic can come back later, so headings are numbered. */
internal fun rowKeys(rows: List<Any>): List<String> {
    var heading = 0
    return rows.map { if (it is uniffi.annie_core.Message) it.id else "g-$it-${heading++}" }
}

@Composable
private fun Chips(texts: List<String>, enabled: Boolean, send: (String) -> Unit, modifier: Modifier = Modifier) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        texts.forEach { t ->
            Surface({ send(t) }, Modifier.padding(vertical = 4.dp).ledge("chip-$t").heightIn(min = 48.dp), enabled, RoundedCornerShape(24.dp), MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.colorScheme.onSurface) {
                Box(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), contentAlignment = Alignment.Center) { Text(t, style = MaterialTheme.typography.labelLarge) }
            }
        }
    }
}

@Composable
private fun Conversation(annie: Annie, approvalShown: Boolean, onAction: (Action) -> Unit, rows: List<Any>, list: LazyListState, modifier: Modifier) {
    val messages = annie.messages
    val working = annie.working
    // What the person wrote before each answer, so no card repeats it as a title.
    val asked = remember(messages.size) { var last: String? = null; buildMap { messages.forEach { if (it.mine) last = it.text else put(it.id, last) } } }
    // The list is upside down, so its start is the newest message. New ones pull it down,
    // unless the person has scrolled up to read.
    LaunchedEffect(messages.lastOrNull()?.id, working != null) {
        if (messages.lastOrNull()?.mine == true || list.firstVisibleItemIndex <= 2) list.animateScrollToItem(0)
    }
    LazyColumn(modifier.fillMaxWidth(), list, PaddingValues(start = 16.dp, end = 16.dp, top = 72.dp, bottom = 16.dp), reverseLayout = true, horizontalAlignment = Alignment.CenterHorizontally) {
        if (working != null && working.text.isNotEmpty()) item("working") {
            FormattedText(remember(working.text) { formatText(working.text) }, Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(vertical = 10.dp))
        }
        // A long job shows its steps where the answer will be, and makes way for it.
        else if (working != null && working.steps.isNotEmpty()) item("steps") { Box(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(vertical = 10.dp)) { ProgressSteps(working.steps) } }
        items(rows.zip(rowKeys(rows)).asReversed(), { it.second }) { (row, _) ->
            if (row is String) { Box(Modifier.widthIn(max = 720.dp)) { GroupHeading(row) }; return@items }
            val m = row as uniffi.annie_core.Message
            val newest = m === messages.lastOrNull()
            Box(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(vertical = 10.dp)) {
                if (m.mine) Mine(m, annie::takeBack) else Theirs(m, asked[m.id], newest, hideCard = newest && approvalShown, annie, onAction)
            }
        }
    }
}

/** What a button sent, in words: nobody typed "YES apr-1f3c". */
fun plainAsk(text: String): String = when {
    Regex("^YES \\S+$").matches(text) -> "Yes"
    Regex("^NO \\S+$").matches(text) -> "No"
    Regex("^Undo reminder \\S+$").matches(text) -> "Undo that reminder"
    else -> text
}

@Composable
private fun Mine(m: Message, takeBack: (Message) -> Unit) {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
        Surface(Modifier.padding(start = 48.dp).ledge("m-${m.id}"), RoundedCornerShape(20.dp), MaterialTheme.colorScheme.secondaryContainer) {
            Text(plainAsk(m.text), Modifier.padding(horizontal = 16.dp, vertical = 10.dp), style = MaterialTheme.typography.bodyLarge)
        }
        if (m.waiting) Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Waiting to send", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton({ takeBack(m) }) { Text("Take back") }
        }
    }
}

@Composable
private fun Theirs(m: Message, asked: String?, newest: Boolean, hideCard: Boolean, annie: Annie, onAction: (Action) -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        FormattedText(m.blocks, onSend = if (annie.working == null) annie::send else null)
        m.card?.takeUnless { hideCard }?.let { card ->
            // An older question has been answered or replaced by now.
            if (card.kind == "secure_login") SecureLoginCard(card.title, card.meta, annie, Modifier.padding(top = 12.dp).ledge("card-${m.id}"))
            else CardView(named(if (card.approval) card.copy(buttons = emptyList()) else card, asked), { true }, onAction, Modifier.padding(top = 12.dp), ledge = "card-${m.id}")
        }
        if (newest && annie.working == null) TextButton({ annie.send("Not what I meant") }) { Text("Not what I meant", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant) }
        if (newest && m.chips.isNotEmpty()) Chips(m.chips, annie.working == null, annie::send, Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun Composer(annie: Annie, voice: Voice, focus: FocusRequester, picks: MutableList<Pick>, sent: () -> Unit) {
    // "/" and "#" open menus only when typed; a picked shortcut or tag becomes a chip above the text.
    var cmd by remember { mutableStateOf<String?>(null) }
    val tags = remember { mutableStateListOf<String>() }
    var expanded by remember { mutableStateOf(false) }
    val trig = InputMenu.trigger(annie.draft, cmd != null)
    val shortcuts = annie.commands.shortcuts
    val allTags = annie.commands.tags
    val chosen = shortcuts.firstOrNull { it.command == cmd }
    LaunchedEffect(trig?.slash, trig?.query) { expanded = false }
    val menu = trig?.let { if (it.slash) InputMenu.slash(shortcuts, it.query, expanded) else InputMenu.hash(allTags, tags, it.query, chosen) }

    val mic = withMicrophone({ annie.notice = "Annie can't hear until you allow the microphone in your phone's settings." }, voice::dictate)
    val send = {
        voice.stop()
        val text = InputMenu.compose(cmd, tags, annie.draft)
        annie.draft = ""
        cmd = null
        tags.clear()
        sent()
        // The look belongs to this phone, so it is changed here and nothing is sent.
        val look = Regex("^/look (light|dark|system)$", RegexOption.IGNORE_CASE).find(text)
        if (look != null && picks.isEmpty()) {
            Prefs.theme = look.groupValues[1].lowercase()
            Prefs.save()
        } else if (text == "/clean" && picks.isEmpty()) annie.clearMessages()
        else if (picks.isNotEmpty()) {
            val kept = picks.toList()
            picks.clear()
            annie.sendWithFiles(text, kept) { picks.addAll(kept) }
        } else annie.send(text)
    }
    val pick: (MenuRow) -> Unit = { row ->
        when (row) {
            is MenuRow.More -> expanded = true
            is MenuRow.Cmd -> if (row.s.screenAction) {
                annie.draft = ""
                cmd = null
                annie.clearMessages()
            } else if (row.s.runsNow && picks.isEmpty()) {
                // Nothing to fill in: it runs straight away.
                val text = InputMenu.compose(row.s.command, tags, "")
                annie.draft = ""
                cmd = null
                tags.clear()
                sent()
                annie.send(text)
            } else {
                cmd = row.s.command
                val kept = InputMenu.keepTaken(tags.toList(), row.s, allTags)
                tags.clear()
                tags.addAll(kept)
                annie.draft = ""
            }
            is MenuRow.Hash -> {
                val next = InputMenu.addTag(tags.toList(), row.t, allTags)
                tags.clear()
                tags.addAll(next)
                val before = annie.draft.substring(0, trig?.start ?: 0).trimEnd()
                annie.draft = if (before.isEmpty()) "" else "$before "
            }
        }
    }
    val chips = buildList {
        cmd?.let { c -> add(Triple("/$c", null as String?, { cmd = null })) }
        tags.forEach { t ->
            val tone = allTags.firstOrNull { it.tag == t }?.let(InputMenu::tone) ?: "mute"
            add(Triple("#$t", tone as String?, { tags.remove(t); Unit }))
        }
    }
    val hint = chosen?.args?.takeIf { it.isNotEmpty() }
    val will = InputMenu.willDo(chosen, tags.mapNotNull { t -> allTags.firstOrNull { it.tag == t } })
    val noTags = chosen?.takeIf { it.takes.isEmpty() && trig?.slash == false }?.let { "/${it.command} takes no tags. It just does it." }

    Column {
        // Weighted, so the bar is measured first and the menu takes what the keyboard leaves.
        if (menu != null) MenuCard(menu, trig?.query.orEmpty(), pick, Modifier.weight(1f, fill = false), none = noTags)
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            AttachButton(picks) { annie.notice = it }
            Surface(Modifier.weight(1f).ledge("input"), shape = RoundedCornerShape(26.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurface) {
                Column {
                    if (chips.isNotEmpty()) BarChips(chips)
                    Row(Modifier.padding(start = 18.dp, end = 4.dp, top = 2.dp, bottom = 2.dp), verticalAlignment = Alignment.Bottom) {
                        BasicTextField(
                            annie.draft,
                            { annie.draft = it.take(4000) },
                            Modifier.weight(1f).focusRequester(focus).padding(vertical = 13.dp),
                            textStyle = MaterialTheme.typography.bodyLarge.copy(color = LocalContentColor.current),
                            cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                            maxLines = 6,
                            decorationBox = { field ->
                                if (annie.draft.isEmpty()) Text(hint?.replaceFirstChar { it.uppercase() } ?: "Ask Annie, or type /", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                field()
                            },
                        )
                        // Nothing to send yet: the same place is where you talk.
                        if (annie.draft.isBlank() && cmd == null && picks.isEmpty() && voice.available && voice.talk == Talk.OFF) IconButton(mic, Modifier.size(48.dp)) { Icon(Line.Mic, "Talk to Annie", Modifier.size(24.dp)) }
                        else FilledIconButton(send, Modifier.size(48.dp), enabled = annie.draft.isNotBlank() || cmd != null || picks.isNotEmpty()) { Icon(Icons.Send, "Send") }
                    }
                }
            }
        }
        if (will.isNotEmpty()) Text(will, Modifier.padding(horizontal = 12.dp, vertical = 4.dp), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

// ---- Autopilot, Spending, Integrations, Activity ----

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ListScreen(annie: Annie, parts: List<Pair<String, Screen>>, toChat: () -> Unit) {
    var part by rememberSaveable(parts.first().first) { mutableIntStateOf(0) }
    val screen = parts[part].second
    var form by remember { mutableStateOf<Form?>(null) }
    var saving by remember { mutableStateOf(false) }
    LaunchedEffect(screen) { annie.load(screen) }
    // A refused form comes back with a notice and stays open to be corrected.
    LaunchedEffect(annie.notice) { saving = false }

    val onAction: (Action) -> Unit = { action ->
        when (action) {
            is Action.Send -> {
                annie.send(action.text)
                toChat()
            }
            is Action.Draft -> {
                annie.draft = action.text
                toChat()
            }
            is Action.Open -> annie.toOpen = action.url
            is Action.SignIn -> annie.startSignIn()
            is Action.Call -> annie.perform(action, screen)
            is Action.Form -> form = action.form
        }
    }
    val data = annie.screens[screen]
    val jobs = screen == Screen.AUTOPILOT || screen == Screen.SPENDING
    // The mockup's pills: narrow Autopilot to one group.
    var only by rememberSaveable(screen) { mutableStateOf("") }
    val groups = if (screen == Screen.AUTOPILOT) data?.sections.orEmpty().map { it.title } else emptyList()
    if (only.isNotEmpty() && only !in groups) only = ""
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        val pull = androidx.compose.material3.pulltorefresh.rememberPullToRefreshState()
        PullToRefreshBox(
            annie.loading == screen, { annie.load(screen) }, Modifier.fillMaxSize().arrive(part), pull,
            // Below the floating pills, where it can be seen.
            indicator = { PawRefresh(pull, annie.loading == screen, Modifier.align(Alignment.TopCenter).padding(top = 74.dp)) },
        ) {
            // The list runs under the floating controls; the space at the top is only where it starts.
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = if (screen == Screen.INTEGRATIONS) 0.dp else 10.dp, end = if (screen == Screen.INTEGRATIONS) 0.dp else 10.dp, top = 76.dp, bottom = 16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                if (groups.size > 1) item {
                    FlowRow(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
                        (listOf("") + groups).forEach { name -> Pill(name.ifEmpty { "All" }, only == name, data?.sections?.firstOrNull { it.title == name }?.rows?.size ?: 0) { only = name } }
                    }
                }
                if (data?.old == true) item { Text("You're offline. This was saved earlier.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                // Changing things needs a connection; looking and opening doesn't.
                val enabled: (Action) -> Boolean = { annie.online || it is Action.Open || it is Action.Draft }
                val sections = data?.sections.orEmpty()
                if (screen == Screen.AUTOPILOT && only.isEmpty() && data != null) item { RunningHero(sections) }
                if (screen == Screen.INTEGRATIONS) item { IntegrationsWall(sections, enabled, onAction) }
                else items(sections.filter { only.isEmpty() || it.title == only }) {
                    if (jobs) JobSection(it, screen == Screen.SPENDING, enabled, onAction)
                    else SectionView(it, enabled, onAction)
                }
            }
        }
        // Floating, with room at the right for the gear.
        Box(Modifier.widthIn(max = 520.dp).fillMaxWidth().padding(start = 10.dp, end = 76.dp, top = 10.dp)) {
            Choice(parts.mapIndexed { i, p -> i.toString() to p.first }, part.toString()) { part = it.toInt() }
        }
    }
    form?.let { f ->
        FormDialog(f, saving, { form = null }) { values ->
            saving = true
            annie.submit(f, values, screen) { form = null; saving = false }
        }
    }
}

@Composable
private fun SectionView(section: Section, enabled: (Action) -> Boolean, onAction: (Action) -> Unit) {
    Column(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(bottom = 24.dp)) {
        if (section.title.isNotEmpty()) Text(section.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        if (section.note.isNotEmpty()) Text(section.note, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        section.rows.forEachIndexed { i, row ->
            if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            RowView(row, enabled, onAction)
        }
        if (section.buttons.isNotEmpty()) Buttons(section.buttons, enabled, onAction, Modifier.padding(top = 4.dp))
    }
}
