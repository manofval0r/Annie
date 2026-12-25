package dev.annie.app

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.IOException
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import uniffi.annie_core.Account
import uniffi.annie_core.Action
import uniffi.annie_core.AnnieException
import uniffi.annie_core.Form
import uniffi.annie_core.Message
import uniffi.annie_core.Outcome
import uniffi.annie_core.Progress
import uniffi.annie_core.Screen
import uniffi.annie_core.ScreenData
import uniffi.annie_core.Session
import uniffi.annie_core.Update
import uniffi.annie_core.DownloadProgress
import uniffi.annie_core.downloadUpdate
import uniffi.annie_core.Upload
import uniffi.annie_core.findUpdate
import uniffi.annie_core.isDecision

/** A reply on its way. */
data class Working(val step: String = "Thinking", val text: String = "", val runId: String? = null, val steps: List<uniffi.annie_core.Step> = emptyList())

/**
 * What the screens show. There is one for the whole process, so turning the phone or a trip to the
 * browser doesn't lose anything. The rules live in Rust; this only runs them off the main thread.
 */
class Annie private constructor(private val context: Context) {
    init { uniffi.annie_core.setDeviceName(android.os.Build.MODEL) }

    private val session = Session("https://anny-bre.pages.dev", KeystoreStore(context, "session"), KeystoreStore(context, "cache"))
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    var account by mutableStateOf(session.account())
        private set
    var messages by mutableStateOf(session.messages())
        private set
    var working by mutableStateOf<Working?>(null)
        private set
    var online by mutableStateOf(true)
        private set
    val screens = mutableStateMapOf<Screen, ScreenData>()
    var devices by mutableStateOf<uniffi.annie_core.DeviceList?>(null)
        private set
    private var pushRegistered: String? = null
    var loading by mutableStateOf<Screen?>(null)
        private set

    /** One line for the person to read, then forget. */
    var notice by mutableStateOf<String?>(null)
    /** A page or app to open. The activity does it and clears this. */
    var toOpen by mutableStateOf<String?>(null)
    var draft by mutableStateOf("")
    /** The `/` and `#` menus: the built-in list until the server's arrives. */
    var commands by mutableStateOf(session.commands())
        private set
    var signingIn by mutableStateOf(false)
        private set
    private var retryLink: String? = null

    /** Downloaded and ready to install. */
    var update by mutableStateOf<Update?>(null)
        private set
    var updating by mutableStateOf(false)
        private set
    /** How much of an update has arrived, 0 to 1. -1 when the size is not known. Null when nothing is downloading. */
    var downloading by mutableStateOf<Float?>(null)
        private set
    /** Asks once per version whether to restart now. */
    var askRestart by mutableStateOf(false)
    private var asked = -1L

