const fileInput = document.querySelector("#file-input");
const viewer = document.querySelector("#model-viewer");
const fileName = document.querySelector("#file-name");
const fileSize = document.querySelector("#file-size");
const emptyState = document.querySelector("#empty-state");
const viewerStatus = document.querySelector("#viewer-status");
const dropZone = document.querySelector("#drop-zone");
const fullscreenButton = document.querySelector("#fullscreen");
const animationButton = document.querySelector("[data-animation-toggle]");
const cameraButtons = document.querySelectorAll(
  ".orthographic-views button, .camera-tools button:not(#fullscreen)",
);
const displayModeButtons = [...document.querySelectorAll("[data-display-mode]")];
const backgroundButtons = [...document.querySelectorAll("[data-background]")];
const exposureButtons = [...document.querySelectorAll("[data-exposure]")];
let activeObjectUrl = null;
let viewerModelReady = false;
let animationAvailable = false;
let animationPlaying = false;
let displayMode = "rendered";
let displayModeLoading = false;
let displayModeRenderer = null;
let displayModeRendererPromise = null;
const objectUrlsToRevoke = new Set();

function setCameraControlsDisabled(disabled) {
  cameraButtons.forEach((button) => {
    button.disabled = disabled;
  });
}

function updateDisplayModeButtons() {
  displayModeButtons.forEach((button) => {
    button.disabled = !viewerModelReady || displayModeLoading;
    button.setAttribute("aria-pressed", String(button.dataset.displayMode === displayMode));
  });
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

function revokePendingObjectUrls() {
  objectUrlsToRevoke.forEach((objectUrl) => URL.revokeObjectURL(objectUrl));
  objectUrlsToRevoke.clear();
}

setCameraControlsDisabled(true);
updateDisplayModeButtons();

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadFile(file) {
  if (!file.name.toLowerCase().endsWith(".glb")) {
    viewerStatus.textContent = "Formato inválido. Selecione um arquivo .glb.";
    return;
  }

  if (activeObjectUrl) {
    if (displayModeLoading) {
      objectUrlsToRevoke.add(activeObjectUrl);
    } else {
      URL.revokeObjectURL(activeObjectUrl);
    }
  }

  resetAnimationControl();
  viewerModelReady = false;
  activeObjectUrl = URL.createObjectURL(file);
  viewer.src = activeObjectUrl;
  viewer.alt = `Modelo 3D: ${file.name}`;
  fileName.textContent = file.name;
  fileSize.textContent = formatFileSize(file.size);
  viewerStatus.textContent = "Carregando modelo...";
  emptyState.hidden = true;
  setCameraControlsDisabled(true);
  document.querySelector("#alternate-renderer-canvas").hidden = true;
  dropZone.dataset.displayMode = "rendered";
  updateDisplayModeButtons();
}

fileInput.addEventListener("change", () => {
  const [file] = fileInput.files;
  if (file) {
    loadFile(file);
  }
  fileInput.value = "";
});

viewer.addEventListener("load", () => {
  viewerModelReady = true;
  animationAvailable = viewer.availableAnimations.length > 0;
  animationPlaying = false;
  if (animationAvailable) {
    viewer.animationName = viewer.availableAnimations[0];
  }
  viewerStatus.textContent = "Arraste para girar · role para aproximar";
  setCameraControlsDisabled(false);
  updateAnimationControl();
  updateDisplayModeButtons();
  if (displayMode === "edges") {
    void reloadEdgeDisplay();
  }
});

viewer.addEventListener("camera-change", (event) => {
  if (event.detail.source === "user-interaction") {
    document.querySelectorAll("[data-orbit]").forEach((button) => {
      button.setAttribute("aria-pressed", "false");
    });
  }
});

document.querySelectorAll("[data-orbit]").forEach((button) => {
  button.addEventListener("click", () => {
    viewer.cameraTarget = "auto";
    viewer.cameraOrbit = `${button.dataset.orbit} auto`;
    viewer.jumpCameraToGoal();
    displayModeRenderer?.syncCameraFromViewer();
    document.querySelectorAll("[data-orbit]").forEach((viewButton) => {
      viewButton.setAttribute("aria-pressed", String(viewButton === button));
    });
    button.closest(".stage-view-menu")?.removeAttribute("open");
  });
});

document.querySelectorAll("[data-zoom]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!viewer.src) {
      return;
    }

    const { theta, phi, radius } = viewer.getCameraOrbit();
    const factor = button.dataset.zoom === "in" ? 0.8 : 1.25;
    const nextRadius = Math.max(0.01, radius * factor);
    viewer.cameraOrbit = `${theta}rad ${phi}rad ${nextRadius}m`;
    viewer.jumpCameraToGoal();
    displayModeRenderer?.syncCameraFromViewer();
  });
});

