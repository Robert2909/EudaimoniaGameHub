// js/core/hand-input.js
// Capa de interacción unificada: convierte los datos de la mano
// en un "mouse virtual" (puntero + pinch como clic) reutilizable por todos los juegos.

import { initHandTracking } from "./hand-tracking.js";

const DEFAULT_PINCH_THRESHOLD = 0.03;
const DEFAULT_CLICK_MAX_DURATION = 250;

let listeners = {
  move: [],
  down: [],
  up: [],
  click: [],
};

let state = {
  x: 0.5,
  y: 0.5,
  isPinching: false,
  isDown: false,
  hasHand: false,
};

let lastPinchDownTime = 0;
let lastFrameInfo = null;

let overlayCanvas = null;
let overlayCtx = null;

function createOverlayCanvas() {
  overlayCanvas = document.createElement("canvas");
  overlayCanvas.id = "eudaimonia-hand-overlay";
  overlayCanvas.style.position = "fixed";
  overlayCanvas.style.left = "0";
  overlayCanvas.style.top = "0";
  overlayCanvas.style.width = "100vw";
  overlayCanvas.style.height = "100vh";
  overlayCanvas.style.pointerEvents = "none";
  overlayCanvas.style.zIndex = "9999";
  overlayCanvas.style.background = "transparent";
  overlayCanvas.style.border = "none";
  overlayCanvas.style.boxShadow = "none";
  document.body.appendChild(overlayCanvas);

  overlayCtx = overlayCanvas.getContext("2d");

  const resize = () => {
    overlayCanvas.width = window.innerWidth;
    overlayCanvas.height = window.innerHeight;
  };

  window.addEventListener("resize", resize);
  resize();
}

function drawOverlay(frame) {
  if (!overlayCtx || !overlayCanvas) return;

  const ctx = overlayCtx;
  const w = overlayCanvas.width;
  const h = overlayCanvas.height;

  ctx.clearRect(0, 0, w, h);

  if (!frame || !frame.hasHand) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.font = "14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#CBD5F5";
    ctx.fillText("Mano no detectada", w / 2, h - 40);
    ctx.restore();
    return;
  }

  const pointerX = state.x * w;
  const pointerY = state.y * h;
  const thumbX = frame.thumbX * w;
  const thumbY = frame.thumbY * h;

  // Línea entre índice y pulgar
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = state.isPinching ? "#22c55e" : "#0ea5e9";
  ctx.beginPath();
  ctx.moveTo(pointerX, pointerY);
  ctx.lineTo(thumbX, thumbY);
  ctx.stroke();
  ctx.restore();

  // Puntero (índice)
  ctx.save();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(pointerX, pointerY, 16, 0, Math.PI * 2);
  ctx.strokeStyle = state.isDown ? "#f97316" : "#0ea5e9";
  ctx.stroke();

  if (state.isDown) {
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = "#f97316";
    ctx.fill();
  }
  ctx.restore();

  // Pulgar
  ctx.save();
  ctx.beginPath();
  ctx.arc(thumbX, thumbY, 10, 0, Math.PI * 2);
  ctx.fillStyle = state.isPinching ? "#22c55e" : "#94a3b8";
  ctx.fill();
  ctx.restore();
}

function emit(eventName, payload) {
  const list = listeners[eventName];
  if (!list) return;
  list.forEach((fn) => {
    try {
      fn(payload);
    } catch (err) {
      console.error(`Error en listener de ${eventName}:`, err);
    }
  });
}

export const EudaimoniaInput = {
  onMove(handler) {
    listeners.move.push(handler);
  },
  onDown(handler) {
    listeners.down.push(handler);
  },
  onUp(handler) {
    listeners.up.push(handler);
  },
  onClick(handler) {
    listeners.click.push(handler);
  },
  getState() {
    return { ...state };
  },
};

export function initHandInput(options = {}) {
  const {
    pinchThreshold = DEFAULT_PINCH_THRESHOLD,
    clickMaxDuration = DEFAULT_CLICK_MAX_DURATION,
    showOverlay = true,
  } = options;

  if (showOverlay && !overlayCanvas) {
    createOverlayCanvas();
  }

  initHandTracking((frame) => {
    lastFrameInfo = frame;

    if (!frame.hasHand) {
      if (state.isDown) {
        state.isDown = false;
        emit("up", { x: state.x, y: state.y });
      }
      state.hasHand = false;
      state.isPinching = false;
      drawOverlay(frame);
      return;
    }

    state.hasHand = true;

    state.x = clamp01(frame.indexX);
    state.y = clamp01(frame.indexY);

    const wasPinching = state.isPinching;
    state.isPinching = frame.distance < pinchThreshold;

    emit("move", { x: state.x, y: state.y });

    if (!wasPinching && state.isPinching) {
      state.isDown = true;
      lastPinchDownTime = performance.now();
      emit("down", { x: state.x, y: state.y });
    } else if (wasPinching && !state.isPinching) {
      const now = performance.now();
      const duration = now - lastPinchDownTime;

      state.isDown = false;
      emit("up", { x: state.x, y: state.y });

      if (duration <= clickMaxDuration) {
        emit("click", { x: state.x, y: state.y });
      }
    }

    if (showOverlay) {
      drawOverlay(frame);
    }
  });
}

function clamp01(v) {
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}
