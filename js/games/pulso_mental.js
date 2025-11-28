// js/games/pulso_mental.js
// "Pulso mental": cada pinch genera un efecto visual distinto en el punto del gesto.
// No hay ganar ni perder, solo explosiones, anillos, espirales, lluvias y vórtices de partículas.
//
// Arquitectura integrada al hub Eudaimonia Game Hub.

import { initShell, getContentRoot } from "../core/ui-shell.js";
import { setCurrentPage } from "../core/state.js";
import { makeCanvasResponsive, createGameLoop } from "../core/canvas-game.js";
import { initPageTransition } from "../core/transitions.js";
import { initHandInput, EudaimoniaInput } from "../core/hand-input.js";
import { initVoiceCommands } from "../core/voice-commands.js";

function renderPulsoMentalPage() {
  document.body.classList.add("game-page");
  setCurrentPage("pulso-mental");

  // Animación de entrada.
  initPageTransition();

  // Shell del hub.
  initShell({
    title: "Pulso mental",
    showBackToHub: true,
    showRestart: true,
  });

  initVoiceCommands();

  const root = getContentRoot();
  if (!root) {
    console.error("No se encontró content-root para el juego Pulso mental.");
    return;
  }

  // Estructura base: sección + main-area + canvas.
  const gameSection = document.createElement("section");
  gameSection.className = "game-section";

  const mainArea = document.createElement("div");
  mainArea.className = "game-main-area";
  mainArea.style.position = "relative";

  const canvas = document.createElement("canvas");
  canvas.id = "pulso-mental-canvas";

  mainArea.appendChild(canvas);
  gameSection.appendChild(mainArea);
  root.appendChild(gameSection);

  makeCanvasResponsive(canvas, { aspectRatio: 16 / 9 });
  const ctx = canvas.getContext("2d");

  // ---------------------------------------------------------------------------
  // ESTADO GENERAL
  // ---------------------------------------------------------------------------

  let cameraInitialized = false;
  let cameraError = false;

  // Lista de efectos activos.
  const effects = [];

  const pointer = {
    x: 0,
    y: 0,
  };

  // ---------------------------------------------------------------------------
  // ENTRADA GESTUAL
  // ---------------------------------------------------------------------------

  try {
    initHandInput({
      showOverlay: true,
      pinchThreshold: 0.03, // tu valor global ideal
      clickMaxDuration: 250,
    });
    cameraInitialized = true;
  } catch (err) {
    console.error("Error inicializando entrada por mano:", err);
    cameraError = true;
  }

  // Mapeo de [0..1] a coordenadas de canvas.
  function mapPointerToCanvas(normX, normY) {
    const rect = canvas.getBoundingClientRect();

    const screenX = normX * window.innerWidth;
    const screenY = normY * window.innerHeight;

    if (
      screenX < rect.left ||
      screenX > rect.right ||
      screenY < rect.top ||
      screenY > rect.bottom
    ) {
      return null;
    }

    const localX = ((screenX - rect.left) / rect.width) * canvas.width;
    const localY = ((screenY - rect.top) / rect.height) * canvas.height;

    return { x: localX, y: localY };
  }

  function updatePointerFromNorm(normX, normY) {
    const mapped = mapPointerToCanvas(normX, normY);
    if (!mapped) return;
    pointer.x = mapped.x;
    pointer.y = mapped.y;
  }

  // Cada pinch dispara un efecto aleatorio en ese punto.
  EudaimoniaInput.onClick(({ x, y }) => {
    updatePointerFromNorm(x, y);
    spawnRandomEffect(pointer.x, pointer.y);
  });

  if (typeof EudaimoniaInput.onMove === "function") {
    EudaimoniaInput.onMove(({ x, y }) => {
      updatePointerFromNorm(x, y);
    });
  } else if (typeof EudaimoniaInput.onPointerMove === "function") {
    EudaimoniaInput.onPointerMove(({ x, y }) => {
      updatePointerFromNorm(x, y);
    });
  }

  // ---------------------------------------------------------------------------
  // SISTEMA DE EFECTOS
  // ---------------------------------------------------------------------------

  const EFFECT_TYPES = [
    "radial-burst",
    "shockwave",
    "star-lines",
    "spiral-orbit",
    "fountain",
    "implosion",
    "ring-pulse",
    "meteor-rain",
    "double-burst",
    "nebula-pop",
    "vortex",
    "supernova",
  ];

  function randomChoice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function basePalette() {
    const palettes = [
      [190, 210, 230], // azules
      [260, 280, 310], // morados
      [180, 200, 220], // cian / verde-azul
      [330, 20, 40],   // magenta / rojo
      [45, 60, 90],    // dorados
    ];
    return randomChoice(palettes);
  }

  function spawnRandomEffect(x, y) {
    const kind = randomChoice(EFFECT_TYPES);
    const w = canvas.width;
    const h = canvas.height;
    const baseArea = 1280 * 720;
    const currentArea = w * h;
    const areaScale = Math.sqrt(currentArea / baseArea) || 1;

    switch (kind) {
      case "radial-burst":
        effects.push(createRadialBurst(x, y, areaScale));
        break;
      case "shockwave":
        effects.push(createShockwave(x, y, areaScale));
        break;
      case "star-lines":
        effects.push(createStarLines(x, y, areaScale));
        break;
      case "spiral-orbit":
        effects.push(createSpiralOrbit(x, y, areaScale));
        break;
      case "fountain":
        effects.push(createFountain(x, y, areaScale));
        break;
      case "implosion":
        effects.push(createImplosion(x, y, areaScale));
        break;
      case "ring-pulse":
        effects.push(createRingPulse(x, y, areaScale));
        break;
      case "meteor-rain":
        effects.push(createMeteorRain(x, y, areaScale));
        break;
      case "double-burst":
        effects.push(createDoubleBurst(x, y, areaScale));
        break;
      case "nebula-pop":
        effects.push(createNebulaPop(x, y, areaScale));
        break;
      case "vortex":
        effects.push(createVortex(x, y, areaScale));
        break;
      case "supernova":
      default:
        effects.push(createSupernova(x, y, areaScale));
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // FACTORÍA DE EFECTOS
  // ---------------------------------------------------------------------------

  function createRadialBurst(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(130 * s);

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (220 + Math.random() * 420) * s;
      const hue = randomChoice(hues);
      const sat = 65 + Math.random() * 25;
      const light = 58 + Math.random() * 14;

      particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.1 * s + Math.random() * 1.6 * s,
        color: { hue, sat, light },
        age: 0,
      });
    }

    return {
      kind: "radial-burst",
      x,
      y,
      age: 0,
      life: 1.3,
      particles,
    };
  }

  function createShockwave(x, y, s) {
    return {
      kind: "shockwave",
      x,
      y,
      age: 0,
      life: 0.9,
      innerRadius: 0,
      maxRadius: 340 * s,
    };
  }

  function createStarLines(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(90 * s);

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = (120 + Math.random() * 180) * s;
      const hue = randomChoice(hues);
      const sat = 70 + Math.random() * 20;
      const light = 60 + Math.random() * 10;

      particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.4 * s,
        color: { hue, sat, light },
        age: 0,
      });
    }

    return {
      kind: "star-lines",
      x,
      y,
      age: 0,
      life: 1.1,
      particles,
    };
  }

  function createSpiralOrbit(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(70 * s);

    for (let i = 0; i < count; i++) {
      const radius = (18 + Math.random() * 110) * s;
      const angle = Math.random() * Math.PI * 2;
      const speed = (1.4 + Math.random() * 2.4) * (Math.random() < 0.5 ? 1 : -1);
      const hue = randomChoice(hues);
      const sat = 70 + Math.random() * 20;
      const light = 62 + Math.random() * 8;

      particles.push({
        radius,
        angle,
        angularSpeed: speed,
        size: 1.4 * s,
        color: { hue, sat, light },
      });
    }

    return {
      kind: "spiral-orbit",
      x,
      y,
      age: 0,
      life: 1.9,
      particles,
    };
  }

  function createFountain(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(90 * s);

    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * (Math.PI / 2);
      const speed = (220 + Math.random() * 360) * s;
      const hue = randomChoice(hues);
      const sat = 70 + Math.random() * 20;
      const light = 58 + Math.random() * 14;

      particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.3 * s + Math.random() * 1.6 * s,
        color: { hue, sat, light },
        age: 0,
      });
    }

    return {
      kind: "fountain",
      x,
      y,
      age: 0,
      life: 1.8,
      gravity: 380 * s,
      particles,
    };
  }

  function createImplosion(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(120 * s);
    const radiusMax = 260 * s;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * radiusMax;
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r;
      const hue = randomChoice(hues);
      const sat = 65 + Math.random() * 20;
      const light = 58 + Math.random() * 10;

      particles.push({
        x: px,
        y: py,
        px,
        py,
        vx: 0,
        vy: 0,
        size: 1.1 * s + Math.random() * 1.5 * s,
        color: { hue, sat, light },
        age: 0,
      });
    }

    return {
      kind: "implosion",
      x,
      y,
      age: 0,
      life: 1.6,
      attraction: 520 * s,
      particles,
    };
  }

  function createRingPulse(x, y, s) {
    return {
      kind: "ring-pulse",
      x,
      y,
      age: 0,
      life: 1.0,
      innerRadius: 0,
      outerRadius: 320 * s,
    };
  }

  function createMeteorRain(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(55 * s);

    for (let i = 0; i < count; i++) {
      const angle = Math.PI * 0.78 + (Math.random() - 0.5) * (Math.PI / 4);
      const speed = (320 + Math.random() * 460) * s;
      const hue = randomChoice(hues);
      const sat = 70 + Math.random() * 20;
      const light = 62 + Math.random() * 10;

      const offset = Math.random() * 200 * s;
      const px = x - Math.cos(angle) * offset;
      const py = y - Math.sin(angle) * offset;

      particles.push({
        x: px,
        y: py,
        px,
        py,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.7 * s + Math.random() * 1.7 * s,
        color: { hue, sat, light },
        age: 0,
      });
    }

    return {
      kind: "meteor-rain",
      x,
      y,
      age: 0,
      life: 1.4,
      particles,
    };
  }

  function createDoubleBurst(x, y, s) {
    const e1 = createRadialBurst(x, y, s * 0.9);
    const e2 = createRadialBurst(x, y, s * 1.3);
    e2.age = -0.18;
    return {
      kind: "double-burst",
      x,
      y,
      age: 0,
      life: 1.7,
      subEffects: [e1, e2],
    };
  }

  function createNebulaPop(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(150 * s);

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = (20 + Math.random() * 150) * s;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      const speed = (50 + Math.random() * 120) * s;
      const hue = randomChoice(hues);
      const sat = 60 + Math.random() * 25;
      const light = 52 + Math.random() * 18;

      particles.push({
        x: px,
        y: py,
        px,
        py,
        vx: Math.cos(angle) * speed * 0.5,
        vy: Math.sin(angle) * speed * 0.5,
        size: 1.1 * s + Math.random() * 1.5 * s,
        color: { hue, sat, light },
        age: 0,
      });
    }

    return {
      kind: "nebula-pop",
      x,
      y,
      age: 0,
      life: 2.2,
      particles,
    };
  }

  function createVortex(x, y, s) {
    const particles = [];
    const hues = basePalette();
    const count = Math.floor(110 * s);

    for (let i = 0; i < count; i++) {
      const radius = (30 + Math.random() * 180) * s;
      const angle = Math.random() * Math.PI * 2;
      const hue = randomChoice(hues);
      const sat = 70 + Math.random() * 20;
      const light = 60 + Math.random() * 10;

      particles.push({
        radius,
        angle,
        angularSpeed: (2 + Math.random() * 3.5) * (Math.random() < 0.5 ? 1 : -1),
        radialSpeed: -40 * s + Math.random() * 80 * s,
        size: 1.4 * s,
        color: { hue, sat, light },
      });
    }

    return {
      kind: "vortex",
      x,
      y,
      age: 0,
      life: 1.8,
      particles,
    };
  }

  function createSupernova(x, y, s) {
    // Anillo brillante + núcleo que estalla.
    const base = createRadialBurst(x, y, s * 1.2);
    const shock = createShockwave(x, y, s * 1.2);
    shock.life = 1.3;
    return {
      kind: "supernova",
      x,
      y,
      age: 0,
      life: 1.8,
      subEffects: [base, shock],
    };
  }

  // ---------------------------------------------------------------------------
  // UPDATE DE EFECTOS (todos tienen inicio y fin)
  // ---------------------------------------------------------------------------

  function updateEffects(dt) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.age += dt;

      switch (e.kind) {
        case "radial-burst":
        case "star-lines":
        case "meteor-rain":
        case "fountain":
        case "implosion":
        case "nebula-pop":
          updateParticleEffect(e, dt);
          break;
        case "shockwave":
          updateShockwave(e, dt);
          break;
        case "ring-pulse":
          updateRingPulse(e, dt);
          break;
        case "spiral-orbit":
          updateSpiralOrbit(e, dt);
          break;
        case "double-burst":
          updateDoubleBurst(e, dt);
          break;
        case "vortex":
          updateVortex(e, dt);
          break;
        case "supernova":
          updateSupernova(e, dt);
          break;
      }

      // Regla simple: si el tiempo de vida se agotó, se elimina.
      if (e.age > e.life) {
        effects.splice(i, 1);
      }
    }
  }

  function updateParticleEffect(e, dt) {
    const w = canvas.width;
    const h = canvas.height;
    const gravity = e.kind === "fountain" ? e.gravity || 0 : 0;
    const implosion = e.kind === "implosion";

    for (const p of e.particles) {
      p.age += dt;

      p.px = p.x;
      p.py = p.y;

      if (gravity !== 0) {
        p.vy += gravity * dt;
      }

      if (implosion) {
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const dist = Math.hypot(dx, dy) || 1;
        const force = (e.attraction || 500) * dt;
        p.vx += (dx / dist) * force;
        p.vy += (dy / dist) * force;
      }

      p.vx *= 0.985;
      p.vy *= 0.985;

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Si se va demasiado lejos, simplemente no la dibujaremos mucho.
      if (p.x < -200 || p.x > w + 200 || p.y < -200 || p.y > h + 200) {
        // No hace falta borrarla; el desvanecido global se encargará.
      }
    }
  }

  function updateShockwave(e, dt) {
    e.innerRadius += 320 * dt;
  }

  function updateRingPulse(e, dt) {
    e.innerRadius += 260 * dt;
  }

  function updateSpiralOrbit(e, dt) {
    for (const p of e.particles) {
      p.angle += p.angularSpeed * dt;
      // Radio colapsa suave hacia el centro para que tenga cierre visual.
      p.radius *= 0.985;
    }
  }

  function updateDoubleBurst(e, dt) {
    for (const se of e.subEffects) {
      se.age += dt;
      if (se.particles) {
        updateParticleEffect(se, dt);
      }
    }
  }

  function updateVortex(e, dt) {
    for (const p of e.particles) {
      p.angle += p.angularSpeed * dt;
      p.radius += p.radialSpeed * dt;
      p.radialSpeed *= 0.99;
    }
  }

  function updateSupernova(e, dt) {
    for (const se of e.subEffects) {
      se.age += dt;
      if (se.kind === "radial-burst") {
        updateParticleEffect(se, dt);
      } else if (se.kind === "shockwave") {
        updateShockwave(se, dt);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // DIBUJO
  // ---------------------------------------------------------------------------

  function drawBackgroundTrail() {
    const w = canvas.width;
    const h = canvas.height;

    // Barrido suave: suficientemente bajo para que siempre haya “ecos”.
    ctx.save();
    ctx.fillStyle = "rgba(2, 6, 23, 0.12)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawEffects() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const e of effects) {
      switch (e.kind) {
        case "radial-burst":
        case "star-lines":
        case "meteor-rain":
        case "fountain":
        case "implosion":
        case "nebula-pop":
          drawParticleEffect(e);
          break;
        case "shockwave":
          drawShockwave(e);
          break;
        case "ring-pulse":
          drawRingPulse(e);
          break;
        case "spiral-orbit":
          drawSpiralOrbit(e);
          break;
        case "double-burst":
          drawDoubleBurst(e);
          break;
        case "vortex":
          drawVortex(e);
          break;
        case "supernova":
          drawSupernova(e);
          break;
      }
    }

    ctx.restore();
  }

  function drawParticleEffect(e) {
    for (const p of e.particles) {
      const t = Math.max(0, Math.min(1, 1 - e.age / e.life));
      const a = 0.25 + 0.75 * t;
      const { hue, sat, light } = p.color;

      ctx.lineWidth = p.size;
      ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${light}%, ${a})`;

      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  function drawShockwave(e) {
    const t = Math.max(0, Math.min(1, e.age / e.life));
    const alpha = 0.9 * (1 - t);
    const r2 = e.maxRadius * t;

    ctx.beginPath();
    ctx.arc(e.x, e.y, r2, 0, Math.PI * 2);
    ctx.lineWidth = 14 + 10 * (1 - t);
    ctx.strokeStyle = `rgba(96, 165, 250, ${alpha})`;
    ctx.stroke();
  }

  function drawRingPulse(e) {
    const t = Math.max(0, Math.min(1, e.age / e.life));
    const alpha = 0.8 * (1 - t);
    const r = e.innerRadius;

    ctx.beginPath();
    ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
    ctx.lineWidth = 14;
    ctx.strokeStyle = `rgba(52, 211, 153, ${alpha})`;
    ctx.stroke();
  }

  function drawSpiralOrbit(e) {
    const t = Math.max(0, Math.min(1, e.age / e.life));
    for (const p of e.particles) {
      const radius = p.radius;
      const x = e.x + Math.cos(p.angle) * radius;
      const y = e.y + Math.sin(p.angle) * radius;
      const a = 0.3 + 0.7 * (1 - t);
      const { hue, sat, light } = p.color;

      const prevX = e.x + Math.cos(p.angle - 0.1) * radius;
      const prevY = e.y + Math.sin(p.angle - 0.1) * radius;

      ctx.lineWidth = p.size;
      ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${light}%, ${a})`;

      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }

  function drawDoubleBurst(e) {
    for (const se of e.subEffects) {
      if (se.particles) drawParticleEffect(se);
    }
  }

  function drawVortex(e) {
    const t = Math.max(0, Math.min(1, e.age / e.life));
    for (const p of e.particles) {
      const radius = p.radius;
      const x = e.x + Math.cos(p.angle) * radius;
      const y = e.y + Math.sin(p.angle) * radius;
      const a = 0.3 + 0.7 * (1 - t);
      const { hue, sat, light } = p.color;

      const prevX = e.x + Math.cos(p.angle - 0.12) * radius;
      const prevY = e.y + Math.sin(p.angle - 0.12) * radius;

      ctx.lineWidth = p.size;
      ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${light}%, ${a})`;

      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  }

  function drawSupernova(e) {
    for (const se of e.subEffects) {
      if (se.kind === "radial-burst") {
        drawParticleEffect(se);
      } else if (se.kind === "shockwave") {
        drawShockwave(se);
      }
    }
  }

  function drawCameraErrorMessage() {
    if (!cameraError || cameraInitialized) return;
    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    ctx.fillStyle = "rgba(127,29,29,0.92)";
    ctx.font = "15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "No se pudo usar la cámara. Revisa permisos del navegador.",
      w / 2,
      h * 0.92
    );
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // BUCLE PRINCIPAL
  // ---------------------------------------------------------------------------

  const loop = createGameLoop(({ dt }) => {
    drawBackgroundTrail();
    updateEffects(dt);
    drawEffects();
    drawCameraErrorMessage();
  });

  // ---------------------------------------------------------------------------
  // INICIO
  // ---------------------------------------------------------------------------

  loop.start();

  window.addEventListener("resize", () => {
    // Los nuevos efectos se crearán con las nuevas dimensiones en pinchs futuros.
  });
}

document.addEventListener("DOMContentLoaded", renderPulsoMentalPage);
