export function createDisplayModeRenderer({viewer, stage, canvas, onCameraChange = () => {}}) {
  let rendererPromise = null;
  let renderer = null;
  let modelRoot = null;
  let modelSource = "";
  let requestedSource = "";
  let modelLoadPromise = null;
  let meshes = [];
  let currentMode = "rendered";
  let syncingCamera = false;
  let exposure = Number(viewer.exposure) || 1;

  function render() {
    if (renderer) {
      renderer.webgl.render(renderer.scene, renderer.camera);
    }
  }

  function resize() {
    if (!renderer) {
      return;
    }

    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (width === 0 || height === 0) {
      return;
    }

    renderer.webgl.setSize(width, height, false);
    renderer.camera.aspect = width / height;
    renderer.camera.updateProjectionMatrix();
    render();
  }

  function syncCameraFromViewer() {
    if (!renderer || !modelRoot) {
      return;
    }

    const {theta, phi, radius} = viewer.getCameraOrbit();
    const target = viewer.getCameraTarget();
    if (!Number.isFinite(radius)) {
      return;
    }

    syncingCamera = true;
    renderer.controls.target.set(target.x, target.y, target.z);
    renderer.camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta),
    );
    renderer.camera.fov = viewer.getFieldOfView();
    renderer.camera.updateProjectionMatrix();
    renderer.controls.update();
    syncingCamera = false;
    render();
  }

  function syncViewerFromCamera() {
    if (!renderer || currentMode !== "edges") {
      return;
    }

    const {camera, controls} = renderer;
    const offset = camera.position.clone().sub(controls.target);
    const radius = offset.length();
    const theta = Math.atan2(offset.x, offset.z) * (180 / Math.PI);
    const phi = Math.acos(Math.min(1, Math.max(-1, offset.y / radius))) * (180 / Math.PI);
    const target = controls.target;
    viewer.cameraTarget = `${target.x}m ${target.y}m ${target.z}m`;
    viewer.cameraOrbit = `${theta}deg ${phi}deg ${radius}m`;
    viewer.jumpCameraToGoal();
    onCameraChange();
  }

  function disposeModel(root) {
    if (!root || !renderer) {
      return;
    }

    renderer.scene.remove(root);
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    root.traverse((object) => {
      if (object.geometry) {
        geometries.add(object.geometry);
      }
      const objectMaterials = Array.isArray(object.material)
        ? object.material
        : object.material
          ? [object.material]
          : [];
      objectMaterials.forEach((material) => {
        materials.add(material);
        Object.values(material).forEach((value) => {
          if (value?.isTexture) {
            textures.add(value);
          }
        });
      });
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
  }

  async function ensureRenderer() {
    if (renderer) {
      return renderer;
    }
    if (!rendererPromise) {
      rendererPromise = Promise.all([
        import("https://esm.sh/three@0.174.0"),
        import("https://esm.sh/three@0.174.0/examples/jsm/loaders/GLTFLoader.js"),
        import("https://esm.sh/three@0.174.0/examples/jsm/controls/OrbitControls.js"),
      ]).then(([THREE, {GLTFLoader}, {OrbitControls}]) => {
        const webgl = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
        });
        webgl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        webgl.outputColorSpace = THREE.SRGBColorSpace;
        webgl.toneMapping = THREE.ACESFilmicToneMapping;
        webgl.toneMappingExposure = exposure;
        webgl.setClearColor(0x000000, 0);

        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0x7d887d, 2));
        const keyLight = new THREE.DirectionalLight(0xffffff, 2);
        keyLight.position.set(1, 2, 3);
        scene.add(keyLight);

        const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100000);
        const controls = new OrbitControls(camera, canvas);
        controls.enableDamping = false;
        renderer = {
          THREE,
          webgl,
          scene,
          camera,
          controls,
          loader: new GLTFLoader(),
        };
        controls.addEventListener("change", () => {
          render();
          if (!syncingCamera) {
            syncViewerFromCamera();
          }
        });
        resize();
        return renderer;
      });
    }

    try {
      return await rendererPromise;
    } catch (error) {
      rendererPromise = null;
      throw error;
    }
  }

  async function ensureModel(source) {
    if (!source) {
      throw new Error("Nenhuma origem de modelo foi informada.");
    }
    requestedSource = source;
    if (modelRoot && modelSource === source) {
      return;
    }
    if (modelLoadPromise) {
      await modelLoadPromise;
      if (modelRoot && modelSource === requestedSource) {
        return;
      }
    }

    const {loader, THREE} = await ensureRenderer();
    if (modelRoot && modelSource === requestedSource) {
      return;
    }
    if (modelLoadPromise) {
      await modelLoadPromise;
      if (modelRoot && modelSource === requestedSource) {
        return;
      }
    }

    modelLoadPromise = (async () => {
      while (modelSource !== requestedSource) {
        const sourceToLoad = requestedSource;
        const gltf = await loader.loadAsync(sourceToLoad);
        if (sourceToLoad !== requestedSource) {
          disposeModel(gltf.scene);
          continue;
        }

        disposeModel(modelRoot);
        meshes = [];
        modelRoot = gltf.scene;
        modelSource = sourceToLoad;
        renderer.scene.add(modelRoot);
        modelRoot.traverse((object) => {
          if (!object.isMesh) {
            return;
          }

          const edgeLines = new THREE.LineSegments(
            new THREE.EdgesGeometry(object.geometry, 18),
            new THREE.LineBasicMaterial({
              color: 0x203735,
              depthWrite: false,
              transparent: true,
              opacity: 0.9,
            }),
          );
          edgeLines.visible = false;
          edgeLines.renderOrder = 1;
          object.add(edgeLines);
          meshes.push(edgeLines);
        });
      }
    })();

    try {
      await modelLoadPromise;
    } finally {
      modelLoadPromise = null;
    }
    if (modelSource !== requestedSource) {
      return ensureModel(requestedSource);
    }
  }

  async function setMode(mode, source) {
    if (mode === "rendered") {
      currentMode = mode;
      stage.dataset.displayMode = mode;
      canvas.hidden = true;
      meshes.forEach((edgeLines) => {
        edgeLines.visible = false;
      });
      return;
    }
    if (mode !== "edges") {
      throw new Error(`Modo de exibição desconhecido: ${mode}`);
    }

    await ensureRenderer();
    await ensureModel(source);
    meshes.forEach((edgeLines) => {
      edgeLines.visible = true;
    });
    currentMode = mode;
    stage.dataset.displayMode = mode;
    canvas.hidden = false;
    syncCameraFromViewer();
    render();
  }

  function setExposure(value) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError("A intensidade da iluminação deve ser maior que zero.");
    }

    exposure = value;
    if (renderer) {
      renderer.webgl.toneMappingExposure = exposure;
      render();
    }
  }

  return {
    resize,
    setMode,
    syncCameraFromViewer,
    setExposure,
  };
}
