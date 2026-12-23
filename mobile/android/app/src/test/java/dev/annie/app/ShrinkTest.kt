package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Test

class ShrinkTest {
    @Test fun aPhonePhotoFitsAndASmallOneIsLeftAlone() {
        assertEquals(1536 to 2048, fit(3024, 4032, 2048))
        assertEquals(2048 to 1152, fit(4000, 2250, 2048))
        assertEquals(640 to 480, fit(640, 480, 2048))
        assertEquals(2048 to 1, fit(9000, 2, 2048))
    }
}
