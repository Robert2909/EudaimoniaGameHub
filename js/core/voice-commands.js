// js/core/voice-commands.js
// Comandos de voz universales para el hub y los juegos.
// - El micrófono funciona como interruptor global ON/OFF (persistente).
// - Reconocimiento tolerante y flexible para nombres de juegos y comandos.
//
// Se apoya en js/core/config.js, donde GAMES tiene:
// { id, name, shortName, description, htmlPath, tags }

import { GAMES } from "./config.js";

// IDs de la barra creados por ui-shell.js
let micButton = null;
let prefixSpan = null;
let transcriptSpan = null;

let recognition = null;

// listening = si SpeechRecognition está corriendo justo ahora
let listening = false;

// voiceEnabled = sistema de voz encendido (mic azul) o apagado (mic gris).
// Este valor se persiste entre páginas.
let voiceEnabled = false;

const STORAGE_KEY = "egh_voice_enabled";

export function initVoiceCommands() {
  micButton = document.getElementById("voice-mic-button");
  prefixSpan = document.getElementById("voice-text-prefix");
  transcriptSpan = document.getElementById("voice-text-transcript");

  if (!micButton || !prefixSpan || !transcriptSpan) {
    // No hay barra de voz en esta pantalla.
    return;
  }

  // Leemos el estado global almacenado
  const stored = window.localStorage.getItem(STORAGE_KEY);
  voiceEnabled = stored === "1";

  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    prefixSpan.textContent = "Comandos de voz no disponibles en este navegador";
    micButton.classList.add("voice-mic-button--disabled");
    micButton.disabled = true;
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = "es-MX";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  micButton.addEventListener("click", toggleVoiceEnabled);

  recognition.addEventListener("result", (event) => {
    const result = event.results[0][0];
    const raw = result.transcript || "";
    const confidence = result.confidence || 0;

    transcriptSpan.textContent = raw;
    handleTranscript(raw, confidence);
  });

  recognition.addEventListener("end", () => {
    listening = false;
    updateMicUI();

    // Si el sistema de voz sigue encendido, volvemos a escuchar automáticamente
    if (voiceEnabled) {
      setTimeout(() => {
        startRecognitionIfNeeded();
      }, 150);
    } else {
      if (prefixSpan && !prefixSpan.dataset.locked) {
        prefixSpan.textContent = "Comandos de voz desactivados";
      }
    }
  });

  recognition.addEventListener("error", () => {
    listening = false;
    updateMicUI();
    if (prefixSpan) {
      prefixSpan.textContent = "Hubo un problema al escuchar";
    }
  });

  // Estado inicial del UI según lo último que eligió el usuario
  updateMicUI();
  if (voiceEnabled) {
    prefixSpan.textContent = "Comandos de voz activados";
    startRecognitionIfNeeded();
  } else {
    prefixSpan.textContent = "Comandos de voz desactivados";
  }
}

// ---------------------------------------------------------------------------
// ON / OFF GLOBAL DEL MICRÓFONO
// ---------------------------------------------------------------------------

function toggleVoiceEnabled() {
  if (!recognition) return;

  voiceEnabled = !voiceEnabled;
  window.localStorage.setItem(STORAGE_KEY, voiceEnabled ? "1" : "0");

  if (voiceEnabled) {
    if (prefixSpan) {
      prefixSpan.dataset.locked = "true";
      prefixSpan.textContent = "Comandos de voz activados";
    }
    startRecognitionIfNeeded();
  } else {
    if (prefixSpan) {
      prefixSpan.dataset.locked = "true";
      prefixSpan.textContent = "Comandos de voz desactivados";
    }
    if (listening) {
      try {
        recognition.stop();
      } catch (err) {
        console.error("Error al detener reconocimiento:", err);
      }
      listening = false;
    }
  }

  updateMicUI();
}

function startRecognitionIfNeeded() {
  if (!recognition) return;
  if (!voiceEnabled) return;
  if (listening) return;

  try {
    recognition.start();
    listening = true;
    updateMicUI();

    if (prefixSpan && !prefixSpan.dataset.locked) {
      prefixSpan.textContent = "Escuchando…";
    }
    if (transcriptSpan) transcriptSpan.textContent = "";
  } catch (err) {
    console.error("Error al iniciar reconocimiento:", err);
  }
}

// Actualiza la apariencia del botón del micrófono según ON/OFF
function updateMicUI() {
  if (!micButton) return;
  micButton.classList.toggle("voice-mic-button--active", voiceEnabled);
}

// ---------------------------------------------------------------------------
// MANEJO DE TRANSCRIPCIONES
// ---------------------------------------------------------------------------

