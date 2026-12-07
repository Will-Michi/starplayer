<script>
  // Shell principal. Por ahora solo muestra el estado del motor de audio.
  import { invoke } from "@tauri-apps/api/core";
  import { onMount, onDestroy } from "svelte";

  let status = $state({ state: "stopped", position_secs: 0, duration_secs: null });
  let error = $state("");
  let timer;

  async function refresh() {
    try {
      status = await invoke("status");
    } catch (e) {
      error = String(e);
    }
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
    <p>Estado: {status.state}</p>
    <p>
      {status.position_secs.toFixed(1)} s
      {#if status.duration_secs}/ {status.duration_secs.toFixed(1)} s{/if}
    </p>
    {#if error}<p class="error">{error}</p>{/if}
  </section>
</main>

<style>
  .shell {
    height: 100%;
    display: grid;
    place-items: center;
    padding: 2rem;
  }
  .panel {
    border-radius: var(--radius-panel);
    background: var(--space-nebula);
    padding: 2rem 2.5rem;
    min-width: 320px;
  }
  h1 {
    font-weight: 300;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--accent);
  }
  .error {
    color: #ff8fa3;
  }
</style>
