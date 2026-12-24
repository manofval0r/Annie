package dev.annie.app

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.random.Random

/**
 * What roaming Annie decides, one small time step at a time. It knows nothing about Compose: the screen hands
 * it the ledges and time, it hands back where to draw her and which frame. Spec: docs/mobile/roaming-spec.md.
 *
 * She likes the highest place. She climbs there over the ledges, stays, changes what she is doing every 13
 * seconds, goes to the input bar to think while Annie works, and can be tapped or picked up.
 */
class RoamBrain(private val rng: Random = Random.Default) {
    /** Everything she can stand on. The screen keeps this up to date. */
    var ledges: List<Ledge> = emptyList()
    /** Nothing above this line (in units) counts: it is under the top pill. */
    var ceiling = 0.0
    /** True while Annie is working on an answer. */
    var working = false
    /** Screen pixels in one unit. Only used by [sync]. */
    var u = 1.0

    // What to draw: the row and frame in the sheet, her feet in units, and which way she faces.
    var row = Anim.SIT; private set
    var frame = 0; private set
    var x = 0.0; private set
    var y = 0.0; private set
    var flip = false; private set
    /** The ledge she is standing on, if any. */
    var on: Ledge? = null; private set
    val held get() = s == S.HELD

    private enum class S { START, WAIT, WALK, GATHER, FLY, TOP, THINK, AT_INPUT, PLEASED, HELD, FALL, STROLL }
    private var s = S.START
    private var animT = 0.0
    private var timer = 0.0
    private var landing = 0.0
    private var route: List<Hop> = emptyList()
    private var hopAt = 0
    private var onRoute = false
    private var toInput = false
    private var stayNext = false
    private var changes = 0
    private var strollTo = 0.0
    private var thinkFor = 0.0
    private var atInput = 0.0
    private var walkPhase = 0.0
    private var purr = 0.0
    private var stable = 0.0
    private var sig = 0.0
    private var wasWorking = false
    private var thinkLater = false
    private var pleaseLater = false
    private var act = Act.SIT
    private var shifts = Shifts(rng)
    private var shiftIn = 0.0
    private var replanIn = 0.0
    private var actT = 0.0
    private var retry = 0.0
    private var planSig = Double.NaN
    private var jump: Jump? = null
    private var flyT = 0.0
    private var jumpX = 0.0
    private var jumpY = 0.0
    private var vy = 0.0
    private var fallTo: Ledge? = null
    private val tmp = DoubleArray(2)

    /** True while a big Annie is on screen. This one is not drawn, and waits where that one sits. */
    var aside = false

    /** Keeps her at the big one's feet, to drop from there the moment it goes. */
    fun waitAt(px: Double, py: Double) {
        if (s == S.HELD) return
        x = px; y = py
        startFall(0.8); show(Anim.SIT)
    }

    /** Turns the screen's pixels into units. Call before [tick] when the layout changed. */
    fun sync() {
        var floor = Double.MAX_VALUE
        for (l in ledges) {
            l.left = l.pxLeft / u; l.right = l.pxRight / u; l.top = l.pxTop / u
            if (l.alive && (l.key == "input" || l.key == "bar") && l.top < floor) floor = l.top
        }
        // What has scrolled behind the input bar is out of sight, so not somewhere to stand.
        for (l in ledges) l.hidden = l.key != "input" && l.key != "bar" && l.top > floor - 0.3
    }

    /** Where her shadow falls, in units: the ledge under her, and how far above it she is. */
    var shadowY = 0.0; private set
    var shadowLift = 0.0; private set
    private fun shadow() {
        val here = on
        if (here != null && here.key != "air" && s != S.FLY && s != S.FALL && s != S.HELD) { shadowY = here.top; shadowLift = 0.0; return }
        var best: Ledge? = null
        for (l in ledges) if (Router.usable(l, ceiling) && l.top >= y - 0.01 && x >= l.left && x <= l.right && (best == null || l.top < best.top)) best = l
        val target = if (s == S.FLY && hopAt < route.size) route[hopAt].to else best
        shadowY = target?.top ?: y
        shadowLift = (shadowY - y).coerceAtLeast(0.0)
    }

    /** Where she sits when she is not allowed to move: up by the top pill, as the first cat did. */
    fun stillAt(xUnits: Double) {
        s = S.START; on = null; route = emptyList()
        x = xUnits; y = ceiling + 2.2; flip = false; row = Anim.SIT; frame = 0
    }

