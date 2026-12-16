/* ==========================================================================
   BACKEND.JS
   Puente entre la interfaz y el backend de Rust (comandos de Tauri).
   ========================================================================== */

(function () {
  'use strict';

  const A = (window.StarPlayer = window.StarPlayer || {});

  function invoke(cmd, args) {
    return window.__TAURI__.core.invoke(cmd, args);
  }

  A.backend = {
    status: function () {
      return invoke('status');
    },
    playFile: function (path) {
      return invoke('play_file', { path: path });
    },
    pause: function () {
      return invoke('pause');
    },
    resume: function () {
      return invoke('resume');
    },
    seek: function (seconds) {
      return invoke('seek', { seconds: seconds });
    },
    setVolume: function (volume) {
      return invoke('set_volume', { volume: volume });
    },
    scanFolder: function (path) {
      return invoke('scan_folder', { path: path });
    },
    cover: function (path) {
      return invoke('get_cover', { path: path });
    },
    getSettings: function () {
      return invoke('get_settings');
    },
    saveSettings: function (settings) {
      return invoke('save_settings', { settings: settings });
    },

    /** Abre el diálogo nativo para elegir una carpeta. Devuelve la ruta o null. */
    pickFolder: async function () {
      const selected = await window.__TAURI__.dialog.open({
        directory: true,
        multiple: false
      });
      return typeof selected === 'string' ? selected : null;
    }
  };
})();