use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, State};

#[cfg(desktop)]
use tauri_plugin_updater::{Update, UpdaterExt};

/// Information om appen som visas i gränssnittet.
#[derive(Serialize, Clone)]
struct AppInfo {
    name: String,
    version: String,
}

/// Resultatet av en uppdateringskontroll.
/// `available` är bara `true` när en nyare signerad version faktiskt finns —
/// det är den flaggan som styr om uppdateringsknappen visas i gränssnittet.
#[derive(Serialize, Clone)]
struct UpdateInfo {
    available: bool,
    current_version: String,
    version: Option<String>,
    notes: Option<String>,
    date: Option<String>,
}

/// Nedladdningsförlopp som skickas till gränssnittet som eventet "update-progress".
#[derive(Serialize, Clone)]
struct UpdateProgress {
    downloaded: u64,
    total: Option<u64>,
}

/// Den hittade uppdateringen sparas här mellan "kolla" och "installera",
/// så att användaren hinner läsa versionsnoteringarna innan installationen startar.
#[derive(Default)]
struct PendingUpdate {
    #[cfg(desktop)]
    inner: Mutex<Option<Update>>,
    #[cfg(not(desktop))]
    inner: Mutex<()>,
}

#[tauri::command]
fn get_app_info(app: AppHandle) -> AppInfo {
    let package = app.package_info();
    AppInfo {
        name: package.name.clone(),
        version: package.version.to_string(),
    }
}

/// Kollar GitHub Releases (adressen står i tauri.conf.json under plugins.updater)
/// efter en nyare version. Returnerar available=false om appen redan är senaste.
#[tauri::command]
async fn check_for_update(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
) -> Result<UpdateInfo, String> {
    let current_version = app.package_info().version.to_string();

    #[cfg(desktop)]
    {
        let updater = app.updater().map_err(|e| e.to_string())?;
        let found = updater.check().await.map_err(|e| e.to_string())?;

        match found {
            Some(update) => {
                let info = UpdateInfo {
                    available: true,
                    current_version,
                    version: Some(update.version.clone()),
                    notes: update.body.clone(),
                    date: update.date.map(|d| d.to_string()),
                };
                *pending.inner.lock().map_err(|e| e.to_string())? = Some(update);
                Ok(info)
            }
            None => {
                *pending.inner.lock().map_err(|e| e.to_string())? = None;
                Ok(UpdateInfo {
                    available: false,
                    current_version,
                    version: None,
                    notes: None,
                    date: None,
                })
            }
        }
    }

    #[cfg(not(desktop))]
    {
        let _ = pending;
        Err(
            "OTA-uppdateringar stöds bara på datorn. Mobilversionen uppdateras via appbutiken."
                .to_string(),
        )
    }
}

/// Laddar ner och installerar uppdateringen som check_for_update hittade.
/// Signaturen verifieras automatiskt mot den publika nyckeln i tauri.conf.json —
/// en uppdatering som inte är signerad med din privata nyckel installeras aldrig.
/// På Windows kan installatören stänga appen själv under installationen.
#[tauri::command]
async fn install_update(app: AppHandle, pending: State<'_, PendingUpdate>) -> Result<(), String> {
    #[cfg(desktop)]
    {
        // Ta ut uppdateringen ur tillståndet innan vi väntar på nedladdningen,
        // så att låset inte hålls under hela installationen.
        let update = pending
            .inner
            .lock()
            .map_err(|e| e.to_string())?
            .take()
            .ok_or_else(|| {
                "Ingen uppdatering är förberedd. Sök efter uppdateringar igen.".to_string()
            })?;

        let progress_app = app.clone();
        let downloaded = Mutex::new(0u64);

        update
            .download_and_install(
                move |chunk_length, content_length| {
                    let mut total_downloaded = downloaded.lock().unwrap();
                    *total_downloaded += chunk_length as u64;
                    let _ = progress_app.emit(
                        "update-progress",
                        UpdateProgress {
                            downloaded: *total_downloaded,
                            total: content_length,
                        },
                    );
                },
                || {},
            )
            .await
            .map_err(|e| e.to_string())?;

        Ok(())
    }

    #[cfg(not(desktop))]
    {
        let _ = (app, pending);
        Err("OTA-uppdateringar stöds bara på datorn.".to_string())
    }
}

/// Startar om appen, t.ex. efter en installerad uppdatering.
#[tauri::command]
fn restart_app(app: AppHandle) {
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(PendingUpdate::default())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            check_for_update,
            install_update,
            restart_app
        ])
        .run(tauri::generate_context!())
        .expect("fel vid start av AIO Client");
}