document.querySelector("#home-view").addEventListener("click", () => {
  viewer.cameraTarget = "auto";
  viewer.cameraOrbit = "35deg 70deg auto";
  viewer.jumpCameraToGoal();
  displayModeRenderer?.syncCameraFromViewer();
  document.querySelectorAll("[data-orbit]").forEach((button) => {
    button.setAttribute("aria-pressed", "false");
  });
});

backgroundButtons.forEach((button) => {
  button.addEventListener("click", () => {
    dropZone.style.setProperty("--viewer-background", button.dataset.background);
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

function ensureDisplayModeRenderer() {
  if (!displayModeRendererPromise) {
    displayModeRendererPromise = import("./display-mode-renderer.js").then(
      ({ createDisplayModeRenderer }) => {
        displayModeRenderer = createDisplayModeRenderer({
          viewer,
          stage: dropZone,
          canvas: document.querySelector("#alternate-renderer-canvas"),
        });
        return displayModeRenderer;
      },
    ).catch((error) => {
      displayModeRendererPromise = null;
      throw error;
    });
  }

  return displayModeRendererPromise;
}

async function selectDisplayMode(mode) {
  if (!viewerModelReady || displayModeLoading || mode === displayMode) {
    return;
  }

  if (mode === "rendered") {
    displayMode = mode;
    displayModeRenderer?.setMode(mode);
    viewerStatus.textContent = "Arraste para girar · role para aproximar";
    updateDisplayModeButtons();
    return;
  }

  displayModeLoading = true;
  viewerStatus.textContent = "Preparando contornos das arestas...";
  updateDisplayModeButtons();
  try {
    const renderer = await ensureDisplayModeRenderer();
    await setEdgesForCurrentFile(renderer);
    displayMode = mode;
    viewerStatus.textContent = "Contornos das arestas ativos";
  } catch (error) {
    console.error("Erro ao ativar os contornos das arestas:", error);
    displayMode = "rendered";
    displayModeRenderer?.setMode("rendered");
    viewerStatus.textContent = "Modo de contorno indisponível; exibição renderizada ativa.";
  } finally {
    displayModeLoading = false;
    revokePendingObjectUrls();
    updateDisplayModeButtons();
  }
}

async function setEdgesForCurrentFile(renderer) {
  let source;
  do {
    source = activeObjectUrl;
    await renderer.setMode("edges", source);
  } while (source !== activeObjectUrl);
}

async function reloadEdgeDisplay() {
  if (displayMode !== "edges" || !activeObjectUrl) {
    return;
  }
  if (displayModeLoading) {
    return;
  }

  displayModeLoading = true;
  viewerStatus.textContent = "Atualizando visualização...";
  updateDisplayModeButtons();
  try {
    const renderer = await ensureDisplayModeRenderer();
    await setEdgesForCurrentFile(renderer);
    viewerStatus.textContent = "Contornos das arestas ativos";
  } catch (error) {
    console.error("Erro ao atualizar os contornos das arestas:", error);
    displayMode = "rendered";
    displayModeRenderer?.setMode("rendered");
    viewerStatus.textContent = "Não foi possível atualizar o contorno; exibição renderizada ativa.";
  } finally {
    displayModeLoading = false;
    revokePendingObjectUrls();
    updateDisplayModeButtons();
  }
}

displayModeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    void selectDisplayMode(button.dataset.displayMode);
  });
});

function updateFullscreenButton() {
  const isFullscreen = document.fullscreenElement === dropZone;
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
      await dropZone.requestFullscreen();
    }
  } catch {
    viewerStatus.textContent = "Não foi possível alternar para tela cheia.";
  }
});

document.addEventListener("fullscreenchange", updateFullscreenButton);

viewer.addEventListener("error", () => {
  resetAnimationControl();
  viewerStatus.textContent =
    "Não foi possível carregar o modelo. Verifique se o arquivo GLB é válido.";
  emptyState.hidden = false;
  displayMode = "rendered";
  viewerModelReady = false;
  updateAnimationControl();
  displayModeRenderer?.setMode("rendered");
  setCameraControlsDisabled(true);
  displayModeLoading = false;
  updateDisplayModeButtons();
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

for (const eventName of ["dragenter", "dragover"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
}

dropZone.addEventListener("drop", (event) => {
  const [file] = event.dataTransfer.files;
  if (file) {
    loadFile(file);
  }
});

window.addEventListener("pagehide", () => {
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
  }
  revokePendingObjectUrls();
});
