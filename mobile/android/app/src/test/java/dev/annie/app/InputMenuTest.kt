package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class InputMenuTest {
    @Test fun slashOpensOnlyFirstAndWithoutChip() {
        assertEquals("", InputMenu.trigger("/", false)?.query)
        assertEquals("re", InputMenu.trigger("/re", false)?.query)
        assertNull(InputMenu.trigger("/re", true))
        assertNull(InputMenu.trigger("hi /re", false))
        assertNull(InputMenu.trigger("what is 1/2", false))
    }

    @Test fun hashOpensAtStartOrAfterSpaceNeverInAddress() {
        val t = InputMenu.trigger("call Tobi #u", true)
        assertNotNull(t); assertEquals("u", t!!.query); assertEquals(10, t.start)
        assertEquals(0, InputMenu.trigger("#", false)!!.start)
        assertNull(InputMenu.trigger("https://x.com/page#top", false))
    }

    @Test fun pinnedFirstThenMore() {
        val m = InputMenu.slash(InputMenu.builtinShortcuts, "", false)
        assertEquals(listOf("brief", "remind", "cal", "mail", "watch"), m.rows.filterIsInstance<MenuRow.Cmd>().map { it.s.command })
        assertEquals(11, (m.rows.last() as MenuRow.More).count)
    }

    @Test fun expandedGroupsEveryShortcutOnce() {
        val m = InputMenu.slash(InputMenu.builtinShortcuts, "", true)
        assertEquals(16, m.rows.size)
        assertEquals(setOf(0, 5, 11), m.heads.keys)
    }

    @Test fun filterNamesBeforeDescriptions() {
        val names = InputMenu.slash(InputMenu.builtinShortcuts, "re", false).rows.filterIsInstance<MenuRow.Cmd>().map { it.s.command }
        assertEquals(listOf("remind", "recall", "remember"), names.take(3))
        // Two letters never match descriptions; three do.
        assertTrue(InputMenu.slash(InputMenu.builtinShortcuts, "ca", false).rows.none { (it as MenuRow.Cmd).s.command == "mail" })
        assertTrue(InputMenu.slash(InputMenu.builtinShortcuts, "inb", false).rows.any { (it as MenuRow.Cmd).s.command == "mail" })
    }

    @Test fun onlyTagsThatDoSomethingAreOfferedAndTakenOnesLeave() {
        val tags = { taken: List<String> -> InputMenu.hash(InputMenu.builtinTags, taken, "", false).rows.map { (it as MenuRow.Hash).t.tag } }
        assertEquals(listOf("telegram", "email", "push", "discord"), tags(emptyList()))
        assertEquals(listOf("email", "push", "discord"), tags(listOf("telegram")))
    }

    @Test fun composeBuildsThePlainText() {
        assertEquals("/remind #urgent #home call Tobi at 5", InputMenu.compose("remind", listOf("urgent", "home"), " call Tobi at 5 "))
        assertEquals("#quiet hello", InputMenu.compose(null, listOf("quiet"), "hello"))
        assertEquals("/brief", InputMenu.compose("brief", emptyList(), ""))
    }
}
