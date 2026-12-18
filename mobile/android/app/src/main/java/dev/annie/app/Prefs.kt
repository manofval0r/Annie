package dev.annie.app

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** How the app looks on this phone. Kept here, not on the server: it is about this screen. */
object Prefs {
    private var store: SharedPreferences? = null
    /** "system", "light" or "dark". */
    var theme by mutableStateOf("system")
    var text by mutableFloatStateOf(1f)
    /** Annie's own movement. Off, she stays still. */
    var animate by mutableStateOf(true)
    var vibrate by mutableStateOf(true)
    /** Off for people who would rather not see the cat. Annie still answers the same. */
    var showCat by mutableStateOf(true)

    fun init(context: Context) {
        if (store != null) return
        val s = context.getSharedPreferences("look", Context.MODE_PRIVATE).also { store = it }
        theme = s.getString("theme", "system") ?: "system"
        text = s.getFloat("text", 1f)
        animate = s.getBoolean("animate", true)
        vibrate = s.getBoolean("vibrate", true)
        showCat = s.getBoolean("showCat", true)
    }

    fun save() {
        store?.edit()?.putString("theme", theme)?.putFloat("text", text)?.putBoolean("animate", animate)?.putBoolean("vibrate", vibrate)?.putBoolean("showCat", showCat)?.apply()
    }
}
