// js/core/navigation.js

import { GAMES } from "./config.js";
import { setCurrentPage } from "./state.js";

export function goToHub() {
  setCurrentPage("hub");
  window.location.href = "../index.html";
}

export function goToGame(gameId) {
  const game = GAMES.find(g => g.id === gameId);
  if (!game) {
    console.warn(`Juego no encontrado: ${gameId}`);
    return;
  }
  setCurrentPage(gameId);
  window.location.href = game.htmlPath; // p.ej. "games/demo.html"
}

export function restartPage() {
  window.location.reload();
}
