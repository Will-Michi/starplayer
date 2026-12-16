/* ==========================================================================
   STARFIELD.JS
   Cielo animado en canvas, sin librerías:
     1. Campo de estrellas con parpadeo y parálaje suave con el ratón.
     2. Constelaciones reales (Osa Mayor, Casiopea, Orión, Cisne) que
        descienden lentamente y aumentan su brillo cada cierto tiempo.
     3. Estrellas fugaces ocasionales.
   ========================================================================== */

(function () {
  'use strict';

  const A = (window.StarPlayer = window.StarPlayer || {});

  const canvas = document.getElementById('starfield');
  const fgCanvas = document.getElementById('constellations');
  if (!canvas || !fgCanvas) return;

  const ctx = canvas.getContext('2d');
  const fg = fgCanvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const palette = {
    star: [223, 232, 255],
    line: [168, 85, 247],
    node: [216, 180, 254],
    dim: 1                        // atenuación extra en el tema claro
  };

  /* ------------------------------------------------------------------ */
  /* Definición de constelaciones                                        */
  /* Coordenadas normalizadas (0..1) dentro de su caja; r = radio del    */
  /* nodo. Las formas siguen las figuras reales: el carro de la Osa, la  */
  /* W de Casiopea, el reloj de arena de Orión y la cruz del Cisne.      */
  /* ------------------------------------------------------------------ */

  const CONSTELLATIONS = [
    {
      name: 'Osa Mayor',
      scale: 0.175,                  // fracción del alto de la ventana
      fx: 0.33, fy: 0.10,           // posición inicial (fracción de ventana)
      stars: [
        [0.06, 0.30, 1.6],           // Alkaid
        [0.22, 0.10, 1.5],           // Mizar
        [0.40, 0.20, 1.7],           // Alioth
        [0.58, 0.30, 1.5],           // Megrez
        [0.62, 0.56, 1.7],           // Phecda
        [0.84, 0.46, 1.9],           // Merak
        [0.88, 0.16, 2.1]            // Dubhe
      ],
      links: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]
    },
    {
      name: 'Casiopea',
      scale: 0.125,
      fx: 0.64, fy: 0.02,
      stars: [
        [0.02, 0.35, 1.7],           // Segin
        [0.26, 0.70, 1.6],           // Ruchbah
        [0.50, 0.22, 2.1],           // Gamma Cas
        [0.74, 0.75, 1.9],           // Schedar
        [0.98, 0.40, 1.7]            // Caph
      ],
      links: [[0, 1], [1, 2], [2, 3], [3, 4]]
    },
    {
      name: 'Orión',
      scale: 0.175,
      fx: 0.55, fy: 0.55,
      stars: [
        [0.16, 0.06, 2.2],           // Betelgeuse
        [0.78, 0.10, 1.9],           // Bellatrix
        [0.38, 0.46, 1.6],           // Alnitak
        [0.50, 0.48, 1.7],           // Alnilam
        [0.62, 0.50, 1.6],           // Mintaka
        [0.24, 0.92, 1.8],           // Saiph
        [0.86, 0.94, 2.2]            // Rigel
      ],
      links: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]]
    },
    {
      name: 'Cisne',
      scale: 0.15,
      fx: 0.03, fy: 0.58,
      stars: [
        [0.44, 0.04, 2.0],           // Deneb
        [0.52, 0.40, 1.7],           // Sadr
        [0.60, 0.94, 1.6],           // Albireo
        [0.06, 0.66, 1.8],           // Gienah
        [0.98, 0.14, 1.7]            // Delta Cygni
      ],
      links: [[0, 1], [1, 2], [3, 1], [1, 4]]
    }
  ];

  const FLARE_MS = 2400;       // duración de un aumento de brillo
  const FLARE_EVERY = [7000, 16000]; // cada cuánto brilla cada constelación

  /* ------------------------------------------------------------------ */
  /* Estado                                                              */
  /* ------------------------------------------------------------------ */

  let width = 0;
  let height = 0;
  let dpr = 1;
  let stars = [];
  let meteors = [];
  let instances = [];
  let mouse = { x: 0.5, y: 0.5 };
  let targetMouse = { x: 0.5, y: 0.5 };
  let rafId = null;
  let running = true;
  let lastTime = 0;
  let elapsed = 0;
  let nextMeteorIn = 2600;
  const FRAME_MS = 1000 / 30;  // 30 fps: suficiente para un fondo decorativo
  let lastDraw = 0;

  /* ------------------------------------------------------------------ */
  /* Utilidades                                                          */
  /* ------------------------------------------------------------------ */

  function parseColor(value, fallback) {
    const v = (value || '').trim();
    const m = v.match(/^#([0-9a-f]{6})$/i);
    if (m) {
      return [
        parseInt(m[1].slice(0, 2), 16),
        parseInt(m[1].slice(2, 4), 16),
        parseInt(m[1].slice(4, 6), 16)
      ];
    }
    return fallback;
  }

  function readPalette() {
    const cs = getComputedStyle(document.documentElement);
    palette.star = parseColor(cs.getPropertyValue('--star'), [223, 232, 255]);
    palette.line = parseColor(cs.getPropertyValue('--accent'), [168, 85, 247]);
    palette.node = parseColor(cs.getPropertyValue('--accent-2'), [216, 180, 254]);

    /* el canvas de constelaciones ilumina en oscuro y tiñe en claro;
       en claro además se atenúa para no ensuciar el texto */
    const theme = document.documentElement.getAttribute('data-theme');
    fgCanvas.style.mixBlendMode = theme === 'claro' ? 'multiply' : 'screen';
    palette.dim = theme === 'claro' ? 0.55 : 1;
  }

  function rgba(rgb, a) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a + ')';
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    [canvas, fgCanvas].forEach(function (cv) {
      cv.width = Math.floor(width * dpr);
      cv.height = Math.floor(height * dpr);
      cv.style.width = width + 'px';
      cv.style.height = height + 'px';
    });

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fg.setTransform(dpr, 0, 0, dpr, 0, 0);

    buildStars();
    buildConstellations();
  }

  function buildStars() {
    const area = width * height;
    const count = Math.max(70, Math.min(260, Math.round(area / 9000)));
    stars = [];

    for (let i = 0; i < count; i++) {
      const roll = Math.random();
      stars.push({
        x: Math.random(),
        y: Math.random(),
        radius: roll > 0.95 ? 1.9 : roll > 0.78 ? 1.25 : 0.35 + Math.random() * 0.7,
        depth: 0.25 + Math.random() * 0.75,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 1.35,
        tint: Math.random() > 0.82
      });
    }
  }

  function buildConstellations() {
    const now = performance.now();

    instances = CONSTELLATIONS.map(function (def, i) {
      const scale = Math.max(90, Math.min(220, height * def.scale));

      return {
        def: def,
        scale: scale,
        x: def.fx * width,
        y: def.fy * height,
        speed: 4 + Math.random() * 5,          // px/s hacia abajo
        depth: 0.5 + Math.random() * 0.4,      // parálaje
        phase: Math.random() * Math.PI * 2,    // fase del pulso lento
        nextFlare: now + 2200 + i * 2600 + Math.random() * 3000,
        flareAt: 0
      };
    });
  }

  function spawnMeteor() {
    const fromLeft = Math.random() > 0.5;
    meteors.push({
      x: fromLeft
        ? Math.random() * width * 0.45
        : width * (0.55 + Math.random() * 0.45),
      y: Math.random() * height * 0.32,
      vx: (fromLeft ? 1 : -1) * (240 + Math.random() * 220),
      vy: 110 + Math.random() * 90,
      life: 0,
      maxLife: 1.1 + Math.random() * 0.7,
      length: 90 + Math.random() * 80
    });
  }

  /* ------------------------------------------------------------------ */
  /* Dibujo: estrellas                                                   */
  /* ------------------------------------------------------------------ */

  function drawStars(time) {
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const twinkle = 0.28 + 0.72 * Math.abs(Math.sin(time * s.speed + s.phase));
      const px = s.x * width + (mouse.x - 0.5) * 30 * s.depth;
      const py = s.y * height + (mouse.y - 0.5) * 30 * s.depth;

      ctx.globalAlpha = twinkle * (0.45 + s.depth * 0.55);
      ctx.fillStyle = s.tint ? rgba(palette.node, 1) : rgba(palette.star, 1);
      ctx.beginPath();
      ctx.arc(px, py, s.radius * (0.55 + s.depth * 0.65), 0, Math.PI * 2);
      ctx.fill();

      // destello en cruz para las estrellas más brillantes
      if (s.radius > 1.7) {
        ctx.globalAlpha = twinkle * 0.3;
        ctx.fillRect(px - 7, py - 0.4, 14, 0.8);
        ctx.fillRect(px - 0.4, py - 7, 0.8, 14);
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ */
  /* Dibujo: constelaciones (en el canvas superior, sobre el vidrio)     */
  /* Cada una desciende despacio, respira con un pulso lento y cada X    */
  /* tiempo tiene un "flare": sube de brillo, se dibuja con halo y baja.  */
  /* ------------------------------------------------------------------ */

  function drawConstellations(now, dt) {
    const t = now / 1000;

    for (let c = 0; c < instances.length; c++) {
      const inst = instances[c];
      const def = inst.def;

      /* descenso lento y reciclado al salir por abajo */
      if (!reduceMotion) {
        inst.y += inst.speed * dt;

        const boxH = def.scale * inst.scale;
        if (inst.y > height + 40) {
          inst.y = -boxH - 60;
          inst.x = Math.random() * Math.max(20, width - def.scale * inst.scale * 1.1);
        }
      }

      /* brillo: pulso lento + flare periódico */
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.35 + inst.phase);
      let boost = 0;

      if (!reduceMotion) {
        if (inst.flareAt === 0 && now >= inst.nextFlare) {
          inst.flareAt = now;
        }
        if (inst.flareAt !== 0) {
          const p = (now - inst.flareAt) / FLARE_MS;
          if (p >= 1) {
            inst.flareAt = 0;
            inst.nextFlare = now + FLARE_EVERY[0] + Math.random() * (FLARE_EVERY[1] - FLARE_EVERY[0]);
          } else {
            boost = Math.sin(Math.PI * p);
          }
        }
      }

      const px = inst.x + (mouse.x - 0.5) * 16 * inst.depth;
      const py = inst.y + (mouse.y - 0.5) * 16 * inst.depth;

      /* líneas entre estrellas */
      const lineAlpha = Math.min(0.9, (0.20 + 0.12 * pulse + 0.5 * boost) * palette.dim);
      fg.strokeStyle = rgba(palette.line, lineAlpha.toFixed(3));
      fg.lineWidth = 1 + boost * 0.9;
      fg.lineCap = 'round';
      fg.lineJoin = 'round';

      if (boost > 0.05) {
        fg.shadowColor = rgba(palette.node, 0.85);
        fg.shadowBlur = 12 * boost;
      }

      fg.beginPath();
      for (let l = 0; l < def.links.length; l++) {
        const a = def.stars[def.links[l][0]];
        const b = def.stars[def.links[l][1]];
        fg.moveTo(px + a[0] * inst.scale, py + a[1] * inst.scale);
        fg.lineTo(px + b[0] * inst.scale, py + b[1] * inst.scale);
      }
      fg.stroke();
      fg.shadowBlur = 0;

      /* estrellas de la constelación */
      for (let s = 0; s < def.stars.length; s++) {
        const st = def.stars[s];
        const sx = px + st[0] * inst.scale;
        const sy = py + st[1] * inst.scale;
        const twinkle = 0.55 + 0.45 * Math.sin(t * (0.8 + s * 0.17) + inst.phase + s);
        const nodeAlpha = Math.min(1, (0.4 + 0.45 * twinkle + 0.5 * boost) * palette.dim);
        const r = st[2] * (0.85 + 0.5 * boost);

        // halo suave
        fg.fillStyle = rgba(palette.node, (nodeAlpha * 0.28).toFixed(3));
        fg.beginPath();
        fg.arc(sx, sy, r * 2.8, 0, Math.PI * 2);
        fg.fill();

        // núcleo
        fg.fillStyle = rgba(palette.star, nodeAlpha.toFixed(3));
        fg.beginPath();
        fg.arc(sx, sy, r, 0, Math.PI * 2);
        fg.fill();

        // cruz de luz en los picos del flare
        if (boost > 0.35 && st[2] >= 1.8) {
          const arm = r * (3.2 + 2.4 * boost);
          fg.strokeStyle = rgba(palette.star, (boost * 0.75).toFixed(3));
          fg.lineWidth = 0.9;
          fg.beginPath();
          fg.moveTo(sx - arm, sy);
          fg.lineTo(sx + arm, sy);
          fg.moveTo(sx, sy - arm);
          fg.lineTo(sx, sy + arm);
          fg.stroke();
        }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Dibujo: estrellas fugaces                                           */
  /* ------------------------------------------------------------------ */

  function drawMeteors(dt) {
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.life += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;

      const progress = m.life / m.maxLife;
      if (progress >= 1) {
        meteors.splice(i, 1);
        continue;
      }

      const alpha = Math.sin(Math.PI * progress) * 0.85;
      const norm = Math.hypot(m.vx, m.vy);
      const tailX = m.x - (m.vx / norm) * m.length;
      const tailY = m.y - (m.vy / norm) * m.length;

      const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, 'rgba(255,255,255,' + alpha + ')');
      grad.addColorStop(0.35, rgba(palette.node, alpha * 0.55));
      grad.addColorStop(1, rgba(palette.line, 0));

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();

      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Bucle                                                               */
  /* ------------------------------------------------------------------ */

  function frame(now) {
    if (!running) return;

    // En segundo plano o en modo ahorro, el bucle se detiene del todo.
    // A.starfield.start() lo vuelve a encender al regresar.
    if (A.isIdle && A.isIdle()) {
      rafId = null;
      return;
    }

    if (now - lastDraw < FRAME_MS) {
      rafId = requestAnimationFrame(frame);
      return;
    }

    const dt = Math.min((now - lastTime) / 1000 || 0, 0.1);
    lastDraw = now;
    lastTime = now;
    elapsed += dt;

    mouse.x += (targetMouse.x - mouse.x) * 0.045;
    mouse.y += (targetMouse.y - mouse.y) * 0.045;

    if (!reduceMotion) {
      nextMeteorIn -= dt * 1000;
      if (nextMeteorIn <= 0) {
        spawnMeteor();
        nextMeteorIn = 4200 + Math.random() * 5200;
      }
    }

    ctx.clearRect(0, 0, width, height);
    fg.clearRect(0, 0, width, height);
    drawStars(elapsed);
    drawConstellations(now, dt);
    drawMeteors(dt);

    rafId = requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ */
  /* Ciclo de vida                                                       */
  /* ------------------------------------------------------------------ */

  function start() {
    if (rafId !== null) return;
    running = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  window.addEventListener('resize', resize, { passive: true });

  window.addEventListener('pointermove', function (e) {
    targetMouse.x = e.clientX / width;
    targetMouse.y = e.clientY / height;
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  });

  readPalette();
  resize();
  start();

  /* ------------------------------------------------------------------ */
  /* API pública                                                         */
  /* ------------------------------------------------------------------ */

  A.starfield = {
    /** Vuelve a leer los colores del tema activo. */
    refreshTheme: readPalette,

    /** Constelaciones dibujadas en este momento (depuración). */
    constellationCount: function () {
      return instances.length;
    },

    /** Fuerza un aumento de brillo (útil para probar la animación). */
    flare: function (index) {
      const now = performance.now();
      const list = typeof index === 'number' ? [instances[index]] : instances;
      list.forEach(function (inst) {
        if (inst) inst.flareAt = now;
      });
    },

    start: start,
    stop: stop
  };
})();
