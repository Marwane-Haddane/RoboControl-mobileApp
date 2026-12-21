$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$signing = Join-Path $env:USERPROFILE '.robocontol-signing'
$key = Join-Path $signing 'upload.p12'
$secret = Join-Path $signing 'password.dpapi'
if (!(Test-Path -LiteralPath $key) -or !(Test-Path -LiteralPath $secret)) {
    throw 'The RoboContol upload key or its Windows-protected password is missing.'
}
$secure = Get-Content -LiteralPath $secret | ConvertTo-SecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $env:ROBO_UPLOAD_KEYSTORE = $key
    $env:ROBO_UPLOAD_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    Push-Location -LiteralPath $root
    try {
        & npm.cmd run check:runtime
        if ($LASTEXITCODE -ne 0) { throw 'Runtime check failed.' }
        & npm.cmd run build:android-ui
        if ($LASTEXITCODE -ne 0) { throw 'Android UI build failed.' }
        Push-Location -LiteralPath (Join-Path $root 'android')
        try {
            & .\gradlew.bat bundleRelease assembleRelease assembleDebug lintRelease
            if ($LASTEXITCODE -ne 0) { throw 'Android release build failed.' }
        } finally { Pop-Location }
        $out = Join-Path $root 'releases/play'
        New-Item -ItemType Directory -Force -Path $out | Out-Null
        Copy-Item -LiteralPath (Join-Path $root 'android/app/build/outputs/bundle/release/app-release.aab') -Destination (Join-Path $out 'RoboContol-2.1.4-upload.aab') -Force
        Copy-Item -LiteralPath (Join-Path $root 'android/app/build/outputs/apk/release/app-release.apk') -Destination (Join-Path $out 'RoboContol-2.1.4-signed.apk') -Force
        Copy-Item -LiteralPath (Join-Path $root 'android/app/build/outputs/apk/debug/app-debug.apk') -Destination (Join-Path $root 'releases/RoboContol-2.1.4-android-debug.apk') -Force
    } finally { Pop-Location }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    Remove-Item Env:ROBO_UPLOAD_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:ROBO_UPLOAD_KEYSTORE -ErrorAction SilentlyContinue
}