    fun tap() {
        // Walking about, she stops to be stroked; in the air or held, a tap does nothing.
        if (s == S.WALK || s == S.STROLL || s == S.GATHER) { route = emptyList(); onRoute = false; s = S.WAIT; timer = Pauses.PURR_MS / 1000.0 + 0.5 }
        if (s == S.WAIT || s == S.TOP || s == S.THINK || s == S.AT_INPUT || s == S.PLEASED) purr = Pauses.PURR_MS / 1000.0
    }

    /** Someone tapped the screen: she leaps to the nearest place to that spot, and stays a while. */
    fun pounce(tx: Double, ty: Double) {
        if (working || s == S.HELD || s == S.FLY || s == S.FALL || s == S.GATHER) return
        if (abs(tx - x) < 1.2 && ty > y - 2.6 && ty < y + 0.3) return // that was a tap on her
        var best: Ledge? = null
        var bestD = Double.MAX_VALUE
        for (l in ledges) if (Router.usable(l, ceiling)) {
            val dx = tx - tx.coerceIn(l.left, l.right)
            val d = dx * dx + (l.top - ty) * (l.top - ty)
            if (d < bestD) { bestD = d; best = l }
        }
        val to = best ?: return
        // Over the ledges if there is a way; one bold jump only when there is none.
        val from = on
        if (from != null && from.key != "air" && from !== to) {
            val hops = Router.path(Router.search(ledges, from, x, ceiling, Router.taste(ledges, rng), Router.MAX_RISE, Router.DROP_FREE), to)
            if (hops.isNotEmpty() && hops.size <= 4) { stayNext = true; startRoute(hops); return }
        }
        leap(to, tx)
    }

    /** One jump straight there, however far: across a screen, or to what was tapped. */
    private fun leap(to: Ledge, tx: Double) {
        val landX = tx.coerceIn(to.left, max(to.left, to.right))
        if (on === to && abs(landX - x) < 0.6) return
        val from = Ledge("air").also { it.top = y; it.left = x; it.right = x }
        route = listOf(Hop(from, to, x, landX)); hopAt = 0; onRoute = true; toInput = false; purr = 0.0; on = from
        stayNext = true
        gather()
    }

    fun grab() {
        if (s == S.HELD) return
        route = emptyList(); onRoute = false; jump = null; purr = 0.0; on = null
        s = S.HELD; show(Anim.DANGLE)
    }

    /** Moves her with the finger. The swing follows which way it goes. */
    fun dragBy(dx: Double, dy: Double) {
        if (s != S.HELD) return
        x += dx; y += dy
        if (abs(dx) > 0.01) flip = dx < 0
    }

    fun release() {
        if (s != S.HELD) return
        startFall(Pauses.AFTER_DROP_MS / 1000.0)
    }

