use std::{
    env, fs, io,
    io::Read,
    os::windows::{
        fs::OpenOptionsExt,
        io::{AsRawHandle, FromRawHandle, OwnedHandle},
        process::CommandExt,
    },
    path::{Path, PathBuf},
    process::Command,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    thread,
    time::{Duration, Instant, SystemTime},
};

use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use serde_json::{json, Value};
use tauri::{ipc::Channel, AppHandle, Manager};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};
use windows_sys::Win32::{
    Foundation::WAIT_OBJECT_0,
    System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE},
};

pub(crate) const HELPER_FLAG: &str = "--mirutl-update-helper";
const UPDATED_FLAG: &str = "--mirutl-updated=";
const STAGING_PREFIX: &str = "mirutl-update-";
const PACKAGE: &str = "MiruTL-setup.exe";
const HELPER: &str = "MiruTL-Update.exe";
const STATUS: &str = "install-stage";
const STAGED_FILES: [&str; 5] = [PACKAGE, "setup.sig", STATUS, "ready", "handoff"];

#[derive(Default)]
pub(crate) struct UpdateGate(pub(crate) AtomicBool);

struct UpdateGuard<'a>(&'a AtomicBool);

impl Drop for UpdateGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}

#[tauri::command]
pub(crate) async fn install_mirutl_update(
    app: AppHandle,
    version: String,
    lang: String,
    theme: String,
    progress: Channel<Value>,
) -> Result<(), String> {
    if !super::updater_ready(app.clone()) {
        return Err("Signed updates are not configured for this installation.".into());
    }
    let gate = app.state::<UpdateGate>();
    if gate.0.swap(true, Ordering::AcqRel) {
        return Err("An update is already in progress.".into());
    }
    let guard = UpdateGuard(&gate.0);
    let _ = progress.send(json!({ "phase": "connecting" }));
    let mut update = app
        .updater_builder()
        .timeout(Duration::from_secs(12))
        .configure_client(|client| {
            client
                .connect_timeout(Duration::from_secs(15))
                .read_timeout(Duration::from_secs(75))
        })
        .build()
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())?
        .filter(|update| update.version == version && update.download_url.path().ends_with(".exe"))
        .ok_or_else(|| {
            "The signed Windows installer is unavailable for this version.".to_owned()
        })?;

    let full_url = update.download_url.clone();
    let full_signature = update.signature.clone();
    let runtime = installed_runtime_id(&app);
    let use_app_only = choose_app_only(&mut update, runtime.as_deref());
    let bytes = match download_package(&update, &progress).await {
        Err(_) if use_app_only => {
            let _ = progress.send(json!({ "phase": "fallback" }));
            update.download_url = full_url;
            update.signature = full_signature;
            download_package(&update, &progress).await?
        }
        result => result?,
    };

    let _ = progress.send(json!({ "phase": "preparing" }));
    let progress_app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        prepare_helper(
            &progress_app,
            &update.version,
            &update.signature,
            &lang,
            &theme,
            bytes,
        )
    })
    .await
    .map_err(|error| error.to_string())?
    .map_err(|error| error.to_string())?;
    std::mem::forget(guard);
    app.exit(0);
    Ok(())
}

fn choose_app_only(update: &mut Update, runtime: Option<&str>) -> bool {
    let asset = &update.raw_json["app_only"]["windows-x86_64"];
    let Some(runtime) = runtime else { return false };
    if asset["runtime_id"].as_str() != Some(runtime) {
        return false;
    }
    let Some(signature) = asset["signature"]
        .as_str()
        .filter(|value| !value.is_empty())
    else {
        return false;
    };
    let Ok(url) = update
        .download_url
        .join(&format!("MiruTL-Studio_{}_x64-update.exe", update.version))
    else {
        return false;
    };
    if url.scheme() != "https" || asset["url"].as_str() != Some(url.as_str()) {
        return false;
    }
    update.download_url = url;
    update.signature = signature.to_owned();
    true
}

