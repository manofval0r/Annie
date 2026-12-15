// Plugins loaded from the buildscript classpath, the way this machine's cached Android projects do,
// so the first build needs almost no downloads.
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath("com.android.tools.build:gradle:8.10.1")
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.2.21")
        classpath("org.jetbrains.kotlin:compose-compiler-gradle-plugin:2.2.21")
        classpath("com.google.gms:google-services:4.6.0")
    }
}
