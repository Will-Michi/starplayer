<script>
  import { onMount, onDestroy } from "svelte";
  import { api } from "./lib/api.js";
  import SeekBar from "./lib/seekbar/SeekBar.svelte";

  let status = $state({ state: "stopped", position_secs: 0, duration_secs: null });
  let tracks = $state([]); // { path, title, artist, album, duration_secs }
  let index = $state(-1);
  let error = $state("");
  let timer;
  let previousState = "stopped";

  const current = $derived(index >= 0 ? tracks[index] : null);
  const title = $derived(current?.title ?? "Abre una carpeta para empezar");
  const artist = $derived(current?.artist ?? "");
  const hasNext = $derived(index < tracks.length - 1);

  async function refresh() {
    try {
      const next = await api.status();
      const ended = previousState === "playing" && next.state === "stopped";
      status = next;
      previousState = next.state;

      if (ended && index < tracks.length - 1) {
        await playIndex(index + 1);
      }
    } catch (e) {
      error = String(e);
    }
  }

  async function run(action) {
    error = "";
    try {
      await action();
    } catch (e) {
      error = String(e);
    }
    await refresh();
  }

  async function playIndex(i) {
    if (i < 0 || i >= tracks.length) return;
    index = i;
    await api.playFile(tracks[i].path);
    previousState = "playing";
  }

  function openFolder() {
    return run(async () => {
      const folder = await api.pickFolder();
      if (!folder) return;

      const files = await api.scanFolder(folder);
      if (files.length === 0) {
        error = "Esa carpeta no tiene archivos .mp3";
        return;
      }

      tracks = files;
      await playIndex(0);
    });
  }

  function togglePlay() {
    return run(async () => {
      if (status.state === "playing") await api.pause();
      else if (status.state === "paused") await api.resume();
      else if (index >= 0) await playIndex(index);
    });
  }

  function next() {
    return run(() => playIndex(index + 1));
  }

  function previous() {
    return run(async () => {
      if (status.position_secs > 3 || index <= 0) {
        await api.seek(0);
      } else {
        await playIndex(index - 1);
      }
    });
  }

  function seek(seconds) {
    return run(() => api.seek(seconds));
  }

  function fmt(secs) {
    if (secs == null || Number.isNaN(secs)) return "--:--";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  onMount(() => {
    timer = setInterval(refresh, 200);
  });

  onDestroy(() => clearInterval(timer));
</script>

<main class="shell">
  <header>
    <h1>StarPlayer</h1>
  </header>

  <section class="panel">
    <p class="track">{title}</p>
    <p class="counter">{artist}</p>
    {#if tracks.length > 0}
      <p class="counter">{index + 1} de {tracks.length}</p>
    {/if}

    <SeekBar
      position={status.position_secs}
      duration={status.duration_secs}
      onseek={seek}
    />

    <div class="times">
      <span>{fmt(status.position_secs)}</span>
      <span>{fmt(status.duration_secs)}</span>
    </div>

    <div class="controls">
      <button onclick={openFolder}>Abrir carpeta</button>
      <button onclick={previous} disabled={index < 0}>Anterior</button>
      <button
        class="primary"
        onclick={togglePlay}
        disabled={index < 0}
      >
        {status.state === "playing" ? "Pausa" : "Reproducir"}
      </button>
      <button onclick={next} disabled={!hasNext}>Siguiente</button>
    </div>

    {#if error}<p class="error">{error}</p>{/if}
  </section>
</main>

<style>
  .shell {
    height: 100%;
    display: grid;
    place-items: center;
    padding: 2rem 1rem;
  }

  header {
    text-align: center;
    margin-bottom: 1.5rem;
  }

  h1 {
    margin: 0;
    font-weight: 300;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--accent);
  }

  .panel {
    width: min(480px, 92vw);
    border-radius: var(--radius-panel);
    background: var(--space-nebula);
    padding: 1.75rem 2rem;
  }

  .track {
    margin: 0;
    font-size: 1.05rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .counter {
    margin: 0.25rem 0 0;
    font-size: 0.8rem;
    color: var(--star-dim);
  }

  .times {
    display: flex;
    justify-content: space-between;
    font-size: 0.8rem;
    color: var(--star-dim);
    margin-top: 0.25rem;
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    justify-content: center;
    margin-top: 1.5rem;
  }

  button {
    font: inherit;
    color: var(--star-white);
    background: transparent;
    border: 1px solid var(--star-dim);
    border-radius: 999px;
    padding: 0.5rem 1.1rem;
    cursor: pointer;
  }

  button:hover:not(:disabled) {
    border-color: var(--accent);
    color: var(--accent);
  }

  button.primary {
    border-color: var(--accent);
    color: var(--accent);
  }

  button:disabled {
    opacity: 0.35;
    cursor: default;
  }

  .error {
    margin-top: 1rem;
    color: #ff8fa3;
    font-size: 0.85rem;
  }
</style>