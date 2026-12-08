const fileInput = document.querySelector("#file-input");
const viewer = document.querySelector("#model-viewer");
const fileName = document.querySelector("#file-name");
const fileSize = document.querySelector("#file-size");
const emptyState = document.querySelector("#empty-state");
const viewerStatus = document.querySelector("#viewer-status");
const dropZone = document.querySelector("#drop-zone");
const fullscreenButton = document.querySelector("#fullscreen");
const cameraButtons = document.querySelectorAll(
  ".orthographic-views button, .camera-tools button:not(#fullscreen)",
);
let activeObjectUrl = null;

function setCameraControlsDisabled(disabled) {
  cameraButtons.forEach((button) => {
    button.disabled = disabled;
  });
}

setCameraControlsDisabled(true);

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
    URL.revokeObjectURL(activeObjectUrl);
  }

  activeObjectUrl = URL.createObjectURL(file);
  viewer.src = activeObjectUrl;
  viewer.alt = `Modelo 3D: ${file.name}`;
  fileName.textContent = file.name;
  fileSize.textContent = formatFileSize(file.size);
  viewerStatus.textContent = "Carregando modelo...";
  emptyState.hidden = true;
  setCameraControlsDisabled(true);
}

fileInput.addEventListener("change", () => {
  const [file] = fileInput.files;
  if (file) {
    loadFile(file);
  }
  fileInput.value = "";
});

viewer.addEventListener("load", () => {
  viewerStatus.textContent = "Arraste para girar · role para aproximar";
  setCameraControlsDisabled(false);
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
    document.querySelectorAll("[data-orbit]").forEach((viewButton) => {
      viewButton.setAttribute("aria-pressed", String(viewButton === button));
    });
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
  });
});

document.querySelector("#home-view").addEventListener("click", () => {
  viewer.cameraTarget = "auto";
  viewer.cameraOrbit = "35deg 70deg auto";
  document.querySelectorAll("[data-orbit]").forEach((button) => {
    button.setAttribute("aria-pressed", "false");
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
  viewerStatus.textContent =
    "Não foi possível carregar o modelo. Verifique se o arquivo GLB é válido.";
  emptyState.hidden = false;
  setCameraControlsDisabled(true);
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
});
