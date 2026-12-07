# StarPlayer

Reproductor de música ligero con temática espacial. Rust + Tauri + Svelte.

## Estructura

```
starplayer/
├── Cargo.toml          # workspace
├── crates/
│   ├── audio-engine/   # decodificar y reproducir (symphonia + rodio)
│   ├── library/        # escaneo de carpetas y SQLite (fase 2)
│   ├── metadata/       # etiquetas y carátulas con lofty (fase 2)
│   ├── playlists/      # colas y constelaciones (fase 3)
│   └── media-keys/     # teclas multimedia del sistema (fase 3)
├── src-tauri/          # gateway: comandos Tauri que llaman a los crates
└── ui/                 # frontend en Svelte + Vite
```

Regla: `ui/` solo habla con `src-tauri/`, y `src-tauri/` solo llama a los crates.

## Requisitos

- Rust estable (`rustup`)
- Node.js 18 o superior
- Dependencias de sistema de Tauri v2 para tu plataforma (ver tauri.app)

## Desarrollo

```bash
cd ui && npm install && cd ..
cargo tauri dev
```

## Fases

1. **MVP**: reproducir y pausar MP3, buscar posición, volumen. *(en curso)*
2. Biblioteca persistente con etiquetas, carátulas y búsqueda.
3. Colas, constelaciones y controles multimedia del sistema.
4. Ecualizador y reproducción sin pausas (gapless).
5. Visualizador de espectro y fondo reactivo.
