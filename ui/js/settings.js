/* ==========================================================================
   SETTINGS.JS
   Preferencias del usuario. Se guardan en Rust (settings.json) y aquí se
   aplican al DOM. También detecta cuándo la ventana está en segundo plano.
   ========================================================================== */

(function () {
  'use strict';

  const A = (window.StarPlayer = window.StarPlayer || {});

  const DEFAULTS = {
    last_folder: null,
    volume: 72,
    theme: 'oscuro',
    performance: 'completo',
    language: 'es',
    shuffle: false,
    repeat: false
  };

  let data = Object.assign({}, DEFAULTS);
  let saveTimer = null;

  function get() {
    return data;
  }

  function isBackground() {
    return document.documentElement.classList.contains('is-background');
  }

  /** Verdadero cuando conviene dejar de dibujar el fondo. */
  function isIdle() {
    return isBackground() || data.performance === 'ahorro';
  }

  function refreshMotion() {
    if (!isIdle() && A.starfield) A.starfield.start();
    if (!isBackground() && A.player) A.player.resume();
  }

  function apply() {
    const root = document.documentElement;
    root.setAttribute('data-theme', data.theme);
    root.setAttribute('data-perf', data.performance);
    if (A.starfield) A.starfield.refreshTheme();
    refreshMotion();
  }

  async function save() {
    try {
      await A.backend.saveSettings(data);
    } catch (e) {
      if (A.toast) A.toast('No se pudo guardar la configuración');
    }
  }

  function queueSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 300);
  }

  async function load() {
    try {
      const saved = await A.backend.getSettings();
      data = Object.assign({}, DEFAULTS, saved);
    } catch (e) {
      data = Object.assign({}, DEFAULTS);
    }
    apply();
  }

  /** Cambia una o varias preferencias, las aplica y las guarda. */
  function update(patch) {
    data = Object.assign({}, data, patch);
    apply();
    queueSave();
  }

  function setBackground(on) {
    document.documentElement.classList.toggle('is-background', on);
    refreshMotion();
  }

  window.addEventListener('blur', function () {
    setBackground(true);
  });
  window.addEventListener('focus', function () {
    setBackground(false);
  });
  document.addEventListener('visibilitychange', function () {
    setBackground(document.hidden);
  });

  // Si cierran la ventana con un cambio pendiente, lo guardamos
  window.addEventListener('pagehide', function () {
    if (saveTimer) {
      clearTimeout(saveTimer);
      save();
    }
  });

  A.settings = {
    load: load,
    get: get,
    update: update
  };
  A.isBackground = isBackground;
  A.isIdle = isIdle;
})();