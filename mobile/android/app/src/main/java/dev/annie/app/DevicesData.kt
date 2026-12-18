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
    val chats = annie.screens[Screen.INTEGRATIONS]?.sections?.firstOrNull { it.title == "Linked chats" }
    val phone = LinkedDevice(Build.MODEL ?: "This phone", DeviceKind.PHONE, "The Annie app", current = true)
    val linked = chats?.rows.orEmpty().map { row ->
        val kind = if (row.title.equals("Extension", true)) DeviceKind.BROWSER else DeviceKind.CHAT
        LinkedDevice(if (kind == DeviceKind.BROWSER) "Chrome extension" else row.title, kind, row.detail, remove = row.buttons.firstOrNull())
    }
    return Devices(listOf(phone) + linked, chats?.buttons?.firstOrNull(), null)
}