fn installed_runtime_id(app: &AppHandle) -> Option<String> {
    let payload = env::current_exe().ok()?.parent()?.join("backend");
    let marker = fs::read_to_string(payload.join("runtime-id.txt")).ok()?;
    let id = marker.trim();
    if id.len() != 64
        || !id.bytes().all(|byte| byte.is_ascii_hexdigit())
        || !payload.join("python/python.exe").is_file()
        || !payload.join("python/python312.dll").is_file()
        || !payload.join("python/Lib/site-packages").is_dir()
        || !payload.join("fonts").is_dir()
    {
        return None;
    }
    let manifest: Value =
        serde_json::from_reader(fs::File::open(payload.join("installer/models.json")).ok()?)
            .ok()?;
    let models = app.path().app_local_data_dir().ok()?.join("models");
    let model_matches = |relative: &str, size: Option<u64>| -> bool {
        let relative = Path::new(relative);
        relative
            .components()
            .all(|part| matches!(part, std::path::Component::Normal(_)))
            && fs::metadata(models.join(relative))
                .is_ok_and(|file| file.is_file() && size.is_none_or(|size| size == file.len()))
    };
    for record in manifest["downloads"].as_array()? {
        for file in record["files"].as_array()? {
            if !model_matches(file["path"].as_str()?, Some(file["size"].as_u64()?)) {
                return None;
            }
        }
    }
    for (reference, _) in manifest["refs"].as_object()? {
        if !model_matches(reference, None) {
            return None;
        }
    }
    Some(id.to_owned())
}

async fn download_package(update: &Update, progress: &Channel<Value>) -> Result<Vec<u8>, String> {
    let mut received = 0_u64;
    let mut last_report = None;
    let bytes = update
        .download(
            |chunk, total| {
                received += chunk as u64;
                if last_report
                    .is_none_or(|time: Instant| time.elapsed() >= Duration::from_millis(100))
                    || total == Some(received)
                {
                    last_report = Some(Instant::now());
                    let _ = progress.send(
                        json!({ "phase": "downloading", "received": received, "total": total }),
                    );
                }
            },
            || {
                let _ = progress.send(json!({ "phase": "verifying" }));
            },
        )
        .await
        .map_err(|error| match error {
            UpdaterError::Reqwest(error) if error.is_timeout() => {
                "The update server took too long to respond or stopped sending data.".into()
            }
            error => error.to_string(),
        })?;
    if !bytes.starts_with(b"MZ") {
        return Err("The signed package is not a Windows executable.".into());
    }

    Ok(bytes)
}

fn prepare_helper(
    app: &AppHandle,
    version: &str,
    signature: &str,
    lang: &str,
    theme: &str,
    bytes: Vec<u8>,
) -> io::Result<()> {
    let staging = app
        .path()
        .app_cache_dir()
        .map_err(io::Error::other)?
        .join("updates");
    fs::create_dir_all(&staging)?;
    prune_staging(&staging);
    let stage = tempfile::Builder::new()
        .prefix(STAGING_PREFIX)
        .tempdir_in(staging)?;
    let installed = env::current_exe()?;
    let helper = stage.path().join(HELPER);
    fs::copy(&installed, &helper)?;
    fs::write(stage.path().join(PACKAGE), bytes)?;
    fs::write(stage.path().join("setup.sig"), signature)?;

    let mut child = Command::new(&helper)
        .arg(HELPER_FLAG)
        .arg(std::process::id().to_string())
        .arg(&installed)
        .arg(version)
        .arg(lang)
        .arg(theme)
        .spawn()?;
    let deadline = Instant::now() + Duration::from_secs(30);
    let result = loop {
        if stage.path().join("ready").is_file() {
            break fs::write(stage.path().join("handoff"), []);
        }
        match child.try_wait() {
            Ok(Some(_)) => break Err(io::Error::other("The update window closed during startup.")),
            Err(error) => break Err(error),
            _ if Instant::now() >= deadline => {
                break Err(io::Error::other("The update window did not start."))
            }
            _ => thread::sleep(Duration::from_millis(80)),
        }
    };
    if result.is_err() {
        let _ = child.kill();
        let _ = child.wait();
    } else {
        let _ = stage.keep();
    }
    result
}

