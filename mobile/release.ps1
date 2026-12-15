# Builds a signed release and the file the app reads to find it.
#
#   mobile\release.ps1 -Notes "What changed, in a sentence"
#
# Results go to <main project folder>\local\releases\<version>, which git ignores. Nothing is published.
param([Parameter(Mandatory)][string]$Notes, [string]$Abis = "arm64-v8a", [string]$BaseUrl = "https://github.com/manofval0r/Annie/releases/latest/download", [string[]]$GradleArgs = @())
$ErrorActionPreference = "Stop"
$main = Split-Path (git -C $PSScriptRoot rev-parse --path-format=absolute --git-common-dir)
$signing = Join-Path $main "local\signing\signing.properties"
if (-not (Test-Path $signing)) { throw "No signing key at $signing. Updates must be signed with the same key every time, so restore it from your backup." }
if (-not $env:JAVA_HOME) { $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr" }

Push-Location (Join-Path $PSScriptRoot "android")
try {
    $ErrorActionPreference = "Continue" # Gradle writes notes to stderr
    & .\gradlew.bat :app:assembleRelease --console=plain "-PannieSigning=$signing" "-Pabis=$Abis" @GradleArgs
    if ($LASTEXITCODE) { throw "The build failed." }
    $ErrorActionPreference = "Stop"
    $out = "app\build\outputs\apk\release"
    $info = (Get-Content "$out\output-metadata.json" -Raw | ConvertFrom-Json).elements[0]
    $dir = Join-Path $main "local\releases\$($info.versionName)-$($info.versionCode)"
    New-Item -ItemType Directory -Force $dir | Out-Null
    Copy-Item "$out\app-release.apk" "$dir\annie.apk"
    $json = [ordered]@{
        versionCode = $info.versionCode; versionName = $info.versionName; notes = $Notes
        url = "$BaseUrl/annie.apk"; sha256 = (Get-FileHash "$dir\annie.apk" -Algorithm SHA256).Hash.ToLower()
    } | ConvertTo-Json
    [IO.File]::WriteAllText("$dir\latest.json", $json) # UTF-8 without a byte order mark
    Get-ChildItem $dir | Select-Object FullName, Length
} finally { Pop-Location }
