const viewer = document.querySelector("#model-viewer");
const viewerStage = document.querySelector(".viewer-stage");
const viewerState = document.querySelector("#viewer-state");
const loadingCopy = document.querySelector("#loading-copy");
const viewCube = document.querySelector("#view-cube");
const viewCubeRotator = document.querySelector(".view-cube-rotator");
const fullscreenButton = document.querySelector("#fullscreen");
const animationButton = document.querySelector("[data-animation-toggle]");
const modelSelect = document.querySelector("#model-select");
const modelsCount = document.querySelector("#models-count");
const alternateRendererCanvas = document.querySelector("#alternate-renderer-canvas");
const displayModeButtons = [...document.querySelectorAll("[data-display-mode]")];
const backgroundButtons = [...document.querySelectorAll("[data-background]")];
const exposureButtons = [...document.querySelectorAll("[data-exposure]")];
let activeModel = null;
let availableModels = [];
let currentManifest = "";
let loadingModels = false;
let lastManifestError = "";
let viewerModelReady = false;
let animationAvailable = false;
let animationPlaying = false;
let displayMode = "rendered";
let displayModeLoading = false;
let displayModeRendererPromise = null;
let displayModeRenderer = null;
const cubeOrbitByOrientation = {
  front: "0deg 90deg",
  right: "90deg 90deg",
  back: "180deg 90deg",
  left: "-90deg 90deg",
  top: "0deg 0deg",
  bottom: "0deg 180deg",
};
const cubeAnglesByOrientation = {
  iso: [-30, -47],
  front: [-18, -12],
  right: [-18, -102],
  back: [-18, 168],
  left: [-18, 78],
  top: [-72, -35],
  bottom: [72, -35],
};
const horizontalCubeOrientations = ["front", "right", "back", "left"];
const visibleCubeFaces = {
  iso: ["front", "right", "bottom"],
  front: ["front", "right", "top"],
  right: ["right", "back", "top"],
  back: ["back", "left", "top"],
  left: ["left", "front", "top"],
  top: ["top", "front", "right"],
  bottom: ["bottom", "front", "right"],
};
let cubeDrag = null;
let suppressCubeClick = false;

function updateDisplayModeControls() {
  displayModeButtons.forEach((button) => {
    button.disabled = !viewerModelReady || displayModeLoading;
    button.setAttribute("aria-pressed", String(button.dataset.displayMode === displayMode));
  });
  modelSelect.disabled =
    availableModels.length === 0 || !viewerModelReady || displayModeLoading;
}

function updateAnimationControl() {
  animationButton.hidden = !viewerModelReady || !animationAvailable;
  animationButton.disabled = !viewerModelReady || !animationAvailable;
  const label = animationPlaying ? "Pausar animação" : "Reproduzir animação";
  animationButton.setAttribute("aria-label", label);
  animationButton.setAttribute("aria-pressed", String(animationPlaying));
  animationButton.title = label;
}

function resetAnimationControl() {
  if (animationPlaying) {
    viewer.pause();
  }
  animationAvailable = false;
  animationPlaying = false;
  updateAnimationControl();
}

function resizeAlternateRenderer() {
  displayModeRenderer?.resize();
}

function syncAlternateCameraFromViewer() {
  displayModeRenderer?.syncCameraFromViewer();
}

async function ensureAlternateRenderer() {
  if (!displayModeRendererPromise) {
    displayModeRendererPromise = import("./display-mode-renderer.js").then(
      ({createDisplayModeRenderer}) => {
        displayModeRenderer = createDisplayModeRenderer({
          viewer,
          stage: viewerStage,
          canvas: alternateRendererCanvas,
          onCameraChange: () => syncViewCubeToCamera(),
        });
        return displayModeRenderer;
      },
    );
  }

  try {
    return await displayModeRendererPromise;
  } catch (error) {
    displayModeRendererPromise = null;
    throw error;
  }
}

async function applyAlternateDisplayMode(mode) {
  const renderer = await ensureAlternateRenderer();
  const source = `./models/${encodeURIComponent(activeModel.file)}`;
  await renderer.setMode(mode, source);
  displayMode = mode;
  updateDisplayModeControls();
}

