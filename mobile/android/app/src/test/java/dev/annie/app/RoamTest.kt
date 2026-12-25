package dev.annie.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs
import kotlin.random.Random

class RoamTest {
    private val out = DoubleArray(2)

    // ---- jump arc

    @Test fun jumpMeetsTheLandingAndSettlesOnIt() {
        for ((d, h) in listOf(0.0 to 0.0, 2.0 to 0.0, 3.0 to 1.5, 1.0 to 3.0, 4.0 to -1.0, 0.0 to 2.5)) {
            val j = Jump(d, h)
            j.at(j.t1, out)
            assertEquals("x at landing d=$d h=$h", d - minOf(0.20, 0.15 * d), out[0], 1e-6)
            assertEquals("y at landing d=$d h=$h", h + 0.05, out[1], 1e-6)
            j.at(j.end + 1.0, out)
            assertEquals(d, out[0], 1e-9); assertEquals(h, out[1], 1e-9)
        }
    }

    @Test fun jumpTimelineFollowsTheSpec() {
        val j = Jump(3.0, 1.0)
        assertEquals(0.16, j.crouch, 1e-9)
        assertTrue(j.t0 in 0.26..0.34)               // crouch + clamp(2 x0 / vx, .10, .18)
        assertEquals(j.t0 + j.air, j.t1, 1e-9)
        assertEquals(j.t1 + 0.46, j.end, 1e-9)
        assertEquals(minOf(0.46, 0.35 * 3.0), j.x0, 1e-9)
    }

    @Test fun jumpPeakIsHighEnoughAndNeverAHugeLeap() {
        for ((d, h) in listOf(2.0 to 0.0, 3.0 to 3.0, 0.0 to 3.0)) {
            val j = Jump(d, h)
            var peak = -1.0; var t = 0.0
            while (t < j.end) { j.at(t, out); peak = maxOf(peak, out[1]); t += 0.002 }
            val want = maxOf(0.30 + 0.13 * d, h + 0.28) + 0.10
            assertEquals(want, peak, 0.01)
            assertTrue("clears the landing ledge", peak > h + 0.2)
            assertTrue("no huge jump", peak < 4.5)
        }
    }

    @Test fun jumpStaysInTheAirForAReasonableTime() {
        for ((d, h) in listOf(0.0 to 0.0, 4.0 to 3.0)) assertTrue(Jump(d, h).air in 0.3..1.2)
    }

    // ---- hops and routes

    private fun ledge(key: String, l: Double, r: Double, top: Double) = Ledge(key, l, r, top)

    @Test fun hopsRefuseWhatIsTooHighOrTooFar() {
        val a = ledge("a", 0.0, 6.0, 20.0)
        assertNull(Router.hop(a, ledge("up", 0.0, 6.0, 15.9)))           // 4.1 up
        assertTrue(Router.hop(a, ledge("ok", 0.0, 6.0, 16.1)) != null)   // 3.9 up
        assertNull(Router.hop(a, ledge("far", 11.0, 15.0, 19.0)))        // gap of 4.65
        assertNull(Router.hop(a, ledge("down", 0.0, 6.0, 21.5)))         // 1.5 down, not when climbing
        assertTrue(Router.hop(a, ledge("down", 0.0, 6.0, 21.5), 3.0, Router.MAX_RISE, Router.DROP_FREE) != null)
    }

    @Test fun hopTakesOffAndLandsInsideTheLedges() {
        val a = ledge("a", 0.0, 4.0, 10.0); val b = ledge("b", 6.0, 12.0, 8.0)
        val h = Router.hop(a, b, 1.0)!!
        assertTrue(h.takeX in a.left..a.right); assertTrue(h.landX in b.left..b.right)
        assertTrue(h.landX > h.takeX)
        assertEquals(2.0, h.rise, 1e-9)
    }

    private fun stairs(): List<Ledge> = listOf(
        ledge("input", 0.0, 12.0, 40.0), ledge("s1", 2.0, 8.0, 37.5), ledge("s2", 4.0, 10.0, 35.0),
        ledge("s3", 1.0, 7.0, 32.0), ledge("s4", 3.0, 9.0, 29.0), ledge("top", 2.0, 8.0, 26.0),
    )

