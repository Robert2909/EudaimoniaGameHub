// js/core/canvas-game.js
// Utilidades comunes para juegos basados en canvas dentro del hub.

export function makeCanvasResponsive(canvas, options = {}) {
  const { aspectRatio = 16 / 9 } = options;

  function resize() {
    const header = document.getElementById("top-bar");
    const headerHeight = header ? header.offsetHeight : 0;
    const margin = 16;

    const availableWidth = window.innerWidth - margin * 2;
    const availableHeight = window.innerHeight - headerHeight - margin * 2;

    let width = availableWidth;
    let height = width / aspectRatio;

    if (height > availableHeight) {
      height = availableHeight;
      width = height * aspectRatio;
    }

    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }

  window.addEventListener("resize", resize);
  resize();
}

export function createGameLoop(step) {
  const state = {
    running: false,
    lastTime: 0,
  };

  let animationId = null;

  function frame(now) {
    if (!state.running) return;

    const dt = state.lastTime ? (now - state.lastTime) / 1000 : 0;
    state.lastTime = now;

    step({ dt, now });

    animationId = requestAnimationFrame(frame);
  }

  function start() {
    if (state.running) return;
    state.running = true;
    state.lastTime = performance.now();
    animationId = requestAnimationFrame(frame);
  }

  function stop() {
    state.running = false;
    if (animationId != null) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  return { state, start, stop };
}
