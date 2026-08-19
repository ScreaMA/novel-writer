# Electron one-click pack script (Windows)
# Solves two environment issues:
#  1. electron-builder downloads winCodeSign/NSIS from GitHub (unreachable in CN) -> use npmmirror mirror + local cache
#  2. winCodeSign contains macOS symlinks; 7za fails to extract without admin rights -> wrapper excludes darwin dir
# Usage: powershell -ExecutionPolicy Bypass -File scripts/electron-pack.ps1 [--dir]
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# 1) Prepare mirror cache dir (auto-downloads toolkits on first run)
$toolsDir = Join-Path $root 'build-tools'
$binDir = Join-Path $toolsDir 'bin'
New-Item -ItemType Directory -Path $binDir -Force | Out-Null

# 2) 7za wrapper: auto-exclude darwin dir (macOS tools, not needed on Windows; symlinks fail without admin rights)
$wrapper = Join-Path $binDir '7za.cmd'
$real7za = Join-Path $root 'node_modules\7zip-bin\win\x64\7za.exe'
if (-not (Test-Path $wrapper)) {
  $content = "@echo off`r`n`"$real7za`" %* -xr!darwin`r`nexit /b %ERRORLEVEL%`r`n"
  [System.IO.File]::WriteAllText($wrapper, $content, [System.Text.Encoding]::ASCII)
}

# 3) Download required toolkits if missing
function Ensure-Tool($dir, $name) {
  $target = Join-Path $toolsDir "$dir\$name"
  if (Test-Path $target) { return }
  New-Item -ItemType Directory -Path (Join-Path $toolsDir $dir) -Force | Out-Null
  Write-Host "Downloading $name ..."
  curl.exe -s -L -o $target --max-time 300 "https://npmmirror.com/mirrors/electron-builder-binaries/$dir/$name"
  if (-not (Test-Path $target)) { throw "Download failed: $name" }
}
Ensure-Tool 'winCodeSign-2.6.0' 'winCodeSign-2.6.0.7z'
Ensure-Tool 'nsis-3.0.4.1' 'nsis-3.0.4.1.7z'
Ensure-Tool 'nsis-resources-3.4.1' 'nsis-resources-3.4.1.7z'

# 4) Start local file server for app-builder downloads
$serverJob = Start-Job -ScriptBlock {
  Set-Location $using:toolsDir
  python -m http.server 8787 --bind 127.0.0.1
}
Start-Sleep -Seconds 2

# 5) Set env vars and pack
$env:ELECTRON_BUILDER_BINARIES_MIRROR = 'http://127.0.0.1:8787/'
$env:ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/'
$env:npm_config_registry = 'https://registry.npmmirror.com'
$env:PATH = "$binDir;$env:PATH"

try {
  $mode = if ($args[0] -eq '--dir') { 'electron:pack' } else { 'electron:dist' }
  Write-Host ">>> Running: npm run $mode"
  npm.cmd run $mode
  if ($LASTEXITCODE -ne 0) { throw "Pack failed with exit code $LASTEXITCODE" }
  Write-Host '>>> Done! Artifacts are in release/'
} finally {
  Stop-Job $serverJob -ErrorAction SilentlyContinue
  Remove-Job $serverJob -Force -ErrorAction SilentlyContinue
}