fn prune_staging(staging: &Path) {
    let Ok(staging) = staging.canonicalize() else {
        return;
    };
    let Ok(entries) = fs::read_dir(&staging) else {
        return;
    };
    for entry in entries.flatten() {
        let stale = entry
            .metadata()
            .ok()
            .and_then(|metadata| metadata.modified().ok())
            .and_then(|modified| SystemTime::now().duration_since(modified).ok())
            .is_some_and(|age| age > Duration::from_secs(2 * 24 * 60 * 60));
        if stale
            && entry
                .file_name()
                .to_string_lossy()
                .starts_with(STAGING_PREFIX)
            && entry
                .file_type()
                .is_ok_and(|kind| kind.is_dir() && !kind.is_symlink())
        {
            if let Ok(path) = entry.path().canonicalize() {
                if path.parent() == Some(staging.as_path()) {
                    for name in STAGED_FILES.into_iter().chain([HELPER]) {
                        let _ = fs::remove_file(path.join(name));
                    }
                    let _ = fs::remove_dir(path);
                }
            }
        }
    }
}

struct HelperState {
    stage: PathBuf,
    version: String,
    lang: String,
    theme: String,
    ready: AtomicBool,
    status: Mutex<Value>,
}

fn set_status(app: &AppHandle, status: Value) {
    let state = app.state::<HelperState>();
    if let Ok(mut current) = state.status.lock() {
        *current = status;
    };
}

#[tauri::command]
fn mirutl_update_helper_state(state: tauri::State<'_, HelperState>) -> Result<Value, String> {
    if !state.ready.swap(true, Ordering::AcqRel) {
        if let Err(error) = fs::write(state.stage.join("ready"), []) {
            state.ready.store(false, Ordering::Release);
            return Err(error.to_string());
        }
    }
    Ok(json!({
        "version": state.version, "lang": state.lang, "theme": state.theme,
        "progress": *state.status.lock().map_err(|error| error.to_string())?,
    }))
}

#[tauri::command]
fn close_mirutl_update_helper(app: AppHandle) {
    if helper_finished(&app) {
        app.exit(0);
    }
}

fn helper_finished(app: &AppHandle) -> bool {
    let state = app.state::<HelperState>();
    state
        .status
        .lock()
        .is_ok_and(|value| matches!(value["phase"].as_str(), Some("complete" | "failed")))
}

