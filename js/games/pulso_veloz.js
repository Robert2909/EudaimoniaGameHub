// js/games/pulso_veloz.js
// Se incrusta dentro de la arquitectura existente del hub.

import { initShell, getContentRoot } from "../core/ui-shell.js";
import { setCurrentPage } from "../core/state.js";
import { makeCanvasResponsive, createGameLoop } from "../core/canvas-game.js";
import { initPageTransition } from "../core/transitions.js";
import { initHandInput, EudaimoniaInput } from "../core/hand-input.js";
import { initVoiceCommands } from "../core/voice-commands.js";

function renderDemoPage() {
  document.body.classList.add("game-page");
  setCurrentPage("pulso-veloz");

  // Pantalla de carga / animación sólida al entrar al juego
  initPageTransition();

  // Barra superior + marco del contenido
  initShell({
    title: "Pulso Veloz",
    showBackToHub: true,
    showRestart: true,
  });

  initVoiceCommands();

  const root = getContentRoot();
  if (!root) {
    console.error("No se encontró content-root para el juego demo.");
    return;
  }

  // Sección principal del juego, respetando la arquitectura y estilos
  const gameSection = document.createElement("section");
  gameSection.className = "game-section";

  const mainArea = document.createElement("div");
  mainArea.className = "game-main-area";
  mainArea.style.position = "relative";

  const canvas = document.createElement("canvas");
  canvas.id = "pulso-veloz-canvas";

  mainArea.appendChild(canvas);
  gameSection.appendChild(mainArea);
  root.appendChild(gameSection);

  makeCanvasResponsive(canvas, { aspectRatio: 16 / 9 });

  const ctx = canvas.getContext("2d");

  // --- ESTADO DEL JUEGO ------------------------------------------------------

  let score = 0;
  let missed = 0;
  let targets = [];
  let lastSpawnTime = 0;

  const SPAWN_INTERVAL = 1600; // ms
  const TARGET_LIFETIME = 4500; // ms
  const TARGET_RADIUS = 40; // radio visual base (px lógicos)
  const HIT_RADIUS_MULT = 2.2; // radio de impacto muy tolerante

  const SCORE_TO_WIN = 20;
  const MISSES_TO_LOSE = 10;

  // "playing" | "won" | "lost"
  let gameState = "playing";

  // Área del botón de reinicio (en coordenadas internas de canvas)
  let restartButtonBounds = null;

  function addScore(delta = 0) {
    score += delta;
    if (gameState === "playing" && score >= SCORE_TO_WIN) {
      gameState = "won";
      targets = [];
    }
  }

  function addMiss() {
    missed += 1;
    if (gameState === "playing" && missed >= MISSES_TO_LOSE) {
      gameState = "lost";
      targets = [];
    }
  }

  function restartGame() {
    score = 0;
    missed = 0;
    targets = [];
    lastSpawnTime = 0;
    gameState = "playing";
    restartButtonBounds = null;
  }

  let cameraInitialized = false;
  let cameraError = false;

  // --- ENTRADA POR MANO (sin tocar la lógica de reconocimiento) --------------

  try {
    initHandInput({
      showOverlay: true,
      pinchThreshold: 0.03,
      clickMaxDuration: 250,
    });
    cameraInitialized = true;
  } catch (err) {
    console.error("Error inicializando entrada por mano:", err);
    cameraError = true;
  }

  // Mapea coordenadas normalizadas [0..1] de pantalla a coords internas del canvas.
  // Si el puntero está fuera del rectángulo del canvas, devolvemos null para
  // que el juego IGNORE completamente ese pinch (límite absoluto de interacción).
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

  // Colisión con orbes usando un radio de impacto más amplio.
  function handleClickOnTargets(normX, normY) {
    const mapped = mapPointerToCanvas(normX, normY);
    if (!mapped) return; // fuera del canvas, ignoramos

    const { x: px, y: py } = mapped;
    const dpr = window.devicePixelRatio || 1;
    const visualRadius = TARGET_RADIUS * dpr;
    const hitRadius = visualRadius * HIT_RADIUS_MULT; // hitbox grande

    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      const dx = px - t.x;
      const dy = py - t.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= hitRadius) {
        targets.splice(i, 1);
        addScore(1);
        break;
      }
    }
  }

  function handleRestartAttempt(normX, normY) {
    if (!restartButtonBounds) return;
    const mapped = mapPointerToCanvas(normX, normY);
    if (!mapped) return;

    const { x, y } = mapped;
    const { x: bx, y: by, w: bw, h: bh } = restartButtonBounds;

    if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) {
      restartGame();
    }
  }

  // Unificamos interacción gestual: pinchDown y click
  function handleGameInteraction(normX, normY) {
    if (gameState === "playing") {
      handleClickOnTargets(normX, normY);
    } else {
      // Ganaste o perdiste: solo se atiende al botón de reinicio
      handleRestartAttempt(normX, normY);
    }
  }

  // Contamos impacto al iniciar el pinch (down)...
  EudaimoniaInput.onDown(({ x, y }) => {
    handleGameInteraction(x, y);
  });

  // ...y también cuando termina un pinch corto (click).
  EudaimoniaInput.onClick(({ x, y }) => {
    handleGameInteraction(x, y);
  });

  // --- UTILIDADES DE JUEGO ---------------------------------------------------

  function spawnTarget(now) {
    const dpr = window.devicePixelRatio || 1;
    const r = TARGET_RADIUS * dpr;

    const w = canvas.width;
    const h = canvas.height;

    const x = r + Math.random() * (w - r * 2);
    const y = r + Math.random() * (h - r * 2);

    targets.push({ x, y, bornAt: now });
  }

  function drawBackground() {
    const w = canvas.width;
    const h = canvas.height;

    const gradient = ctx.createRadialGradient(
      w * 0.5,
      h * 0.2,
      0,
      w * 0.5,
      h * 0.7,
      Math.max(w, h)
    );
    gradient.addColorStop(0, "#1e293b");
    gradient.addColorStop(1, "#020617");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = Math.random() * 3;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#38bdf8";
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTarget(target, lifeRatio) {
    const { x, y } = target;
    const dpr = window.devicePixelRatio || 1;
    const r = TARGET_RADIUS * dpr;
    const glowAlpha = 0.6 * (1 - lifeRatio);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r + 18, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(56, 189, 248, ${glowAlpha})`;
    ctx.fill();
    ctx.restore();

    ctx.save();
    const gradient = ctx.createRadialGradient(x - 10, y - 10, 0, x, y, r);
    gradient.addColorStop(0, "#e0f2fe");
    gradient.addColorStop(1, "#0284c7");
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  function drawScoreAndHints() {
    ctx.save();
    ctx.font = "20px system-ui, sans-serif";
    ctx.fillStyle = "#e5e7eb";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(`Puntuación: ${score} / ${SCORE_TO_WIN}`, 18, 16);

    ctx.font = "14px system-ui, sans-serif";
    ctx.fillStyle = "rgba(148,163,184,0.9)";
    ctx.fillText(
      `Orbes perdidas: ${missed} / ${MISSES_TO_LOSE}`,
      18,
      44
    );

    ctx.restore();
  }

  function drawCameraErrorMessage() {
    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    ctx.fillStyle = "rgba(127,29,29,0.92)";
    ctx.font = "16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "No se pudo usar la cámara. Revisa permisos del navegador.",
      w / 2,
      h / 2
    );
    ctx.restore();
  }

  // --- PANTALLA DE VICTORIA / DERROTA ----------------------------------------

  function drawGameOverOverlay() {
    const w = canvas.width;
    const h = canvas.height;
    const isWin = gameState === "won";

    // Fondo semitransparente en todo el canvas
    ctx.save();
    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // Tarjeta principal
    const cardWidth = Math.min(w * 0.7, 560);
    const cardHeight = 190;
    const cardX = (w - cardWidth) / 2;
    const cardY = h * 0.25;

    ctx.save();
    ctx.fillStyle = "#020617"; // azul marino muy oscuro
    ctx.fillRect(cardX, cardY, cardWidth, cardHeight);
    ctx.lineWidth = 3;
    ctx.strokeStyle = isWin ? "#22c55e" : "#f97316";
    ctx.strokeRect(cardX, cardY, cardWidth, cardHeight);
    ctx.restore();

    // Texto dentro de la tarjeta
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.font = "26px system-ui, sans-serif";
    ctx.fillStyle = isWin ? "#bbf7d0" : "#fecaca";
    ctx.fillText(
      isWin ? "¡Victoria gestual!" : "Has perdido esta partida",
      w / 2,
      cardY + 22
    );

    ctx.font = "16px system-ui, sans-serif";
    ctx.fillStyle = "rgba(148,163,184,0.95)";
    ctx.fillText(
      isWin
        ? "Has alcanzado la meta de orbes."
        : "Se escaparon demasiadas orbes.",
      w / 2,
      cardY + 58
    );

    ctx.font = "17px system-ui, sans-serif";
    ctx.fillStyle = "#e5e7eb";
    ctx.fillText(
      `Puntuación final: ${score} / ${SCORE_TO_WIN}`,
      w / 2,
      cardY + 92
    );
    ctx.fillText(
      `Orbes perdidas: ${missed} / ${MISSES_TO_LOSE}`,
      w / 2,
      cardY + 120
    );

    ctx.restore();

    // Botón de reinicio (tarjeta separada)
    const btnWidth = 260;
    const btnHeight = 56;
    const btnX = (w - btnWidth) / 2;
    const btnY = cardY + cardHeight + 28;

    ctx.save();
    ctx.fillStyle = isWin ? "#38bdf8" : "#f97316";
    ctx.fillRect(btnX, btnY, btnWidth, btnHeight);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0f172a";
    ctx.strokeRect(btnX, btnY, btnWidth, btnHeight);

    ctx.font = "18px system-ui, sans-serif";
    ctx.fillStyle = "#0b1120";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      "Reiniciar (haz pinch aquí)",
      btnX + btnWidth / 2,
      btnY + btnHeight / 2
    );
    ctx.restore();

    // Bounds del botón para la detección gestual
    restartButtonBounds = {
      x: btnX,
      y: btnY,
      w: btnWidth,
      h: btnHeight,
    };
  }

  // --- BUCLE PRINCIPAL -------------------------------------------------------

  const loop = createGameLoop(({ now }) => {
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    drawBackground();

    if (gameState === "playing") {
      if (!lastSpawnTime) lastSpawnTime = now;
      if (now - lastSpawnTime > SPAWN_INTERVAL) {
        spawnTarget(now);
        lastSpawnTime = now;
      }

      // Actualizamos orbes y contamos pérdidas
      targets = targets.filter((t) => {
        const age = now - t.bornAt;
        if (age > TARGET_LIFETIME) {
          addMiss();
          return false;
        }
        const lifeRatio = age / TARGET_LIFETIME;
        drawTarget(t, lifeRatio);
        return true;
      });
    } else {
      // Si no estamos jugando, no generamos ni movemos orbes
      targets.forEach((t) => drawTarget(t, 0));
    }

    drawScoreAndHints();

    if (cameraError) {
      drawCameraErrorMessage();
    }

    if (gameState === "won" || gameState === "lost") {
      drawGameOverOverlay();
    }
  });

  loop.start();
}

document.addEventListener("DOMContentLoaded", renderDemoPage);
