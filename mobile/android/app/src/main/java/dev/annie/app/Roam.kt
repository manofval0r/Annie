package dev.annie.app

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt
import kotlin.random.Random

/*
 * The rules for roaming Annie, from docs/mobile/roaming-spec.md. Nothing in this file touches Android, so
 * the numbers can be tested on a laptop. All lengths are in her unit `u` (18.6 art pixels), y grows downward
 * for places on the screen and upward for the jump arc, as the spec has it.
 */

/** What can be stood on: the top edge of a card, a badge, a button, a pill, the input bar, the bottom bar. */
class Ledge(val key: String) {
    // The screen's own pixels, written by the layout.
    var pxLeft = 0f
    var pxRight = 0f
    var pxTop = 0f
    var alive = true
    /** Below the input bar, so out of sight. Set by RoamBrain.sync. */
    var hidden = false

    // The same place in units, filled by RoamBrain.sync. Tests set these directly.
    var left = 0.0
    var right = 0.0
    var top = 0.0

    constructor(key: String, left: Double, right: Double, top: Double) : this(key) {
        this.left = left; this.right = right; this.top = top
    }

    val width get() = right - left
}

/** The animations in the sheet, by row. */
object Anim {
    const val WALK = 0; const val SIT = 1; const val STAND = 2; const val LOAF = 3; const val SLEEP = 4
    const val GROOM = 5; const val YAWN = 6; const val STRETCH = 7; const val PLEASED = 8; const val THINK = 9
    const val TYPE = 10; const val CROUCH = 11; const val LAND = 12; const val DANGLE = 13
    const val JUMP_FLAT = 14; const val JUMP_UP = 15

    val frames = intArrayOf(12, 4, 1, 4, 4, 8, 6, 8, 4, 4, 6, 4, 3, 4, 16, 16)
    val fps = intArrayOf(12, 3, 1, 2, 2, 6, 6, 6, 6, 4, 12, 10, 10, 6, 16, 16)
    val loops = booleanArrayOf(true, true, true, true, true, true, false, false, true, true, true, false, false, true, false, false)

    /** Which frame to show `seconds` into an animation. */
    fun frameAt(row: Int, seconds: Double): Int {
        val n = frames[row]
        val i = (seconds * fps[row]).toInt()
        return if (loops[row]) i % n else min(i, n - 1)
    }
}

/** One jump, worked out from how far across (`d`) and how far up (`h`, positive up) it goes. */
class Jump(val d: Double, val h: Double) {
    private val peak = max(0.30 + 0.13 * d, h + 0.28)
    val x0 = min(0.46, 0.35 * d)
    val y0 = 0.10
    private val x1 = d - min(0.20, 0.15 * d)
    private val y1 = h + 0.05
    val vy = sqrt(2 * G * peak)
    val air = (vy + sqrt(vy * vy - 2 * G * (y1 - y0))) / G
    val vx = (x1 - x0) / air
    val crouch = 0.16
    /** When she leaves the ground. */
    val t0 = crouch + (if (vx > 1e-9) (2 * x0 / vx).coerceIn(0.10, 0.18) else 0.10)
    /** When she meets the landing. */
    val t1 = t0 + air
    /** When she has settled. */
    val end = t1 + SETTLE
    /** Highest point above where she took off. */
    val apex = y0 + peak

    /** Where she is `t` seconds in, relative to the take-off spot (x across, y up). Writes into `out` to allocate nothing. */
    fun at(t: Double, out: DoubleArray) {
        when {
            t <= crouch -> { out[0] = 0.0; out[1] = 0.0 }
            t < t0 -> { val k = (t - crouch) / (t0 - crouch); out[0] = x0 * k; out[1] = y0 * k }
            t <= t1 -> { val w = t - t0; out[0] = x0 + vx * w; out[1] = y0 + vy * w - G * w * w / 2 }
            t < end -> {
                val k = (t - t1) / SETTLE
                val e = k * k * (3 - 2 * k)
                val ex = x0 + vx * air; val ey = y0 + vy * air - G * air * air / 2
                out[0] = ex + (d - ex) * e; out[1] = ey + (h - ey) * e
            }
            else -> { out[0] = d; out[1] = h }
        }
    }