pub(crate) fn run_helper() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = env::args_os().skip(2);
    let parent_pid: u32 = args
        .next()
        .ok_or("Missing update process")?
        .to_string_lossy()
        .parse()?;
    let installed = PathBuf::from(args.next().ok_or("Missing installation path")?);
    let version = args
        .next()
        .ok_or("Missing update version")?
        .to_string_lossy()
        .into_owned();
    let lang = if args.next().as_deref() == Some(std::ffi::OsStr::new("id")) {
        "id"
    } else {
        "en"
    };
    let theme = if args.next().as_deref() == Some(std::ffi::OsStr::new("dark")) {
        "dark"
    } else {
        "light"
    };
    let stage = env::current_exe()?
        .parent()
        .ok_or("Missing staging path")?
        .to_path_buf();
    if !stage
        .file_name()
        .is_some_and(|name| name.to_string_lossy().starts_with(STAGING_PREFIX))
        || !installed.with_file_name("uninstall.exe").is_file()
    {
        return Err("Invalid update staging or installation path.".into());
    }
    let parent = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, 0, parent_pid) };
    if parent.is_null() {
        return Err(io::Error::last_os_error().into());
    }
    let parent = unsafe { OwnedHandle::from_raw_handle(parent) };
    let title = if lang == "id" {
        "Pembaruan MiruTL Studio"
    } else {
        "MiruTL Studio Update"
    };

    tauri::Builder::default()
        .manage(HelperState {
            stage: stage.clone(),
            version: version.clone(),
            lang: lang.into(),
            theme: theme.into(),
            ready: AtomicBool::new(false),
            status: Mutex::new(json!({ "phase": "preparing" })),
        })
        .invoke_handler(tauri::generate_handler![
            mirutl_update_helper_state,
            close_mirutl_update_helper
        ])
        .setup(move |app| {
            let page = if cfg!(debug_assertions) {
                "updating"
            } else {
                "updating.html"
            };
            let window = tauri::WebviewWindowBuilder::new(
                app,
                "update-progress",
                tauri::WebviewUrl::App(page.into()),
            )
            .data_directory(app.path().app_cache_dir()?.join("update-webview"))
            .title(title)
            .inner_size(660.0, 530.0)
            .center()
            .resizable(false)
            .build()?;
            let handle = app.handle().clone();
            window.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    if !helper_finished(&handle) {
                        api.prevent_close();
                    }
                }
            });
            let handle = app.handle().clone();
            thread::spawn(move || {
                let outcome = install_in_background(&handle, &stage, &installed, &version, parent);
                if let Err(error) = outcome {
                    set_status(
                        &handle,
                        json!({ "phase": "failed", "detail": error.to_string() }),
                    );
                }
                for name in STAGED_FILES {
                    let _ = fs::remove_file(stage.join(name));
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())?;
    Ok(())
}

fn install_in_background(
    app: &AppHandle,
    stage: &Path,
    installed: &Path,
    version: &str,
    parent: OwnedHandle,
) -> Result<(), Box<dyn std::error::Error>> {
    if unsafe { WaitForSingleObject(parent.as_raw_handle(), 45_000) } != WAIT_OBJECT_0
        || !stage.join("handoff").is_file()
    {
        return Err("MiruTL did not finish closing for the update.".into());
    }
    let installer = stage.join(PACKAGE);
    let mut package = fs::OpenOptions::new()
        .read(true)
        .share_mode(1)
        .open(&installer)?;
    set_status(app, json!({ "phase": "verifying" }));
    let key = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config["pubkey"].as_str())
        .ok_or("The updater public key is missing.")?;
    let key = PublicKey::decode(&String::from_utf8(STANDARD.decode(key)?)?)?;
    let signature = Signature::decode(&String::from_utf8(
        STANDARD.decode(fs::read_to_string(stage.join("setup.sig"))?.trim())?,
    )?)?;
    let mut verifier = key.verify_stream(&signature)?;
    let mut buffer = vec![0_u8; 1024 * 1024];
    loop {
        let size = package.read(&mut buffer)?;
        if size == 0 {
            break;
        }
        verifier.update(&buffer[..size]);
    }
    verifier.finalize()?;
    let signed_version = signature
        .trusted_comment()
        .split('\t')
        .find_map(|field| field.strip_prefix("version:"));
    if signed_version.map(|value| value.trim_start_matches('v')) != Some(version) {
        return Err("The package signature does not match the requested version.".into());
    }

    let destination = installed
        .parent()
        .ok_or("Missing installation directory.")?;
    let progress_path = stage.join(STATUS);
    let mut destination_argument = std::ffi::OsString::from("/D=");
    destination_argument.push(destination);
    let mut installer = Command::new(&installer)
        .args(["/S", "/UPDATE"])
        .raw_arg(destination_argument)
        .env("MIRUTL_UPDATE_STATUS", &progress_path)
        .spawn()?;
    set_status(app, json!({ "phase": "installing" }));
    let mut last_stage = String::new();
    let status = loop {
        if let Some(status) = installer.try_wait()? {
            break status;
        }
        if let Ok(contents) = fs::read_to_string(&progress_path) {
            let mut parts = contents.split_whitespace();
            if let Some(phase @ ("extracting" | "extracting_app" | "models" | "finishing")) =
                parts.next()
            {
                if contents != last_stage {
                    let model = parts.next().and_then(|value| value.parse::<usize>().ok());
                    let models = parts.next().and_then(|value| value.parse::<usize>().ok());
                    set_status(
                        app,
                        json!({ "phase": phase, "model": model, "models": models }),
                    );
                    last_stage = contents;
                }
            }
        }
        thread::sleep(Duration::from_millis(200));
    };
    if !status.success() {
        return Err(format!("Installer exit code: {}", status.code().unwrap_or(-1)).into());
    }
    set_status(app, json!({ "phase": "restarting" }));
    Command::new(installed)
        .arg(format!("{UPDATED_FLAG}{version}"))
        .spawn()?;
    set_status(app, json!({ "phase": "complete" }));
    Ok(())
}

#[tauri::command]
pub(crate) fn mirutl_completed_update(app: AppHandle) -> Option<String> {
    let version = app.package_info().version.to_string();
    env::args_os()
        .any(|arg| arg.to_str().and_then(|arg| arg.strip_prefix(UPDATED_FLAG)) == Some(&version))
        .then_some(version)
}
