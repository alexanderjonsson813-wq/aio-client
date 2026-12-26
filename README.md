# AIO Client

En all-in-one-klient för spel: logga in med Steam, Epic Games m.fl., synka ditt
bibliotek, se vänner och deras aktivitet, och ring samtal likt Discord.
Windows först, telefon senare — byggd med **Tauri 2 + Rust**, så samma kodbas
kan bli Android/iOS-app längre fram.

## Vad v1 innehåller

- Klientskalet för Windows: Hem, Bibliotek, Vänner, Samtal, Konto, Inställningar
  (sidorna för bibliotek/vänner/samtal är platshållare tills v2–v4)
- **OTA-uppdateringar via GitHub Releases:** klienten kollar automatiskt vid
  start, var 15:e minut och när fönstret får fokus. Uppdateringsknappen i menyn
  är **dold** och visas bara när en nyare version faktiskt finns. Klick →
  versionsnoteringar → nedladdning med förlopp → installation → omstart.
- **Nödvändiga uppdateringar:** en version kan markeras som nödvändig (t.ex.
  säkerhetsfix). Klienten kollar policyfilen `update-policy.json` var 5:e minut,
  och alla med äldre version får då direkt en popup som inte går att stänga
  förrän uppdateringen är installerad. Se "Markera en version som nödvändig" nedan.
- Uppdateringar är **signerade**: klienten installerar bara versioner som är
  signerade med din privata nyckel.

Inloggning/bibliotek (v2), vänner/aktivitet (v3), röstsamtal (v4) och
mobilapp (v5) kommer i senare versioner.

---

## Kom igång (Windows, steg för steg)

### Förutsättningar

Installera dessa först om du inte redan har dem:

1. **Node.js LTS** — https://nodejs.org
2. **Rust** — https://rustup.rs (välj standardvalet, MSVC)
3. **Visual Studio Build Tools** med arbetsbelastningen "Desktop development with C++"
   — https://visualstudio.microsoft.com/visual-cpp-build-tools/
   (behövs för att kompilera Rust på Windows; GitHub Actions har det redan,
   så detta krävs bara för att köra appen lokalt hos dig)
4. **Git** — https://git-scm.com
5. Ett **GitHub-konto** — https://github.com

### Steg 1 — Packa upp och öppna projektet

Packa upp zip-filen, t.ex. till `C:\Users\alexander\aio-client`.
Öppna PowerShell i mappen: håll **Shift** + högerklicka i mappen →
"Öppna PowerShell-fönster här" (eller `cd` till mappen).

### Steg 2 — Kör setup-skriptet

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

Skriptet frågar efter ditt GitHub-användarnamn, fyller i uppdateringsadressen
i `src-tauri/tauri.conf.json`, skapar signeringsnyckeln i
`C:\Users\<du>\.tauri\aio-client.key` (du väljer ett lösenord till den) och
lägger in den **publika** nyckeln i konfigurationen.

> **Den privata nyckeln är viktigast av allt.** Säkerhetskopiera
> `aio-client.key` + lösenordet, t.ex. i en lösenordshanterare.
> Tappar du den kan redan installerade klienter aldrig uppdateras igen.
> Den ska aldrig committas till GitHub, delas eller klistras in i en chatt.

### Steg 3 — Skapa GitHub-repo och pusha

1. Gå till https://github.com/new
2. Repository name: `aio-client`, välj **Public** (uppdateringar fungerar inte
   från ett privat repo utan inloggning i klienten), skapa **utan** README/gitignore.
3. I PowerShell i projektmappen (byt ut `DITT-GITHUB-NAMN`):

```powershell
git init
git add -A
git commit -m "AIO Client v1: klientskal + OTA-uppdateringar"
git branch -M main
git remote add origin https://github.com/DITT-GITHUB-NAMN/aio-client.git
git push -u origin main
```

### Steg 4 — Lägg in signeringsnyckeln som GitHub-secrets

På GitHub: ditt repo → **Settings → Secrets and variables → Actions →
New repository secret**. Skapa två stycken:

| Namn | Värde |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | Hela innehållet i filen `C:\Users\<du>\.tauri\aio-client.key` |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Lösenordet du valde i steg 2 |

### Steg 5 — Första releasen (v0.1.0)

```powershell
git tag v0.1.0
git push origin v0.1.0
```

Nu bygger GitHub Actions Windows-installeraren åt dig (fliken **Actions** i
repot, tar några minuter). När det är klart finns releasen under **Releases**
med installeraren (`AIO Client_0.1.0_x64-setup.exe`) och `latest.json`.

Ladda ner installeraren och installera den. Windows SmartScreen kan varna
("Windows skyddade din dator") eftersom appen inte har ett betalt
kodsigneringscertifikat — klicka **Mer info → Kör ändå**. Det är normalt för
egna appar; uppdateringarnas signatur är en separat sak och fungerar ändå.

### Steg 6 — Testa att OTA-uppdateringen fungerar

1. Höj versionen och pusha en ny release:

```powershell
.\bump-version.ps1 0.1.1
git add -A
git commit -m "v0.1.1"
git tag v0.1.1
git push
git push origin v0.1.1
```

2. Vänta tills Actions-bygget är klart.
3. Öppna den installerade AIO Client. Inom några sekunder ska den pulserande
   knappen **"Uppdatera till v0.1.1"** dyka upp längst ner i menyn.
   (Syns den inte direkt: Inställningar → "Sök efter uppdateringar".)