    companion object {
        const val G = 20.0
        const val SETTLE = 0.46
    }
}

/** A jump from one ledge to another. */
class Hop(val from: Ledge, val to: Ledge, val takeX: Double, val landX: Double) {
    val d get() = abs(landX - takeX)
    /** Positive when going up. */
    val rise get() = from.top - to.top
}

/** What the router found: the cheapest way to each ledge she can get to. */
class Tree(val start: Ledge, val via: HashMap<Ledge, Hop>, val cost: HashMap<Ledge, Double>)

object Router {
    const val MARGIN = 0.35
    const val MAX_REACH = 4.0
    /** The most a hop climbs. `jump_up` climbs 3.0 of her units. */
    const val MAX_RISE = 4.0
    /** Going up she steps down a little; going to the input bar she may drop further. */
    const val DROP_CLIMB = 1.0
    const val DROP_FREE = 12.0
    const val MIN_WIDTH = 1.0

    fun usable(l: Ledge, ceiling: Double) = l.alive && !l.hidden && l.top >= ceiling && l.width >= MIN_WIDTH

    private fun lo(l: Ledge) = if (l.width < 2 * MARGIN) (l.left + l.right) / 2 else l.left + MARGIN
    private fun hi(l: Ledge) = if (l.width < 2 * MARGIN) (l.left + l.right) / 2 else l.right - MARGIN

    /** The best place to take off and land for one hop, or null if it is too far or too steep. */
    fun hop(a: Ledge, b: Ledge, fromX: Double = Double.NaN, maxRise: Double = MAX_RISE, maxDrop: Double = DROP_CLIMB): Hop? {
        if (a === b) return null
        val rise = a.top - b.top
        if (rise > maxRise || -rise > maxDrop) return null
        val lo = max(lo(a), lo(b)); val hi = min(hi(a), hi(b))
        val take: Double; val land: Double
        val at = if (fromX.isNaN()) (a.left + a.right) / 2 else fromX
        if (lo <= hi) { take = at.coerceIn(lo, hi); land = take }
        else if (hi(a) < lo(b)) { take = hi(a); land = lo(b) }
        else { take = lo(a); land = hi(b) }
        if (abs(land - take) > MAX_REACH) return null
        return Hop(a, b, take, land)
    }

    /** Each ledge gets a small taste each climb, so the way up differs every time. */
    fun taste(ledges: List<Ledge>, rng: Random): HashMap<String, Double> {
        val m = HashMap<String, Double>(ledges.size * 2)
        for (l in ledges) m[l.key] = rng.nextDouble() * 1.2
        return m
    }

    /** Cheapest ways to every ledge she can reach. Shorter is cheaper, so is landing on a small ledge. */
    fun search(
        ledges: List<Ledge>, start: Ledge, startX: Double, ceiling: Double, taste: Map<String, Double>,
        maxRise: Double = MAX_RISE, maxDrop: Double = DROP_CLIMB,
    ): Tree {
        val cost = HashMap<Ledge, Double>(); val via = HashMap<Ledge, Hop>(); val at = HashMap<Ledge, Double>()
        val done = HashSet<Ledge>()
        cost[start] = 0.0; at[start] = startX
        while (true) {
            var cur: Ledge? = null; var best = Double.MAX_VALUE
            for ((l, c) in cost) if (l !in done && c < best) { best = c; cur = l }
            val a = cur ?: break
            done.add(a)
            val ax = at[a] ?: a.left
            for (b in ledges) {
                if (b in done || !usable(b, ceiling)) continue
                val straight = hop(a, b, ax, maxRise, maxDrop) ?: continue
                // Not straight up or down: she lands a stride or two along, at a spot she fancies this time.
                val fancy = (taste[b.key] ?: 0.6) / 1.2
                val h = if (abs(straight.landX - straight.takeX) < 0.3 && b.width > 2 * MARGIN) {
                    val spot = lo(b) + (hi(b) - lo(b)) * (0.12 + 0.76 * fancy)
                    val run = 1.2 + 1.2 * fancy
                    val land = if (spot >= straight.takeX) min(straight.takeX + run, hi(b)) else max(straight.takeX - run, lo(b))
                    Hop(a, b, straight.takeX, land)
                } else straight
                val c = best + abs(h.takeX - ax) + 2.0 + 0.5 * h.d + (if (b.width < 3.0) -0.5 else 0.0) + (taste[b.key] ?: 0.0)
                if (c < (cost[b] ?: Double.MAX_VALUE)) { cost[b] = c; via[b] = h; at[b] = h.landX }
            }
        }
        return Tree(start, via, cost)
    }