function handleTranscript(rawText, confidence) {
  if (!prefixSpan) return;

  const normalized = normalize(rawText);
  const inMenu = isInMenu();

  let handled = false;
  if (inMenu) {
    handled = handleMenuCommand(normalized);
  } else {
    handled = handleGameCommand(normalized);
  }

  if (handled) {
    prefixSpan.textContent = "Dijiste:";
  } else {
    prefixSpan.textContent = "No entendí el comando:";
  }
  prefixSpan.dataset.locked = "true";

  // Tras un pequeño tiempo, volvemos al estado "Escuchando…" si la voz sigue activa.
  setTimeout(() => {
    if (!prefixSpan) return;
    if (!voiceEnabled) return;
    prefixSpan.dataset.locked = "";
    prefixSpan.textContent = "Escuchando…";
  }, 1200);
}

// ---------------------------------------------------------
// LÓGICA DE MENÚ: “jugar/abrir/entrar + juego”
// ---------------------------------------------------------

function handleMenuCommand(text) {
  const verbs = [
    "jugar", "abrir", "entrar", "iniciar", "empezar", "ir",
    "entrar a", "abrir juego", "jugar a"
  ];

  const hasVerb = verbs.some(v => fuzzyIncludes(text, normalize(v)));
  if (!hasVerb) return false;

  // Quitamos palabras de relleno para quedarnos con algo tipo "pulso veloz"
  let cleaned = text;

  const garbage = [
    "jugar", "abrir", "entrar", "iniciar", "empezar", "ir",
    "juego", "al", "a", "el", "la", "los", "las",
    "por favor", "quiero", "podrias", "podrías", "me gustaria", "me gustaría"
  ];

  for (const g of garbage) {
    const re = new RegExp("\\b" + g + "\\b", "g");
    cleaned = cleaned.replace(re, " ");
  }

  cleaned = cleaned.replace(/\s+/g, " ").trim();
  if (!cleaned) return false;

  let bestGame = null;
  let bestScore = 0;

  for (const game of GAMES) {
    if (!game) continue;

    const candidatesRaw = [
      game.name,
      game.shortName,
      game.id,
      ...(game.tags || [])
    ].filter(Boolean);

    const candidates = candidatesRaw.map(c => normalize(c));

    for (const c of candidates) {
      if (!c) continue;

      if (fuzzyIncludes(cleaned, c) || fuzzyIncludes(c, cleaned)) {
        const score = c.length; // preferimos coincidencias más largas
        if (score > bestScore) {
          bestScore = score;
          bestGame = game;
        }
      }
    }
  }

  if (!bestGame || !bestGame.htmlPath) {
    return false;
  }

  // Desde index.html, htmlPath ya es relativo: "games/pajaro_feo.html"
  window.location.href = bestGame.htmlPath;
  return true;
}

// ---------------------------------------------------------
// LÓGICA EN JUEGOS: “salir / menú / reiniciar”
// ---------------------------------------------------------

function handleGameCommand(text) {
  const exitPatterns = [
    "salir", "regresar", "volver", "volver al menu", "ir al menu",
    "menu principal", "regresa", "regresar al menu", "sal del juego",
  ];

  if (
    containsAny(text, exitPatterns) ||
    exitPatterns.some(p => fuzzyIncludes(text, normalize(p)))
  ) {
    window.location.href = "../index.html";
    return true;
  }

  const restartPatterns = [
    "reiniciar", "reinicia", "reiniciar juego", "empezar de nuevo",
    "volver a empezar", "reinicia el juego", "resetear", "reset",
  ];

  if (
    containsAny(text, restartPatterns) ||
    restartPatterns.some(p => fuzzyIncludes(text, normalize(p)))
  ) {
    window.location.reload();
    return true;
  }

  return false;
}

// ---------------------------------------------------------
// UTILIDADES
// ---------------------------------------------------------

function containsAny(text, patterns) {
  return patterns.some((p) => text.includes(p));
}

function normalize(str) {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")   // Quita acentos
    .replace(/[^a-z0-9ñ\s]/g, " ")      // Quita signos de puntuación
    .replace(/\s+/g, " ")
    .trim();
}

// Coincidencia tolerante: permite errores de hasta ~30 %
function fuzzyIncludes(haystack, needle) {
  if (!haystack || !needle) return false;

  if (haystack.includes(needle)) return true;

  const maxDistance = Math.floor(needle.length * 0.3);
  let mismatches = 0;
  let i = 0, j = 0;

  while (i < haystack.length && j < needle.length) {
    if (haystack[i] !== needle[j]) {
      mismatches++;
      if (mismatches > maxDistance) return false;
      j++;
    } else {
      i++;
      j++;
    }
  }

  return true;
}

function isInMenu() {
  const path = window.location.pathname || "";
  return /index\.html$/.test(path) || /\/$/.test(path);
}
