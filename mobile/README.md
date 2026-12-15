# Annie for Android

Native Android app: Kotlin screens over a Rust core (`core/`). Design: [docs/superpowers/specs/2026-12-14-annie-android-design.md](../docs/superpowers/specs/2026-12-14-annie-android-design.md). Clickable mockup and the cat engine: [docs/mobile/](../docs/mobile/).

```text
mobile/
  core/      Rust crate (annie-core), exported to Kotlin with UniFFI
  android/   Android app; Gradle builds core/ with cargo-ndk and generates the bindings
```

## What you need

| Tool | Version | Notes |
|---|---|---|
| Rust | 1.100.1, pinned in `rust-toolchain.toml` | GNU host toolchain: brings its own linker, so Visual Studio is not needed |
| Rust target | `aarch64-linux-android` | phones; add `x86_64-linux-android` for the emulator |
| cargo-ndk | 4.1.2 | `cargo install cargo-ndk --version 4.1.2 --locked` |
| Android Studio | any recent | provides the SDK, the JDK (`jbr`) and `adb` |
| Android NDK | 27.1.12297006 | SDK Manager → SDK Tools → NDK |

Install Rust without changing the default host of an existing setup:

```powershell
rustup-init -y --profile minimal --default-host x86_64-pc-windows-gnu --default-toolchain 1.100.1 --target aarch64-linux-android
```

## Build and run

From `mobile/android`, with the phone connected and USB debugging on:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat :app:installDebug
```

Gradle runs `cargoNdk` (Rust → `libannie_core.so`) and `uniffiBindgen` (Kotlin bindings) before compiling.

Rust tests: `cargo test` in `core/`. On Windows the GNU toolchain needs a working `dlltool` for host builds (the one rustup ships needs GNU `as`, which isn't installed). Gradle handles this itself; to run `cargo` by hand, copy the NDK's `llvm-dlltool.exe` to a folder on your `PATH` as `dlltool.exe` first:

```powershell
$tools = "$env:LOCALAPPDATA\annie-rust-setup\tools"; New-Item -ItemType Directory -Force $tools | Out-Null; Copy-Item "$env:LOCALAPPDATA\Android\Sdk\ndk\27.1.12297006\toolchains\llvm\prebuilt\windows-x86_64\bin\llvm-dlltool.exe" "$tools\dlltool.exe"; $env:Path = "$tools;$env:Path"
```

## Why these versions

The first build was set up on a very slow connection, so the Android plugin (8.10.1), Kotlin (2.2.21) and Gradle (8.11.1) are versions already in the local Gradle cache, and step 1 uses Android's built-in views instead of Compose. Moving to the latest plugin and to Compose is a later step that only needs a normal connection.
