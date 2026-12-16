// Gateway de StarPlayer.
// El motor de audio vive en un hilo propio porque el stream de cpal
// (WASAPI en Windows) no es Send. Los comandos solo envían trabajos a ese
// hilo y reciben la respuesta por un canal.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::mpsc::{self, Sender};
use std::sync::Mutex;

use audio_engine::{AudioEngine, PlaybackState};
use serde::Serialize;
use settings::{Settings, SettingsStore};
use tauri::{Manager, State};

// Trabajo que se ejecuta dentro del hilo de audio.
type Job = Box<dyn FnOnce(&mut Option<AudioEngine>) + Send>;

struct AppState {
    tx: Sender<Job>,
}

struct SettingsState(Mutex<SettingsStore>);

#[derive(Serialize)]
struct PlaybackStatus {
    state: PlaybackState,
    position_secs: f64,
    duration_secs: Option<f64>,
}

fn spawn_audio_thread() -> Sender<Job> {
    let (tx, rx) = mpsc::channel::<Job>();
    std::thread::spawn(move || {
        let mut slot: Option<AudioEngine> = None;
        for job in rx {
            job(&mut slot);
        }
    });
    tx
}

fn with_engine<T, F>(state: &State<AppState>, f: F) -> Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(&mut AudioEngine) -> Result<T, String> + Send + 'static,
{
    let (reply_tx, reply_rx) = mpsc::channel::<Result<T, String>>();

    let job: Job = Box::new(move |slot| {
        let result: Result<T, String> = (|| {
            if slot.is_none() {
                *slot = Some(AudioEngine::new().map_err(|e| e.to_string())?);
            }
            f(slot.as_mut().expect("engine inicializado"))
        })();
        let _ = reply_tx.send(result);
    });

    state.tx.send(job).map_err(|e| e.to_string())?;
    reply_rx.recv().map_err(|e| e.to_string())?
}

#[tauri::command]
fn play_file(path: String, state: State<AppState>) -> Result<(), String> {
    with_engine(&state, move |e| {
        e.play_file(std::path::Path::new(&path))
            .map_err(|e| e.to_string())
    })
}

#[tauri::command]
fn pause(state: State<AppState>) -> Result<(), String> {
    with_engine(&state, |e| {
        e.pause();
        Ok(())
    })
}

#[tauri::command]
fn resume(state: State<AppState>) -> Result<(), String> {
    with_engine(&state, |e| {
        e.resume();
        Ok(())
    })
}

#[tauri::command]
fn seek(seconds: f64, state: State<AppState>) -> Result<(), String> {
    with_engine(&state, move |e| {
        e.seek(std::time::Duration::from_secs_f64(seconds.max(0.0)))
            .map_err(|e| e.to_string())
    })
}

#[tauri::command]
fn set_volume(volume: f32, state: State<AppState>) -> Result<(), String> {
    with_engine(&state, move |e| {
        e.set_volume(volume);
        Ok(())
    })
}

#[tauri::command]
fn status(state: State<AppState>) -> Result<PlaybackStatus, String> {
    with_engine(&state, |e| {
        Ok(PlaybackStatus {
            state: e.state(),
            position_secs: e.position().as_secs_f64(),
            duration_secs: e.duration().map(|d| d.as_secs_f64()),
        })
    })
}

#[tauri::command]
async fn scan_folder(path: String) -> Result<Vec<library::Track>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        library::scan_folder(std::path::Path::new(&path)).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_cover(path: String) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        library::cover_data_url(std::path::Path::new(&path))
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_settings(state: State<SettingsState>) -> Result<Settings, String> {
    let store = state.0.lock().map_err(|e| e.to_string())?;
    Ok(store.data.clone())
}

#[tauri::command]
fn save_settings(settings: Settings, state: State<SettingsState>) -> Result<(), String> {
    let mut store = state.0.lock().map_err(|e| e.to_string())?;
    store.data = settings.sanitized();
    store.save().map_err(|e| e.to_string())
}

fn main() {
    let tx = spawn_audio_thread();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let dir = app.path().app_config_dir()?;
            let store = SettingsStore::load(dir.join("settings.json"));
            app.manage(SettingsState(Mutex::new(store)));
            Ok(())
        })
        .manage(AppState { tx })
        .invoke_handler(tauri::generate_handler![
            play_file,
            pause,
            resume,
            seek,
            set_volume,
            status,
            scan_folder,
            get_cover,
            get_settings,
            save_settings
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar StarPlayer");
}