    init {
        runCatching { purgeCameraShots(java.io.File(context.cacheDir, "camera"), System.currentTimeMillis(), 0) }
        val network = context.getSystemService(ConnectivityManager::class.java)
        online = network.activeNetwork != null
        network.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(n: Network) = onMain {
                online = true
                catchUp()
            }

            override fun onLost(n: Network) = onMain { online = false }
        })
        findUpdate()
    }

    // ---- who ----

    fun startAsGuest() = run {
        work { session.startGuest() }
        account = session.account()
        registerPush()
    }

    fun startSignIn() {
        toOpen = session.beginSignIn()
    }

    /** Back from GitHub's page, not from signing in to Annie. */
    private fun finishConnect(link: String) {
        scope.launch {
            try {
                val next = work { session.finishConnect(link) }
                forgetScreens()
                notice = "GitHub is connected"
                if (next != null) toOpen = next
            } catch (e: AnnieException) {
                notice = if (e is AnnieException.Offline) explain(e) else "GitHub did not connect. Please try again."
            }
        }
    }

    fun finishSignIn(link: String) {
        if ("service=github" in link) return finishConnect(link)
        signingIn = true
        scope.launch {
            try {
                work { session.finishSignIn(link) }
                forgetScreens()
                account = session.account()
                registerPush()
            } catch (e: AnnieException) {
                when {
                    e is AnnieException.Offline -> retryLink = link
                    // An old link opened again is nothing to worry someone about.
                    session.account() is Account.SignedIn -> Unit
                    else -> notice = explain(e)
                }
            } finally {
                signingIn = false
                showAccount()
            }
            catchUp()
        }
    }

    /**
     * Tells the server where to send this person's notifications. Skipped when it already knows,
     * so it can be called freely. Quietly does nothing if Firebase isn't set up in this build.
     */
    fun registerPush() {
        val who = when (val a = account) {
            is Account.SignedIn -> a.user.id
            is Account.Guest -> "guest"
            else -> return
        }
        Push.token { token ->
            Push.saveToken(context, token)
            // Once per launch, so the server can tie this address to the session and stop it on sign out.
            if (pushRegistered == "$who|$token") return@token
            scope.launch {
                try {
                    work { session.registerPush(token) }
                    pushRegistered = "$who|$token"
                } catch (_: AnnieException) {
                    // Offline or a server hiccup: the next catch-up tries again.
                }
            }
        }
    }

    fun signOut() = run {
        Push.savedToken(context)?.let { token -> work { session.unregisterPush(token) } }
        work { session.signOut() }
        forgetScreens()
        showAccount()
    }

    private fun forgetScreens() {
        Widgets.forget(context)
        screens.clear()
        devices = null
        pushRegistered = null
        draft = ""
    }

    private fun showAccount() {
        account = session.account()
        messages = shown()
    }

    /** Sends what was waiting and fetches what happened elsewhere. Quiet when there's no connection. */
    fun catchUp() {
        retryLink?.let { link ->
            retryLink = null
            return finishSignIn(link)
        }
        if (account is Account.Nobody || working != null) return
        scope.launch {
            try {
                work { session.refreshAccount() }
                registerPush()
                if (messages.any { it.waiting }) deliver()
                work { session.refreshMessages() }
                work { session.refreshCommands() }
                commands = session.commands()
            } catch (_: AnnieException.Offline) {
                // The waiting messages and the offline line already say so.
            } catch (e: AnnieException) {
                notice = explain(e)
            }
            showAccount()
        }
    }

    /** City and favourite cinema, or null when they cannot be read. */
    suspend fun about(): List<String>? = try { work { session.about() } } catch (e: AnnieException) { null }

    fun saveAbout(city: String, cinema: String) = run {
        work { session.saveAbout(city.trim(), cinema.trim()) }
        notice = "Saved"
    }

    suspend fun savedLogins(): List<uniffi.annie_core.SavedLogin>? = try { work { session.savedLogins() } } catch (e: AnnieException) { null }

    /** The password is passed straight on and kept nowhere. Returns whether it was saved. */
    suspend fun saveLogin(site: String, username: String, password: String): Boolean = try {
        work { session.saveLogin(site.trim(), username.trim(), password) }
        true
    } catch (e: AnnieException) {
        notice = "Couldn't save that login. Try again."
        false
    }

    suspend fun deleteLogin(site: String) = try { work { session.deleteLogin(site) } } catch (e: AnnieException) { notice = "Couldn't delete it. Try again." }

    // ---- chat ----

    /** The whole chat in one format, or null with the reason shown. */
    suspend fun chatExport(format: String): String? = try {
        work { session.exportChat(format, zone()) }
    } catch (e: AnnieException) {
        notice = if (e is AnnieException.Offline) "You're offline. Saving the chat needs a connection." else "Annie couldn't put the chat together. Try again."
        null
    }

    /** The server writes a whole document before it answers, so say what she is doing meanwhile. */
    private fun writingStep(text: String): String? {
        val kind = Regex("\\b(pdf|word (doc|document|file)|docx)\\b", RegexOption.IGNORE_CASE).find(text)?.value ?: return null
        if (!Regex("\\b(make|create|write|put|turn|save|export|draft|give|send)\\b", RegexOption.IGNORE_CASE).containsMatchIn(text)) return null
        return if (kind.equals("pdf", true)) "Writing your PDF" else "Writing your Word file"
    }

    fun send(text: String) {
        val clean = text.trim()
        if (clean.isEmpty()) return
        if (isDecision(clean)) return decide(clean)
        run {
            finishClear()
            work { session.write(clean, now(), zone()) }
            messages = shown()
            if (working == null) withProgress(writingStep(clean) ?: "Thinking") { session.deliver(it) }
        }
    }

    /** Sends the message with its files right now. Files need a connection and are never queued. */
    fun sendWithFiles(text: String, picks: List<Pick>, restore: () -> Unit) {
        if (!online) { notice = "Connect to send files."; draft = text; restore(); return }
        scope.launch {
            working = Working("Reading your files")
            try {
                // The server takes at most 5 MB a file, so a bigger one is never read into memory.
                val files = work {
                    picks.mapNotNull { p ->
                        // Photos are made smaller here, so one from a good camera is never refused.
                        shrunk(context, p.uri)?.let { return@mapNotNull Upload(p.name.substringBeforeLast('.') + ".jpg", it) }
                        runCatching {
                            context.contentResolver.openInputStream(p.uri)?.use { s ->
                                val bytes = s.readNBytes(MAX_FILE + 1)
                                if (bytes.size > MAX_FILE) null else Upload(p.name, bytes)
                            }
                        }.getOrNull()
                    }
                }
                if (files.isEmpty()) { notice = "Those files are too big or could not be read. The limit is 5 MB each."; draft = text; restore(); return@launch }
                if (files.size < picks.size) notice = "Some files were too big or could not be read, and were left out."
                finishClear()
                val problems = work { session.sendFiles(text.trim().ifEmpty { "What is this?" }, files, now(), zone()) }
                messages = shown()
                if (problems.isNotEmpty()) notice = problems.first()
            } catch (e: AnnieException) {
                // Nothing was sent, so the person keeps what they wrote and picked.
                notice = explain(e)
                draft = text
                restore()
            } finally {
                working = null
                runCatching { purgeCameraShots(java.io.File(context.cacheDir, "camera"), System.currentTimeMillis(), 10 * 60_000L) }
            }
        }
    }

    private suspend fun deliver() = withProgress(block = session::deliver)

    private fun decide(text: String) {
        if (!online) {
            notice = "You're offline. Answer this when you're connected, so it happens once and on time."
            return
        }
        if (working != null) {
            notice = "Let Annie finish this first."
            return
        }
        run { withProgress { session.decide(text, now(), zone(), it) } }
    }

    private suspend fun withProgress(step: String = "Thinking", block: (Progress) -> Unit) {
        working = Working(step)
        try {
            work { block(Report()) }
        } catch (e: AnnieException.Offline) {
            if (messages.none { it.waiting }) throw e
        } finally {
            working = null
            messages = shown()
        }
        // Written while that was sending, so the sender may already have looked.
        if (online && messages.any { it.waiting }) withProgress(block = block)
    }

    private inner class Report : Progress {
        override fun started(runId: String) = onMain { working = working?.copy(runId = runId, text = "") }
        override fun steps(steps: List<uniffi.annie_core.Step>) = onMain { working = working?.copy(steps = steps) }
        override fun step(text: String) = onMain { working = working?.copy(step = text) }
        override fun text(more: String) = onMain { working = working?.let { it.copy(text = it.text + more) } }
    }

    fun stop() {
        val runId = working?.runId ?: return
        working = working?.copy(step = "Stopping", runId = null)
        run { work { session.stop(runId) } }
    }

    fun takeBack(message: Message) = run {
        work { session.unwrite(message.id) }
        messages = shown()
        draft = message.text
    }

    /** True for the few seconds when the chat is hidden but the server has not been told yet. */
    var clearing by mutableStateOf(false)
        private set
    /** When the held clear will be sent, in milliseconds since 1970. The undo bar draws its countdown from this. */
    var clearingEndsAt by mutableLongStateOf(0L)
        private set
    private var clearJob: Job? = null

    private var hidden: Set<String> = emptySet()

    private fun shown(): List<Message> {
        val all = session.messages()
        if (!clearing) return all
        // Annie replied while the chat was hidden. Clearing now would erase it unseen, so the clear is dropped.
        if (arrivedWhileClearing(hidden, all.map { it.id })) {
            clearJob?.cancel()
            clearing = false
            notice = "Annie replied, so the chat was not cleared. Clear it again when you're ready."
            return all
        }
        return emptyList()
    }

    /** Hides the chat now and clears it for real after 5 seconds, unless the person taps Undo. */
    fun clearMessages() {
        clearJob?.cancel()
        hidden = session.messages().map { it.id }.toSet()
        clearing = true
        clearingEndsAt = System.currentTimeMillis() + 5_000
        messages = emptyList()
        clearJob = scope.launch {
            delay(5_000)
            if (arrivedWhileClearing(hidden, session.messages().map { it.id })) {
                clearing = false
                messages = shown()
                notice = "Annie replied, so the chat was not cleared. Clear it again when you're ready."
                return@launch
            }
            try {
                work { session.clearMessages() }
            } catch (e: AnnieException) {
                notice = explain(e)
            }
            clearing = false
            messages = shown()
        }
    }

    /** A new message must not be swept away by a clear that is still waiting, so the clear happens first. */
    private suspend fun finishClear() {
        if (!clearing) return
        clearJob?.cancel()
        try { work { session.clearMessages() } } catch (e: AnnieException) { notice = explain(e) }
        clearing = false
    }

    fun undoClear() {
        clearJob?.cancel()
        clearing = false
        messages = shown()
    }

    /** Removes the account and everything Annie holds for it, then goes back to the start screen. */
    fun deleteAccount() = run {
        work { session.call("DELETE", "/api/account", """{"confirm":"DELETE MY ACCOUNT"}""", "Your account was deleted.") }
        signOut()
    }

    // ---- other screens ----

    /** Fresh news for the home screen. Keeps what it had when the phone is offline or nobody is signed in. */
    suspend fun refreshWidgets() {
        if (account is Account.Nobody || !Widgets.any(context)) return
        val data = runCatching { work { session.screen(Screen.AUTOPILOT, zone()) } }.getOrNull() ?: return
        // Signed-in people only; a guest's widgets do without the weather.
        val home = runCatching { work { session.glance(zone()) } }.getOrNull()
        Widgets.update(context, data.sections, home)
    }

    /** A yes or no from the home screen: sent at once, never kept for later. Says whether it got there. */
    suspend fun answerFromWidget(text: String): Boolean {
        if (!isDecision(text)) return false
        val sent = runCatching { work { session.decide(text, now(), zone(), Report()) } }.isSuccess
        scope.launch { messages = shown() }
        return sent
    }

    fun load(screen: Screen) {
        loading = screen
        scope.launch {
            try {
                screens[screen] = work { session.screen(screen, zone()) }
                if (screen == Screen.AUTOPILOT) screens[screen]?.let { Widgets.update(context, it.sections) }
            } catch (e: AnnieException) {
                if (screen !in screens || e !is AnnieException.Offline) notice = explain(e)
            }
            if (loading == screen) loading = null
        }
        // The Devices list lives beside Integrations and is refreshed with it. Offline keeps the last one.
        if (screen == Screen.INTEGRATIONS) scope.launch { try { devices = work { session.devices() } } catch (_: AnnieException) {} }
    }

    fun perform(action: Action.Call, screen: Screen) = change(screen) { session.call(action.method, action.path, action.body, action.done) }

    fun submit(form: Form, values: Map<String, String>, screen: Screen, saved: () -> Unit) =
        change(screen, saved) { session.submit(form, values) }

    private fun change(screen: Screen, saved: () -> Unit = {}, block: () -> Outcome) = run {
        val outcome = work(block)
        saved()
        outcome.message.takeIf { it.isNotEmpty() }?.let { notice = it }
        outcome.open?.let { toOpen = it }
        load(screen)
    }

    // ---- updates ----

    /** Looks once per launch and downloads, showing how far it has got. Problems wait for the next launch. */
    private fun findUpdate() {
        scope.launch {
            try {
                found(work { fetchUpdate() })
            } catch (_: AnnieException) {
                downloading = null
            }
        }
    }

    private fun fetchUpdate(): Update? = findUpdate(BuildConfig.UPDATE_URL, BuildConfig.VERSION_CODE.toLong())?.also {
        onMain { downloading = 0f }
        try {
            downloadUpdate(it, Updates.file(context).path, object : DownloadProgress {
                override fun bytes(done: ULong, total: ULong) = onMain { downloading = if (total > 0uL) (done.toFloat() / total.toFloat()).coerceIn(0f, 1f) else -1f }
            })
        } finally {
            onMain { downloading = null }
        }
    }

    private fun found(u: Update?) {
        update = u
        if (u != null && asked != u.versionCode) { asked = u.versionCode; askRestart = true }
    }

    var checking by mutableStateOf(false)
        private set

    /** The button in Settings: look now, and say what was found. */
    fun checkNow() {
        checking = true
        scope.launch {
            try {
                found(work { fetchUpdate() })
                if (update == null) notice = "You have the latest version."
            } catch (_: AnnieException) {
                notice = "Couldn't check. Try again in a moment."
            }
            checking = false
        }
    }

    fun installUpdate() {
        updating = true
        scope.launch {
            try {
                work { Updates.install(context) }
            } catch (_: IOException) {
                notice = "The update couldn't be installed. Please try again later."
            }
            // If it works, Android replaces the app and this line never runs.
            updating = false
        }
    }

    // ---- small tools ----

    private fun run(block: suspend () -> Unit) {
        scope.launch {
            try {
                block()
            } catch (e: AnnieException) {
                notice = explain(e)
                if (e is AnnieException.SignedOut) showAccount()
            }
        }
    }

    private fun onMain(block: () -> Unit) {
        scope.launch { block() }
    }

    /** For parts of a screen that would rather show nothing than an error. */
    suspend fun <T> quietly(block: Session.() -> T): T? = try { work { session.block() } } catch (e: AnnieException) { null }

    /** Null when it worked, and otherwise what to say. */
    suspend fun tried(block: Session.() -> Unit): String? = try { work { session.block() }; null } catch (e: AnnieException) { explain(e) }

    private suspend fun <T> work(block: () -> T): T = withContext(Dispatchers.IO) { block() }

    private fun explain(e: AnnieException): String = when (e) {
        is AnnieException.Cancelled -> "Sign-in cancelled."
        is AnnieException.SignInFailed -> "Sign-in didn't finish. Please try again."
        is AnnieException.SignedOut -> "You've been signed out. Please sign in again."
        is AnnieException.Offline -> "No connection. Please try again when you're online."
        is AnnieException.Refused -> e.reason
        is AnnieException.Server -> "Annie's server had a problem. Please try again."
    }

    companion object {
        private const val MAX_FILE = 5 * 1024 * 1024
        @Volatile
        private var instance: Annie? = null

        fun get(context: Context): Annie = instance ?: synchronized(this) {
            instance ?: Annie(context.applicationContext).also { instance = it }
        }

        private fun now() = Instant.now().toString()
        private fun zone() = ZoneId.systemDefault().id
    }
}
