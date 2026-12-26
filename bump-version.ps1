# HoJ versionsnumret i alla tre filer som maste stamma overens.
# Exempel:  .\bump-version.ps1 0.2.0
# Pusha sedan taggen:  git tag v0.2.0 ; git push origin v0.2.0

param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern("^\d+\.\d+\.\d+$")]
    [string]$Version
)

$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

$files = @(
    (Join-Path $PSScriptRoot "package.json"),
    (Join-Path $PSScriptRoot "src-tauri\tauri.conf.json"),
    (Join-Path $PSScriptRoot "src-tauri\Cargo.toml")
)

foreach ($file in $files) {
    $text = [System.IO.File]::ReadAllText($file)
    # Byt bara FORSTA versionsnumret i filen (projektets egen version).
    $pattern = '("version"\s*:\s*")\d+\.\d+\.\d+(")'
    if ($file -like "*.toml") {
        $pattern = '(?m)^(version\s*=\s*")\d+\.\d+\.\d+(")'
    }
    $regex = [regex]$pattern
    if (-not $regex.IsMatch($text)) { throw "Hittade inget versionsnummer i $file" }
    $text = $regex.Replace($text, "`${1}$Version`${2}", 1)
    [System.IO.File]::WriteAllText($file, $text, $utf8NoBom)
    Write-Host "Uppdaterad: $file" -ForegroundColor Green
}

Write-Host ""
Write-Host "Versionen ar nu $Version. Nasta steg:"
Write-Host "  git add -A"
Write-Host "  git commit -m `"v$Version`""
Write-Host "  git tag v$Version"
Write-Host "  git push ; git push origin v$Version"