async function selectDisplayMode(mode) {
  if (!viewerModelReady || displayModeLoading || mode === displayMode) {
    return;
  }

  if (mode === "rendered") {
    displayMode = mode;
    viewerStage.dataset.displayMode = mode;
    alternateRendererCanvas.hidden = true;
    displayModeRenderer?.setMode(mode);
    viewerState.textContent = "Modelo pronto";
    viewerState.classList.remove("is-error");
    updateDisplayModeControls();
    return;
  }

  displayModeLoading = true;
  loadingCopy.classList.remove("is-hidden");
  updateDisplayModeControls();
  try {
    await applyAlternateDisplayMode(mode);
    viewerState.textContent = "Modelo pronto";
    viewerState.classList.remove("is-error");
  } catch (error) {
    restoreRenderedMode(error);
  } finally {
    displayModeLoading = false;
    loadingCopy.classList.add("is-hidden");
    updateDisplayModeControls();
  }
}

function restoreRenderedMode(error) {
  console.error("Erro ao ativar o modo de exibição:", error);
  displayMode = "rendered";
  viewerStage.dataset.displayMode = displayMode;
  alternateRendererCanvas.hidden = true;
  displayModeRenderer?.setMode("rendered");
  viewerState.textContent = "Modo de exibição indisponível";
  viewerState.classList.add("is-error");
  updateDisplayModeControls();
}

async function reloadAlternateDisplay() {
  const mode = displayMode;
  displayModeLoading = true;
  loadingCopy.classList.remove("is-hidden");
  updateDisplayModeControls();
  try {
    if (displayMode === mode) {
      await applyAlternateDisplayMode(mode);
    }
  } catch (error) {
    restoreRenderedMode(error);
  } finally {
    displayModeLoading = false;
    loadingCopy.classList.add("is-hidden");
    updateDisplayModeControls();
  }
}

function setCamera(orbit, radius, smooth = false) {
  if (!activeModel) {
    return;
  }

  const cameraRadius = radius ?? activeModel.focus.radius;
  const target = activeModel.focus.target.map((coordinate) => `${coordinate}m`).join(" ");
  const minimumOrbit = `auto auto ${Math.max(activeModel.focus.radius * 0.1, 0.01)}m`;
  const maximumOrbit = `auto auto ${activeModel.focus.radius * 2}m`;
  if (viewer.getAttribute("min-camera-orbit") !== minimumOrbit) {
    viewer.setAttribute("min-camera-orbit", minimumOrbit);
  }
  if (viewer.getAttribute("max-camera-orbit") !== maximumOrbit) {
    viewer.setAttribute("max-camera-orbit", maximumOrbit);
  }
  viewer.cameraTarget = target;
  viewer.cameraOrbit = `${orbit} ${cameraRadius}m`;
  viewer.fieldOfView = "auto";
  if (!smooth) {
    viewer.jumpCameraToGoal();
  }
  document.querySelectorAll("[data-orbit]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.orbit === orbit));
  });
  const orientation =
    Object.keys(cubeOrbitByOrientation).find((key) => cubeOrbitByOrientation[key] === orbit) ?? "iso";
  updateViewCubeOrientation(orientation, orientation, orientation !== "iso");
  syncAlternateCameraFromViewer();
}

function getCurrentCameraOrbitInDegrees() {
  const { theta, phi, radius } = viewer.getCameraOrbit();
  return {
    theta: (theta * 180) / Math.PI,
    phi: (phi * 180) / Math.PI,
    radius,
  };
}

function updateViewCubeOrientation(orientation, visibleOrientation, isAligned = false) {
  viewCube.dataset.orientation = orientation;
  viewCubeRotator.style.transform = "";
  viewCube.classList.remove("is-dragging", "is-camera-following");
  viewCube.querySelectorAll("[data-view-orientation]").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(isAligned && button.dataset.viewOrientation === visibleOrientation),
    );
    button.style.pointerEvents = visibleCubeFaces[visibleOrientation].includes(button.dataset.viewOrientation)
      ? "auto"
      : "none";
  });
}

function fitCamera() {
  if (!activeModel) {
    return;
  }

  const { theta, phi } = getCurrentCameraOrbitInDegrees();
  setCamera(`${theta}deg ${phi}deg`);
}

function zoomCamera(factor) {
  if (!activeModel) {
    return;
  }

  const { theta, phi, radius: currentRadius } = getCurrentCameraOrbitInDegrees();
  const radius = Number.isFinite(currentRadius) ? currentRadius : activeModel.focus.radius;
  const minimumRadius = Math.max(activeModel.focus.radius * 0.1, 0.01);
  const maximumRadius = activeModel.focus.radius * 2;
  const nextRadius = Math.min(maximumRadius, Math.max(minimumRadius, radius * factor));
  viewer.cameraOrbit = `${theta}deg ${phi}deg ${nextRadius}m`;
  viewer.jumpCameraToGoal();
  syncAlternateCameraFromViewer();
}