    fun tick(dtIn: Double) {
        val dt = dtIn.coerceIn(0.0, 0.1)
        animT += dt
        // How long the page has held still. She does not chase a moving page.
        var g = 0.0
        for (l in ledges) if (l.alive) g += l.top + l.left * 0.37
        if (abs(g - sig) > 1e-4) { sig = g; stable = 0.0 } else stable += dt

        // A place to be comes first: thinking before she had one left her off the corner of the screen.
        if (s == S.START && !aside) { settleIn(); return finish() }

        if (working != wasWorking) {
            wasWorking = working
            if (working) beginThink() else answered()
        }

        if (aside) return finish()

        // She rides her ledge as the page moves, and falls if it is gone or has scrolled under the pill.
        val here = on
        if (here != null && s != S.FLY && s != S.HELD && s != S.FALL) {
            if (here.key != "air") {
                if (!here.alive) {
                    // The screen changed under her: she springs to the best place on the new one.
                    var high: Ledge? = null
                    for (l in ledges) if (Router.usable(l, ceiling) && (high == null || l.top < high.top)) high = l
                    if (high != null) { leap(high, (high.left + high.right) / 2); return finish() }
                }
                // It slid behind the bar: she steps onto the bar, rather than ride it out of sight.
                if (here.hidden) { bar()?.let { on = it; y = it.top; route = emptyList(); onRoute = false; if (s != S.THINK && s != S.PLEASED) { s = S.WAIT; timer = 0.8 } } ?: startFall(0.0); return finish() }
                if (!here.alive || here.top < ceiling) { startFall(Pauses.AFTER_DROP_MS / 1000.0); return finish() }
                y = here.top
            }
            if (here.width > 0) x = x.coerceIn(here.left, here.right)
        }

        if (purr > 0 && s != S.FLY && s != S.WALK && s != S.FALL && s != S.HELD) {
            purr -= dt; show(Anim.PLEASED); return finish()
        } else purr = 0.0

        when (s) {
            S.WAIT -> {
                if (landing > 0) { landing -= dt; show(Anim.LAND) } else show(Anim.SIT)
                timer -= dt
                if (timer <= 0) afterWait()
            }
            S.WALK -> walk(dt)
            S.GATHER -> {
                show(Anim.CROUCH)
                timer -= dt
                if (timer <= 0) startFly()
            }
            S.FLY -> fly(dt)
            S.TOP -> top(dt)
            S.STROLL -> stroll(dt)
            S.THINK -> {
                show(Anim.THINK); thinkFor += dt
                if (thinkFor >= Pauses.THINK_MIN_MS / 1000.0) { retry -= dt; if (retry <= 0) { retry = 0.5; goToInput() } }
            }
            S.AT_INPUT -> { atInput += dt; show(if (atInput < 1.6) Anim.THINK else Anim.TYPE) }
            S.PLEASED -> {
                show(Anim.PLEASED); timer -= dt
                if (timer <= 0) { s = S.WAIT; timer = Pauses.AFTER_ANSWER_MS / 1000.0; toInput = false }
            }
            S.FALL -> fall(dt)
            S.HELD, S.START -> {}
        }
        finish()
    }

    // ---- starting out and coming down

    private fun settleIn() {
        val low = lowest() ?: return
        on = low; x = (low.left + low.right) / 2; y = low.top
        s = S.WAIT; timer = 0.8; show(Anim.SIT)
    }

    /** The highest bar at the bottom of the screen that is under her. */
    private fun bar(): Ledge? = ledges.filter { it.alive && (it.key == "input" || it.key == "bar") && x >= it.left - 0.3 && x <= it.right + 0.3 }.minByOrNull { it.top }

    private fun lowest(): Ledge? {
        var best: Ledge? = null
        for (l in ledges) if (Router.usable(l, ceiling) && (best == null || l.top > best.top)) best = l
        return best
    }

    private fun startFall(wait: Double) {
        on = null; route = emptyList(); onRoute = false; jump = null
        s = S.FALL; vy = 0.0; timer = wait; fallTo = below(); show(Anim.DANGLE)
    }

    /** What she lands on: the ledge right under her, else the nearest one, else the lowest. */
    private fun below(): Ledge? {
        var best: Ledge? = null
        for (l in ledges) if (Router.usable(l, ceiling) && l.top >= y - 0.01 && x >= l.left - 0.3 && x <= l.right + 0.3 && (best == null || l.top < best.top)) best = l
        if (best != null) return best
        var d = Double.MAX_VALUE
        for (l in ledges) if (Router.usable(l, ceiling) && l.top >= y - 0.01) {
            val gap = if (x < l.left) l.left - x else if (x > l.right) x - l.right else 0.0
            if (gap < d) { d = gap; best = l }
        }
        return best ?: lowest()
    }

    private fun fall(dt: Double) {
        var to = fallTo
        if (to == null || !Router.usable(to, ceiling)) { to = below(); fallTo = to }
        if (to == null) return                      // nowhere to land yet: she stays in sight until there is
        vy += 25.0 * dt; y += vy * dt
        show(Anim.DANGLE)
        if (y >= to.top) {
            on = to; y = to.top; x = x.coerceIn(to.left, max(to.left, to.right))
            landing = 0.3; s = S.WAIT; fallTo = null
            // The wait after a drop is the long one; she is working, she will go to the bar after it.
            toInput = working
            show(Anim.LAND)
        }
    }

    // ---- thinking and answering

    private fun beginThink() {
        if (s == S.HELD || s == S.FALL || s == S.FLY) { thinkLater = true; return }
        route = emptyList(); onRoute = false; toInput = true
        s = S.THINK; thinkFor = 0.0; show(Anim.THINK)
    }

    private fun answered() {
        thinkLater = false
        if (!(toInput || s == S.AT_INPUT || s == S.THINK)) return
        if (s == S.FLY || s == S.HELD || s == S.FALL) { pleaseLater = true; return }
        pleased()
    }

