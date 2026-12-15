const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const startWatching = require("./watch-models");

const projectRoot = path.resolve(__dirname, "..");
const publicDirectory = path.join(projectRoot, "public");
const host = "127.0.0.1";
const port = Number(process.env.PORT || 3000);
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Porta inválida: ${process.env.PORT}`);
}

const server = http.createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end("Método não permitido.");
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${host}:${port}`).pathname);
  } catch {
    response.writeHead(400);
    response.end("Caminho inválido.");
    return;
  }

  const requestedPath = pathname === "/" ? "/index.html" : pathname;
  const isModelAsset = requestedPath.startsWith("/models/");
  const isProjectAsset =
    requestedPath === "/models.json" ||
    requestedPath === "/favicon.ico" ||
    requestedPath === "/favicon.svg";
  const baseDirectory = isModelAsset
    ? path.join(projectRoot, "models")
    : isProjectAsset
      ? projectRoot
      : publicDirectory;
  const filePath = path.resolve(
    baseDirectory,
    isModelAsset ? `.${requestedPath.slice("/models".length)}` : `.${requestedPath}`,
  );
  const relativePath = path.relative(baseDirectory, filePath);
  if (
    relativePath === ".." ||
    relativePath.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativePath)
  ) {
    response.writeHead(403);
    response.end("Acesso negado.");
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      response.writeHead(404);
      response.end("Arquivo não encontrado.");
      return;
    }

    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Length": stats.size,
      "Content-Type": contentTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    fs.createReadStream(filePath).pipe(response);
  });
});

const watcher = startWatching();
watcher.on("error", () => {
  server.close(() => {
    process.exitCode = 1;
  });
});

server.listen(port, host, () => {
  console.log(`Nagatech disponível em http://${host}:${port}`);
});