function normalizeAngle(angle) {
  return ((angle % 360) + 360) % 360;
}

function snapCubeOrientation(theta, phi) {
  if (phi <= 45) {
    return "top";
  }
  if (phi >= 135) {
    return "bottom";
  }

  const horizontalIndex = Math.round(normalizeAngle(theta) / 90) % horizontalCubeOrientations.length;
  return horizontalCubeOrientations[horizontalIndex];
}

function cubeRotationForCamera(theta, phi) {
  const rotationX = phi <= 90 ? -72 + phi * 0.6 : -18 + (phi - 90);
  const rotationY = -theta - 12;
  return [rotationX, rotationY];
}

function angularDistance(first, second) {
  return Math.abs((((first - second + 540) % 360) + 360) % 360 - 180);
}

function syncViewCubeToCamera() {
  const { theta, phi } = getCurrentCameraOrbitInDegrees();
  if (!Number.isFinite(theta) || !Number.isFinite(phi)) {
    return;
  }

  const orientation = snapCubeOrientation(theta, phi);
  const [targetTheta, targetPhi] = cubeOrbitByOrientation[orientation]
    .split(/\s+/)
    .map(Number.parseFloat);
  const isAligned =
    orientation === "top"
      ? phi <= 2
      : orientation === "bottom"
        ? phi >= 178
        : Math.abs(phi - targetPhi) <= 2 &&
          angularDistance(normalizeAngle(theta), normalizeAngle(targetTheta)) <= 2;
  updateViewCubeOrientation("manual", orientation, isAligned);
  const [rotationX, rotationY] = cubeRotationForCamera(theta, phi);
  viewCubeRotator.style.transform = `rotateX(${rotationX}deg) rotateY(${rotationY}deg)`;
  viewCube.classList.add("is-camera-following");

  document.querySelectorAll("[data-orbit]").forEach((button) => {
    button.setAttribute(
      "aria-pressed",
      String(isAligned && button.dataset.orbit === cubeOrbitByOrientation[orientation]),
    );
  });
}

function handleCubePointerDown(event) {
  if ((event.pointerType === "mouse" && event.button !== 0) || !activeModel) {
    return;
  }
  if (event.target.closest(".view-cube-step")) {
    return;
  }

  const { theta, phi, radius } = getCurrentCameraOrbitInDegrees();
  if (!Number.isFinite(theta) || !Number.isFinite(phi)) {
    return;
  }

  const cameraRadius = Number.isFinite(radius) ? radius : activeModel.focus.radius;
  const [rotationX, rotationY] =
    viewCube.dataset.orientation === "manual"
      ? cubeRotationForCamera(theta, phi)
      : cubeAnglesByOrientation[viewCube.dataset.orientation] ?? cubeAnglesByOrientation.iso;
  const captureTarget = event.target.closest(".view-cube-face") ?? viewCube;
  cubeDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startTheta: theta,
    startPhi: phi,
    startRadius: cameraRadius,
    startRotationX: rotationX,
    startRotationY: rotationY,
    theta,
    phi,
    moved: false,
    captureTarget,
  };
  captureTarget.setPointerCapture(event.pointerId);
}

function handleCubePointerMove(event) {
  if (!cubeDrag || event.pointerId !== cubeDrag.pointerId) {
    return;
  }

  const deltaX = event.clientX - cubeDrag.startX;
  const deltaY = event.clientY - cubeDrag.startY;
  if (!cubeDrag.moved && Math.hypot(deltaX, deltaY) < 4) {
    return;
  }

  cubeDrag.moved = true;
  event.preventDefault();
  viewCube.classList.add("is-dragging");
  viewCube.dataset.orientation = "dragging";

  const rotationX = cubeDrag.startRotationX + deltaY * 0.6;
  const rotationY = cubeDrag.startRotationY - deltaX * 0.6;
  viewCubeRotator.style.transform = `rotateX(${rotationX}deg) rotateY(${rotationY}deg)`;

  cubeDrag.theta = normalizeAngle(cubeDrag.startTheta + deltaX * 0.6);
  cubeDrag.phi = Math.min(180, Math.max(0, cubeDrag.startPhi + deltaY * 0.6));
  viewer.cameraOrbit = `${cubeDrag.theta}deg ${cubeDrag.phi}deg ${cubeDrag.startRadius}m`;
  viewer.jumpCameraToGoal();
  syncAlternateCameraFromViewer();
  document.querySelectorAll("[data-orbit]").forEach((button) => {
    button.setAttribute("aria-pressed", "false");
  });
}

