//! Biblioteca de StarPlayer: encuentra pistas y las ordena por título.
//! La persistencia en SQLite llega en la fase 2.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use metadata::read_info;
use serde::Serialize;

/// Extensiones que StarPlayer reproduce. Para soportar más formatos, agrégalos aquí.
pub const SUPPORTED_EXTENSIONS: &[&str] = &["mp3"];

#[derive(Debug, Clone, Serialize)]
pub struct Track {
    pub path: PathBuf,
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_secs: Option<f64>,
}

/// Escanea una carpeta (sin subcarpetas) y devuelve sus pistas ordenadas por título.
/// Si un archivo no tiene título en sus etiquetas, se usa el nombre del archivo.
pub fn scan_folder(dir: &Path) -> io::Result<Vec<Track>> {
    let paths: Vec<PathBuf> = fs::read_dir(dir)?
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|p| p.is_file() && is_supported(p))
        .collect();

    let mut tracks: Vec<Track> = paths
        .into_iter()
        .map(|path| {
            let info = read_info(&path);
            let title = info
                .title
                .filter(|t| !t.trim().is_empty())
                .unwrap_or_else(|| file_stem(&path));

            Track {
                path,
                title,
                artist: info.artist,
                album: info.album,
                duration_secs: info.duration_secs,
            }
        })
        .collect();

    tracks.sort_by_cached_key(|t| sort_key(&t.title));
    Ok(tracks)
}

/// Números primero, luego letras, luego lo demás. Sin distinguir mayúsculas.
fn sort_key(title: &str) -> (u8, String) {
    let lower = title.trim().to_lowercase();
    let group = match lower.chars().next() {
        Some(c) if c.is_ascii_digit() => 0,
        Some(c) if c.is_alphabetic() => 1,
        _ => 2,
    };
    (group, lower)
}

fn file_stem(path: &Path) -> String {
    path.file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn is_supported(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| SUPPORTED_EXTENSIONS.iter().any(|s| s.eq_ignore_ascii_case(ext)))
        .unwrap_or(false)
}

/// Portada de una pista como data URL, o None si el archivo no tiene.
pub fn cover_data_url(path: &Path) -> Option<String> {
    metadata::read_cover_data_url(path)
}