package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import uniffi.annie_core.Block
import uniffi.annie_core.BlockKind
import uniffi.annie_core.Span

class SpokenTest {
    private fun b(kind: BlockKind, text: String, marker: String = "") = Block(kind, marker, listOf(Span(text, false, false, false, null)), 0u, emptyList())

    @Test fun readsWordsNotMarks() {
        val answer = listOf(b(BlockKind.HEADING, "Friday"), b(BlockKind.ITEM, "Dinner at 7 🍽️", "1."), b(BlockKind.TABLE, ""), b(BlockKind.TEXT, "See https://a.b/c for more"))
        assertEquals("Friday. Dinner at 7. There's a table on the screen. See the link for more.", spoken(answer))
    }

    @Test fun aLongAnswerIsCutShort() {
        val long = spoken(List(40) { b(BlockKind.TEXT, "This is sentence number $it of a long answer.") })
        assertTrue(long.length < 700 && long.endsWith("The rest is on the screen."))
        assertEquals("", spoken(emptyList()))
    }
}
