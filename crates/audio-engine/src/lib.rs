//! Motor de audio de StarPlayer.
//!
//! Responsable de decodificar y reproducir pistas (MP3, FLAC, OGG, WAV, AAC)
//! y de exponer una interfaz simple: reproducir, pausar, buscar, volumen.
//! No conoce la interfaz gráfica ni la biblioteca.

use std::fs::File;
use std::io::BufReader;
use std::path::Path;
use std::time::Duration;

use rodio::{Decoder, OutputStream, OutputStreamHandle, Sink, Source};
use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AudioError {
    #[error("no se pudo abrir el dispositivo de audio: {0}")]
    Device(String),
    #[error("no se pudo abrir el archivo: {0}")]
    Io(#[from] std::io::Error),
    #[error("formato no soportado o archivo dañado: {0}")]
    Decode(String),
    #[error("error de reproducción: {0}")]
    Playback(String),
}

/// Estado de reproducción que se envía a la interfaz.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum PlaybackState {
    Stopped,
    Playing,
    Paused,
}

/// Motor de reproducción. Mantiene el stream de salida vivo mientras exista.
pub struct AudioEngine {
    // El stream debe vivir mientras el handle esté en uso.
    _stream: OutputStream,
    handle: OutputStreamHandle,
    sink: Option<Sink>,
    volume: f32,
    duration: Option<Duration>,
}

impl AudioEngine {
    pub fn new() -> Result<Self, AudioError> {
        let (stream, handle) =
            OutputStream::try_default().map_err(|e| AudioError::Device(e.to_string()))?;
        Ok(Self {
            _stream: stream,
            handle,
            sink: None,
            volume: 0.8,
            duration: None,
        })
    }

    /// Carga un archivo y empieza a reproducirlo, reemplazando la pista actual.
    pub fn play_file(&mut self, path: &Path) -> Result<(), AudioError> {
        let file = BufReader::new(File::open(path)?);
        let decoder = Decoder::new(file).map_err(|e| AudioError::Decode(e.to_string()))?;

        self.duration = decoder.total_duration();

        let sink = Sink::try_new(&self.handle).map_err(|e| AudioError::Playback(e.to_string()))?;
        sink.set_volume(self.volume);
        sink.append(decoder);
        sink.play();

        // Al reemplazar el sink, la pista anterior se detiene.
        self.sink = Some(sink);
        Ok(())
    }

    pub fn pause(&self) {
        if let Some(sink) = &self.sink {
            sink.pause();
        }
    }

    pub fn resume(&self) {
        if let Some(sink) = &self.sink {
            sink.play();
        }
    }

    pub fn stop(&mut self) {
        if let Some(sink) = self.sink.take() {
            sink.stop();
        }
        self.duration = None;
    }

    /// Busca una posición dentro de la pista actual.
    pub fn seek(&self, position: Duration) -> Result<(), AudioError> {
        match &self.sink {
            Some(sink) => sink
                .try_seek(position)
                .map_err(|e| AudioError::Playback(e.to_string())),
            None => Ok(()),
        }
    }

    /// Volumen entre 0.0 y 1.0.
    pub fn set_volume(&mut self, volume: f32) {
        self.volume = volume.clamp(0.0, 1.0);
        if let Some(sink) = &self.sink {
            sink.set_volume(self.volume);
        }
    }

    pub fn position(&self) -> Duration {
        self.sink.as_ref().map(|s| s.get_pos()).unwrap_or_default()
    }

    pub fn duration(&self) -> Option<Duration> {
        self.duration
    }

    pub fn state(&self) -> PlaybackState {
        match &self.sink {
            None => PlaybackState::Stopped,
            Some(s) if s.empty() => PlaybackState::Stopped,
            Some(s) if s.is_paused() => PlaybackState::Paused,
            Some(_) => PlaybackState::Playing,
        }
    }
}
