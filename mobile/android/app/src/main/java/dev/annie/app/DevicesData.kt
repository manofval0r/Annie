package dev.annie.app

import android.os.Build
import uniffi.annie_core.Screen
import uniffi.annie_core.Button as CoreButton

/*
 * What the Devices screen draws. This file fills it from what the app can know today; the server work
 * (lastActiveAt, place, signed-in phones and computers) lands here and nowhere else in the UI.
 */

enum class DeviceKind { CHAT, PHONE, COMPUTER, BROWSER }

data class LinkedDevice(
    val name: String,
    val kind: DeviceKind,
    /** Its handle, or what it is. */
    val detail: String = "",
    /** An ISO time, once the server sends it. */
    val lastActiveAt: String? = null,
    /** City and country, once the server sends it. */
    val place: String? = null,
    val current: Boolean = false,
    /** Unlink or sign out, with the question to ask first. */
    val remove: CoreButton? = null,
)

class Devices(val all: List<LinkedDevice>, val link: CoreButton?, val signOutOthers: CoreButton?)

fun linkedDevices(annie: Annie): Devices {
    val link = annie.screens[Screen.INTEGRATIONS]?.sections?.firstOrNull { it.title == "Linked chats" }?.buttons?.firstOrNull()
    val list = annie.devices
    val all = list?.devices.orEmpty().map { d ->
        val kind = when (d.kind) { "phone" -> DeviceKind.PHONE; "computer" -> DeviceKind.COMPUTER; "browser" -> DeviceKind.BROWSER; else -> DeviceKind.CHAT }
        val name = if (d.channel == "extension") "Chrome extension" else d.name
        val detail = d.handle.ifEmpty { if (d.channel == "app") "The Annie app" else "Signed in on the web" }
        LinkedDevice(name, kind, detail, d.lastActiveAt.ifEmpty { null }, d.place, d.current, d.remove)
    }
    // Until the list arrives (or with no connection) this phone is still worth showing.
    val phone = LinkedDevice(Build.MODEL ?: "This phone", DeviceKind.PHONE, "The Annie app", current = true)
    return Devices(if (all.any { it.current }) all else listOf(phone) + all, link, list?.signOutOthers)
}