    private fun pleased() {
        pleaseLater = false; route = emptyList(); onRoute = false; toInput = false
        s = S.PLEASED; timer = Pauses.PLEASED_MS / 1000.0; show(Anim.PLEASED)
    }

    private fun input(): Ledge? = ledges.firstOrNull { it.key == "input" && Router.usable(it, ceiling) }

    private fun goToInput() {
        val target = input()
        val from = on
        if (target == null || from == null) return // she keeps thinking where she is
        if (from === target) { arrive(); return }
        val tree = Router.search(ledges, from, x, ceiling, Router.taste(ledges, rng), Router.MAX_RISE, Router.DROP_FREE)
        val hops = Router.path(tree, target)
        if (hops.isEmpty()) return
        startRoute(hops)
    }

    // ---- climbing

    private fun afterWait() {
        if (onRoute && hopAt < route.size) { startHop(); return }
        onRoute = false
        if (toInput) { goToInput(); if (s == S.WAIT) { s = S.THINK; show(Anim.THINK) }; return }
        if (stable < 1.0) { timer = 0.3; return }
        val from = on ?: return
        val tree = Router.search(ledges, from, x, ceiling, Router.taste(ledges, rng))
        val goal = Router.highest(tree, ceiling)
        if (goal == null) arriveTop() else startRoute(Router.path(tree, goal))
    }

    private fun startRoute(hops: List<Hop>) {
        if (hops.isEmpty()) { arriveTop(); return }
        route = hops; hopAt = 0; onRoute = true
        startHop()
    }

    private fun startHop() {
        val h = route[hopAt]
        if (!h.from.alive || !h.to.alive || h.to.top < ceiling || on !== h.from) { onRoute = false; s = S.WAIT; timer = 0.3; return }
        if (abs(x - h.takeX) > 0.02) { s = S.WALK; show(Anim.WALK) } else gather()
    }

    private fun walk(dt: Double) {
        val h = route[hopAt]
        val diff = h.takeX - x
        flip = diff < 0
        val step = WALK * dt
        if (abs(diff) <= step) { walkPhase += abs(diff) / STRIDE; x = h.takeX; gather() }
        else { x += if (diff < 0) -step else step; walkPhase += step / STRIDE; show(Anim.WALK) }
    }

    private fun gather() {
        val h = route[hopAt]
        if (h.d > 0.01) flip = h.landX < h.takeX
        s = S.GATHER; timer = Pauses.crouch(toInput) / 1000.0; show(Anim.CROUCH)
    }

    private fun startFly() {
        val h = route[hopAt]
        val j = Jump(h.d, h.rise)
        jump = j; flyT = 0.0; jumpX = x; jumpY = y
        s = S.FLY; show(if (h.rise > 1.5) Anim.JUMP_UP else Anim.JUMP_FLAT)
    }

    private fun fly(dt: Double) {
        val j = jump ?: return
        val h = route[hopAt]
        // Where she was going has scrolled out of sight, so she comes down from here instead.
        if (!Router.usable(h.to, ceiling)) { startFall(0.8); return }
        flyT += dt
        j.at(flyT, tmp)
        // If the page moved, she aims at where the landing is now, but only once her feet have left the ground.
        val k = ((flyT - j.t0) / (j.end - j.t0)).coerceIn(0.0, 1.0)
        val moved = h.to.top - (jumpY - j.h)
        x = jumpX + (if (flip) -tmp[0] else tmp[0])
        y = jumpY - tmp[1] + moved * k
        frame = min(15, (flyT / j.end * 16).toInt())
        if (flyT >= j.end) land(h)
    }

    private fun land(h: Hop) {
        on = h.to; x = h.landX.coerceIn(h.to.left, max(h.to.left, h.to.right)); y = h.to.top
        jump = null; hopAt++
        landing = 0.3
        s = S.WAIT
        timer = if (stayNext) 6.0 else Pauses.afterLanding(rng, h.to.key.startsWith("ok-")) / 1000.0
        stayNext = false
        if (pleaseLater) { pleased(); return }
        if (thinkLater) { thinkLater = false; beginThink(); return }
    }

    private fun arrive() { onRoute = false; s = S.AT_INPUT; atInput = 0.0; show(Anim.THINK) }

