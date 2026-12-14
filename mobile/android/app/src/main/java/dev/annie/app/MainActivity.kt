package dev.annie.app

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.TextView
import uniffi.annie_core.greeting

/**
 * Step 1: one screen whose text comes from the Rust core.
 * Platform views only for now; the Compose UI arrives in a later step.
 */
class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(
            TextView(this).apply {
                text = greeting("")
                textSize = 18f
                gravity = Gravity.CENTER
                setTextColor(Color.parseColor("#F4F6F8"))
                setBackgroundColor(Color.parseColor("#0D0E11"))
                contentDescription = text
            },
        )
    }
}
