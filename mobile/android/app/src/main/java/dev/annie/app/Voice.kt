package dev.annie.app

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import uniffi.annie_core.Block
import uniffi.annie_core.BlockKind
import uniffi.annie_core.Message
import java.util.Locale

/** Where talking stands. DICTATE only fills the box; the rest are a conversation. */
enum class Talk { OFF, DICTATE, LISTEN, THINK, SPEAK, TAP }

/**
 * Something is waiting for a yes. That is always a tap: a voice in the room, or Annie's own, must never
 * send an email, delete, pay or sign in.
 */
fun needsTap(m: Message?): Boolean = m != null && !m.mine && (m.card?.approval == true || m.card?.kind == "secure_login" || m.card?.buttons.orEmpty().any { it.label == "I'm done" } || m.chips.any { it.startsWith("Yes", ignoreCase = true) })

private val CONFIRMS = Regex("^yes\\b[\\s,.:!-]*(apr\\b|disconnect|do it|use (my|the) saved|sign in|log ?in|(cancel|delete|submit|change|send|pay|buy|book|confirm)\\b)", RegexOption.IGNORE_CASE)
private val LIKE_YES = Regex("^(yes|yeah|yep|yup|ok|okay|sure|approve|confirm|go ahead|do it|send it|book it|pay it)\\b", RegexOption.IGNORE_CASE)

/**
 * True for words that must not be sent because a voice said them: while something waits for a tap, anything like
 * a yes; at any time, a confirmation the server would act on, which all begin with "yes". A plain "yes please" to
 * an ordinary question still goes. Same rule as the web's isSpokenYes() (spoken.ts).
 */
fun isSpokenYes(text: String, needsTap: Boolean): Boolean {
    val t = text.trim().trimStart { !it.isLetterOrDigit() }
    return CONFIRMS.containsMatchIn(t) || (needsTap && LIKE_YES.containsMatchIn(t))
}

/** An answer as she would say it: no marks, no addresses, tables left to the screen, and not the whole of a long one. */
fun spoken(blocks: List<Block>, limit: Int = 600): String {
    val parts = blocks.mapNotNull { b ->
        when (b.kind) {
            BlockKind.TABLE -> "There's a table on the screen."
            BlockKind.CODE -> "There's some code on the screen."
            else -> b.spans.joinToString("") { it.text }.replace(Regex("https?://\\S+"), "the link").replace(Regex("[\\p{So}\\p{Cn}\\uFE0F\\u200D]"), "").replace(Regex("\\s+"), " ").trim()
                .ifEmpty { null }?.let { if (it.last() in ".!?:,") it else "$it." }
        }
    }
    val out = StringBuilder()
    for (p in parts) {
        if (out.isNotEmpty() && out.length + p.length > limit) { out.append(" The rest is on the screen."); break }
        if (out.isNotEmpty()) out.append(' ')
        out.append(if (p.length <= limit) p else p.take(limit).substringBeforeLast(' ') + "… The rest is on the screen.")
    }
    return out.toString()
}

/**
 * The phone's own speech engine, both ways. Nothing is recorded or sent by us. Main thread only.
 * It listens for one thing at a time and stops by itself on silence.
 */
class Voice(private val context: Context) {
    var talk by mutableStateOf(Talk.OFF)
        private set
    /** What it has heard so far. */
    var heard by mutableStateOf("")
        private set
    /** How loud the room is, 0 to 1. */
    var level by mutableFloatStateOf(0f)
        private set
    /** What was heard, once it is sure. In a dictation it goes in the box; in a conversation it is sent. */
    var onHeard: (String, Boolean) -> Unit = { _, _ -> }
    var say: (String) -> Unit = {}
    /** Whether something on the screen is waiting for a yes right now. */
    var tapNeeded: () -> Boolean = { false }

    val available get() = SpeechRecognizer.isRecognitionAvailable(context)

    private var ear: SpeechRecognizer? = null
    private var mouth: TextToSpeech? = null
    private var mouthReady = false
    private var pending: String? = null
    // The phone's own engine first; the usual one when that has not learnt the language.
    private var onDevice = Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
    private val audio = context.getSystemService(AudioManager::class.java)
    private val voiceSound = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(voiceSound).build()

    fun dictate() = listen(Talk.DICTATE)