function handleCubePointerEnd(event) {
  if (!cubeDrag || event.pointerId !== cubeDrag.pointerId) {
    return;
  }

  const drag = cubeDrag;
  cubeDrag = null;
  if (drag.captureTarget.hasPointerCapture(event.pointerId)) {
    drag.captureTarget.releasePointerCapture(event.pointerId);
  }

  if (!drag.moved) {
    return;
  }

  suppressCubeClick = true;
  const orientation = snapCubeOrientation(drag.theta, drag.phi);
  setCamera(cubeOrbitByOrientation[orientation], drag.startRadius);
  window.setTimeout(() => {
    suppressCubeClick = false;
  }, 0);
}

function setSelectedModel(model) {
  activeModel = model;
  resetAnimationControl();
  viewerModelReady = false;
  updateAnimationControl();
  updateDisplayModeControls();
  modelSelect.value = model.file;

  viewerState.textContent = "Carregando modelo";
  viewerState.classList.remove("is-ready", "is-error");
  loadingCopy.classList.remove("is-hidden");
  viewer.alt = `Modelo tridimensional: ${model.name}`;
  viewer.src = `./models/${encodeURIComponent(model.file)}`;
}

function displayModels(models) {
  const previousModel = activeModel;
  const countText = `${models.length} modelo${models.length === 1 ? "" : "s"} encontrado${models.length === 1 ? "" : "s"}`;
  modelsCount.textContent = countText;
  modelsCount.classList.remove("is-error");
  modelSelect.replaceChildren();

  if (models.length === 0) {
    availableModels = [];
    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = "Nenhum modelo encontrado";
    modelSelect.append(emptyOption);
    modelSelect.disabled = true;
    activeModel = null;
    resetAnimationControl();
    viewerModelReady = false;
    updateAnimationControl();
    updateDisplayModeControls();
    viewer.removeAttribute("src");
    viewerState.textContent = "Nenhum modelo encontrado";
    viewerState.classList.add("is-error");
    loadingCopy.classList.add("is-hidden");
    return;
  }

  availableModels = models;
  models.forEach((model) => {
    const option = document.createElement("option");
    option.value = model.file;
    option.textContent = model.name;
    modelSelect.append(option);
  });
  modelSelect.disabled = false;

  const selectedModel =
    models.find((model) => model.file === previousModel?.file) ??
    models.find((model) => model.file.toLowerCase() === "montagem.glb") ??
    models[0];
  modelSelect.value = selectedModel.file;

  if (!previousModel || JSON.stringify(previousModel) !== JSON.stringify(selectedModel)) {
    setSelectedModel(selectedModel);
  } else {
    updateDisplayModeControls();
  }
}

modelSelect.addEventListener("change", () => {
  const selectedModel = availableModels.find((model) => model.file === modelSelect.value);
  if (selectedModel) {
    setSelectedModel(selectedModel);
  }
});

viewer.addEventListener("load", () => {
  viewerModelReady = true;
  animationAvailable = viewer.availableAnimations.length > 0;
  animationPlaying = false;
  if (animationAvailable) {
    viewer.animationName = viewer.availableAnimations[0];
  }
  setCamera("35deg 70deg");
  viewerState.textContent = "Modelo pronto";
  viewerState.classList.add("is-ready");
  viewerState.classList.remove("is-error");
  updateDisplayModeControls();
  updateAnimationControl();
  if (displayMode === "rendered") {
    loadingCopy.classList.add("is-hidden");
  } else {
    void reloadAlternateDisplay();
  }
});

viewer.addEventListener("camera-change", (event) => {
  if (event.detail?.source === "user-interaction" && activeModel && !cubeDrag) {
    syncViewCubeToCamera();
  }
});

viewer.addEventListener("error", () => {
  resetAnimationControl();
  viewerModelReady = false;
  updateAnimationControl();
  displayMode = "rendered";
  viewerStage.dataset.displayMode = displayMode;
  alternateRendererCanvas.hidden = true;
  viewerState.textContent = "Não foi possível carregar";
  viewerState.classList.add("is-error");
  loadingCopy.classList.add("is-hidden");
  updateDisplayModeControls();
});

animationButton.addEventListener("click", () => {
  if (!viewerModelReady || !animationAvailable) {
    return;
  }

  if (animationPlaying) {
    viewer.pause();
  } else {
    viewer.play();
  }
  animationPlaying = !animationPlaying;
  updateAnimationControl();
});

