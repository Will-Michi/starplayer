//! Biblioteca de StarPlayer: escanea carpetas y persiste pistas en SQLite.
//! Por ahora solo define el contrato; la implementación llega en la fase 2.

use std::path::PathBuf;

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct Track {
    pub id: i64,
    pub path: PathBuf,
    pub title: String,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_secs: Option<u64>,
}
