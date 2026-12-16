//! Configuración persistente de StarPlayer.
//! Se guarda como JSON en la carpeta de configuración de la app.

use std::fs;
use std::io;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(default)]
pub struct Settings {
    pub last_folder: Option<String>,
    pub volume: u8,
    pub theme: String,
    pub performance: String,
    pub language: String,
    pub shuffle: bool,
    pub repeat: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            last_folder: None,
            volume: 72,
            theme: "oscuro".into(),
            performance: "completo".into(),
            language: "es".into(),
            shuffle: false,
            repeat: false,
        }
    }
}

impl Settings {
    /// Corrige valores fuera de rango o desconocidos.
    pub fn sanitized(mut self) -> Self {
        self.volume = self.volume.min(100);
        if !matches!(self.theme.as_str(), "oscuro" | "claro") {
            self.theme = "oscuro".into();
        }
        if !matches!(self.performance.as_str(), "completo" | "equilibrado" | "ahorro") {
            self.performance = "completo".into();
        }
        if !matches!(self.language.as_str(), "es" | "en") {
            self.language = "es".into();
        }
        self
    }
}

pub struct SettingsStore {
    path: PathBuf,
    pub data: Settings,
}

impl SettingsStore {
    /// Carga la configuración. Si el archivo no existe o está dañado, usa valores por defecto.
    pub fn load(path: PathBuf) -> Self {
        let data = fs::read_to_string(&path)
            .ok()
            .and_then(|text| serde_json::from_str::<Settings>(&text).ok())
            .unwrap_or_default()
            .sanitized();
        Self { path, data }
    }

    pub fn save(&self) -> io::Result<()> {
        if let Some(dir) = self.path.parent() {
            fs::create_dir_all(dir)?;
        }
        let json = serde_json::to_string_pretty(&self.data).map_err(io::Error::other)?;
        fs::write(&self.path, json)
    }
}