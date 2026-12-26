# Markera en redan publicerad version som NODVANDIG (t.ex. sakerhetsfix).
# Alla klienter med aldre version far da en popup inom ~5 minuter som inte
# gar att stanga forran uppdateringen ar installerad.
#
# VIKTIG ORDNING: Publicera releasen forst (tagg + vantat pa Actions) och kor
# det har skriptet EFTERAT, annars pekar popupen pa en version som inte gar
# att ladda ner an.
#
# Exempel:  .\mark-critical.ps1 0.1.2 "Fixar ett sakerhetshal. Uppdatera direkt."

param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern("^\d+\.\d+\.\d+$")]
    [string]$Version,

    [Parameter(Mandatory = $false)]
    [string]$Message = "Den har versionen innehaller viktiga sakerhetsfixar och maste installeras."
)

$ErrorActionPreference = "Stop"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$policyPath = Join-Path $PSScriptRoot "update-policy.json"

$policy = [ordered]@{
    minimumSupportedVersion = $Version
    mandatoryMessage        = $Message
}
$json = $policy | ConvertTo-Json
[System.IO.File]::WriteAllText($policyPath, $json + "`n", $utf8NoBom)
Write-Host "update-policy.json: minimumSupportedVersion = $Version" -ForegroundColor Green

Push-Location $PSScriptRoot
git add update-policy.json
git commit -m "Markera v$Version som nodvandig uppdatering"
git push
$code = $LASTEXITCODE
Pop-Location

if ($code -ne 0) { throw "git push misslyckades - popupen aktiveras forst nar filen ar pushad." }

Write-Host ""
Write-Host "Klart. Klienter med aldre version an $Version far popupen inom ungefar 5 minuter" -ForegroundColor Cyan
Write-Host "(eller direkt nar appen startas / fonstret far fokus)."
