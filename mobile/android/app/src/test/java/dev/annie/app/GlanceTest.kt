package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import uniffi.annie_core.Action
import uniffi.annie_core.Button
import uniffi.annie_core.Row
import uniffi.annie_core.Section
import uniffi.annie_core.Style
import java.time.Instant

class GlanceTest {
    private val now = Instant.parse("2026-12-23T10:00:00Z")
    private fun b(text: String) = Button("x", Style.PLAIN, Action.Send(text), null)
    private fun section(title: String, vararg rows: Row) = Section(title, "", rows.toList(), emptyList())

    @Test fun theSoonestStillToCome() {
        val g = glanceOf(listOf(section("Reminders", Row("Later", "", "2026-12-24T09:00:00Z", emptyList()), Row("Gone", "", "2026-12-23T09:00:00Z", emptyList()), Row("Dentist", "Lekki", "2026-12-23T15:00:00+01:00", emptyList()), Row("Odd", "", "soon", emptyList()))), now)
        assertEquals("Dentist", g.next?.title)
        assertEquals("Lekki", g.next?.place)
        assertNull(g.next?.leaveBy)
    }

    @Test fun eachAnswerBelongsToItsOwnRequest() {
        val g = glanceOf(listOf(section("Waiting for your OK", Row("Email Ife", "", null, listOf(b("YES apr-1"), b("NO apr-1"))), Row("Half", "", null, listOf(b("YES apr-2"))))), now)
        assertEquals(listOf(Glance.Ask("YES apr-1", "NO apr-1", "Email Ife")), g.asks)
        assertEquals(Glance(), glanceOf(emptyList(), now))
    }
}
