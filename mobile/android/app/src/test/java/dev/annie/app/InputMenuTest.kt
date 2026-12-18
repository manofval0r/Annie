package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import uniffi.annie_core.Shortcut
import uniffi.annie_core.Tag

/** The full built-in list lives in the Rust core and is tested there; these use a small one. */
class InputMenuTest {
    private fun cmd(name: String, group: String, pinned: Boolean, desc: String = name, takes: List<String> = emptyList(), will: String = "Do it") =
        Shortcut(name, desc, group, "", pinned, false, false, will, takes)
    private fun tag(name: String, family: String, group: String, one: Boolean = false, excludes: String = "", live: Boolean = true) =
        Tag(name, name, family, group, "do $name", one, excludes, true, live)

    private val cmds = listOf(
        cmd("brief", "Today", true),
        cmd("mail", "Today", true, "Your inbox, or search it"),
        cmd("remind", "Get done", true, takes = listOf("when", "send"), will = "Set a reminder"),
        cmd("recall", "Memory", false),
        cmd("remember", "Memory", false),
        cmd("stop", "Control Annie", false),
    )
    private val tags = listOf(
        tag("now", "when", "How loud", one = true),
        tag("later", "when", "How loud", one = true),
        tag("phone", "send", "Send it to"),
        tag("email", "send", "Send it to"),
        tag("short", "answer", "How I answer", excludes = "len"),
        tag("detail", "answer", "How I answer", excludes = "len"),
        tag("secret", "private", "Privacy", live = false),
    )
    private fun named(m: Menu) = m.rows.filterIsInstance<MenuRow.Hash>().map { it.t.tag }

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

    @Test fun pinnedFirstThenMoreThenEveryGroup() {
        val m = InputMenu.slash(cmds, "", false)
        assertEquals(listOf("brief", "mail", "remind"), m.rows.filterIsInstance<MenuRow.Cmd>().map { it.s.command })
        assertEquals(3, (m.rows.last() as MenuRow.More).count)
        assertEquals(listOf("Today", "Get done", "Memory", "Control Annie"), InputMenu.slash(cmds, "", true).heads.toSortedMap().values.toList())
    }

    @Test fun filterNamesBeforeDescriptions() {
        val names = InputMenu.slash(cmds, "re", false).rows.filterIsInstance<MenuRow.Cmd>().map { it.s.command }
        assertEquals(listOf("remind", "recall", "remember"), names.take(3))
        // Two letters never match descriptions; three do.
        assertTrue(InputMenu.slash(cmds, "nb", false).rows.isEmpty())
        assertTrue(InputMenu.slash(cmds, "inb", false).rows.any { (it as MenuRow.Cmd).s.command == "mail" })
    }

    @Test fun onlyTagsTheCommandTakesAreOfferedUnderTheirQuestion() {
        val m = InputMenu.hash(tags, emptyList(), "", cmds[2])
        assertEquals(listOf("now", "later", "phone", "email"), named(m))
        assertEquals(listOf("How loud", "Send it to"), m.heads.toSortedMap().values.toList())
        assertTrue(InputMenu.hash(tags, emptyList(), "", cmds[0]).rows.isEmpty())
        // Without a command every live tag is offered, minus the ones already on the message.
        assertEquals(listOf("later", "phone", "email", "short", "detail"), named(InputMenu.hash(tags, listOf("now"), "", null)))
    }

    @Test fun aTagReplacesWhatItCannotSitBeside() {
        assertEquals(listOf("phone", "later"), InputMenu.addTag(listOf("now", "phone"), tags[1], tags))
        assertEquals(listOf("detail"), InputMenu.addTag(listOf("short"), tags[5], tags))
        assertEquals(listOf("phone", "email"), InputMenu.addTag(listOf("phone"), tags[3], tags))
        assertEquals(listOf("email"), InputMenu.keepTaken(listOf("short", "email"), cmds[2], tags))
    }

    @Test fun saysWhatWillHappen() {
        assertEquals("I\u2019ll set a reminder, do now and do phone.", InputMenu.willDo(cmds[2], listOf(tags[0], tags[2])))
        assertEquals("I\u2019ll answer you and do short.", InputMenu.willDo(null, listOf(tags[4])))
        assertEquals("", InputMenu.willDo(null, emptyList()))
    }

    @Test fun composeBuildsThePlainText() {
        assertEquals("/remind #now #home call Tobi at 5", InputMenu.compose("remind", listOf("now", "home"), " call Tobi at 5 "))
        assertEquals("#later hello", InputMenu.compose(null, listOf("later"), "hello"))
        assertEquals("/brief", InputMenu.compose("brief", emptyList(), ""))
    }

    @Test
    fun everyCommandHasItsOwnIcon() {
        val json = java.io.File("../../core/src/commands.json").readText()
        val names = Regex("\"command\"\\s*:\\s*\"([a-z-]+)\"").findAll(json).map { it.groupValues[1] }.toSet()
        org.junit.Assert.assertEquals(20, names.size)
        org.junit.Assert.assertEquals(names, MenuIcons.paths.keys)
    }
}
