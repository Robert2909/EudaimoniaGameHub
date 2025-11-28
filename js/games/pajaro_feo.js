// js/games/pajaro_feo.js
// Pájaro feo - Versión ligera tipo Flappy Bird.
// Control 100% gestual: cualquier pinch dentro del canvas = salto.
//
// Se incrusta dentro de la arquitectura del hub Eudaimonia Game Hub.

import { initShell, getContentRoot } from "../core/ui-shell.js";
import { setCurrentPage } from "../core/state.js";
import { makeCanvasResponsive, createGameLoop } from "../core/canvas-game.js";
import { initPageTransition } from "../core/transitions.js";
import { initHandInput, EudaimoniaInput } from "../core/hand-input.js";
import { initVoiceCommands } from "../core/voice-commands.js";

function renderPajaroFeoPage() {
  document.body.classList.add("game-page");
  setCurrentPage("pajaro-feo");

  // Pantalla de carga / animación sólida al entrar al juego.
  initPageTransition();

  // Shell superior del hub.
  initShell({
    title: "Pájaro feo",
    showBackToHub: true,
    showRestart: true,
  });

  initVoiceCommands();

  const root = getContentRoot();
  if (!root) {
    console.error("No se encontró content-root para el juego Pájaro feo.");
    return;
  }

  // Contenedor principal del juego.
  const gameSection = document.createElement("section");
  gameSection.className = "game-section";

  const mainArea = document.createElement("div");
  mainArea.className = "game-main-area";
  mainArea.style.position = "relative";

  const canvas = document.createElement("canvas");
  canvas.id = "pajaro-feo-canvas";

  mainArea.appendChild(canvas);
  gameSection.appendChild(mainArea);
  root.appendChild(gameSection);

  // Canvas 16:9 dentro del marco del hub.
  makeCanvasResponsive(canvas, { aspectRatio: 16 / 9 });
  const ctx = canvas.getContext("2d");

  // ---------------------------------------------------------------------------
  // ESTADO DEL JUEGO
  // ---------------------------------------------------------------------------

  const GameState = {
    START: "start",
    PLAYING: "playing",
    GAMEOVER: "gameover",
  };

  let gameState = GameState.START;

  let cameraInitialized = false;
  let cameraError = false;

  // Geometría básica del pájaro.
  const bird = {
    x: 0,
    y: 0,
    vy: 0,   // píxeles / segundo
    r: 18,   // se recalibra con el tamaño del canvas
  };

  // Física (valores base, se escalan en configureGameGeometry).
  let gravity = 1700;     // px/s² (suave)
  let jumpImpulse = -500; // px/s (salto controlable)

  // Obstáculos tipo columnas.
  const pipes = [];
  let pipeSpeed = 260;    // px/s
  let pipeWidth = 70;
  let pipeGap = 220;
  let pipeSpacing = 280;

  // Suelo plano.
  let groundHeight = 70;

  // Puntuación.
  let score = 0;

  // Botón de reinicio (coords en canvas).
  let restartButtonBounds = null;

  // Nubes precalculadas para no usar random en cada frame.
  const clouds = [];

  // Anti doble salto: ignorar saltos demasiado seguidos.
  let lastJumpTime = 0;
  const MIN_JUMP_INTERVAL_MS = 120;

  // ---------------------------------------------------------------------------
  // ENTRADA GESTUAL
  // ---------------------------------------------------------------------------

  try {
    initHandInput({
      showOverlay: true,
      pinchThreshold: 0.03, // valor global que elegiste
      clickMaxDuration: 250,
    });
    cameraInitialized = true;
  } catch (err) {
    console.error("Error inicializando entrada por mano:", err);
    cameraError = true;
  }

  // Mapea coordenadas normalizadas [0..1] a coords internas del canvas.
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

  function birdJump() {
    const now = performance.now();
    if (now - lastJumpTime < MIN_JUMP_INTERVAL_MS) {
      // Evento duplicado o ruido: lo ignoramos.
      return;
    }
    lastJumpTime = now;
    bird.vy = jumpImpulse;
  }

  function restartGame() {
    score = 0;
    gameState = GameState.START;
    restartButtonBounds = null;
    pipes.length = 0;
    configureGameGeometry(); // recoloca pájaro y columnas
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

  // Un solo flujo de interacción: pinch => salto / empezar / reiniciar.
  function handleGameInteraction(normX, normY) {
    const mapped = mapPointerToCanvas(normX, normY);
    if (!mapped) return;

    switch (gameState) {
      case GameState.START:
        gameState = GameState.PLAYING;
        birdJump();
        break;
      case GameState.PLAYING:
        birdJump();
        break;
      case GameState.GAMEOVER:
        handleRestartAttempt(normX, normY);
        break;
    }
  }

  // Entrada gestual:
  // - Durante el juego normal usamos SOLO onClick para evitar dobles saltos.
  // - En GAMEOVER también aceptamos onDown, para que el botón se sienta más responsivo.

  EudaimoniaInput.onClick(({ x, y }) => {
    // START y PLAYING reaccionan a onClick
    if (gameState === GameState.START || gameState === GameState.PLAYING) {
      handleGameInteraction(x, y);
    } else if (gameState === GameState.GAMEOVER) {
      // También permitimos reinicio con onClick
      handleGameInteraction(x, y);
    }
  });

  EudaimoniaInput.onDown(({ x, y }) => {
    // Solo GAMEOVER responde a onDown, así el botón de reinicio es más fácil de activar
    if (gameState === GameState.GAMEOVER) {
      handleGameInteraction(x, y);
    }
  });

  // ---------------------------------------------------------------------------
  // CONFIGURACIÓN DE GEOMETRÍA Y ESCALADO
  // ---------------------------------------------------------------------------

  function configureGameGeometry() {
    const w = canvas.width;
    const h = canvas.height;
    const baseH = 600;
    const baseW = 1067;

    const scaleH = h / baseH;
    const scaleW = w / baseW;
    const scale = (scaleH + scaleW) / 2;

    groundHeight = 80 * scale;
    bird.r = 18 * scale;

    // Física suavizada.
    gravity = 1700 * scale;
    jumpImpulse = -500 * scale;

    // Columnas.
    pipeWidth = 80 * scale;
    pipeGap = 220 * scale;
    pipeSpacing = 280 * scale;
    pipeSpeed = 260 * scale;

    // Posición inicial del pájaro.
    bird.x = w * 0.28;
    bird.y = h * 0.5;
    bird.vy = 0;

    // Columnas iniciales.
    pipes.length = 0;
    const count = Math.ceil(w / pipeSpacing) + 3;
    let x = w * 1.2;
    for (let i = 0; i < count; i++) {
      pipes.push(createPipe(x, h));
      x += pipeSpacing;
    }

    // Nubes precalculadas (pocas, grandes, sin random por frame).
    clouds.length = 0;
    const cloudCount = 5;
    for (let i = 0; i < cloudCount; i++) {
      clouds.push({
        x: (w / cloudCount) * (i + 0.5),
        y: h * 0.15 + ((i % 2) * h * 0.05),
        rx: 70 * scale,
        ry: 40 * scale,
      });
    }
  }

  function createPipe(startX, canvasHeight) {
    const minGapY = canvasHeight * 0.25;
    const maxGapY = canvasHeight * 0.75;
    const gapCenter = minGapY + Math.random() * (maxGapY - minGapY);

    return {
      x: startX,
      gapCenter,
      scored: false,
    };
  }

  // ---------------------------------------------------------------------------
  // LÓGICA DE ACTUALIZACIÓN (dt en segundos)
  // ---------------------------------------------------------------------------

  function updateGame(dt) {
    const w = canvas.width;
    const h = canvas.height;

    if (gameState === GameState.PLAYING) {
      // Pájaro (movimiento vertical).
      bird.vy += gravity * dt;
      bird.y += bird.vy * dt;

      // Techo.
      if (bird.y - bird.r <= 0) {
        bird.y = bird.r;
        bird.vy = 0;
      }

      // Suelo.
      const floorY = h - groundHeight;
      if (bird.y + bird.r >= floorY) {
        bird.y = floorY - bird.r;
        gameState = GameState.GAMEOVER;
      }

      // Columnas: movimiento horizontal.
      const dx = pipeSpeed * dt;
      for (let i = 0; i < pipes.length; i++) {
        pipes[i].x -= dx;
      }

      // Reciclaje de columnas.
      for (let i = 0; i < pipes.length; i++) {
        const p = pipes[i];
        if (p.x + pipeWidth < 0) {
          const maxX = Math.max(...pipes.map((pp) => pp.x));
          p.x = maxX + pipeSpacing;
          const minGapY = h * 0.25;
          const maxGapY = h * 0.75;
          p.gapCenter = minGapY + Math.random() * (maxGapY - minGapY);
          p.scored = false;
        }
      }

      // Colisiones y puntuación (hitbox permisiva).
      for (let i = 0; i < pipes.length; i++) {
        const p = pipes[i];

        const gapTop = p.gapCenter - pipeGap / 2;
        const gapBottom = p.gapCenter + pipeGap / 2;

        const birdLeft = bird.x - bird.r * 0.6;
        const birdRight = bird.x + bird.r * 0.6;
        const birdTop = bird.y - bird.r * 0.75;
        const birdBottom = bird.y + bird.r * 0.75;

        const pipeLeft = p.x;
        const pipeRight = p.x + pipeWidth;

        const inPipeX = birdRight > pipeLeft && birdLeft < pipeRight;
        const hitTop = inPipeX && birdTop < gapTop;
        const hitBottom = inPipeX && birdBottom > gapBottom;

        if (hitTop || hitBottom) {
          gameState = GameState.GAMEOVER;
        }

        if (!p.scored && pipeRight < bird.x) {
          p.scored = true;
          score++;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // DIBUJO
  // ---------------------------------------------------------------------------

  function drawBackground() {
    const w = canvas.width;
    const h = canvas.height;

    // Cielo azul simple con gradiente.
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#7dd3fc");
    sky.addColorStop(0.6, "#38bdf8");
    sky.addColorStop(1, "#0ea5e9");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Nubes grandes y pocas (precalculadas).
    ctx.save();
    ctx.fillStyle = "#e0f2fe";
    for (const c of clouds) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Suelo plano.
    const gy = h - groundHeight;
    const groundGrad = ctx.createLinearGradient(0, gy, 0, h);
    groundGrad.addColorStop(0, "#22c55e");
    groundGrad.addColorStop(1, "#15803d");
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, gy, w, groundHeight);
  }

  function drawBird() {
    ctx.save();
    ctx.translate(bird.x, bird.y);

    // Sombra.
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.ellipse(
      6,
      bird.r + 9,
      bird.r * 1.3,
      bird.r * 0.55,
      0,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = "#000000";
    ctx.fill();
    ctx.restore();

    // Cuerpo ovoide.
    ctx.beginPath();
    ctx.ellipse(0, 0, bird.r * 1.1, bird.r, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#facc15";
    ctx.fill();

    // Barriga más clara.
    ctx.beginPath();
    ctx.ellipse(-bird.r * 0.15, bird.r * 0.1, bird.r * 0.8, bird.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#fde68a";
    ctx.fill();

    // Ala.
    ctx.save();
    ctx.translate(-bird.r * 0.1, -bird.r * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 0, bird.r * 0.7, bird.r * 0.55, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = "#eab308";
    ctx.fill();
    ctx.restore();

    // Ojo.
    ctx.beginPath();
    ctx.arc(bird.r * 0.35, -bird.r * 0.22, bird.r * 0.23, 0, Math.PI * 2);
    ctx.fillStyle = "#f9fafb";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bird.r * 0.43, -bird.r * 0.22, bird.r * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = "#020617";
    ctx.fill();

    // Pico triangular naranja.
    ctx.beginPath();
    ctx.moveTo(bird.r * 0.95, 0);
    ctx.lineTo(bird.r * 0.6, bird.r * 0.28);
    ctx.lineTo(bird.r * 0.6, -bird.r * 0.28);
    ctx.closePath();
    ctx.fillStyle = "#f97316";
    ctx.fill();

    ctx.restore();
  }

  function drawPipes() {
    ctx.save();

    for (const p of pipes) {
      const w = pipeWidth;
      const gapTop = p.gapCenter - pipeGap / 2;
      const gapBottom = p.gapCenter + pipeGap / 2;

      // Cuerpo de las columnas (verde simple con ligero gradiente).
      const columnGrad = ctx.createLinearGradient(p.x, 0, p.x + w, 0);
      columnGrad.addColorStop(0, "#16a34a");
      columnGrad.addColorStop(0.5, "#22c55e");
      columnGrad.addColorStop(1, "#15803d");
      ctx.fillStyle = columnGrad;

      // Columna superior.
      roundedRect(ctx, p.x, 0, w, gapTop, 12);
      ctx.fill();

      // Columna inferior.
      roundedRect(
        ctx,
        p.x,
        gapBottom,
        w,
        canvas.height - gapBottom - groundHeight,
        12
      );
      ctx.fill();

      // Tapas (simples).
      const capHeight = 14;
      ctx.fillStyle = "#bbf7d0";
      roundedRect(ctx, p.x - 3, gapTop - capHeight, w + 6, capHeight, 8);
      ctx.fill();
      roundedRect(ctx, p.x - 3, gapBottom, w + 6, capHeight, 8);
      ctx.fill();
    }

    ctx.restore();
  }

  // Helper para rectángulos redondeados.
  function roundedRect(ctx, x, y, w, h, r) {
    const min = Math.min(Math.abs(w), Math.abs(h));
    if (r > min / 2) r = min / 2;

    const signW = w >= 0 ? 1 : -1;
    const signH = h >= 0 ? 1 : -1;
    w = Math.abs(w);
    h = Math.abs(h);

    ctx.beginPath();
    ctx.moveTo(x + r * signW, y);
    ctx.lineTo(x + (w - r) * signW, y);
    ctx.quadraticCurveTo(x + w * signW, y, x + w * signW, y + r * signH);
    ctx.lineTo(x + w * signW, y + (h - r) * signH);
    ctx.quadraticCurveTo(
      x + w * signW,
      y + h * signH,
      x + (w - r) * signW,
      y + h * signH
    );
    ctx.lineTo(x + r * signW, y + h * signH);
    ctx.quadraticCurveTo(x, y + h * signH, x, y + (h - r) * signH);
    ctx.lineTo(x, y + r * signH);
    ctx.quadraticCurveTo(x, y, x + r * signW, y);
    ctx.closePath();
  }

  function drawScore() {
    ctx.save();
    ctx.fillStyle = "#f9fafb";
    ctx.font = "34px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(score.toString(), canvas.width / 2, canvas.height * 0.04);
    ctx.restore();
  }

  function drawStartScreen() {
    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    ctx.fillStyle = "rgba(15,23,42,0.35)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    const panelWidth = Math.min(w * 0.7, 560);
    const panelHeight = 230;
    const panelX = (w - panelWidth) / 2;
    const panelY = h * 0.22;

    ctx.save();
    ctx.fillStyle = "rgba(15,23,42,0.95)";
    roundedRect(ctx, panelX, panelY, panelWidth, panelHeight, 24);
    ctx.fill();

    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.font = "32px system-ui, sans-serif";
    ctx.fillStyle = "#e5e7eb";
    ctx.fillText("Pájaro feo", w / 2, panelY + 22);

    ctx.font = "18px system-ui, sans-serif";
    ctx.fillStyle = "rgba(148,163,184,0.98)";
    ctx.fillText(
      "Haz un pinch en cualquier parte del canvas",
      w / 2,
      panelY + 70
    );
    ctx.fillText(
      "para que el pájaro salte entre las columnas.",
      w / 2,
      panelY + 98
    );

    ctx.font = "15px system-ui, sans-serif";
    ctx.fillStyle = "#38bdf8";
    ctx.fillText(
      "Sin teclado ni mouse: solo índice + pulgar.",
      w / 2,
      panelY + 138
    );

    ctx.restore();
  }

  function drawGameOverOverlay() {
    const w = canvas.width;
    const h = canvas.height;

    ctx.save();
    ctx.fillStyle = "rgba(15,23,42,0.85)";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    const panelWidth = Math.min(w * 0.7, 560);
    const panelHeight = 220;
    const panelX = (w - panelWidth) / 2;
    const panelY = h * 0.2;

    ctx.save();
    ctx.fillStyle = "#020617";
    roundedRect(ctx, panelX, panelY, panelWidth, panelHeight, 24);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#f97316";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    ctx.font = "28px system-ui, sans-serif";
    ctx.fillStyle = "#fecaca";
    ctx.fillText("¡Te estampaste!", w / 2, panelY + 20);

    ctx.font = "18px system-ui, sans-serif";
    ctx.fillStyle = "rgba(148,163,184,0.98)";
    ctx.fillText(
      "El pájaro feo chocó con una columna o el suelo.",
      w / 2,
      panelY + 64
    );

    ctx.font = "18px system-ui, sans-serif";
    ctx.fillStyle = "#e5e7eb";
    ctx.fillText(`Puntaje: ${score}`, w / 2, panelY + 104);

    ctx.restore();

    // Botón de reinicio.
    const btnWidth = 260;
    const btnHeight = 56;
    const btnX = (w - btnWidth) / 2;
    const btnY = panelY + panelHeight + 28;

    ctx.save();
    ctx.fillStyle = "#38bdf8";
    roundedRect(ctx, btnX, btnY, btnWidth, btnHeight, 16);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0b1120";
    ctx.stroke();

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

    // Hitbox ampliada alrededor del botón visual
    const margin = 18; // px extra alrededor
    restartButtonBounds = {
      x: btnX - margin,
      y: btnY - margin,
      w: btnWidth + margin * 2,
      h: btnHeight + margin * 2,
    };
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
  // BUCLE PRINCIPAL (dt en segundos)
  // ---------------------------------------------------------------------------

  const loop = createGameLoop(({ dt }) => {
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    drawBackground();
    drawPipes();
    drawBird();
    drawScore();

    if (gameState === GameState.START) {
      drawStartScreen();
    }

    if (gameState === GameState.PLAYING) {
      updateGame(dt);
    }

    if (gameState === GameState.GAMEOVER) {
      drawGameOverOverlay();
    }

    drawCameraErrorMessage();
  });

  // ---------------------------------------------------------------------------
  // INICIO
  // ---------------------------------------------------------------------------

  configureGameGeometry();
  loop.start();

  window.addEventListener("resize", () => {
    configureGameGeometry();
  });
}

document.addEventListener("DOMContentLoaded", renderPajaroFeoPage);
