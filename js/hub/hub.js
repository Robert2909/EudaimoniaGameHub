// js/hub/hub.js

import { initShell, getContentRoot } from "../core/ui-shell.js";
import { GAMES } from "../core/config.js";
import { setCurrentPage } from "../core/state.js";
import { goToGame } from "../core/navigation.js";
import { initPageTransition } from "../core/transitions.js";
import { initVoiceCommands } from "../core/voice-commands.js";

function renderHub() {
  document.body.classList.remove("game-page");

  // Splash / pantalla de carga al entrar al hub
  initPageTransition();

  initShell({
    title: "Menú principal",
    showBackToHub: false,
    showRestart: false
  });

  initVoiceCommands();

  setCurrentPage("hub");

  const root = getContentRoot();
  if (!root) return;

  const intro = document.createElement("section");
  intro.className = "hub-section hub-intro";

  const h1 = document.createElement("h1");
  h1.textContent = "Eudaimonia Game Hub";

  const p = document.createElement("p");
  p.textContent =
    "Bienvenido/a al Eudaimonia Game Hub, tu portal a una colección de juegos interactivos diseñados para explorar el bienestar y la felicidad. ¡Elige un juego y comienza tu aventura!";

  intro.appendChild(h1);
  intro.appendChild(p);

  const gamesSection = document.createElement("section");
  gamesSection.className = "hub-section hub-games";

  const gamesGrid = document.createElement("div");
  gamesGrid.className = "hub-games-grid";

  GAMES.forEach(game => {
    const card = document.createElement("article");
    card.className = "game-card";

    const title = document.createElement("h2");
    title.textContent = game.name;

    const desc = document.createElement("p");
    desc.textContent = game.description;

    const btn = document.createElement("button");
    btn.className = "btn-primary";
    btn.textContent = "Abrir juego";
    btn.addEventListener("click", () => goToGame(game.id));

    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(btn);
    gamesGrid.appendChild(card);
  });

  gamesSection.appendChild(gamesGrid);
  root.appendChild(intro);
  root.appendChild(gamesSection);
}

document.addEventListener("DOMContentLoaded", renderHub);