    @Test fun routeClimbsToTheHighestLedgeInSmallHops() {
        val l = stairs()
        val tree = Router.search(l, l[0], 1.0, 0.0, Router.taste(l, Random(1)))
        val goal = Router.highest(tree, 0.0)!!
        assertEquals("top", goal.key)
        val path = Router.path(tree, goal)
        assertTrue(path.size >= 5)
        for (h in path) { assertTrue(h.rise <= Router.MAX_RISE + 1e-9); assertTrue(h.d <= Router.MAX_REACH + 1e-9) }
        for (i in 1 until path.size) assertTrue(path[i].from === path[i - 1].to)
    }

    @Test fun routeDiffersFromClimbToClimb() {
        // Two equally good ways to the top; each climb's taste picks one.
        val l = listOf(ledge("floor", 0.0, 12.0, 40.0), ledge("left", 0.0, 4.0, 37.0), ledge("right", 8.0, 12.0, 37.0), ledge("top", 3.0, 9.0, 34.0))
        val seen = HashSet<String>()
        for (seed in 0 until 100) {
            val tree = Router.search(l, l[0], 6.0, 0.0, Router.taste(l, Random(seed)))
            seen.add(Router.path(tree, Router.highest(tree, 0.0)!!)[0].to.key)
        }
        assertEquals(setOf("left", "right"), seen)
    }

    @Test fun nothingUnderTheTopPillCounts() {
        val l = listOf(ledge("floor", 0.0, 12.0, 40.0), ledge("mid", 2.0, 8.0, 37.0), ledge("hidden", 2.0, 8.0, 34.5))
        val tree = Router.search(l, l[0], 4.0, 36.0, emptyMap())   // ceiling at 36: "mid" (37) counts, "hidden" (34.5) does not
        assertEquals("mid", Router.highest(tree, 36.0)!!.key)
    }

    @Test fun shesStayingWhenThereIsNothingHigherToReach() {
        val l = listOf(ledge("floor", 0.0, 12.0, 40.0), ledge("far", 30.0, 36.0, 20.0))
        val tree = Router.search(l, l[0], 4.0, 0.0, emptyMap())
        assertNull(Router.highest(tree, 0.0))
    }

    // ---- pauses and shifts

    @Test fun pausesAfterLandingAreInTheirRanges() {
        val rng = Random(7); var long = 0
        repeat(5000) {
            val p = Pauses.afterLanding(rng, false)
            assertTrue(p in 450..2100)
            if (p >= 1300) long++ else assertTrue(p in 450..950)
            assertTrue(Pauses.afterLanding(rng, true) in 1900..2400)
        }
        assertTrue("about three in ten are long, got $long", long in 1300..1700)
        assertEquals(420L, Pauses.crouch(false)); assertEquals(200L, Pauses.crouch(true))
    }

    @Test fun firstSixChangesAreTwoLoafsTwoNothingsGroomYawn() {
        repeat(200) { seed ->
            val s = Shifts(Random(seed))
            val six = List(6) { s.next() }
            assertEquals(2, six.count { it == Act.LOAF }); assertEquals(1, six.count { it == Act.GROOM }); assertEquals(1, six.count { it == Act.YAWN })
            assertEquals(2, six.count { it == Act.SIT || it == Act.STRETCH })
            assertTrue(six.count { it == Act.STRETCH } <= 1)
        }
    }

    @Test fun afterSixItsSleepLoafOrNothingAndStretchIsRare() {
        val s = Shifts(Random(3)); repeat(6) { s.next() }
        val seen = HashMap<Act, Int>(); var lastStretch = -100
        for (n in 7..3000) {
            val a = s.next(); seen.merge(a, 1, Int::plus)
            if (a == Act.STRETCH) { assertTrue("stretch twice in six at $n", n - lastStretch >= 6); lastStretch = n }
            assertTrue(a != Act.GROOM && a != Act.YAWN)
        }
        assertTrue(seen.getValue(Act.SLEEP) > seen.getValue(Act.LOAF))      // sleep is the likelier
        assertTrue(seen.getValue(Act.STRETCH) < seen.getValue(Act.SIT))
    }

    @Test fun aNapLastsUntilTheNextMultipleOfFour() {
        for (seed in 0 until 50) {
            val s = Shifts(Random(seed)); var prev = Act.SIT
            for (n in 1..400) {
                val a = s.next()
                if (prev == Act.SLEEP && n % 4 != 0) assertEquals("seed $seed change $n", Act.SLEEP, a)
                prev = a
            }
        }
    }

