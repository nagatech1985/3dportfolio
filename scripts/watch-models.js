const fs = require("node:fs");
const path = require("node:path");
const generateModels = require("./generate-models");

const modelsDirectory = path.resolve(__dirname, "..", "models");
const pendingFiles = new Set();
let settleTimer;

function getDirectorySnapshot() {
  const fileNames = new Set(pendingFiles);
  for (const entry of fs.readdirSync(modelsDirectory, { withFileTypes: true })) {
    if (entry.isFile() && path.extname(entry.name).toLowerCase() === ".glb") {
      fileNames.add(entry.name);
    }
  }

  return Array.from(fileNames)
    .sort()
    .map((fileName) => {
      try {
        const stats = fs.statSync(path.join(modelsDirectory, fileName));
        return `${fileName}:${stats.size}:${stats.mtimeMs}`;
      } catch (error) {
        if (error.code === "ENOENT") {
          return `${fileName}:missing`;
        }
        throw error;
      }
    })
    .join("|");
}

function regenerate() {
  try {
    generateModels();
  } catch (error) {
    console.error("Falha ao atualizar models.json:", error);
  }
}

function waitForStableFiles(previousSnapshot, stableChecks, attempts) {
  let snapshot;
  try {
    snapshot = getDirectorySnapshot();
  } catch (error) {
    console.error("Não foi possível verificar a pasta models:", error);
    return;
  }

  const nextStableChecks = snapshot === previousSnapshot ? stableChecks + 1 : 0;
  if (nextStableChecks >= 2 || attempts >= 120) {
    if (attempts >= 120 && nextStableChecks < 2) {
      console.warn("Aguardando arquivos .glb estabilizarem; atualizando o manifesto mesmo assim.");
    }
    pendingFiles.clear();
    regenerate();
    return;
  }

  settleTimer = setTimeout(
    () => waitForStableFiles(snapshot, nextStableChecks, attempts + 1),
    250,
  );
}

function scheduleUpdate(fileName) {
  if (fileName) {
    const name = fileName.toString();
    if (path.extname(name).toLowerCase() !== ".glb") {
      return;
    }
    pendingFiles.add(name);
  }

  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => waitForStableFiles("", 0, 0), 500);
}

function startWatching() {
  const watcher = fs.watch(modelsDirectory, (eventType, fileName) => {
    scheduleUpdate(fileName);
  });

  watcher.on("error", (error) => {
    console.error("Erro ao monitorar a pasta models:", error);
    watcher.close();
    process.exitCode = 1;
  });

  console.log(`Monitorando arquivos .glb em ${modelsDirectory}`);
  regenerate();
  return watcher;
}

if (require.main === module) {
  startWatching();
}

module.exports = startWatching;
