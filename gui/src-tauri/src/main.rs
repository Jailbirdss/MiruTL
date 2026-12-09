#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{
    env, fs, io,
    net::TcpStream,
    path::PathBuf,
    process::{Child, Command},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};
#[cfg(windows)]
use tauri_plugin_updater::UpdaterExt;

struct Backend(Child);

impl Drop for Backend {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

fn project_root() -> io::Result<Option<PathBuf>> {
    if let Some(root) = env::var_os("MIRUTL_PROJECT_DIR") {
        return Ok(Some(PathBuf::from(root)));
    }
    let exe = env::current_exe()?;
    if exe.with_file_name("uninstall.exe").is_file() {
        return Ok(None);
    }
    Ok(exe
        .ancestors()
        .find(|p| p.join("server.py").is_file() && p.join("pipeline/core.py").is_file())
        .map(PathBuf::from))
}

fn backend_command(app: &AppHandle) -> Result<Command, Box<dyn std::error::Error>> {
    // Cargo output can still contain resources from an earlier installer build.
    if let Some(root) = project_root()? {
        let python = root.join(if cfg!(windows) {
            ".venv/Scripts/python.exe"
        } else {
            ".venv/bin/python"
        });
        if !python.is_file() {
            return Err(io::Error::new(
                io::ErrorKind::NotFound,
                "Set up the Python .venv in the MiruTL checkout.",
            )
            .into());
        }
        let mut command = Command::new(python);
        command
            .current_dir(root)
            .args(["-m", "uvicorn", "server:app"]);
        return Ok(command);
    }

    let payload = app.path().resource_dir()?.join("backend");
    let bundled_python = payload.join("python/python.exe");
    if bundled_python.is_file() {
        let data_dir = app.path().app_local_data_dir()?;
        let models = data_dir.join("models");
        let fonts = data_dir.join("fonts");
        fs::create_dir_all(&fonts)?;
        for entry in fs::read_dir(payload.join("fonts"))? {
            let font = entry?;
            let dest = fonts.join(font.file_name());
            if !dest.exists() {
                fs::copy(font.path(), dest)?;
            }
        }
        let mut command = Command::new(bundled_python);
        command
            .current_dir(&data_dir)
            .env("MIRUTL_DATA_DIR", &data_dir)
            .env("FORCE_CPU", "1")
            .env("HF_HUB_CACHE", models.join("huggingface"))
            .env("HF_HUB_OFFLINE", "1")
            .env("LAMA_MODEL", models.join("big-lama.pt"))
            .env("PADDLE_OCR_BASE_DIR", models.join("paddleocr"))
            .env("EASYOCR_MODULE_PATH", models.join("easyocr"))
            .args(["-I", "-B", "-m", "uvicorn", "server:app", "--app-dir"])
            .arg(payload.join("code"));
        return Ok(command);
    }

    Err(io::Error::new(
        io::ErrorKind::NotFound,
        "Run the MiruTL installer or set MIRUTL_PROJECT_DIR to your checkout.",
    )
    .into())
}

fn start_backend(app: &AppHandle) -> Result<Backend, Box<dyn std::error::Error>> {
    let address = ("127.0.0.1", 8000);
    if TcpStream::connect(address).is_ok() {
        return Err(io::Error::other(
            "Port 8000 is occupied. Close the existing server before starting MiruTL Studio.",
        )
        .into());
    }
    let mut command = backend_command(app)?;
    command
        .env("MIRUTL_DESKTOP", "1")
        .env("MIRUTL_GUI_PORT", "3005")
        .args(["--host", "127.0.0.1", "--port", "8000"]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
                                            // python.exe needs valid streams even when launched from a windowed executable.
        use std::process::Stdio;
        if !cfg!(debug_assertions) {
            command.stdout(Stdio::null()).stderr(Stdio::null());
        }
    }
    let mut backend = Backend(command.spawn()?);
    let start = Instant::now();
    loop {
        if let Some(status) = backend.0.try_wait()? {
            return Err(io::Error::other(format!(
                "Python backend exited during startup ({status})."
            ))
            .into());
        }
        if TcpStream::connect(address).is_ok() {
            return Ok(backend);
        }
        if start.elapsed() > Duration::from_secs(90) {
            return Err(io::Error::new(
                io::ErrorKind::TimedOut,
                "Python backend startup timed out.",
            )
            .into());
        }
        thread::sleep(Duration::from_millis(150));
    }
}

#[cfg(windows)]
fn open_external_url(url: &str) -> io::Result<()> {
    use std::ptr::null_mut;
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};