    // ---- quiet rules

    @Test fun quietRules() {
        assertEquals(Mode.HIDDEN, Quiet.mode(false, true, false))
        assertEquals(Mode.HIDDEN, Quiet.mode(false, false, true))
        assertEquals(Mode.STILL, Quiet.mode(true, false, false))
        assertEquals(Mode.STILL, Quiet.mode(true, true, true))
        assertEquals(Mode.ALIVE, Quiet.mode(true, true, false))
    }

    // ---- sheet

    @Test fun sheetFramesFollowTheAtlas() {
        assertEquals(16, Anim.frames.size)
        assertEquals(12, Anim.frames[Anim.WALK]); assertEquals(16, Anim.frames[Anim.JUMP_UP])
        assertEquals(11, Anim.frameAt(Anim.WALK, 11.0 / 12 + 0.001))
        assertEquals(3, Anim.frameAt(Anim.CROUCH, 5.0))          // one shot: holds the last frame
        assertEquals(1, Anim.frameAt(Anim.SIT, 1.0 / 3 + 0.01))  // loop at 3 fps
    }

    // ---- the brain, with a stand-in clock

    /** She gets there at some point; once there she does not stay put, she wanders off and comes back. */
    private fun reaches(b: RoamBrain, key: String, seconds: Double, step: Double = 1.0 / 60): Boolean {
        var t = 0.0
        while (t < seconds) { b.tick(step); t += step; if (b.on?.key == key) return true }
        return false
    }

    private fun run(b: RoamBrain, seconds: Double, step: Double = 1.0 / 60) { var t = 0.0; while (t < seconds) { b.tick(step); t += step } }

    private fun brainOn(l: List<Ledge>, seed: Int = 1) = RoamBrain(Random(seed)).also { it.ledges = l; it.ceiling = 0.0 }

    @Test fun shesClimbsToTheTop() {
        val l = stairs(); val b = brainOn(l)
        var reached = false
        var t = 0.0
        while (t < 90.0) { b.tick(1.0 / 60); if (b.on?.key == "top") reached = true; t += 1.0 / 60 }
        assertTrue(reached)
    }

    @Test fun onceThereSheKeepsMovingAboutAndTurning() {
        val l = stairs(); val b = brainOn(l)
        run(b, 90.0)
        val places = HashSet<Int>(); val sides = HashSet<Boolean>(); var home = 0
        var t = 0.0
        while (t < 300.0) {
            b.tick(1.0 / 60); t += 1.0 / 60
            places.add((b.x * 2).toInt()); sides.add(b.flip)
            if (b.on?.key == "top") home++
        }
        assertTrue("she went to ${places.size} places", places.size > 3)
        assertEquals(setOf(true, false), sides)
        assertTrue("she should still favour the top", home > 0)
    }

    @Test fun shesChangesWhatSheDoes() {
        val b = brainOn(stairs()); run(b, 90.0)
        val seen = HashSet<Int>()
        var t = 0.0
        while (t < 80.0) { b.tick(1.0 / 60); seen.add(b.row); t += 1.0 / 60 }
        assertTrue("saw $seen", seen.size >= 3)
    }

    @Test fun shesThinksAtTheInputBarWhileAnnieWorksThenIsPleased() {
        val l = stairs(); val b = brainOn(l)
        assertTrue(reaches(b, "top", 90.0))
        b.working = true
        run(b, 0.3); assertEquals(Anim.THINK, b.row)                    // starts thinking wherever she is
        run(b, 60.0)
        assertEquals("input", b.on?.key)
        assertTrue(b.row == Anim.THINK || b.row == Anim.TYPE)
        b.working = false
        run(b, 0.2); assertEquals(Anim.PLEASED, b.row)
        run(b, 1.6 + 2.4 + 1.5)
        assertTrue(reaches(b, "top", 90.0))                              // climbs again
    }

    @Test fun tapMakesHerPurr() {
        val b = brainOn(stairs()); run(b, 90.0)
        while (b.row == Anim.JUMP_UP || b.row == Anim.JUMP_FLAT || b.row == Anim.DANGLE) run(b, 0.05)
        b.tap(); run(b, 0.1)
        assertEquals(Anim.PLEASED, b.row)
        run(b, 2.6)
        assertTrue(b.row != Anim.PLEASED)
    }