4. Klicka på knappen → "Ladda ner och installera". Klienten uppdaterar sig
   själv och startar om i nya versionen. 🎉

Från och med nu är det så här varje ny version släpps: höj versionen,
committa, tagga, pusha — alla installerade klienter får uppdateringsknappen
inom 15 minuter (eller direkt vid start/fokus).

### Markera en version som nödvändig (säkerhetsfix)

Om en version innehåller viktiga säkerhetsfixar ska användarna inte kunna
skjuta upp den. Gör så här, **i den här ordningen**:

1. Släpp versionen som vanligt (steg 6) och vänta tills Actions-bygget är
   klart och releasen finns på GitHub.
2. Markera den som nödvändig:

```powershell
.\mark-critical.ps1 0.1.2 "Fixar ett säkerhetshål. Uppdatera direkt."
```

Skriptet sätter `minimumSupportedVersion` i `update-policy.json`, committar
och pushar. Inom ungefär 5 minuter (eller direkt när appen startas/får fokus)
får alla klienter med äldre version en popup som inte går att stänga förrän
uppdateringen är installerad. Meddelandet du skriver visas i popupen.

Det fungerar även för användare som hoppat över flera versioner: alla som kör
äldre än `minimumSupportedVersion` tvingas uppdatera, oavsett vilken version
som är senaste. Vill du ta bort kravet igen sätter du tillbaka värdet till en
äldre version i `update-policy.json` och pushar.

---

## Köra lokalt under utveckling

```powershell
npm install
npm run dev
```

Det öppnar klienten i ett fönster med din lokala kod. (Uppdateringsknappen
visas bara om en nyare version finns på GitHub än den i `tauri.conf.json`.)

Att bygga installeraren lokalt (`npm run build`) kräver att
`TAURI_SIGNING_PRIVATE_KEY` och `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` är satta
som miljövariabler, eftersom uppdateringsfilen måste signeras. Enklast är att
låta GitHub Actions bygga releaser, som i steg 5–6.

## Felsökning

**Uppdateringsknappen syns aldrig**
- Är releasen publicerad (inte utkast/draft)? Klienten ser bara publicerade releaser.
- Är versionen på GitHub högre än den installerade? Samma version = ingen knapp, det är meningen.
- Är repot publikt och stämmer adressen i `src-tauri/tauri.conf.json` under `plugins.updater.endpoints`?
- Kolla status under Inställningar i appen — där står vad kontrollen svarade.

**"Signature verification failed" vid installation**
Den publika nyckeln i `tauri.conf.json` matchar inte den privata nyckeln i
GitHub-secrets. De måste vara ett par från samma `setup.ps1`-körning.
Byter du nyckel måste alla installera om appen manuellt en gång.

**Actions-bygget failar**
- Saknas secretsen från steg 4? Utan dem kan uppdateringsfilen inte signeras.
- Klicka på det röda bygget under Actions och läs sista stegets logg.

**Popup om nödvändig uppdatering, men nedladdningen startar inte**
Releasen är markerad som nödvändig innan den går att ladda ner (bygget pågår
eller misslyckades). Klienten försöker igen varje minut. Kontrollera Actions —
och markera alltid först *efter* att releasen är publicerad.

**SmartScreen varnar vid installation**
Normalt utan betalt kodsigneringscertifikat. "Mer info → Kör ändå".
OTA-uppdateringar inifrån appen påverkas inte av detta.

## Filstruktur

```
aio-client/
├─ src/                  Gränssnittet (HTML/CSS/JS)
│  ├─ index.html
│  ├─ styles.css
│  └─ main.js            Sidnavigation + uppdateringsknappens logik
├─ src-tauri/            Rust-kärnan
│  ├─ src/lib.rs         Uppdateringskommandon (kolla/ladda ner/installera)
│  ├─ tauri.conf.json    Appinställningar + uppdateringsadress + publik nyckel
│  ├─ capabilities/      Behörigheter (uppdateraren bara på desktop)
│  └─ icons/
├─ .github/workflows/
│  └─ release.yml        Bygger + signerar + publicerar vid ny tagg
├─ update-policy.json    Lägsta tillåtna version (nödvändiga uppdateringar)
├─ setup.ps1             Engångs-setup (GitHub-namn + nyckel)
├─ bump-version.ps1      Höjer versionsnumret i alla filer
└─ mark-critical.ps1     Markerar en version som nödvändig + pushar
```

## Planen framåt — och ärliga begränsningar

- **v2 Steam + Epic:** Steam-inloggning via OpenID och bibliotek/vänner via
  Steam Web API (API-nyckeln måste ligga på en liten server, inte i klienten;
  privata profiler visar mindre). Epic-bibliotek går via ett inofficiellt
  Rust-bibliotek (`egs_api`) — fungerar, men kan gå sönder om Epic ändrar sitt API.
- **v3 Vänner/aktivitet:** slår ihop vänner från alla plattformar.
- **v4 Röstsamtal:** kräver eget AIO-konto + server för röst (WebRTC, t.ex.
  LiveKit). Steam/Epic-vänner syns i listan men kan bara ringas om de också
  har AIO Client.
- **v5 Mobil:** Tauri kan bygga Android/iOS från samma kodbas. OTA-uppdateraren
  fungerar bara på dator, så mobilen uppdateras via appbutik/APK.
