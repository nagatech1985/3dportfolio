const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const modelsDirectory = path.join(root, "models");
const manifestPath = path.join(root, "models.json");
const identityMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

if (!fs.existsSync(modelsDirectory) || !fs.statSync(modelsDirectory).isDirectory()) {
  throw new Error(`A pasta de modelos não foi encontrada: ${modelsDirectory}`);
}

function multiplyMatrices(left, right) {
  const result = new Array(16).fill(0);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      for (let index = 0; index < 4; index += 1) {
        result[column * 4 + row] +=
          left[index * 4 + row] * right[column * 4 + index];
      }
    }
  }
  return result;
}

function getNodeMatrix(node) {
  if (node.matrix) {
    return node.matrix;
  }

  const [x, y, z, w] = node.rotation || [0, 0, 0, 1];
  const [scaleX, scaleY, scaleZ] = node.scale || [1, 1, 1];
  const [translateX, translateY, translateZ] = node.translation || [0, 0, 0];
  const xx = x * x;
  const yy = y * y;
  const zz = z * z;
  const xy = x * y;
  const xz = x * z;
  const yz = y * z;
  const wx = w * x;
  const wy = w * y;
  const wz = w * z;

  return [
    (1 - 2 * (yy + zz)) * scaleX,
    2 * (xy + wz) * scaleX,
    2 * (xz - wy) * scaleX,
    0,
    2 * (xy - wz) * scaleY,
    (1 - 2 * (xx + zz)) * scaleY,
    2 * (yz + wx) * scaleY,
    0,
    2 * (xz + wy) * scaleZ,
    2 * (yz - wx) * scaleZ,
    (1 - 2 * (xx + yy)) * scaleZ,
    0,
    translateX,
    translateY,
    translateZ,
    1,
  ];
}

function transformPoint(matrix, x, y, z) {
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  ];
}

function getFocus(file) {
  const buffer = fs.readFileSync(path.join(modelsDirectory, file));
  if (buffer.toString("utf8", 0, 4) !== "glTF" || buffer.readUInt32LE(4) !== 2) {
    throw new Error(`O arquivo ${file} não é um GLB 2.0 válido.`);
  }

  const jsonChunkLength = buffer.readUInt32LE(12);
  if (buffer.toString("ascii", 16, 20) !== "JSON") {
    throw new Error(`O arquivo ${file} não contém um bloco JSON válido.`);
  }
  const gltf = JSON.parse(buffer.toString("utf8", 20, 20 + jsonChunkLength).trim());
  const sceneIndex = gltf.scene || 0;
  const scene = gltf.scenes && gltf.scenes[sceneIndex];
  if (!scene || !Array.isArray(scene.nodes)) {
    throw new Error(`Não foi possível localizar a cena principal de ${file}.`);
  }

  const nodeBounds = [];
  function visitNode(nodeIndex, parentMatrix) {
    const node = gltf.nodes[nodeIndex];
    if (!node) {
      throw new Error(`O arquivo ${file} contém uma referência de nó inválida.`);
    }
    const worldMatrix = multiplyMatrices(parentMatrix, getNodeMatrix(node));

    if (Number.isInteger(node.mesh)) {
      const mesh = gltf.meshes[node.mesh];
      const minimum = [Infinity, Infinity, Infinity];
      const maximum = [-Infinity, -Infinity, -Infinity];

      for (const primitive of mesh.primitives || []) {
        const positionIndex = primitive.attributes && primitive.attributes.POSITION;
        const accessor = Number.isInteger(positionIndex) && gltf.accessors[positionIndex];
        if (!accessor || !Array.isArray(accessor.min) || !Array.isArray(accessor.max)) {
          continue;
        }

        for (const x of [accessor.min[0], accessor.max[0]]) {
          for (const y of [accessor.min[1], accessor.max[1]]) {
            for (const z of [accessor.min[2], accessor.max[2]]) {
              const point = transformPoint(worldMatrix, x, y, z);
              for (let axis = 0; axis < 3; axis += 1) {
                minimum[axis] = Math.min(minimum[axis], point[axis]);
                maximum[axis] = Math.max(maximum[axis], point[axis]);
              }
            }
          }
        }
      }

      if (minimum.every(Number.isFinite) && maximum.every(Number.isFinite)) {
        nodeBounds.push({
          name: `${node.name || ""} ${mesh.name || ""}`,
          minimum,
          maximum,
        });
      }
    }

    for (const childIndex of node.children || []) {
      visitNode(childIndex, worldMatrix);
    }
  }

  for (const nodeIndex of scene.nodes) {
    visitNode(nodeIndex, identityMatrix);
  }
  if (nodeBounds.length === 0) {
    throw new Error(`Não foi possível calcular os limites do modelo ${file}.`);
  }

  const sceneBounds = nodeBounds.filter((bounds) => {
    const dimensions = bounds.maximum.map((value, axis) => value - bounds.minimum[axis]);
    const isFlat = Math.min(...dimensions) <= Math.max(...dimensions) * 0.002;
    const isGround = /\b(plane|ground|floor|piso|ch[aã]o)\b/i.test(bounds.name);
    return !(isFlat && isGround);
  });
  const focusBounds = sceneBounds.length > 0 ? sceneBounds : nodeBounds;
  const minimum = [Infinity, Infinity, Infinity];
  const maximum = [-Infinity, -Infinity, -Infinity];

  for (const bounds of focusBounds) {
    for (let axis = 0; axis < 3; axis += 1) {
      minimum[axis] = Math.min(minimum[axis], bounds.minimum[axis]);
      maximum[axis] = Math.max(maximum[axis], bounds.maximum[axis]);
    }
  }

  const dimensions = maximum.map((value, axis) => value - minimum[axis]);
  const diagonal = Math.hypot(...dimensions);
  return {
    target: minimum.map((value, axis) => (value + maximum[axis]) / 2),
    radius: Math.max(diagonal * 2, 0.05),
  };
}

function generateModels() {
  const models = fs
    .readdirSync(modelsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && path.extname(entry.name).toLowerCase() === ".glb")
    .map((entry) => ({
      file: entry.name,
      name: path.basename(entry.name, path.extname(entry.name)).replace(/[_-]+/g, " "),
      focus: getFocus(entry.name),
    }))
    .sort((first, second) => first.name.localeCompare(second.name, "pt-BR"));

  fs.writeFileSync(manifestPath, `${JSON.stringify(models, null, 2)}\n`, "utf8");
  console.log(`${models.length} modelo${models.length === 1 ? "" : "s"} .glb encontrado${models.length === 1 ? "" : "s"}.`);
  console.log(`Manifesto atualizado: ${manifestPath}`);
  return models;
}

if (require.main === module) {
  generateModels();
}

module.exports = generateModels;