    @Test fun pickedUpShesDanglesThenFallsAndClimbsAgain() {
        val l = stairs(); val b = brainOn(l); run(b, 90.0)
        b.grab(); run(b, 0.1)
        assertEquals(Anim.DANGLE, b.row); assertTrue(b.held)
        b.dragBy(1.0, 3.0); run(b, 1.0)
        assertEquals(Anim.DANGLE, b.row)                                 // still held while the finger is down
        b.release(); run(b, 3.0)
        assertTrue(b.on != null && !b.held)
        assertTrue(reaches(b, "top", 120.0))
    }

    @Test fun shesFallsIfHerLedgeScrollsAway() {
        val l = stairs().toMutableList(); val b = brainOn(l); run(b, 90.0)
        l.last().alive = false
        run(b, 5.0)
        assertTrue(b.on?.key != "top")
    }

    /** The page is flung about, cards come and go, the message bar moves: she is always on the screen and never cuts across it. */
    @Test fun shesNeverOutOfSight() {
        val rode = HashSet<String>()
        for (seed in 1..40) {
            val rng = Random(seed)
            val input = Ledge("input", 1.0, 11.0, 20.0)
            val cards = ArrayList<Ledge>()
            for (i in 0 until 12) cards.add(Ledge("c$i", rng.nextDouble(0.0, 5.0), rng.nextDouble(7.0, 12.0), 4.0 + i * 2.5))
            val b = RoamBrain(Random(seed)); b.ceiling = 3.0
            var speed = 0.0; var scrolled = 0.0; val tops = cards.map { it.top }; var px = 0.0; var py = 0.0
            for (tick in 0 until 60 * 60) {
                if (tick % 90 == 0) speed = if (rng.nextInt(3) > 0) 0.0 else rng.nextDouble(-0.4, 0.4)
                if (tick % 400 == 0) b.working = !b.working
                if (tick % 700 == 0) input.top = if (input.top == 20.0) 13.0 else 20.0      // the keyboard
                scrolled = (scrolled + speed).coerceIn(-18.0, 8.0)            // a page has a top and an end
                for ((i, c) in cards.withIndex()) {
                    c.top = tops[i] + scrolled; c.hidden = c.top > input.top - 0.3; c.alive = c.top > -3 && c.top < 24
                }
                b.ledges = cards.filter { it.alive } + input
                b.tick(1.0 / 60); b.on?.let { rode.add(it.key) }
                assertTrue("seed $seed tick $tick: y ${b.y}", b.y in 0.0..20.01 && b.x in 0.0..12.0)
                // The page moves up to 0.4 a frame, the bar 7 at once, and she falls or jumps up to 0.5.
                if (tick > 0 && tick % 700 != 0) assertTrue("seed $seed tick $tick: cut $px,$py to ${b.x},${b.y}", abs(b.x - px) < 1.0 && abs(b.y - py) < 1.9)
                px = b.x; py = b.y
            }
        }
        assertTrue("she only used $rode", rode.size > 8)                          // or this proves nothing
    }

    @Test fun shesOnTheScreenWhenAnnieIsAlreadyWorking() {
        val b = brainOn(stairs()); b.working = true
        b.tick(1.0 / 60)
        assertTrue(b.on != null)
        run(b, 0.5); assertEquals(Anim.THINK, b.row)
    }

    @Test fun shesTakesOverFromTheBigOneWhereItSat() {
        val b = brainOn(stairs())
        b.aside = true; b.waitAt(3.0, 2.0); b.tick(1.0 / 60)
        assertEquals(2.0, b.y, 1e-9)
        b.aside = false; b.tick(1.0 / 60)
        assertEquals(3.0, b.x, 1e-9); assertEquals(2.0, b.y, 0.1)
        run(b, 3.0); assertTrue(b.on != null)
    }

    @Test fun anEmptyScreenIsFine() {
        val b = brainOn(emptyList()); run(b, 5.0)
        assertNull(b.on)
    }

    @Test fun walkSpeedIsTheCalmPace() {
        assertEquals(27.0 / 18.6, RoamBrain.WALK, 1e-9)
        assertEquals(0.90, RoamBrain.STRIDE, 1e-9)
        assertTrue(abs(RoamBrain.WALK * 10 - 14.5) < 0.1)
    }
}
