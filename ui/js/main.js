/* ==========================================================================
   MAIN.JS
   Punto de entrada: levanta el cielo, la interfaz y el reproductor simulado.
   ========================================================================== */

(function () {
  'use strict';

  const A = window.StarPlayer;

  function boot() {
    if (A.ui) A.ui.init();
    if (A.player) A.player.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