    fun converse() {
        if (mouth == null) mouth = TextToSpeech(context) { ok ->
            mouthReady = ok == TextToSpeech.SUCCESS
            if (mouthReady) { mouth?.setAudioAttributes(voiceSound); mouth?.language = Locale.getDefault() }
            pending?.let { pending = null; speak(it) }
        }.apply {
            setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) {}
                override fun onDone(id: String?) = context.mainExecutor.execute { spokenOut() }
                @Deprecated("Deprecated in Java") override fun onError(id: String?) = context.mainExecutor.execute { spokenOut() }
            })
        }
        listen(Talk.LISTEN)
    }

    /** Her answer has come. Says it, then listens again, unless something on the screen needs a tap. */
    fun answer(text: String, tap: Boolean) {
        if (talk != Talk.THINK) return
        afterwards = if (tap) Talk.TAP else Talk.LISTEN
        speak(if (tap) "$text I need you to tap yes or no for that.".trim() else text)
    }

    private var afterwards = Talk.LISTEN

    private fun speak(text: String) {
        talk = Talk.SPEAK
        if (mouth != null && !mouthReady) { pending = text; return }
        audio.requestAudioFocus(focus)
        if (text.isBlank() || mouth?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "annie") != TextToSpeech.SUCCESS) spokenOut()
    }

    private fun spokenOut() {
        audio.abandonAudioFocusRequest(focus)
        if (talk != Talk.SPEAK) return
        if (afterwards == Talk.TAP) talk = Talk.TAP else listen(Talk.LISTEN)
    }

    /** A tap on the panel: cuts her short, or carries on after a yes or no. */
    fun poke() {
        when (talk) {
            Talk.SPEAK -> { mouth?.stop(); audio.abandonAudioFocusRequest(focus); if (afterwards == Talk.TAP) talk = Talk.TAP else listen(Talk.LISTEN) }
            Talk.TAP -> listen(Talk.LISTEN)
            Talk.LISTEN, Talk.DICTATE -> ear?.stopListening()
            else -> {}
        }
    }

    fun stop() {
        talk = Talk.OFF; heard = ""; level = 0f; pending = null
        ear?.destroy(); ear = null
        mouth?.stop(); audio.abandonAudioFocusRequest(focus)
    }

    fun destroy() { stop(); mouth?.shutdown(); mouth = null; mouthReady = false }

    private fun listen(how: Talk) {
        if (!available) { say("This phone has no speech typing to use."); stop(); return }
        talk = how; heard = ""; level = 0f
        ear?.destroy()
        val rec = if (onDevice && Build.VERSION.SDK_INT >= 31) SpeechRecognizer.createOnDeviceSpeechRecognizer(context) else SpeechRecognizer.createSpeechRecognizer(context)
        ear = rec
        rec.setRecognitionListener(object : RecognitionListener {
            // An old one that is still winding down must not speak for the new one.
            private val mine get() = ear === rec
            override fun onReadyForSpeech(p: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(db: Float) { if (mine) level = ((db + 2f) / 12f).coerceIn(0f, 1f) }
            override fun onBufferReceived(b: ByteArray?) {}
            override fun onEndOfSpeech() { if (mine) level = 0f }
            override fun onEvent(t: Int, p: Bundle?) {}
            override fun onPartialResults(r: Bundle?) { if (mine) words(r)?.let { heard = it; if (talk == Talk.DICTATE) onHeard(it, false) } }
            override fun onResults(r: Bundle?) {
                if (!mine) return
                val text = words(r) ?: heard
                val dictating = talk == Talk.DICTATE
                if (text.isBlank()) return stop()
                heard = text
                if (dictating) { onHeard(text, false); stop() }
                else if (isSpokenYes(text, tapNeeded())) { heard = ""; afterwards = Talk.TAP; speak("I can't take a yes by voice. Tap it on the screen.") }
                else { talk = Talk.THINK; onHeard(text, true) }
            }
            override fun onError(code: Int) {
                if (!mine) return
                // 12 and 13: the language is not on the phone. The usual engine may know it.
                if (onDevice && (code == 12 || code == 13)) { onDevice = false; return listen(how) }
                when (code) {
                    // Nobody spoke, so she stops listening rather than keep the microphone open.
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> if (how == Talk.LISTEN) say("Annie stopped listening. Tap the microphone to talk again.")
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> say("Speech typing needs a connection on this phone.")
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> say("Annie can't hear until you allow the microphone.")
                    SpeechRecognizer.ERROR_CLIENT -> {}
                    else -> say("Annie didn't catch that. Try again.")
                }
                stop()
            }
            private fun words(r: Bundle?) = r?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }
        })
        rec.startListening(
            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true),
        )
    }
}