    private fun arriveTop() {
        s = S.TOP; shifts = Shifts(rng); act = Act.SIT; shiftIn = RESTLESS; replanIn = 1.5; actT = 0.0; planSig = sig
        faceTheRoom()
        show(Anim.SIT)
    }

    /** Which way she looks: into the screen, not off its edge. The drawing faces right. */
    private fun faceTheRoom() {
        var lo = Double.MAX_VALUE; var hi = -Double.MAX_VALUE
        for (l in ledges) if (l.alive) { lo = minOf(lo, l.left); hi = maxOf(hi, l.right) }
        if (hi > lo) flip = x > (lo + hi) / 2
    }

    /**
     * Something to do with her legs: a stroll along where she is, or a hop to another card and, after a
     * look round, the climb back.
     */
    private fun wander(): Boolean {
        val here = on ?: return false
        if (rng.nextInt(3) > 0) {
            // A nearby block she can get to in one to three hops: across, down a little, or over.
            val tree = Router.search(ledges, here, x, ceiling, Router.taste(ledges, rng), Router.MAX_RISE, 4.0)
            val near = tree.cost.keys.filter { it !== here && it.key != "input" && it.key != "bar" && Router.path(tree, it).size in 1..3 }
            if (near.isNotEmpty()) {
                startRoute(Router.path(tree, near[rng.nextInt(near.size)]))
                return true
            }
        }
        if (here.right - here.left < 2.0) return false
        strollTo = here.left + 0.4 + rng.nextDouble() * (here.right - here.left - 0.8)
        s = S.STROLL; show(Anim.WALK)
        return true
    }

    private fun stroll(dt: Double) {
        val diff = strollTo - x
        flip = diff < 0
        val step = WALK * dt
        if (abs(diff) > step) { x += if (diff < 0) -step else step; walkPhase += step / STRIDE; show(Anim.WALK); return }
        x = strollTo; s = S.TOP; act = Act.SIT; actT = 0.0; shiftIn = RESTLESS; show(Anim.SIT)
    }

    /** At the top she does not sit still for long: she turns, settles another way, or goes for a walk. */
    private fun top(dt: Double) {
        shiftIn -= dt; actT += dt
        if (shiftIn <= 0) {
            actT = 0.0; shiftIn += RESTLESS
            // Asleep she stays put; otherwise every other change is a move.
            if (act != Act.SLEEP && ++changes % 2 == 0 && wander()) return
            act = shifts.next()
            // Now and then she turns to look the other way, never more than that.
            if (rng.nextInt(4) == 0) flip = !flip else faceTheRoom()
        }
        when (act) {
            Act.SIT -> show(Anim.SIT)
            Act.LOAF -> show(Anim.LOAF)
            Act.SLEEP -> show(Anim.SLEEP)
            Act.GROOM -> show(if (actT < Shifts.GROOM_S) Anim.GROOM else Anim.SIT)
            Act.YAWN -> show(if (actT < Anim.frames[Anim.YAWN].toDouble() / Anim.fps[Anim.YAWN]) Anim.YAWN else Anim.SIT)
            Act.STRETCH -> show(if (actT < Anim.frames[Anim.STRETCH].toDouble() / Anim.fps[Anim.STRETCH]) Anim.STRETCH else Anim.SIT)
        }
        // A higher place may have appeared, once the page has stopped moving.
        replanIn -= dt
        if (replanIn <= 0) {
            replanIn = 1.0
            val from = on
            if (from != null && stable >= 1.0 && sig != planSig) {
                planSig = sig
                val tree = Router.search(ledges, from, x, ceiling, Router.taste(ledges, rng))
                val goal = Router.highest(tree, ceiling)
                if (goal != null) startRoute(Router.path(tree, goal))
            }
        }
    }

    // ---- showing

    private fun show(r: Int) {
        if (row != r) { row = r; animT = 0.0 }
    }

    private fun finish() {
        shadow()
        if (s == S.FLY) return
        frame = if (row == Anim.WALK) ((walkPhase - floor(walkPhase)) * 12).toInt().coerceIn(0, 11) else Anim.frameAt(row, animT)
    }

    companion object {
        /** 27 art pixels a second, and her unit is 18.6 art pixels. */
        const val WALK = 27.0 / 18.6
        const val STRIDE = 0.90
        /** Seconds between changes while she is settled. */
        const val RESTLESS = 7.0
    }
}
