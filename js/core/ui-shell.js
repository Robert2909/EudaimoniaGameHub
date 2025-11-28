// js/core/ui-shell.js
// Shell superior compartido por el hub y todos los juegos.
// También expone getContentRoot() para que el hub y los juegos
// tengan un contenedor consistente dentro del layout.

export function initShell(options = {}) {
  const {
    title = "",
    showBackToHub = false,
    showRestart = false,
  } = options;

  // Si ya hay un header anterior, lo eliminamos para recrearlo limpio
  // (útil al cambiar entre páginas dentro de la misma pestaña).
  let header = document.querySelector(".app-shell-header");
  if (header) {
    header.remove();
  }

  header = document.createElement("header");
  header.className = "app-shell-header";

  // --- LADO IZQUIERDO: branding + back ---
  const left = document.createElement("div");
  left.className = "app-shell-left";

  if (showBackToHub) {
    const backBtn = document.createElement("button");
    backBtn.className = "shell-icon-button shell-back-button";
    backBtn.type = "button";
    backBtn.textContent = "←";
    backBtn.title = "Volver al menú";

    backBtn.addEventListener("click", () => {
      window.location.href = "../index.html";
    });

    left.appendChild(backBtn);
  }

  const brand = document.createElement("div");
  brand.className = "app-shell-brand";

  const brandTitle = document.createElement("div");
  brandTitle.className = "app-shell-brand-title";
  brandTitle.textContent = "EUDAIMONIA GAME HUB";

  const pageTitle = document.createElement("div");
  pageTitle.className = "app-shell-page-title";
  pageTitle.textContent = title || "Menú principal";

  brand.appendChild(brandTitle);
  brand.appendChild(pageTitle);
  left.appendChild(brand);

  // --- CENTRO: BARRA DE VOZ ---
  const center = document.createElement("div");
  center.className = "app-shell-center";

  const voiceBar = document.createElement("div");
  voiceBar.className = "voice-command-bar";
  voiceBar.id = "voice-command-bar";
  voiceBar.innerHTML = `
    <button
      type="button"
      class="voice-mic-button"
      id="voice-mic-button"
      aria-label="Activar comandos de voz"
    >
      <span class="voice-mic-icon"></span>
    </button>
    <div class="voice-text-wrap">
      <span class="voice-text-prefix" id="voice-text-prefix">
        Di un comando de voz…
      </span>
      <span class="voice-text-transcript" id="voice-text-transcript"></span>
    </div>
  `;
  center.appendChild(voiceBar);

  // --- LADO DERECHO: acciones (reiniciar, etc.) ---
  const right = document.createElement("div");
  right.className = "app-shell-right";

  if (showBackToHub) {
    const hubBtn = document.createElement("button");
    hubBtn.className = "shell-secondary-button";
    hubBtn.type = "button";
    hubBtn.textContent = "Volver al hub";

    hubBtn.addEventListener("click", () => {
      window.location.href = "../index.html";
    });

    right.appendChild(hubBtn);
  }

  if (showRestart) {
    const restartBtn = document.createElement("button");
    restartBtn.className = "shell-secondary-button";
    restartBtn.type = "button";
    restartBtn.textContent = "Reiniciar";

    restartBtn.addEventListener("click", () => {
      window.location.reload();
    });

    right.appendChild(restartBtn);
  }

  header.appendChild(left);
  header.appendChild(center);
  header.appendChild(right);

  // Insertamos el header al inicio del body.
  document.body.prepend(header);

  // Nos aseguramos de que exista el contenedor de contenido.
  getContentRoot();
}

/**
 * Devuelve el nodo raíz donde el hub y los juegos deben inyectar su contenido.
 * Respeta el #app-root existente si ya estaba en el HTML original.
 */
export function getContentRoot() {
  // Intentamos usar un contenedor principal existente, si lo hubiera.
  let appRoot = document.getElementById("app-root");
  if (!appRoot) {
    appRoot = document.createElement("div");
    appRoot.id = "app-root";
    appRoot.className = "app-root";
    document.body.appendChild(appRoot);
  }

  // Dentro de app-root mantenemos un content-root reutilizable.
  let contentRoot = document.getElementById("content-root");
  if (!contentRoot) {
    contentRoot = document.createElement("main");
    contentRoot.id = "content-root";
    contentRoot.className = "content-root";
    appRoot.appendChild(contentRoot);
  }

  return contentRoot;
}
