/* ==========================================================================
   PLAYER.JS
   Reproductor conectado al backend de Rust. La interfaz pide acciones y el
   backend reproduce; aquí viven la cola, el progreso visual y los controles.
   ========================================================================== */

(function () {
  'use strict';

  const A = (window.StarPlayer = window.StarPlayer || {});

  const els = {
    player: document.getElementById('player'),
    list: document.getElementById('trackList'),
    libraryMeta: document.getElementById('libraryMeta'),
    title: document.getElementById('nowTitle'),
    artist: document.getElementById('nowArtist'),
    album: document.getElementById('nowAlbum'),
    art: document.getElementById('albumArt'),
    play: document.getElementById('btnPlay'),
    playIcon: document.getElementById('playIcon'),
    prev: document.getElementById('btnPrev'),
    next: document.getElementById('btnNext'),
    shuffle: document.getElementById('btnShuffle'),
    repeat: document.getElementById('btnRepeat'),
    openFolder: document.getElementById('btnOpenFolder'),
    progress: document.getElementById('progress'),
    fill: document.getElementById('progressFill'),
    comet: document.getElementById('progressComet'),
    sparks: document.getElementById('progressSparks'),
    elapsed: document.getElementById('timeElapsed'),
    total: document.getElementById('timeTotal'),
    volume: document.getElementById('volume'),
    volumeIcon: document.getElementById('volumeIcon'),
    volumeBtn: document.getElementById('btnVolume'),
    queue: document.getElementById('btnQueue')
  };

  const state = {
    tracks: [],          // { path, title, artist, album, duration_secs }
    index: -1,           // pista actual dentro de la cola
    engine: 'stopped',   // 'playing' | 'paused' | 'stopped', según el backend
    duration: 0,         // segundos de la pista actual
    shuffle: false,
    repeat: false,
    muted: false,
    lastVolume: 72,
    scrubbing: false,
    scrubValue: 0,
    busy: false          // true mientras se está cargando una pista nueva
  };

  // Última posición conocida del motor y el momento en que se midió
  let base = { pos: 0, at: 0 };
  let lastBeat = 0;
  let lastAriaSecond = -1;
  let lastDraw = 0;
  let loopOn = false;
  const BEAT_MS = 560;
  const FRAME_MS = 1000 / 30;   // 30 fps para el cometa
  const coverCache = new Map();
  let coverToken = 0;

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
  }

  function format(seconds) {
    if (seconds == null || Number.isNaN(seconds)) return '--:--';
    const s = Math.max(0, Math.floor(seconds));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function fail(err) {
    A.toast(String(err));
  }

  function current() {
    return state.index >= 0 ? state.tracks[state.index] : null;
  }

  function nextIndex() {
    const n = state.tracks.length;
    if (state.shuffle && n > 1) {
      let r;
      do {
        r = Math.floor(Math.random() * n);
      } while (r === state.index);
      return r;
    }
    return state.index + 1 < n ? state.index + 1 : null;
  }

  function hasNext() {
    if (state.shuffle && state.tracks.length > 1) return true;
    return state.index < state.tracks.length - 1;
  }

  /** Posición actual, interpolada entre consultas al backend. */
  function currentPosition(now) {
    if (state.engine !== 'playing') return base.pos;
    return base.pos + (now - base.at) / 1000;
  }

  /* ------------------------------------------------------------------ */
  /* Portada y colores                                                   */
  /* ------------------------------------------------------------------ */

  /** Colores de respaldo para pistas sin portada, derivados del título. */
  function colorsFor(text) {
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.codePointAt(0)) >>> 0;
    const hue = h % 360;
    return ['hsl(' + hue + ' 85% 60%)', 'hsl(' + ((hue + 60) % 360) + ' 80% 45%)'];
  }

  async function showCover(track) {
    const token = ++coverToken;

    const [a, b] = colorsFor(track.title);
    els.art.style.setProperty('--art-a', a);
    els.art.style.setProperty('--art-b', b);

    let url = coverCache.get(track.path);
    if (url === undefined) {
      try {
        url = await A.backend.cover(track.path);
      } catch (e) {
        url = null;
      }
      if (coverCache.size > 200) {
        coverCache.delete(coverCache.keys().next().value);
      }
      coverCache.set(track.path, url);
    }

    // Si mientras se cargaba llegó otra canción, no pintamos esta portada
    if (token !== coverToken) return;

    if (url) {
      els.art.style.backgroundImage = 'url("' + url + '")';
      els.art.style.backgroundSize = 'cover';
      els.art.style.backgroundPosition = 'center';
    } else {
      els.art.style.backgroundImage = '';
      els.art.style.backgroundSize = '';
      els.art.style.backgroundPosition = '';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Pintado                                                             */
  /* ------------------------------------------------------------------ */

  function swapText(el, text) {
    if (el.textContent === text) return;
    el.textContent = text;
    el.classList.remove('is-swapping');
    void el.offsetWidth; // reinicia la animación
    el.classList.add('is-swapping');
  }

  function renderNowPlaying() {
    const t = current();

    swapText(els.title, t ? t.title : 'Sin reproducción');
    els.artist.textContent = t ? t.artist || '' : '';
    els.album.textContent = t && t.album ? ' · ' + t.album : '';

    els.total.textContent = state.duration > 0 ? format(state.duration) : '--:--';
    els.progress.setAttribute('aria-valuemax', String(state.duration || 0));
    els.progress.setAttribute(
      'aria-valuetext',
      t ? t.title + (t.artist ? ' — ' + t.artist : '') : ''
    );

    els.list.querySelectorAll('.row').forEach((row) => {
      const on = Number(row.dataset.index) === state.index;
      row.classList.toggle('is-playing', on);
      row.setAttribute('aria-current', on ? 'true' : 'false');
    });
  }

  function renderControls() {
    const playing = state.engine === 'playing';
    const hasTrack = state.index >= 0;

    els.player.classList.toggle('is-playing', playing);
    els.playIcon.setAttribute('href', playing ? '#i-pause' : '#i-play');
    els.play.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    els.play.setAttribute('aria-pressed', String(playing));

    els.play.disabled = !hasTrack;
    els.prev.disabled = !hasTrack;
    els.next.disabled = !hasNext();

    els.shuffle.classList.toggle('is-on', state.shuffle);
    els.shuffle.setAttribute('aria-pressed', String(state.shuffle));
    els.repeat.classList.toggle('is-on', state.repeat);
    els.repeat.setAttribute('aria-pressed', String(state.repeat));
  }

  function rowHtml(t, i) {
    const title = esc(t.title);
    return (
      '<li class="row grid-row" tabindex="0" data-index="' + i + '" ' +
        'style="--i:' + Math.min(i, 12) + '" aria-label="Reproducir ' + title + '">' +
        '<span class="row__index">' + (i + 1) + '</span>' +
        '<span class="eq" aria-hidden="true"><span></span><span></span><span></span><span></span></span>' +
        '<span class="row__title"><span class="row__star" aria-hidden="true"></span><span>' + title + '</span></span>' +
        '<span class="row__artist">' + esc(t.artist) + '</span>' +
        '<span class="row__album">' + esc(t.album) + '</span>' +
        '<span class="row__time">' + format(t.duration_secs) + '</span>' +
        '<button class="row__more" type="button" tabindex="-1" aria-label="Más opciones de ' + title + '">' +
          '<svg class="icon" aria-hidden="true"><use href="#i-dots"></use></svg>' +
        '</button>' +
      '</li>'
    );
  }

  function renderList() {
    els.list.innerHTML = state.tracks.map(rowHtml).join('');
  }

  function renderLibraryMeta() {
    if (!state.tracks.length) {
      els.libraryMeta.textContent = 'Abre una carpeta para empezar';
      return;
    }
    const total = state.tracks.reduce((sum, t) => sum + (t.duration_secs || 0), 0);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    els.libraryMeta.textContent =
      state.tracks.length + ' canciones · ' + h + ' h ' + m + ' min';
  }

  /* ------------------------------------------------------------------ */
  /* Destellos del cometa                                                */
  /* ------------------------------------------------------------------ */

  function spawnSpark(pct) {
    const isStar = Math.random() < 0.4;

    const spark = document.createElement('span');
    spark.className = 'spark' + (isStar ? ' spark--star' : '');
    spark.style.left = (pct * 100).toFixed(2) + '%';
    spark.style.setProperty('--dx', (Math.random() * 30 - 15).toFixed(1) + 'px');
    spark.style.setProperty('--dy', (-(6 + Math.random() * 24)).toFixed(1) + 'px');
    els.sparks.appendChild(spark);

    window.setTimeout(() => {
      if (spark.parentNode) spark.parentNode.removeChild(spark);
    }, 1050);
  }

  /* ------------------------------------------------------------------ */
  /* Bucle visual: mueve el cometa a 30 fps y se detiene en segundo plano */
  /* ------------------------------------------------------------------ */

  function frame(now) {
    // En segundo plano el bucle se detiene; resume() lo vuelve a encender
    if (A.isBackground && A.isBackground()) {
      loopOn = false;
      return;
    }

    if (now - lastDraw < FRAME_MS) {
      requestAnimationFrame(frame);
      return;
    }
    lastDraw = now;

    const dur = state.duration;
    let pos = state.scrubbing ? state.scrubValue : currentPosition(now);
    if (dur > 0) pos = Math.min(pos, dur);
    const pct = dur > 0 ? pos / dur : 0;

    els.fill.style.width = (pct * 100).toFixed(3) + '%';
    els.comet.style.left = (pct * 100).toFixed(3) + '%';
    els.elapsed.textContent = state.index >= 0 ? format(pos) : '0:00';

    const sec = Math.floor(pos);
    if (sec !== lastAriaSecond) {
      lastAriaSecond = sec;
      els.progress.setAttribute('aria-valuenow', String(sec));
    }

    if (state.engine === 'playing' && !state.scrubbing && now - lastBeat > BEAT_MS) {
      lastBeat = now;
      spawnSpark(pct);
      if (Math.random() < 0.25) window.setTimeout(() => spawnSpark(pct), 90);
    }

    requestAnimationFrame(frame);
  }

  function startLoop() {
    if (loopOn) return;
    loopOn = true;
    requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ */
  /* Sincronización con el backend                                       */
  /* ------------------------------------------------------------------ */

  async function sync() {
    if (state.busy) return;

    let s;
    try {
      s = await A.backend.status();
    } catch (e) {
      return;
    }
    if (state.busy) return; // cambió mientras esperábamos la respuesta

    const now = performance.now();
    const wasPlaying = state.engine === 'playing';

    if (!state.duration && s.duration_secs) {
      state.duration = s.duration_secs;
    }

    // Solo corregimos la posición interpolada si se separa más de 250 ms
    const predicted = currentPosition(now);
    if (Math.abs(predicted - s.position_secs) > 0.25 || state.engine !== s.state) {
      base = { pos: s.position_secs, at: now };
    }
    state.engine = s.state;

    if (wasPlaying && s.state === 'stopped') {
      onTrackEnded();
    }

    renderControls();
  }

  async function onTrackEnded() {
    if (state.repeat) {
      await playIndex(state.index);
      return;
    }
    const i = nextIndex();
    if (i !== null) {
      await playIndex(i);
      return;
    }
    state.engine = 'stopped';
    renderControls();
    A.toast('Fin de la lista');
  }

  /* ------------------------------------------------------------------ */
  /* Acciones                                                            */
  /* ------------------------------------------------------------------ */

  async function playIndex(i) {
    const t = state.tracks[i];
    if (!t) return;

    state.busy = true;
    state.index = i;
    state.duration = t.duration_secs || 0;
    state.engine = 'playing';
    base = { pos: 0, at: performance.now() };
    renderNowPlaying();
    renderControls();
    showCover(t);

    try {
      await A.backend.playFile(t.path);
    } catch (e) {
      state.engine = 'stopped';
      fail(e);
    } finally {
      state.busy = false;
      renderControls();
    }
  }

  async function togglePlay() {
    try {
      if (state.engine === 'playing') {
        const now = performance.now();
        const pos = currentPosition(now);
        await A.backend.pause();
        state.engine = 'paused';
        base = { pos: pos, at: now };
      } else if (state.engine === 'paused') {
        await A.backend.resume();
        state.engine = 'playing';
        base.at = performance.now();
      } else if (state.index >= 0) {
        await playIndex(state.index);
        return;
      }
    } catch (e) {
      fail(e);
    }
    renderControls();
  }

  async function seekTo(seconds) {
    const max = state.duration > 0 ? state.duration : seconds;
    const pos = Math.max(0, Math.min(seconds, max));
    base = { pos: pos, at: performance.now() };
    try {
      await A.backend.seek(pos);
    } catch (e) {
      fail(e);
    }
  }

  async function next() {
    const i = nextIndex();
    if (i === null) return;
    await playIndex(i);
  }

  async function previous() {
    if (state.index < 0) return;
    const pos = currentPosition(performance.now());
    if (pos > 3 || state.index === 0) {
      await seekTo(0);
    } else {
      await playIndex(state.index - 1);
    }
  }

  /** Carga una carpeta y reproduce la primera pista. */
  async function openFolder() {
    try {
      const folder = await A.backend.pickFolder();
      if (!folder) return;

      const tracks = await A.backend.scanFolder(folder);
      if (!tracks.length) {
        A.toast('Esa carpeta no tiene archivos MP3');
        return;
      }

      state.tracks = tracks;
      renderList();
      renderLibraryMeta();
      A.settings.update({ last_folder: folder });
      await playIndex(0);
    } catch (e) {
      fail(e);
    }
  }

  /** Vuelve a cargar la última carpeta sin empezar a reproducir. */
  async function restoreLastFolder(folder) {
    try {
      const tracks = await A.backend.scanFolder(folder);
      if (!tracks.length) return;

      state.tracks = tracks;
      renderList();
      renderLibraryMeta();

      state.index = 0;
      state.duration = tracks[0].duration_secs || 0;
      renderNowPlaying();
      renderControls();
      showCover(tracks[0]);
    } catch (e) {
      A.toast('No se pudo volver a cargar la última carpeta');
    }
  }

  function setVolume(value, save) {
    const v = Math.max(0, Math.min(100, Math.round(value)));
    els.volume.value = String(v);
    els.volume.style.setProperty('--vol', v + '%');

    state.muted = v === 0;
    if (v > 0) state.lastVolume = v;

    els.volumeIcon.setAttribute('href', state.muted ? '#i-muted' : '#i-volume');
    els.volumeBtn.setAttribute('aria-label', state.muted ? 'Activar sonido' : 'Silenciar');

    A.backend.setVolume(v / 100).catch(fail);
    if (save !== false) A.settings.update({ volume: v });
  }

  /* ------------------------------------------------------------------ */
  /* Eventos                                                             */
  /* ------------------------------------------------------------------ */

  function onListClick(e) {
    const row = e.target.closest('.row');
    if (!row) return;
    if (e.target.closest('.row__more')) {
      A.toast('Opciones próximamente');
      return;
    }
    playIndex(Number(row.dataset.index));
  }

  function onListKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('.row');
    if (!row) return;
    e.preventDefault();
    playIndex(Number(row.dataset.index));
  }

  function ratioFromEvent(e) {
    const rect = els.progress.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  }

  function bindControls() {
    els.openFolder.addEventListener('click', openFolder);
    els.play.addEventListener('click', togglePlay);
    els.prev.addEventListener('click', previous);
    els.next.addEventListener('click', next);

    els.shuffle.addEventListener('click', () => {
      state.shuffle = !state.shuffle;
      renderControls();
      A.settings.update({ shuffle: state.shuffle });
      A.toast(state.shuffle ? 'Reproducción aleatoria activada' : 'Reproducción aleatoria desactivada');
    });

    els.repeat.addEventListener('click', () => {
      state.repeat = !state.repeat;
      renderControls();
      A.settings.update({ repeat: state.repeat });
      A.toast(state.repeat ? 'Repetir canción activado' : 'Repetir canción desactivado');
    });

    /* Barra de progreso: arrastrar para buscar */
    els.progress.addEventListener('pointerdown', (e) => {
      if (!(state.duration > 0)) return;
      state.scrubbing = true;
      state.scrubValue = ratioFromEvent(e) * state.duration;
      els.progress.classList.add('is-scrubbing');
      els.progress.setPointerCapture(e.pointerId);
    });

    els.progress.addEventListener('pointermove', (e) => {
      if (state.scrubbing) state.scrubValue = ratioFromEvent(e) * state.duration;
    });

    const endScrub = () => {
      if (!state.scrubbing) return;
      state.scrubbing = false;
      els.progress.classList.remove('is-scrubbing');
      seekTo(state.scrubValue);
    };
    els.progress.addEventListener('pointerup', endScrub);
    els.progress.addEventListener('pointercancel', endScrub);

    els.progress.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const delta = e.key === 'ArrowRight' ? 5 : -5;
      seekTo(currentPosition(performance.now()) + delta);
    });

    /* Volumen */
    els.volume.addEventListener('input', () => setVolume(Number(els.volume.value)));

    els.volumeBtn.addEventListener('click', () => {
      setVolume(state.muted ? state.lastVolume || 72 : 0);
    });

    els.queue.addEventListener('click', () => {
      A.toast('Cola de reproducción próximamente');
    });

    /* Lista: un solo listener con delegación */
    els.list.addEventListener('click', onListClick);
    els.list.addEventListener('keydown', onListKey);

    /* Atajos globales */
    document.addEventListener('keydown', (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.target.closest && e.target.closest('.row')) return; // la lista ya maneja sus teclas

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' && e.altKey) {
        next();
      } else if (e.key === 'ArrowLeft' && e.altKey) {
        previous();
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* API                                                                 */
  /* ------------------------------------------------------------------ */

  function init() {
    const s = A.settings.get();

    bindControls();
    state.shuffle = s.shuffle;
    state.repeat = s.repeat;
    state.lastVolume = s.volume || 72;
    setVolume(s.volume, false);

    renderNowPlaying();
    renderControls();
    renderLibraryMeta();

    setInterval(sync, 200);
    sync();
    startLoop();

    if (s.last_folder) restoreLastFolder(s.last_folder);
  }

  A.player = {
    init: init,
    next: next,
    previous: previous,
    toggle: togglePlay,
    openFolder: openFolder,
    resume: startLoop
  };
})();