package dev.annie.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import uniffi.annie_core.Step
import uniffi.annie_core.StepState

/**
 * A long job, step by step, where the answer will be. Her eyes say how each one stands: smiling when it is
 * done, reading while she is on it, closed while it waits. Same as the web's ProgressSteps.
 */
@Composable
fun ProgressSteps(steps: List<Step>) {
    var seconds by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) { while (true) { delay(1000); seconds++ } }
    // Every tool is back but the answer is not: she is writing it.
    val all = if (steps.all { it.state == StepState.DONE }) steps + Step("Writing your answer", StepState.DOING) else steps
    val mute = MaterialTheme.colorScheme.onSurfaceVariant
    val line = MaterialTheme.colorScheme.outlineVariant
    Surface(Modifier.widthIn(max = 420.dp).fillMaxWidth().ledge("steps"), shape = RoundedCornerShape(Corner.card), color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Column(Modifier.padding(horizontal = 18.dp, vertical = 16.dp)) {
            Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)) {
                Text("Working on it", fontSize = 17.sp, fontWeight = FontWeight.ExtraBold)
                // A quick job needs no clock.
                if (seconds >= 5) Text("$seconds s", Modifier.clearAndSetSemantics {}, color = mute, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            }
            all.forEachIndexed { i, s ->
                val said = when (s.state) { StepState.DONE -> "done"; StepState.DOING -> "in progress"; StepState.WAITING -> "waiting" }
                Row(Modifier.clearAndSetSemantics { contentDescription = "${s.label}, $said" }, verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(38.dp, 26.dp).background(line, RoundedCornerShape(4.dp)), contentAlignment = Alignment.Center) {
                        BadgeEyes(when (s.state) { StepState.DONE -> BADGE_OK; StepState.DOING -> BADGE_BUSY; StepState.WAITING -> BADGE_OFF }, Modifier)
                    }
                    Text(s.label, Modifier.padding(start = 12.dp), color = if (s.state == StepState.DOING) MaterialTheme.colorScheme.onSurface else mute, fontSize = 15.sp, fontWeight = if (s.state == StepState.DOING) FontWeight.ExtraBold else FontWeight.SemiBold)
                }
                if (i < all.lastIndex) Box(Modifier.padding(start = 18.dp).width(2.dp).height(12.dp).background(if (s.state == StepState.DONE) BADGE_OK.copy(alpha = 0.5f) else line))
            }
        }
    }
}
