# Android Step 1: Rust on a Real Phone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A one-screen Android app on a real phone that shows text produced by Rust, with cold start and memory recorded.

**Architecture:** A Rust library crate (`mobile/core`) exports functions through UniFFI. Gradle builds it with `cargo-ndk`, generates the Kotlin bindings, and packages both into a Jetpack Compose app (`mobile/android`).

**Tech Stack:** Rust 1.100.1, UniFFI 0.33.0, cargo-ndk 4.1.2, Android Gradle Plugin 9.2.1, Gradle 9.4.1, built-in Kotlin 2.2.10, Compose BOM 2026.12.00, activity-compose 1.13.0, JNA 5.19.1, NDK 27.1.12297006.

**Spec:** `docs/superpowers/specs/2026-12-14-annie-android-design.md` (build order, slice 1)

## Global Constraints

- "Android first. iOS is set aside."
- "All app logic in Rust; the Kotlin layer only draws screens and talks to Android."
- "Minimum Android 10 (API 29)." `compileSdk` and `targetSdk` are 37.
- "Gradle builds need `mobile/core` only; nothing in `mobile/` depends on `web/`."
- Application id `dev.annie.app` (cannot change once published).
- ABI `arm64-v8a` only in this step.
- Commit after every step that changes files, no cap. PRs merge with a merge commit.
- Any download or installer needs the user's yes first, stating name, source and size.

## Review Focus

- The repo path contains a space (`C:\CD STF\Annie`): the whole build must work from it (Task 3).
- Phones with 16 KB memory pages: the Rust library must load (Task 2).
- Release builds shrink code: JNA and generated bindings must survive, or the app crashes only in release (Task 4).
- A phone that is not `arm64-v8a`: find out before building, not through a crash (Task 1).
- A changed Rust function must change the app: stale bindings or library are a failure (Task 3).

---

### Task 1: Toolchain and phone

**Files:**
- Create: `mobile/README.md`, `mobile/rust-toolchain.toml`, `mobile/.gitignore`

**Interfaces:**
- Produces: `cargo`, `cargo ndk`, a phone listed by `adb devices`.

- [ ] **Step 1: Ask the user to approve these installs**

| Item | Source |
|---|---|
| Visual Studio 2022 Build Tools, C++ workload (several GB, asks for admin) | `winget install Microsoft.VisualStudio.2022.BuildTools` |
| rustup | `winget install Rustlang.Rustup` |
| cargo-ndk 4.1.2 | crates.io |
| Gradle 9.4.1 (138 MB) | services.gradle.org |

Android Studio and NDK 27.1.12297006 are already installed; 49 GB was free on 2026-12-14.

- [ ] **Step 2: Install, then write `mobile/rust-toolchain.toml`**

```toml
[toolchain]
channel = "1.100.1"
targets = ["aarch64-linux-android"]
```

Then: `cargo install cargo-ndk --version 4.1.2 --locked`

- [ ] **Step 3: User enables USB debugging on the phone and connects it**

Run: `adb devices` then `adb shell getprop ro.product.cpu.abi` and `adb shell getprop ro.build.version.sdk`
(`adb` is in `%LOCALAPPDATA%\Android\Sdk\platform-tools`)
Expected: one device marked `device`, `arm64-v8a`, and 29 or higher. Anything else: stop and tell the user.

- [ ] **Step 4: Verify** — `cargo --version` prints 1.100.1, `cargo ndk --version` prints 4.1.2.

- [ ] **Step 5: Write `mobile/README.md`** (prerequisites above, the build commands from Tasks 3 and 4) and `mobile/.gitignore` ignoring `core/target/`, `android/.gradle/`, `android/**/build/`, `android/local.properties`, `*.apk`, `*.jks`.

- [ ] **Step 6: Commit** — `git commit -m "chore(mobile): pin Rust toolchain and document Android setup"`

### Task 2: Rust core crate

**Files:**
- Create: `mobile/core/Cargo.toml`, `mobile/core/src/lib.rs`, `mobile/core/src/bin/uniffi-bindgen.rs`, `mobile/core/.cargo/config.toml`, `mobile/core/Cargo.lock`

**Interfaces:**
- Produces: crate `annie-core` (library `annie_core`, `crate-type = ["cdylib", "lib"]`), exporting `pub fn greeting(name: String) -> String`; Kotlin sees `uniffi.annie_core.greeting(name: String): String`.

- [ ] **Step 1: Write the failing test in `src/lib.rs`**

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn greeting_names_core_version_and_person() {
        assert_eq!(greeting("Ada".into()), "Annie core 0.1.0 ready, Ada");
    }

    #[test]
    fn greeting_without_a_name_has_no_trailing_comma() {
        assert_eq!(greeting("  ".into()), "Annie core 0.1.0 ready");
    }
}
```

- [ ] **Step 2: Run** `cargo test --manifest-path mobile/core/Cargo.toml`. Expected: FAIL, `greeting` not found.

- [ ] **Step 3: Implement `greeting`**, marked `#[uniffi::export]`, with `uniffi::setup_scaffolding!()` at the crate root, version from `env!("CARGO_PKG_VERSION")`. `uniffi-bindgen.rs` calls `uniffi::uniffi_bindgen_main()`, behind a `cli = ["uniffi/cli"]` feature.

- [ ] **Step 4: Run the tests.** Expected: 2 passed.

- [ ] **Step 5: Set 16 KB alignment in `.cargo/config.toml`**

```toml
[target.aarch64-linux-android]
rustflags = ["-C", "link-arg=-Wl,-z,max-page-size=16384"]
```

- [ ] **Step 6: Build for the phone and check alignment**

