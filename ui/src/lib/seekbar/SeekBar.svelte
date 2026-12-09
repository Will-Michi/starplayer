<script>
  let { position = 0, duration = null, onseek } = $props();

  let track;
  let dragging = $state(false);
  let dragValue = $state(0);

  const ratio = $derived(
    duration && duration > 0
      ? Math.min(Math.max((dragging ? dragValue : position) / duration, 0), 1)
      : 0
  );

  // Puntos decorativos que titilan con retrasos distintos
  const specks = Array.from({ length: 24 }, (_, i) => ({
    left: (i / 23) * 100,
    delay: (i * 0.37) % 4,
    size: 1 + (i % 3) * 0.5,
  }));

  function secondsFromEvent(e) {
    const rect = track.getBoundingClientRect();
    const r = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    return r * (duration ?? 0);
  }

  function down(e) {
    if (!duration) return;
    dragging = true;
    dragValue = secondsFromEvent(e);
    track.setPointerCapture(e.pointerId);
  }

  function move(e) {
    if (dragging) dragValue = secondsFromEvent(e);
  }

  function up(e) {
    if (!dragging) return;
    dragging = false;
    onseek?.(secondsFromEvent(e));
  }
</script>

<div
  class="seek"
  bind:this={track}
  role="slider"
  tabindex="0"
  aria-label="Posición de la pista"
  aria-valuemin="0"
  aria-valuemax={duration ?? 0}
  aria-valuenow={position}
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
>
  <div class="rail"></div>
  <div class="trail" style:width="{ratio * 100}%"></div>

  {#each specks as s}
    <span
      class="speck"
      style:left="{s.left}%"
      style:width="{s.size}px"
      style:height="{s.size}px"
      style:animation-delay="{s.delay}s"
    ></span>
  {/each}

  <div class="comet" style:left="{ratio * 100}%">
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 9.2l7.1-.6z"
        fill="currentColor"
      />
    </svg>
  </div>
</div>

<style>
  .seek {
    position: relative;
    height: 28px;
    cursor: pointer;
    touch-action: none;
    user-select: none;
  }

  .rail,
  .trail {
    position: absolute;
    top: 50%;
    left: 0;
    transform: translateY(-50%);
    border-radius: 2px;
  }

  .rail {
    right: 0;
    height: 1px;
    background: var(--star-dim);
  }

  .trail {
    height: 2px;
    background: var(--star-white);
    box-shadow: 0 0 6px rgba(244, 246, 255, 0.5);
  }

  .speck {
    position: absolute;
    top: 50%;
    border-radius: 50%;
    background: var(--star-white);
    opacity: 0.2;
    transform: translate(-50%, -50%);
    animation: twinkle 3s ease-in-out infinite;
    pointer-events: none;
  }

  .comet {
    position: absolute;
    top: 50%;
    color: var(--accent);
    transform: translate(-50%, -50%);
    filter: drop-shadow(0 0 6px var(--accent));
    pointer-events: none;
  }

  .comet svg {
    display: block;
  }

  @keyframes twinkle {
    0%,
    100% {
      opacity: 0.15;
    }
    50% {
      opacity: 0.7;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .speck {
      animation: none;
      opacity: 0.4;
    }
  }
</style>