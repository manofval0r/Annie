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

    @Test fun theCalendarAndTheRemindersTogether() {
        val mine = Glance(Glance.Next("Call mum", Instant.parse("2026-12-23T17:00:00Z")))
        val home = uniffi.annie_core.HomeGlance("Lagos", 30.6, "rain", "Dentist", "2026-12-23T15:00:00+01:00", "Lekki", "2026-12-23T14:30:00+01:00")
        val g = mine.with(home, now)
        assertEquals(Glance.Next("Dentist", Instant.parse("2026-12-23T14:00:00Z"), "Lekki", Instant.parse("2026-12-23T13:30:00Z")), g.next)
        assertEquals(listOf("Lagos", "31°", Sky.RAIN), listOf(g.place, g.temp, g.sky))
        assertEquals("Call mum", mine.with(home.copy(at = "2026-12-23T18:30:00Z"), now).next?.title)
        assertEquals("Call mum", mine.with(home.copy(at = "2026-12-23T09:00:00Z"), now).next?.title)
        assertEquals(mine, mine.with(null, now))
    }

    @Test fun eachAnswerBelongsToItsOwnRequest() {
        val g = glanceOf(listOf(section("Waiting for your OK", Row("Email Ife", "", null, listOf(b("YES apr-1"), b("NO apr-1"))), Row("Half", "", null, listOf(b("YES apr-2"))))), now)
        assertEquals(listOf(Glance.Ask("YES apr-1", "NO apr-1", "Email Ife")), g.asks)
        assertEquals(Glance(), glanceOf(emptyList(), now))
    }
}
