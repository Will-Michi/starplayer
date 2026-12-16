/* ==========================================================================
   MAIN.JS
   Punto de entrada: carga la configuración y después levanta la interfaz.
   ========================================================================== */

(function () {
  'use strict';

  const A = window.StarPlayer;

  async function boot() {
    if (A.settings) await A.settings.load();
    if (A.ui) A.ui.init();
    if (A.player) A.player.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();