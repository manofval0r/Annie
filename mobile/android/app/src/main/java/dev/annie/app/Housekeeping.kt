package dev.annie.app

import java.io.File

/** True when the chat now holds a message that was not there when Clear was tapped. Clearing would erase it unseen. */
fun arrivedWhileClearing(hidden: Set<String>, now: List<String>): Boolean = now.any { it !in hidden }

/** Deletes camera shots older than [maxAgeMs]. Returns how many it removed. */
fun purgeCameraShots(dir: File, now: Long, maxAgeMs: Long): Int =
    dir.listFiles()?.count { it.isFile && now - it.lastModified() >= maxAgeMs && it.delete() } ?: 0
