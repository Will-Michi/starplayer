//! Lectura de etiquetas (título, artista, álbum, duración) con lofty.

use std::path::Path;

use lofty::prelude::*;
use lofty::probe::Probe;

#[derive(Debug, Clone, Default)]
pub struct TrackInfo {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub duration_secs: Option<f64>,
}

/// Lee las etiquetas de un archivo. Si no se puede leer, devuelve todo vacío.
pub fn read_info(path: &Path) -> TrackInfo {
    let Ok(probe) = Probe::open(path) else {
        return TrackInfo::default();
    };
    let Ok(file) = probe.read() else {
        return TrackInfo::default();
    };

    let (title, artist, album) = match file.primary_tag().or_else(|| file.first_tag()) {
        Some(tag) => (
            tag.title().map(|s| s.into_owned()),
            tag.artist().map(|s| s.into_owned()),
            tag.album().map(|s| s.into_owned()),
        ),
        None => (None, None, None),
    };

    TrackInfo {
        title,
        artist,
        album,
        duration_secs: Some(file.properties().duration().as_secs_f64()),
    }
}