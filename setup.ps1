# AIO Client - engangs-setup pa Windows.
# Kor i PowerShell fran projektmappen:  .\setup.ps1
# Skriptet fyller i ditt GitHub-namn i tauri.conf.json, skapar signeringsnyckeln
# for uppdateringar (om den inte redan finns) och lagger in den PUBLika nyckeln.
# Den privata nyckeln skrivs aldrig ut och ska aldrig committas eller delas.

$ErrorActionPreference = "Stop"
$confPath = Join-Path $PSScriptRoot "src-tauri\tauri.conf.json"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Save-Conf($text) {
    [System.IO.File]::WriteAllText($confPath, $text, $utf8NoBom)
}

$conf = [System.IO.File]::ReadAllText($confPath)

Write-Host "=== AIO Client setup ===" -ForegroundColor Cyan
Write-Host ""

# --- 1. GitHub-namn och repo ---
if ($conf -match "DITT-GITHUB-NAMN") {
    $githubUser = Read-Host "Ditt GitHub-anvandarnamn"
    $repo = Read-Host "Repo-namn [aio-client]"
    if ([string]::IsNullOrWhiteSpace($repo)) { $repo = "aio-client" }
    $conf = $conf.Replace("DITT-GITHUB-NAMN/aio-client", "$githubUser/$repo")
    Save-Conf $conf
    # Samma adress finns i src/main.js (policyfilen for nodvandiga uppdateringar).
    $mainJsPath = Join-Path $PSScriptRoot "src\main.js"
    $mainJs = [System.IO.File]::ReadAllText($mainJsPath)
    $mainJs = $mainJs.Replace("DITT-GITHUB-NAMN/aio-client", "$githubUser/$repo")
    [System.IO.File]::WriteAllText($mainJsPath, $mainJs, $utf8NoBom)
    Write-Host "Uppdateringsadressen ar nu: https://github.com/$githubUser/$repo/releases/latest/download/latest.json" -ForegroundColor Green
} else {
    Write-Host "GitHub-adressen ar redan ifylld i tauri.conf.json." -ForegroundColor Green
}

# --- 2. Signeringsnyckel ---
$keyDir = Join-Path $HOME ".tauri"
$keyPath = Join-Path $keyDir "aio-client.key"
$pubPath = "$keyPath.pub"

if ($conf -match "BYT-UT-MED-DIN-PUBLIKA-NYCKEL") {
    if (-not (Test-Path $pubPath)) {
        Write-Host ""
        Write-Host "Nu skapas signeringsnyckeln for uppdateringar." -ForegroundColor Cyan
        Write-Host "Du far valja ett losenord till nyckeln - kom ihag det, det behovs i GitHub-secrets."
        Write-Host "Installerar verktyg forst (npm install)..."
        Push-Location $PSScriptRoot
        npm install
        if ($LASTEXITCODE -ne 0) { Pop-Location; throw "npm install misslyckades. Ar Node.js installerat?" }
        if (-not (Test-Path $keyDir)) { New-Item -ItemType Directory -Path $keyDir | Out-Null }
        npx tauri signer generate -w $keyPath
        $code = $LASTEXITCODE
        Pop-Location
        if ($code -ne 0) { throw "Kunde inte skapa nyckeln." }
    }
    $pubKey = ([System.IO.File]::ReadAllText($pubPath)).Trim()
    $conf = [System.IO.File]::ReadAllText($confPath)
    $conf = $conf.Replace("BYT-UT-MED-DIN-PUBLIKA-NYCKEL", $pubKey)
    Save-Conf $conf
    Write-Host "Publika nyckeln ar inlagd i tauri.conf.json." -ForegroundColor Green
} else {
    Write-Host "Publika nyckeln ar redan ifylld i tauri.conf.json." -ForegroundColor Green
}

Write-Host ""
Write-Host "=== Klart! Nasta steg (se README for detaljer) ===" -ForegroundColor Cyan
Write-Host "1. Skapa ett PUBLIKT GitHub-repo och pusha projektet dit."
Write-Host "2. Lagg in tva secrets i repot (Settings > Secrets and variables > Actions):"
Write-Host "   - TAURI_SIGNING_PRIVATE_KEY  = innehallet i filen $keyPath"
Write-Host "   - TAURI_SIGNING_PRIVATE_KEY_PASSWORD = losenordet du valde"
Write-Host "3. Sakerhetskopiera $keyPath + losenordet (t.ex. i en losenordshanterare)."
Write-Host "   Tappar du den privata nyckeln kan installerade klienter aldrig uppdateras igen."
Write-Host "4. Skapa forsta releasen: git tag v0.1.0  och  git push origin v0.1.0"
Write-Host ""
Write-Host "VIKTIGT: Den privata nyckeln ska aldrig committas, delas eller klistras in i en chatt." -ForegroundColor Yellow
