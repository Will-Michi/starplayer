/* ==========================================================================
   ANIMATIONS.JS
   Interacciones de interfaz que no dependen del reproductor:
   cambio de tema, navegación, buscador con filtro en vivo y avisos (toast).
   ========================================================================== */

(function () {
  'use strict';

  const A = (window.StarPlayer = window.StarPlayer || {});

  const els = {
    html: document.documentElement,
    orbs: Array.prototype.slice.call(document.querySelectorAll('[data-theme-option]')),
    navItems: Array.prototype.slice.call(document.querySelectorAll('.nav__item')),
    search: document.getElementById('searchInput'),
    list: document.getElementById('trackList'),
    toast: document.getElementById('toast')
  };

  let toastTimer = null;

  /* ------------------------------------------------------------------ */
  /* Toast                                                               */
  /* ------------------------------------------------------------------ */

  A.toast = function (message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.add('is-visible');

    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 1700);
  };

  /* ------------------------------------------------------------------ */
  /* Temas                                                               */
  /* ------------------------------------------------------------------ */

  function setTheme(theme) {
    if (!['oscuro', 'claro'].includes(theme)) return;

    els.html.setAttribute('data-theme', theme);

    els.orbs.forEach(function (orb) {
      const active = orb.getAttribute('data-theme-option') === theme;
      orb.classList.toggle('is-active', active);
      orb.setAttribute('aria-pressed', String(active));
    });

    // el cielo del canvas toma los colores del tema activo
    if (A.starfield && A.starfield.refreshTheme) {
      A.starfield.refreshTheme();
    }

    const names = { oscuro: 'Modo oscuro', claro: 'Modo claro' };
    A.toast('Tema: ' + names[theme]);

    try {
      localStorage.setItem('StarPlayer-theme', theme);
    } catch (err) {
      /* almacenamiento no disponible: se ignora */
    }
  }

  function restoreTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem('StarPlayer-theme');
    } catch (err) {
      saved = null;
    }
    if (saved) {
      els.html.setAttribute('data-theme', saved);
      els.orbs.forEach(function (orb) {
        const active = orb.getAttribute('data-theme-option') === saved;
        orb.classList.toggle('is-active', active);
      });
    }
  }

  function initTheme() {
    restoreTheme();
    els.orbs.forEach(function (orb) {
      orb.addEventListener('click', function () {
        setTheme(orb.getAttribute('data-theme-option'));
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Navegación                                                          */
  /* ------------------------------------------------------------------ */

  function initNav() {
    els.navItems.forEach(function (item) {
      item.addEventListener('click', function () {
        els.navItems.forEach(function (other) {
          other.classList.remove('is-active');
          other.setAttribute('aria-current', 'false');
        });
        item.classList.add('is-active');
        item.setAttribute('aria-current', 'page');
        A.toast('Sección «' + item.getAttribute('data-view') + '» (demo)');
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Buscador con filtro en vivo                                          */
  /* ------------------------------------------------------------------ */

  function initSearch() {
    if (!els.search || !els.list) return;

    let emptyNode = null;

    function filter(query) {
      const q = query.trim().toLowerCase();
      const rows = Array.prototype.slice.call(els.list.querySelectorAll('.row'));
      let visible = 0;

      rows.forEach(function (row) {
        const haystack = row.textContent.toLowerCase();
        const show = !q || haystack.indexOf(q) !== -1;
        row.style.display = show ? '' : 'none';
        if (show) visible++;
      });

      if (emptyNode && emptyNode.parentNode) {
        emptyNode.parentNode.removeChild(emptyNode);
        emptyNode = null;
      }

      if (visible === 0) {
        emptyNode = document.createElement('li');
        emptyNode.className = 'list__empty';
        emptyNode.textContent = 'Sin resultados para «' + query.trim() + '»';
        els.list.appendChild(emptyNode);
      }
    }

    els.search.addEventListener('input', function () {
      filter(els.search.value);
    });
  }

  /* ------------------------------------------------------------------ */
  /* API                                                                 */
  /* ------------------------------------------------------------------ */

  A.ui = {
    init: function () {
      initTheme();
      initNav();
      initSearch();
    },
    toast: A.toast,
    setTheme: setTheme
  };
})();