    let url: Vec<u16> = url.encode_utf16().chain(std::iter::once(0)).collect();
    // The URL stays alive for the call. Null parameters select the registered URL handler.
    let result = unsafe {
        ShellExecuteW(
            null_mut(),
            std::ptr::null(),
            url.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    if result as isize <= 32 {
        return Err(io::Error::other(format!(
            "ShellExecuteW failed ({})",
            result as isize
        )));
    }
    Ok(())
}

#[cfg(not(windows))]
fn open_external_url(url: &str) -> io::Result<()> {
    let opener = if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    Command::new(opener).arg(url).spawn().map(|_| ())
}

fn stop_backend(app: &AppHandle) {
    if let Ok(mut backend) = app.state::<Mutex<Option<Backend>>>().lock() {
        backend.take();
    }
}

#[tauri::command]
fn updater_ready(app: AppHandle) -> bool {
    cfg!(windows)
        && env::current_exe().is_ok_and(|exe| exe.with_file_name("uninstall.exe").is_file())
        && app
            .config()
            .plugins
            .0
            .get("updater")
            .and_then(|config| config.get("pubkey"))
            .and_then(|key| key.as_str())
            .is_some_and(|key| !key.trim().is_empty())
}

#[cfg(windows)]
#[tauri::command]
async fn check_mirutl_update(app: AppHandle) -> Result<Option<String>, String> {
    if !updater_ready(app.clone()) {
        return Ok(None);
    }
    let update = app
        .updater_builder()
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())?;
    Ok(update.map(|update| update.version))
}

#[cfg(windows)]
#[tauri::command]
async fn install_mirutl_update(app: AppHandle, version: String) -> Result<(), String> {
    if !updater_ready(app.clone()) {
        return Err("Signed updates are not configured for this installation.".into());
    }
    let before_exit = app.clone();
    let update = app
        .updater_builder()
        .timeout(Duration::from_secs(600))
        .on_before_exit(move || stop_backend(&before_exit))
        .build()
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())?
        .filter(|update| update.version == version)
        .ok_or_else(|| "The release changed. Check for updates again.".to_owned())?;

    if let Err(error) = update.download_and_install(|_, _| {}, || {}).await {
        if let Ok(mut backend) = app.state::<Mutex<Option<Backend>>>().lock() {
            if backend.is_none() {
                *backend =
                    Some(start_backend(&app).map_err(|restart| format!("{error}; {restart}"))?);
            }
        }
        return Err(error.to_string());
    }
    Ok(())
}

#[tauri::command]
fn device_ui_language() -> Option<&'static str> {
    #[cfg(windows)]
    {
        // The low ten bits of a LANGID contain the Windows primary language ID.
        let language = unsafe { windows_sys::Win32::Globalization::GetUserDefaultUILanguage() } & 0x03ff;
        Some(if language == 0x21 { "id" } else { "en" })
    }
    #[cfg(not(windows))]
    {
        None
    }
}

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        device_ui_language,
        updater_ready,
        check_mirutl_update,
        install_mirutl_update
    ]);
    #[cfg(not(windows))]
    let builder = builder.invoke_handler(tauri::generate_handler![updater_ready, device_ui_language]);

    builder
        .setup(|app| {
            #[cfg(windows)]
            if updater_ready(app.handle().clone()) {
                app.handle()
                    .plugin(tauri_plugin_updater::Builder::new().build())?;
            }
            let backend = start_backend(app.handle())?;
            tauri::WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?
                .on_new_window(|url, _| {
                    if matches!(url.scheme(), "http" | "https") && url.host_str().is_some() {
                        if let Err(error) = open_external_url(url.as_str()) {
                            eprintln!("Could not open link in the default browser: {error}");
                        }
                    }
                    tauri::webview::NewWindowResponse::Deny
                })
                .build()?;
            app.manage(Mutex::new(Some(backend)));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Could not start MiruTL Studio")
        .run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                stop_backend(app);
            }
        });
}
