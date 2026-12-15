# Android baseline

The numbers later slices compare against. Release build of step 1 (one screen that calls the Rust core), arm64 only.

| Measure | Value | Date |
|---|---|---|
| APK size | 771,595 bytes (Rust core 357,904; JNA 165,992; Kotlin 208,508) | 2026-12-15 |
| Cold start, median of 5 | 143 ms (175, 143, 292, 135, 130) | 2026-12-15 |
| Memory, `TOTAL PSS` 10 s after launch | 24,603 KB (about 24 MB) | 2026-12-15 |

Phone: Samsung SM-G998W, Android 15. Cold start is `TotalTime` from `am start -W` after a force-stop. The greeting from Rust was on screen and nothing crashed.

This screen is one `TextView`, so expect these numbers to grow as Compose and chat arrive.
