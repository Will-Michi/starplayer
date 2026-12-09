<script>
  import { onMount, onDestroy } from "svelte";
  import { api } from "./lib/api.js";
  import SeekBar from "./lib/seekbar/SeekBar.svelte";

  let status = $state({ state: "stopped", position_secs: 0, duration_secs: null });
  let trackName = $state("");
  let error = $state("");
  let timer;

  const title = $derived(trackName || "Abre una pista para empezar");

  async function refresh() {
    try {
      status = await api.status();
    } catch (e) {
      error = String(e);
    }
  }

  async function openTrack() {
    error = "";
    try {
      const path = await api.pickAudioFile();
      if (!path) return;
      await api.playFile(path);
      trackName = path.split(/[\\/]/).pop().replace(/\.[^.]+$/, "");
      await refresh();
    } catch (e) {
      error = String(e);
    }
  }

  async function togglePlay() {
    error = "";
    try {
      if (status.state === "playing") await api.pause();
      else if (status.state === "paused") await api.resume();
      await refresh();
    } catch (e) {
      error = String(e);
    }
  }

  async function seek(seconds) {
    error = "";
    try {
      await api.seek(seconds);
      await refresh();
    } catch (e) {
      error = String(e);
    }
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
      <button onclick={openTrack}>Abrir</button>
      <button
        class="primary"
        onclick={togglePlay}
        disabled={status.state === "stopped"}
      >
        {status.state === "playing" ? "Pausa" : "Reproducir"}
      </button>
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
    margin: 0 0 1rem;
    font-size: 1.05rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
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
    gap: 0.75rem;
    justify-content: center;
    margin-top: 1.5rem;
  }

  button {
    font: inherit;
    color: var(--star-white);
    background: transparent;
    border: 1px solid var(--star-dim);
    border-radius: 999px;
    padding: 0.5rem 1.4rem;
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