    fun path(tree: Tree, goal: Ledge): List<Hop> {
        val out = ArrayList<Hop>()
        var g = goal
        while (g !== tree.start) { val h = tree.via[g] ?: return emptyList(); out.add(h); g = h.from }
        out.reverse()
        return out
    }

    /** The highest ledge she can get to that is higher than where she is, or null when she is already there. */
    fun highest(tree: Tree, ceiling: Double): Ledge? {
        var best: Ledge? = null
        for (l in tree.cost.keys) {
            if (l === tree.start || !usable(l, ceiling)) continue
            val b = best
            if (b == null || l.top < b.top - 1e-9 || (abs(l.top - b.top) <= 1e-9 && l.left < b.left)) best = l
        }
        return best?.takeIf { it.top < tree.start.top - 0.5 }
    }
}

object Pauses {
    const val CROUCH_MS = 420L
    const val CROUCH_THINK_MS = 200L
    const val THINK_MIN_MS = 650L
    const val PLEASED_MS = 1500L
    const val PURR_MS = 2400L
    const val AFTER_ANSWER_MS = 2400L
    const val AFTER_DROP_MS = 2600L
    const val HOLD_MS = 330L
    const val DRAG_PX = 9f

    /** After a landing: usually a short beat, sometimes a long one, and a long look on a "Needs your OK" badge. */
    fun afterLanding(rng: Random, onBadge: Boolean): Long = when {
        onBadge -> rng.nextLong(1900, 2401)
        rng.nextInt(10) < 3 -> rng.nextLong(1300, 2101)
        else -> rng.nextLong(450, 951)
    }

    fun crouch(thinking: Boolean) = if (thinking) CROUCH_THINK_MS else CROUCH_MS
}

enum class Act { SIT, LOAF, GROOM, YAWN, STRETCH, SLEEP }

/** What she does at the top. Every 13 seconds she changes what she is doing, not where she is. */
class Shifts(private val rng: Random) {
    private var n = 0
    private var sleeping = false
    private var lastStretch = -100
    private val first = ArrayList<Act>(listOf(Act.LOAF, Act.LOAF, Act.SIT, Act.SIT, Act.GROOM, Act.YAWN)).also { it.shuffle(rng) }

    /** How many changes so far. */
    val count get() = n

    fun next(): Act {
        n++
        // A nap lasts until the next change that is a multiple of 4.
        if (sleeping && n % 4 != 0) return Act.SLEEP
        sleeping = false
        var a = if (n <= 6) first[n - 1] else when (rng.nextInt(4)) { 0, 1 -> Act.SLEEP; 2 -> Act.LOAF; else -> Act.SIT }
        // A stretch is rare: at most once in six changes, and half the time it is skipped.
        if (a == Act.SIT && n - lastStretch >= 6 && rng.nextBoolean()) { a = Act.STRETCH; lastStretch = n }
        if (a == Act.SLEEP) sleeping = true
        return a
    }

    companion object {
        const val EVERY_MS = 13_000L
        const val GROOM_S = 4.9
    }
}

/** Whether she is drawn, and whether she moves. */
enum class Mode { HIDDEN, STILL, ALIVE }

object Quiet {
    /** "Show the cat" off draws nothing. "Let her move" off, or the phone's "Remove animations" on, shows her sitting. */
    fun mode(showCat: Boolean, animate: Boolean, systemAnimationsOff: Boolean) = when {
        !showCat -> Mode.HIDDEN
        !animate || systemAnimationsOff -> Mode.STILL
        else -> Mode.ALIVE
    }
}
