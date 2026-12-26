// AIO Client — gränssnittslogik.
// All tung logik (uppdateringskontroll, nedladdning, installation) körs i Rust
// via kommandona i src-tauri/src/lib.rs. Den här filen pratar bara med dem,
// plus en liten policyfil på GitHub som avgör om en uppdatering är nödvändig.

// Policyfilen i repo-roten. setup.ps1 byter ut alexanderjonsson813-wq/aio-client.
// Den innehåller minimumSupportedVersion: kör klienten en äldre version än så
// är uppdateringen nödvändig (t.ex. säkerhetsfix) och visas direkt som en
// popup som inte går att stänga förrän den är installerad.
const POLICY_URL =
  "https://raw.githubusercontent.com/alexanderjonsson813-wq/aio-client/main/update-policy.json";

const invoke = window.__TAURI__?.core?.invoke;
const listen = window.__TAURI__?.event?.listen;

const updateButton = document.getElementById("update-button");
const updateButtonText = document.getElementById("update-button-text");
const versionLabel = document.getElementById("version-label");
const settingsVersion = document.getElementById("settings-version");
const updateStatus = document.getElementById("update-status");
const checkButton = document.getElementById("check-update-button");

const modal = document.getElementById("update-modal");
const modalTitle = document.getElementById("update-modal-title");
const mandatoryBanner = document.getElementById("mandatory-banner");
const mandatoryMessage = document.getElementById("mandatory-message");
const modalVersion = document.getElementById("update-modal-version");
const modalNotes = document.getElementById("update-notes");
const progressWrap = document.getElementById("update-progress-wrap");
const progressBar = document.getElementById("update-progress-bar");
const progressText = document.getElementById("update-progress-text");
const modalError = document.getElementById("update-error");
const installButton = document.getElementById("update-install");
const retryButton = document.getElementById("update-retry");
const restartButton = document.getElementById("update-restart");
const cancelButton = document.getElementById("update-cancel");

let currentVersion = null;
let pendingUpdate = null; // sätts bara när en ny version faktiskt hittats
let mandatory = false; // true när currentVersion < minimumSupportedVersion
let mandatoryText = "";
let checking = false;
let mandatoryRetryTimer = null;

// ---------- Sidnavigation ----------
document.querySelectorAll(".nav-item").forEach((item) => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((i) => i.classList.remove("active"));
    document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
    item.classList.add("active");
    document.getElementById(`page-${item.dataset.page}`).classList.add("active");
  });
});

// ---------- Hjälpare ----------
function formatMb(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function setStatus(text) {
  updateStatus.textContent = text;
}

// Jämför versionsnummer som "0.1.0". Returnerar -1, 0 eller 1.
function compareVersions(a, b) {
  const pa = String(a).split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
  }
  return 0;
}

