//! Lectura de etiquetas (título, artista, álbum, duración) y portadas con lofty.

use std::path::Path;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use lofty::picture::PictureType;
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

/// Devuelve la portada del archivo como data URL (`data:image/jpeg;base64,...`).
/// Prefiere la portada frontal; si no hay, usa la primera imagen. None si no tiene.
pub fn read_cover_data_url(path: &Path) -> Option<String> {
    let file = Probe::open(path).ok()?.read().ok()?;
    let tag = file.primary_tag().or_else(|| file.first_tag())?;

    let pictures = tag.pictures();
    let picture = pictures
        .iter()
        .find(|p| p.pic_type() == PictureType::CoverFront)
        .or_else(|| pictures.first())?;

    let mime = picture
        .mime_type()
        .map(|m| m.as_str())
        .unwrap_or("image/jpeg");

    Some(format!("data:{};base64,{}", mime, STANDARD.encode(picture.data())))
}