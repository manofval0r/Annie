package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Test

class RowKeysTest {
    @Test fun aTopicThatComesBackGetsItsOwnKey() {
        val keys = rowKeys(listOf("General", "Money", "General", "General"))
        assertEquals(keys.size, keys.toSet().size)
    }
}

class OffersTest {
    @Test fun nobodyIsOfferedTheirOwnPlanOrALowerOne() {
        assertEquals(listOf("pro", "max"), offers("base"))
        assertEquals(listOf("max"), offers("pro"))
        assertEquals(emptyList<String>(), offers("max"))
    }
}
