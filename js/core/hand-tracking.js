// js/core/hand-tracking.js
// Capa de percepción: obtiene landmarks de la mano con MediaPipe Hands
// y entrega datos normalizados listos para la capa de entrada.

let initialized = false;

export function initHandTracking(onFrame) {
  if (initialized) {
    console.warn("hand-tracking ya inicializado.");
    return;
  }
  initialized = true;

  if (typeof Hands === "undefined" || typeof Camera === "undefined") {
    console.error(
      "MediaPipe Hands o Camera no están disponibles. " +
        "Asegúrate de incluir los scripts de MediaPipe en el HTML del juego " +
        "antes de cargar los módulos de la lógica."
    );
    return;
  }

  const videoElement = document.createElement("video");
  videoElement.style.display = "none";
  videoElement.setAttribute("playsinline", "true");
  document.body.appendChild(videoElement);

  const hands = new Hands({
    locateFile: (file) =>
      `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });

  hands.setOptions({
    maxNumHands: 1,
    modelComplexity: 1,
    minDetectionConfidence: 0.7,
    minTrackingConfidence: 0.7,
  });

  hands.onResults((results) => {
    const landmarksList = results.multiHandLandmarks;
    const landmarks = landmarksList && landmarksList[0];

    if (!landmarks) {
      onFrame({
        hasHand: false,
        indexX: null,
        indexY: null,
        thumbX: null,
        thumbY: null,
        distance: null,
        rawLandmarks: null,
      });
      return;
    }

    const thumbTip = landmarks[4];
    const indexTip = landmarks[8];

    // Reflejamos en X para que se sienta como mouse frente a la cámara
    const indexX = 1 - indexTip.x;
    const indexY = indexTip.y;
    const thumbX = 1 - thumbTip.x;
    const thumbY = thumbTip.y;

    const dx = indexTip.x - thumbTip.x;
    const dy = indexTip.y - thumbTip.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    onFrame({
      hasHand: true,
      indexX,
      indexY,
      thumbX,
      thumbY,
      distance,
      rawLandmarks: landmarks,
    });
  });

  const camera = new Camera(videoElement, {
    onFrame: async () => {
      await hands.send({ image: videoElement });
    },
    width: 640,
    height: 480,
  });

  camera.start();
}
