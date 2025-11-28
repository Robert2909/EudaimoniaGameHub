// js/games/polvo_estelar.js
// "Polvo estelar": sandbox de partículas tipo Triple A, 100% gestual.
// - Muchas partículas siempre vivas (no se crean ni destruyen).
// - En reposo: deriva suave con trails.
// - Con pinch: fuerte atracción al puntero (las partículas lo siguen).
// - Al soltar: explosión radial muy vistosa y vuelta progresiva a la calma.

import { initShell, getContentRoot } from "../core/ui-shell.js";
import { setCurrentPage } from "../core/state.js";
import { makeCanvasResponsive, createGameLoop } from "../core/canvas-game.js";
import { initPageTransition } from "../core/transitions.js";
import { initHandInput, EudaimoniaInput } from "../core/hand-input.js";
import { initVoiceCommands } from "../core/voice-commands.js";

function renderPolvoEstelarPage() {
  document.body.classList.add("game-page");
  setCurrentPage("polvo-estelar");

  // Animación sólida de entrada.
  initPageTransition();

  // Shell superior del hub.
  initShell({
    title: "Polvo estelar",
    showBackToHub: true,
    showRestart: true,
  });

  initVoiceCommands();

  const root = getContentRoot();
  if (!root) {
    console.error("No se encontró content-root para el juego Polvo estelar.");
    return;
  }

  // Contenedor principal del juego.
  const gameSection = document.createElement("section");
  gameSection.className = "game-section";

  const mainArea = document.createElement("div");
  mainArea.className = "game-main-area";
  mainArea.style.position = "relative";

  const canvas = document.createElement("canvas");
  canvas.id = "polvo-estelar-canvas";

  mainArea.appendChild(canvas);
  gameSection.appendChild(mainArea);
  root.appendChild(gameSection);

  // Canvas responsivo 16:9 dentro del marco del hub.
  makeCanvasResponsive(canvas, { aspectRatio: 16 / 9 });
  const ctx = canvas.getContext("2d");

  // ---------------------------------------------------------------------------
  // ESTADO DEL SANDBOX
  // ---------------------------------------------------------------------------

  let cameraInitialized = false;
  let cameraError = false;

  const particles = [];
  let particleCount = 600;

  // Puntero gestual mapeado a coordenadas de canvas.
  const pointer = {
    x: 0,
    y: 0,
    isPinching: false,
    lastPinchX: 0,
    lastPinchY: 0,
  };

  // Parámetros de física / visual (se calibran en configureSimulation).
  let baseSpeed = 80;             // velocidad base de deriva (px/s)
  let attractionStrength = 260;   // fuerza hacia el puntero
  let attractionRadius = 360;     // radio de influencia
  let idleNoiseStrength = 35;     // movimiento aleatorio suave
  let frictionIdle = 0.93;
  let frictionPinch = 0.9;

  let minLineSize = 0.9;
  let maxLineSize = 2.7;

  let maxSpeedIdle = 220;
  let maxSpeedPinch = 360;

  let explosionMinSpeed = 220;
  let explosionMaxSpeed = 520;

  // Efecto visual de explosión.
  let lastExplosionTime = 0;
  const EXPLOSION_FLASH_DURATION = 0.6; // segundos

  // ---------------------------------------------------------------------------
  // ENTRADA GESTUAL
  // ---------------------------------------------------------------------------

  try {
    initHandInput({
      showOverlay: true,
      // pinchThreshold global ya configurado a 0.03 en tu proyecto.
      clickMaxDuration: 250,
    });
    cameraInitialized = true;
  } catch (err) {
    console.error("Error inicializando entrada por mano:", err);
    cameraError = true;
  }

  // Convierte coordenadas normalizadas [0..1] a coords internas del canvas.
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

  // Pinch comienza: las partículas comienzan a seguir el puntero.
  EudaimoniaInput.onDown(({ x, y }) => {
    updatePointerFromNorm(x, y);
    pointer.isPinching = true;
    pointer.lastPinchX = pointer.x;
    pointer.lastPinchY = pointer.y;
  });

  // Pinch termina (click): explosión y vuelta gradual a la calma.
  EudaimoniaInput.onClick(({ x, y }) => {
    updatePointerFromNorm(x, y);
    pointer.isPinching = false;
    pointer.lastPinchX = pointer.x;
    pointer.lastPinchY = pointer.y;
    triggerExplosion(pointer.lastPinchX, pointer.lastPinchY);
  });

  // Movimiento continuo del puntero, si la API lo ofrece.
  if (typeof EudaimoniaInput.onMove === "function") {
    EudaimoniaInput.onMove(({ x, y }) => {
      updatePointerFromNorm(x, y);
      if (pointer.isPinching) {
        pointer.lastPinchX = pointer.x;
        pointer.lastPinchY = pointer.y;
      }
    });
  } else if (typeof EudaimoniaInput.onPointerMove === "function") {
    EudaimoniaInput.onPointerMove(({ x, y }) => {
      updatePointerFromNorm(x, y);
      if (pointer.isPinching) {
        pointer.lastPinchX = pointer.x;
        pointer.lastPinchY = pointer.y;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // CONFIGURACIÓN DE SIMULACIÓN (PARTÍCULAS PERSISTENTES)
  // ---------------------------------------------------------------------------

  function configureSimulation() {
    const w = canvas.width;
    const h = canvas.height;

    const baseArea = 1280 * 720;
    const currentArea = w * h;
    const areaScale = Math.sqrt(currentArea / baseArea);

    // Densidad de partículas ajustada por tamaño.
    particleCount = Math.floor(580 * areaScale);
    particleCount = Math.max(300, Math.min(950, particleCount));

    baseSpeed = 75 * areaScale;
    idleNoiseStrength = 32 * areaScale;

    // Atracción más fuerte y radio mayor.
    attractionStrength = 260 * areaScale;
    attractionRadius = 360 * areaScale;

    minLineSize = 0.9 * areaScale;
    maxLineSize = 2.7 * areaScale;

    maxSpeedIdle = 220 * areaScale;
    maxSpeedPinch = 360 * areaScale;

    // Explosiones más vistosas.
    explosionMinSpeed = 220 * areaScale;
    explosionMaxSpeed = 520 * areaScale;

    particles.length = 0;

    const hueOptions = [195, 210, 225, 250, 270, 295];

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = baseSpeed * (0.7 + Math.random() * 0.9);
      const hue = hueOptions[Math.floor(Math.random() * hueOptions.length)];
      const sat = 60 + Math.random() * 25;
      const light = 55 + Math.random() * 15;

      const x = Math.random() * w;
      const y = Math.random() * h;

      particles.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: minLineSize + Math.random() * (maxLineSize - minLineSize),
        hue,
        sat,
        light,
        heat: 0.5 + Math.random() * 0.5, // arrancan ya algo brillantes
      });
    }

    pointer.x = w / 2;
    pointer.y = h / 2;
    pointer.lastPinchX = pointer.x;
    pointer.lastPinchY = pointer.y;
  }

  // ---------------------------------------------------------------------------
  // DINÁMICA DE PARTÍCULAS
  // ---------------------------------------------------------------------------

  function triggerExplosion(cx, cy) {
    for (const p of particles) {
      let dx = p.x - cx;
      let dy = p.y - cy;
      let dist = Math.hypot(dx, dy);

      if (dist < 1) {
        const a = Math.random() * Math.PI * 2;
        dx = Math.cos(a);
        dy = Math.sin(a);
        dist = 1;
      } else {
        dx /= dist;
        dy /= dist;
      }

      const speed =
        explosionMinSpeed +
        Math.random() * (explosionMaxSpeed - explosionMinSpeed);

      p.vx = dx * speed;
      p.vy = dy * speed;
      p.heat = 1; // todas se ponen al máximo brillo
    }

    lastExplosionTime = performance.now() / 1000;
  }

  function clampSpeed(p, maxSpeed) {
    const v = Math.hypot(p.vx, p.vy);
    if (v > maxSpeed && v > 0) {
      const factor = maxSpeed / v;
      p.vx *= factor;
      p.vy *= factor;
    }
  }

  function updateParticles(dt) {
    const w = canvas.width;
    const h = canvas.height;

    const hasAttractionCenter = pointer.isPinching;
    const attractX = pointer.x;
    const attractY = pointer.y;

    for (const p of particles) {
      // Guardamos posición previa para el trail.
      p.prevX = p.x;
      p.prevY = p.y;

      // Ruido suave constante para que nunca se queden estáticas.
      const noiseAngle = Math.random() * Math.PI * 2;
      const noise = idleNoiseStrength * dt;
      p.vx += Math.cos(noiseAngle) * noise * 0.35;
      p.vy += Math.sin(noiseAngle) * noise * 0.35;

      // Atracción amplia cuando hay pinch.
      if (hasAttractionCenter) {
        const dx = attractX - p.x;
        const dy = attractY - p.y;
        const dist = Math.hypot(dx, dy);

        if (dist < attractionRadius) {
          const nx = dx / (dist || 1);
          const ny = dy / (dist || 1);

          const t = 1 - dist / attractionRadius;
          const force = attractionStrength * (0.5 + t * 1.1);

          p.vx += nx * force * dt;
          p.vy += ny * force * dt;
          p.heat = Math.min(1, p.heat + 0.9 * dt);
        } else {
          p.heat = Math.max(0.4, p.heat - 0.25 * dt);
        }
      } else {
        // En calma siguen visibles y brillantes, pero menos intensas.
        p.heat = Math.max(0.3, p.heat - 0.20 * dt);
      }

      const friction = hasAttractionCenter ? frictionPinch : frictionIdle;
      p.vx *= friction;
      p.vy *= friction;

      // Limitamos la velocidad máxima para evitar caos incontrolable.
      const maxSpeed = hasAttractionCenter ? maxSpeedPinch : maxSpeedIdle;
      clampSpeed(p, maxSpeed);

      // Movimiento y wrap.
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      let wrapped = false;

      if (p.x < 0) {
        p.x += w;
        wrapped = true;
      } else if (p.x > w) {
        p.x -= w;
        wrapped = true;
      }

      if (p.y < 0) {
        p.y += h;
        wrapped = true;
      } else if (p.y > h) {
        p.y -= h;
        wrapped = true;
      }

      // Si hubo wrap, rompemos el trail para evitar líneas gigantes rectas.
      if (wrapped) {
        p.prevX = p.x;
        p.prevY = p.y;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // DIBUJO
  // ---------------------------------------------------------------------------

  function drawBackgroundTrail() {
    const w = canvas.width;
    const h = canvas.height;

    // Barrido suave (alpha más bajo) para que siempre se vean partículas.
    ctx.save();
    ctx.fillStyle = "rgba(2, 6, 23, 0.14)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (const p of particles) {
      const heat = Math.max(0, Math.min(1, p.heat));
      const alpha = 0.35 + 0.45 * heat; // nunca baja de 0.35

      const r = 130 + heat * 80;
      const g = 195 + heat * 70;
      const b = 255;

      ctx.lineWidth = p.size;
      ctx.strokeStyle = `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${alpha})`;

      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawExplosionFlash(nowSeconds) {
    if (!lastExplosionTime) return;
    const elapsed = nowSeconds - lastExplosionTime;
    if (elapsed > EXPLOSION_FLASH_DURATION) return;

    const t = 1 - elapsed / EXPLOSION_FLASH_DURATION;
    const alpha = 0.5 * t;
    const radius = attractionRadius * (1.1 + t * 1.6);

    ctx.save();
    const gradient = ctx.createRadialGradient(
      pointer.lastPinchX,
      pointer.lastPinchY,
      0,
      pointer.lastPinchX,
      pointer.lastPinchY,
      radius
    );
    gradient.addColorStop(0, `rgba(248, 250, 252, ${alpha})`);
    gradient.addColorStop(0.35, `rgba(56, 189, 248, ${alpha * 0.9})`);
    gradient.addColorStop(0.8, `rgba(94, 234, 212, ${alpha * 0.5})`);
    gradient.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(pointer.lastPinchX, pointer.lastPinchY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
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

  const loop = createGameLoop(({ dt, now }) => {
    drawBackgroundTrail();
    updateParticles(dt);
    drawParticles();
    drawExplosionFlash(now);
    drawCameraErrorMessage();
  });

  // ---------------------------------------------------------------------------
  // INICIO
  // ---------------------------------------------------------------------------

  configureSimulation();
  loop.start();

  window.addEventListener("resize", () => {
    configureSimulation();
  });
}

document.addEventListener("DOMContentLoaded", renderPolvoEstelarPage);