Run from `mobile/core`, with `ANDROID_NDK_HOME` set to the 27.1.12297006 folder: `cargo ndk -t arm64-v8a --platform 29 build --release`
Then: `llvm-readelf -l target/aarch64-linux-android/release/libannie_core.so` (in the NDK's `toolchains/llvm/prebuilt/windows-x86_64/bin`)
Expected: every `LOAD` line ends in `0x4000`.

- [ ] **Step 7: Commit** — `git commit -m "feat(mobile): annie-core crate with UniFFI greeting"`

### Task 3: Android app that builds the core

**Files:**
- Create: `mobile/android/settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, Gradle wrapper files, `app/build.gradle.kts`, `app/src/main/AndroidManifest.xml`, `app/src/main/java/dev/annie/app/MainActivity.kt`, `app/src/androidTest/java/dev/annie/app/GreetingScreenTest.kt`
- Create: `mobile/android/buildSrc/` holding the two Gradle tasks

**Interfaces:**
- Consumes: `greeting(name: String): String` from Task 2.
- Produces: Gradle tasks `CargoNdkTask` and `UniffiBindgenTask`, each with `@OutputDirectory val outputDir: DirectoryProperty`, registered through `variant.sources.jniLibs` / `variant.sources.java` `.addGeneratedSourceDirectory`; composable `GreetingScreen(text: String)`.

- [ ] **Step 1: Generate the wrapper** with Gradle 9.4.1: `gradle wrapper --gradle-version 9.4.1 --gradle-distribution-sha256-sum 2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb`. If the checksum is rejected, re-read it from `services.gradle.org` with redirects followed; do not remove the check.

- [ ] **Step 2: Write the failing UI test**

```kotlin
@get:Rule val rule = createAndroidComposeRule<MainActivity>()

@Test fun showsTextFromRust() {
    rule.onNodeWithText("Annie core 0.1.0 ready").assertIsDisplayed()
}
```

- [ ] **Step 3: Write the app and build files.** Versions from Tech Stack; plugins `com.android.application` and `org.jetbrains.kotlin.plugin.compose` 2.2.10 (no `kotlin-android`); dependency `net.java.dev.jna:jna:5.19.1@aar`; `ndkVersion = "27.1.12297006"`. `MainActivity` shows `GreetingScreen(greeting(""))` in a Material 3 theme that follows system light/dark.

- [ ] **Step 4: Write the two Gradle tasks.** `CargoNdkTask` runs the Task 2 Step 6 command with `-o outputDir`. `UniffiBindgenTask` runs `cargo run --features cli --bin uniffi-bindgen -- generate --language kotlin --out-dir <outputDir> <path to libannie_core.so>`. Declare `mobile/core/src`, `Cargo.toml`, `Cargo.lock` and `.cargo/config.toml` as inputs. Pass paths as separate arguments, never a joined command string.

- [ ] **Step 5: Run** `./gradlew :app:connectedDebugAndroidTest` from `mobile/android`. Expected: 1 test passed on the phone. If Gradle reports that a Compose library needs a newer plugin or SDK, step the BOM back one release and record why in the commit.

- [ ] **Step 6: Prove the bindings are not stale.** Change `ready` to `awake` in `lib.rs`, rerun Step 5, expect FAIL on the missing text; restore it, rerun, expect PASS.

- [ ] **Step 7: Commit** — `git commit -m "feat(mobile): Compose app showing text from the Rust core"`

### Task 4: Release build and baseline

**Files:**
- Modify: `mobile/android/app/build.gradle.kts`
- Create: `mobile/android/app/proguard-rules.pro`, `docs/mobile/baseline.md`

**Interfaces:**
- Consumes: the app from Task 3.
- Produces: `docs/mobile/baseline.md`, the numbers later slices compare against.

- [ ] **Step 1: Configure `release`** with `isMinifyEnabled = true`, signed with the debug key for now, and keep rules for `com.sun.jna.**` and `uniffi.**`.

- [ ] **Step 2: Install and launch** — `./gradlew :app:installRelease`, then `adb shell am force-stop dev.annie.app` and `adb shell am start -W -n dev.annie.app/.MainActivity`. Expected: the greeting is on screen and `adb logcat -d AndroidRuntime:E *:S` shows no crash.

- [ ] **Step 3: Measure** — repeat the force-stop and `am start -W` five times and take the median `TotalTime`; 10 seconds after a launch read `TOTAL PSS` from `adb shell dumpsys meminfo dev.annie.app`; note the APK size.

- [ ] **Step 4: Write `docs/mobile/baseline.md`** with date, phone model, Android version and the three numbers.

- [ ] **Step 5: Commit** — `git commit -m "docs(mobile): record Android baseline"` and open a PR for the branch.

---

## Decisions made while executing (2026-12-14)

- **No Visual Studio.** Its installer failed on a ~10 KB/s connection. Rust uses the GNU host toolchain instead, which brings its own linker.
- **Built-in views, not Compose, for step 1.** Compose libraries were not cached and would take hours to download. Step 1 only has to prove Rust runs on the phone, so the screen is a platform `TextView`. Compose moves to step 2.
- **Cached plugin versions.** AGP 8.10.1, Kotlin 2.2.21 and Gradle 8.11.1 instead of AGP 9.2.1 / Gradle 9.4.1, because they were already on this machine. Upgrade when the connection allows.
- **No buildSrc, no instrumentation test.** Both needed downloads. Rust tasks are plain `Exec` tasks in `app/build.gradle.kts`; the on-device check reads the screen with `adb` and `uiautomator dump` instead of a Compose UI test.
- **Phone first.** The emulator image is x86_64 and needs another Rust target download, so the first run is on the user's arm64 phone.