// ---------- Policy: är uppdateringen nödvändig? ----------
// Hämtas var 5:e minut så en kritisk uppdatering syns nästan direkt efter
// publicering, i stället för att vänta på nästa vanliga kontroll.
async function checkPolicy() {
  if (!currentVersion || POLICY_URL.includes("DITT-GITHUB-NAMN")) return;
  try {
    // Cache-bust så GitHubs CDN inte serverar en gammal kopia.
    const response = await fetch(`${POLICY_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return;
    const policy = await response.json();
    const minimum = policy.minimumSupportedVersion;
    if (!minimum) return;

    const wasMandatory = mandatory;
    mandatory = compareVersions(currentVersion, minimum) < 0;
    mandatoryText = policy.mandatoryMessage || "";

    if (mandatory && !wasMandatory) {
      // Nyss blivit nödvändig: kolla direkt efter själva uppdateringen
      // och visa popupen så fort den hittas.
      await checkForUpdate();
      showMandatoryPopup();
    }
  } catch {
    // Offline eller policyfilen saknas — vanlig uppdateringskontroll gäller.
  }
}

function showMandatoryPopup() {
  if (!mandatory) return;
  if (pendingUpdate) {
    openModal();
  } else {
    // Nödvändig version är markerad men releasen är inte nedladdningsbar än
    // (t.ex. bygget pågår). Visa popupen ändå och försök igen varje minut
    // tills uppdateringen går att installera.
    openModal({ waitingForRelease: true });
    if (!mandatoryRetryTimer) {
      mandatoryRetryTimer = setInterval(async () => {
        await checkForUpdate();
        if (pendingUpdate) {
          clearInterval(mandatoryRetryTimer);
          mandatoryRetryTimer = null;
          openModal();
        }
      }, 60 * 1000);
    }
  }
}

// ---------- Uppdateringskontroll ----------
// Kärnan i v1: knappen visas ENDAST när Rust svarar available=true,
// det vill säga när en nyare signerad version finns på GitHub Releases.
async function checkForUpdate({ manual = false } = {}) {
  if (!invoke) {
    setStatus("Förhandsvisning i webbläsare — uppdateringar fungerar bara i den installerade appen.");
    return;
  }
  if (checking) return;
  checking = true;
  if (manual) {
    checkButton.disabled = true;
    checkButton.textContent = "Söker…";
    setStatus("Söker efter uppdateringar…");
  }

  try {
    const info = await invoke("check_for_update");
    currentVersion = info.current_version;
    if (info.available) {
      pendingUpdate = info;
      updateButtonText.textContent = `Uppdatera till v${info.version}`;
      updateButton.hidden = false;
      setStatus(
        mandatory
          ? `Nödvändig uppdatering finns: v${info.version} (du har v${info.current_version}).`
          : `Ny version finns: v${info.version} (du har v${info.current_version}).`
      );
      if (mandatory && modal.hidden) showMandatoryPopup();
    } else {
      pendingUpdate = null;
      updateButton.hidden = true;
      setStatus(`Du har senaste versionen (v${info.current_version}).`);
    }
  } catch (error) {
    // Automatiska kontroller ska inte störa — felet syns bara under Inställningar.
    // Vanligaste orsaken i början: GitHub-adress eller publik nyckel är inte
    // ifyllda än i tauri.conf.json (se README, steg 2–3).
    setStatus(
      "Kunde inte nå uppdateringsservern. Kontrollera att GitHub-repo och publik nyckel " +
        "är ifyllda enligt README. (" + error + ")"
    );
  } finally {
    checking = false;
    checkButton.disabled = false;
    checkButton.textContent = "Sök efter uppdateringar";
  }
}

checkButton.addEventListener("click", async () => {
  await checkPolicy();
  await checkForUpdate({ manual: true });
  if (mandatory) showMandatoryPopup();
});

// ---------- Uppdateringsdialog ----------
function openModal({ waitingForRelease = false } = {}) {
  modalTitle.textContent = mandatory ? "Nödvändig uppdatering" : "Ny version finns";
  mandatoryBanner.hidden = !mandatory;
  if (mandatory && mandatoryText) mandatoryMessage.textContent = mandatoryText;

  if (waitingForRelease) {
    modalVersion.textContent = `Du kör v${currentVersion ?? "?"}. En nödvändig uppdatering publiceras just nu.`;
    modalNotes.textContent =
      "Uppdateringen är markerad som nödvändig men går inte att ladda ner än. " +
      "Appen försöker igen automatiskt varje minut — låt fönstret vara öppet.";
  } else if (pendingUpdate) {
    modalVersion.textContent = `v${pendingUpdate.current_version} → v${pendingUpdate.version}`;
    modalNotes.textContent = pendingUpdate.notes?.trim() || "Inga versionsnoteringar.";
  } else {
    return;
  }

  progressWrap.hidden = true;
  progressBar.style.width = "0%";
  modalError.hidden = true;
  installButton.hidden = waitingForRelease;
  installButton.disabled = false;
  retryButton.hidden = !waitingForRelease;
  restartButton.hidden = true;
  // Nödvändiga uppdateringar går inte att skjuta upp.
  cancelButton.hidden = mandatory;
  modal.hidden = false;
}

function closeModal() {
  if (mandatory) return; // popupen stängs först när uppdateringen är installerad
  modal.hidden = true;
}

updateButton.addEventListener("click", () => openModal());
cancelButton.addEventListener("click", closeModal);
modal.addEventListener("click", (event) => {
  if (event.target === modal) closeModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
});

retryButton.addEventListener("click", async () => {
  retryButton.disabled = true;
  await checkForUpdate();
  retryButton.disabled = false;
  if (pendingUpdate) openModal();
});

installButton.addEventListener("click", async () => {
  installButton.disabled = true;
  cancelButton.hidden = true;
  modalError.hidden = true;
  progressWrap.hidden = false;
  progressText.textContent = "Laddar ner…";

  try {
    // Rust skickar "update-progress"-event under nedladdningen.
    // På Windows kan installatören stänga appen själv — då startar den
    // om i nya versionen utan att den här koden hinner köras klart.
    await invoke("install_update");
    progressBar.style.width = "100%";
    progressText.textContent = "Installerat! Starta om för att använda nya versionen.";
    installButton.hidden = true;
    restartButton.hidden = false;
    updateButton.hidden = true;
    pendingUpdate = null;
    mandatory = false;
  } catch (error) {
    modalError.textContent =
      "Uppdateringen misslyckades: " + error + " Sök efter uppdateringar igen och försök på nytt.";
    modalError.hidden = false;
    installButton.disabled = false;
    cancelButton.hidden = mandatory;
    progressWrap.hidden = true;
    // Den förberedda uppdateringen förbrukades vid försöket — kolla igen
    // så att knappen fortfarande stämmer med verkligheten.
    await checkForUpdate();
    if (mandatory) showMandatoryPopup();
  }
});

restartButton.addEventListener("click", () => invoke("restart_app"));

// Nedladdningsförlopp från Rust
if (listen) {
  listen("update-progress", (event) => {
    const { downloaded, total } = event.payload;
    if (total) {
      const percent = Math.min(100, Math.round((downloaded / total) * 100));
      progressBar.style.width = `${percent}%`;
      progressText.textContent = `Laddar ner… ${percent}% (${formatMb(downloaded)} av ${formatMb(total)})`;
    } else {
      progressText.textContent = `Laddar ner… ${formatMb(downloaded)}`;
    }
  });
}

// ---------- Start ----------
(async () => {
  if (invoke) {
    try {
      const info = await invoke("get_app_info");
      currentVersion = info.version;
      versionLabel.textContent = `Version ${info.version}`;
      settingsVersion.textContent = info.version;
    } catch {
      versionLabel.textContent = "Version okänd";
    }
  } else {
    versionLabel.textContent = "Förhandsvisning";
    settingsVersion.textContent = "—";
  }

  // Kolla strax efter start. Policyfilen (nödvändiga uppdateringar) kollas
  // var 5:e minut, vanliga uppdateringar var 15:e minut och när fönstret
  // får fokus — så en ny version syns snabbt utan att användaren gör något.
  setTimeout(async () => {
    await checkPolicy();
    await checkForUpdate();
    if (mandatory) showMandatoryPopup();
  }, 2500);
  setInterval(checkPolicy, 5 * 60 * 1000);
  setInterval(() => checkForUpdate(), 15 * 60 * 1000);
  window.addEventListener("focus", () => {
    checkPolicy();
    checkForUpdate();
  });
})();