async function loadModels() {
  if (loadingModels) {
    return;
  }
  loadingModels = true;

  try {
    const response = await fetch("./models.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Falha ao carregar models.json (${response.status}).`);
    }

    const models = await response.json();
    if (
      !Array.isArray(models) ||
      !models.every(
        (model) =>
          typeof model.name === "string" &&
          typeof model.file === "string" &&
          model.file.toLowerCase().endsWith(".glb") &&
          model.focus &&
          Array.isArray(model.focus.target) &&
          model.focus.target.length === 3 &&
          model.focus.target.every(Number.isFinite) &&
          Number.isFinite(model.focus.radius) &&
          model.focus.radius > 0,
      )
    ) {
      throw new Error("O manifesto models.json tem formato inválido.");
    }

    const manifest = JSON.stringify(models);
    const countText = `${models.length} modelo${models.length === 1 ? "" : "s"} encontrado${models.length === 1 ? "" : "s"}`;
    modelsCount.textContent = countText;
    modelsCount.classList.remove("is-error");
    if (manifest !== currentManifest) {
      displayModels(models);
      currentManifest = manifest;
    }
    lastManifestError = "";
  } catch (error) {
    modelsCount.textContent = activeModel
      ? "Não foi possível atualizar a lista; tentando novamente."
      : "Não foi possível carregar a lista de modelos.";
    modelsCount.classList.add("is-error");
    if (!activeModel) {
      viewerState.textContent = "Lista de modelos indisponível";
      viewerState.classList.add("is-error");
      loadingCopy.classList.add("is-hidden");
    }
    const message = error instanceof Error ? error.message : String(error);
    if (message !== lastManifestError) {
      console.error("Erro ao carregar os modelos 3D:", error);
      lastManifestError = message;
    }
  } finally {
    loadingModels = false;
  }
}

document.querySelectorAll("[data-orbit]").forEach((button) => {
  button.addEventListener("click", () => {
    setCamera(button.dataset.orbit);
    button.closest(".stage-view-menu")?.removeAttribute("open");
  });
});

viewCube.addEventListener("pointerdown", handleCubePointerDown);
viewCube.addEventListener("pointermove", handleCubePointerMove);
viewCube.addEventListener("pointerup", handleCubePointerEnd);
viewCube.addEventListener("pointercancel", handleCubePointerEnd);
viewCube.addEventListener(
  "click",
  (event) => {
    if (!suppressCubeClick) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
    suppressCubeClick = false;
  },
  true,
);

viewCube.querySelectorAll("[data-view-step]").forEach((button) => {
  button.addEventListener("click", () => {
    const step = button.dataset.viewStep;
    if (step === "top" || step === "bottom") {
      setCamera(cubeOrbitByOrientation[step]);
    }
  });
});

document.querySelectorAll("[data-view-action]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.viewAction === "fit") {
      fitCamera();
    } else if (button.dataset.viewAction === "zoom-in") {
      zoomCamera(0.8);
    } else if (button.dataset.viewAction === "zoom-out") {
      zoomCamera(1.25);
    }
  });
});

displayModeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    void selectDisplayMode(button.dataset.displayMode);
  });
});

document.querySelectorAll("[data-reset-view]").forEach((button) => {
  button.addEventListener("click", () => setCamera("35deg 70deg", undefined, true));
});

backgroundButtons.forEach((button) => {
  button.addEventListener("click", () => {
    viewerStage.style.setProperty("--viewer-background", button.dataset.background);
    backgroundButtons.forEach((backgroundButton) => {
      backgroundButton.setAttribute("aria-pressed", String(backgroundButton === button));
    });
  });
});

exposureButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const exposure = Number(button.dataset.exposure);
    viewer.exposure = exposure;
    displayModeRenderer?.setExposure(exposure);
    exposureButtons.forEach((exposureButton) => {
      exposureButton.setAttribute("aria-pressed", String(exposureButton === button));
    });
  });
});

function updateFullscreenButton() {
  const isFullscreen = document.fullscreenElement === viewerStage;
  const label = isFullscreen ? "Sair da tela cheia" : "Ativar tela cheia";
  fullscreenButton.setAttribute("aria-label", label);
  fullscreenButton.setAttribute("aria-pressed", String(isFullscreen));
  fullscreenButton.title = label;
}

fullscreenButton.addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await viewerStage.requestFullscreen();
    }
  } catch (error) {
    viewerState.textContent = "Tela cheia indisponível";
    viewerState.classList.add("is-error");
  }
});
document.addEventListener("fullscreenchange", () => {
  updateFullscreenButton();
  resizeAlternateRenderer();
});
window.addEventListener("resize", resizeAlternateRenderer);

loadModels();
window.setInterval(loadModels, 3000);
