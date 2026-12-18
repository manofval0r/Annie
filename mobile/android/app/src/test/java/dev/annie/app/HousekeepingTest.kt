package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class HousekeepingTest {
    @get:Rule val tmp = TemporaryFolder()

    @Test fun nothingNewMeansTheClearCanGoAhead() {
        assertFalse(arrivedWhileClearing(setOf("a", "b"), listOf("a", "b")))
        assertFalse(arrivedWhileClearing(setOf("a"), emptyList()))
    }

    @Test fun aReplyThatLandsDuringTheHoldIsSpotted() {
        assertTrue(arrivedWhileClearing(setOf("a", "b"), listOf("a", "b", "c")))
        assertTrue(arrivedWhileClearing(emptySet(), listOf("x")))
    }

    @Test fun oldCameraShotsAreDeletedAndFreshOnesKept() {
        val old = tmp.newFile("old.jpg").apply { setLastModified(1_000) }
        val fresh = tmp.newFile("fresh.jpg").apply { setLastModified(9_900) }
        assertEquals(1, purgeCameraShots(tmp.root, now = 10_000, maxAgeMs = 5_000))
        assertFalse(old.exists())
        assertTrue(fresh.exists())
    }

    @Test fun zeroAgeClearsEverythingAndAMissingFolderIsFine() {
        tmp.newFile("a.jpg"); tmp.newFile("b.jpg")
        assertEquals(2, purgeCameraShots(tmp.root, now = System.currentTimeMillis() + 1, maxAgeMs = 0))
        assertEquals(0, purgeCameraShots(java.io.File(tmp.root, "nope"), 0, 0))
    }
}
