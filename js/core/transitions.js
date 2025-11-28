// js/core/transitions.js
// Maneja el overlay tipo "pantalla de carga" en hub y juegos.

// ⏱️ Variables globales para duración total
export const SPLASH_TOTAL_MS = 2500; // duración total del splash (ms)
export const SPLASH_FADE_MS = 500;   // parte destinada al fade-out (ms)

let overlayEl = null;

function ensureOverlay() {
  if (overlayEl) return overlayEl;

  overlayEl = document.createElement("div");
  overlayEl.id = "page-overlay";
  overlayEl.className = "overlay-hidden"; // empezamos oculto

  // Contenido centro (logo + texto)
  const inner = document.createElement("div");
  inner.id = "splash-inner";

  // Explosión minimalista (anillo)
  const burst = document.createElement("div");
  burst.id = "splash-burst";

  // Logo
  const logo = document.createElement("img");
  logo.id = "splash-logo";
  logo.alt = "Eudaimonia Game Hub Logo";

  // Soportar que estemos en / o en /games/
  logo.src = window.location.pathname.includes("/games/")
    ? "../assets/img/logo.png"
    : "assets/img/logo.png";

  // Título
  const title = document.createElement("div");
  title.id = "splash-title";
  title.textContent = "Eudaimonia Game Hub";

  // Orden: burst detrás, luego logo, luego texto
  inner.appendChild(burst);
  inner.appendChild(logo);
  inner.appendChild(title);
  overlayEl.appendChild(inner);

  document.body.appendChild(overlayEl);
  return overlayEl;
}

/**
 * Inicializa la animación de splash/carga para la página actual.
 * Se llama en el hub y en cada juego.
 */
export function initPageTransition() {
  const overlay = ensureOverlay();

  // Mostrar overlay inmediatamente
  overlay.classList.remove("overlay-hidden", "overlay-fade-out");
  overlay.classList.add("overlay-active");

  const visibleTime = Math.max(SPLASH_TOTAL_MS - SPLASH_FADE_MS, 0);

  // Después del tiempo "visible", iniciamos fade-out
  setTimeout(() => {
    overlay.classList.add("overlay-fade-out");

    // Tras el fade-out, ocultamos completamente
    setTimeout(() => {
      overlay.classList.remove("overlay-active", "overlay-fade-out");
      overlay.classList.add("overlay-hidden");
    }, SPLASH_FADE_MS);
  }, visibleTime);
}
