package dev.annie.app

import androidx.activity.compose.BackHandler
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
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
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
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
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
    Autopilot("Autopilot", Icons.Bolt, listOf("Running" to Screen.AUTOPILOT, "Spending" to Screen.SPENDING)),
    Integrations("Integrations", Icons.Grid, listOf("Connected" to Screen.INTEGRATIONS, "Activity" to Screen.ACTIVITY)),
}

@Composable
fun AnnieApp(annie: Annie) {
    if (annie.account is Account.Nobody) return Welcome(annie)

    var tab by rememberSaveable { mutableStateOf(Tab.Chat) }
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(annie.notice) {
        annie.notice?.let {
            snackbar.showSnackbar(it)
            annie.notice = null
        }
    }
    BackHandler(tab != Tab.Chat) { tab = Tab.Chat }
    val toChat = { tab = Tab.Chat }
    val wide = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() } >= 600.dp
    val typing = WindowInsets.ime.getBottom(LocalDensity.current) > 0

    Surface(Modifier.fillMaxSize()) {
        Row {
            if (wide) NavigationRail(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                Spacer(Modifier.weight(1f))
                Tab.entries.forEach { t -> NavigationRailItem(tab == t, { tab = t }, { Icon(t.icon, null) }, label = { Text(t.label) }) }
                Spacer(Modifier.weight(1f))
            }
            Column(Modifier.weight(1f)) {
                annie.update?.let { UpdateBar(it, annie.updating, annie::installUpdate) }
                Box(Modifier.weight(1f).then(if (annie.update == null) Modifier.statusBarsPadding() else Modifier)) {
                    when (tab) {
                        Tab.Chat -> ChatScreen(annie, if (wide || typing) Modifier.imePadding() else Modifier)
                        else -> ListScreen(annie, tab.parts, toChat)
                    }
                    SnackbarHost(snackbar, Modifier.align(Alignment.TopCenter).widthIn(max = 560.dp))
                }
                // Out of the way while typing, where every line counts.
                if (!wide && !typing) NavigationBar(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
                    Tab.entries.forEach { t -> NavigationBarItem(tab == t, { tab = t }, { Icon(t.icon, null) }, label = { Text(t.label) }) }
                }
            }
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

@Composable
private fun Welcome(annie: Annie) {
    Surface(Modifier.fillMaxSize()) {
        Column(
            Modifier.safeDrawingPadding().verticalScroll(rememberScrollState()).padding(28.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Cat(130.dp)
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
private fun ChatScreen(annie: Annie, modifier: Modifier) {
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

    Column(modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        ChatHeader(annie)
        if (annie.messages.isEmpty() && annie.working == null) {
            EmptyChat(annie.online, Modifier.weight(1f), annie::send)
        } else {
            Conversation(annie, approval != null, onAction, Modifier.weight(1f))
        }
        Column(Modifier.widthIn(max = 720.dp).padding(horizontal = 16.dp).padding(bottom = 10.dp).animateContentSize()) {
            annie.working?.let { w ->
                Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                    Cat(44.dp, busy = true)
                    Text(w.step, Modifier.weight(1f).padding(horizontal = 12.dp).semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyMedium)
                    TextButton(annie::stop, enabled = w.runId != null) { Text("Stop") }
                }
            }
            if (approval != null) {
                // Long drafts scroll here, so the message box always stays in reach.
                CardView(
                    approval, { annie.online || it !is Action.Send }, onAction,
                    Modifier.padding(bottom = 8.dp).heightIn(max = 340.dp).verticalScroll(rememberScrollState()),
                )
            }
            if (!annie.online) Text(
                if (approval != null) "You're offline. Connect to answer this." else "You're offline. Messages will wait and send later.",
                Modifier.padding(bottom = 8.dp),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Composer(annie, focus)
        }
    }
}

@Composable
private fun ChatHeader(annie: Annie) {
    var open by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("Annie", Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        Box {
            IconButton({ open = true }) { Icon(Icons.More, "More") }
            DropdownMenu(open, { open = false }) {
                val item = @Composable { label: String, go: () -> Unit -> DropdownMenuItem({ Text(label) }, { open = false; go() }) }
                when (val a = annie.account) {
                    is Account.SignedIn -> DropdownMenuItem({ Text(a.user.email, color = MaterialTheme.colorScheme.onSurfaceVariant) }, {}, enabled = false)
                    else -> item("Sign in with Google", annie::startSignIn)
                }
                item("Clear conversation", annie::clearMessages)
                item(if (annie.account is Account.SignedIn) "Sign out" else "Leave guest mode", annie::signOut)
            }
        }
    }
}

@Composable
private fun EmptyChat(online: Boolean, modifier: Modifier, send: (String) -> Unit) {
    Column(
        modifier.widthIn(max = 560.dp).verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Cat(120.dp, asleep = !online)
        Text("What should I handle?", Modifier.padding(top = 16.dp, bottom = 16.dp), style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
        Chips(listOf("Brief me for today", "Plan my week", "Convert \$100 to NGN", "Find a pharmacy nearby"), true, send)
    }
}

@Composable
private fun Chips(texts: List<String>, enabled: Boolean, send: (String) -> Unit, modifier: Modifier = Modifier) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        texts.forEach { t ->
            Surface({ send(t) }, Modifier.padding(vertical = 4.dp).heightIn(min = 48.dp), enabled, RoundedCornerShape(24.dp), MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.colorScheme.onSurface) {
                Box(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), contentAlignment = Alignment.Center) { Text(t, style = MaterialTheme.typography.labelLarge) }
            }
        }
    }
}

@Composable
private fun Conversation(annie: Annie, approvalShown: Boolean, onAction: (Action) -> Unit, modifier: Modifier) {
    val list = rememberLazyListState()
    val messages = annie.messages
    val working = annie.working
    // The list is upside down, so its start is the newest message. New ones pull it down,
    // unless the person has scrolled up to read.
    LaunchedEffect(messages.lastOrNull()?.id, working != null) {
        if (messages.lastOrNull()?.mine == true || list.firstVisibleItemIndex <= 2) list.animateScrollToItem(0)
    }
    LazyColumn(modifier.fillMaxWidth(), list, PaddingValues(16.dp), reverseLayout = true, horizontalAlignment = Alignment.CenterHorizontally) {
        if (working != null && working.text.isNotEmpty()) item("working") {
            FormattedText(remember(working.text) { formatText(working.text) }, Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(vertical = 10.dp))
        }
        items(messages.asReversed(), { it.id }) { m ->
            val newest = m === messages.lastOrNull()
            Box(Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(vertical = 10.dp)) {
                if (m.mine) Mine(m, annie::takeBack) else Theirs(m, newest, hideCard = newest && approvalShown, annie, onAction)
            }
        }
    }
}

@Composable
private fun Mine(m: Message, takeBack: (Message) -> Unit) {
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) {
        Surface(Modifier.padding(start = 48.dp), RoundedCornerShape(20.dp), MaterialTheme.colorScheme.secondaryContainer) {
            Text(m.text, Modifier.padding(horizontal = 16.dp, vertical = 10.dp), style = MaterialTheme.typography.bodyLarge)
        }
        if (m.waiting) Row(verticalAlignment = Alignment.CenterVertically) {
            Text("Waiting to send", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton({ takeBack(m) }) { Text("Take back") }
        }
    }
}

@Composable
private fun Theirs(m: Message, newest: Boolean, hideCard: Boolean, annie: Annie, onAction: (Action) -> Unit) {
    Column(Modifier.fillMaxWidth()) {
        FormattedText(m.blocks)
        m.card?.takeUnless { hideCard }?.let { card ->
            // An older question has been answered or replaced by now.
            CardView(if (card.approval) card.copy(buttons = emptyList()) else card, { true }, onAction, Modifier.padding(top = 12.dp))
        }
        if (newest && m.chips.isNotEmpty()) Chips(m.chips, annie.working == null, annie::send, Modifier.padding(top = 8.dp))
    }
}

@Composable
private fun Composer(annie: Annie, focus: FocusRequester) {
    val send = {
        val text = annie.draft
        annie.draft = ""
        annie.send(text)
    }
    Surface(shape = RoundedCornerShape(26.dp), color = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurface) {
        Row(Modifier.padding(start = 18.dp, end = 6.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.Bottom) {
            BasicTextField(
                annie.draft,
                { annie.draft = it.take(4000) },
                Modifier.weight(1f).focusRequester(focus).padding(vertical = 12.dp),
                textStyle = MaterialTheme.typography.bodyLarge.copy(color = LocalContentColor.current),
                cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                maxLines = 6,
                decorationBox = { field ->
                    if (annie.draft.isEmpty()) Text("Ask Annie…", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    field()
                },
            )
            FilledIconButton(send, Modifier.size(48.dp), enabled = annie.draft.isNotBlank()) { Icon(Icons.Send, "Send") }
        }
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
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
        SingleChoiceSegmentedButtonRow(Modifier.widthIn(max = 420.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
            parts.forEachIndexed { i, (label, _) ->
                SegmentedButton(part == i, { part = i }, SegmentedButtonDefaults.itemShape(i, parts.size), label = { Text(label) }, icon = {})
            }
        }
        val data = annie.screens[screen]
        PullToRefreshBox(annie.loading == screen, { annie.load(screen) }, Modifier.weight(1f)) {
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                if (data?.old == true) item { Text("You're offline. This was saved earlier.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                // Changing things needs a connection; looking and opening doesn't.
                val enabled: (Action) -> Boolean = { annie.online || it is Action.Open || it is Action.Draft }
                items(data?.sections.orEmpty()) { SectionView(it, enabled, onAction) }
            }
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
