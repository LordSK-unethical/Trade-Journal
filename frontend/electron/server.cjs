// Local app server for the Electron shell.
// Serves the built frontend from dist/ and proxies /api to the backend
// (AWS by default) so cookies, CSRF and relative URLs behave like the web app.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener("error", onError);
      resolve(server);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  });
}

/**
 * @param {{distDir: string, apiOrigin: string, port?: number}} opts
 * @returns {Promise<import("node:http").Server>} listening on 127.0.0.1
 * @description Uses a stable port when possible: the session cookie is bound
 *   to the origin, so a fixed port keeps the user logged in across launches.
 */
function startServer({ distDir, apiOrigin, port = 0 }) {
  const rootDir = path.resolve(distDir); // normalize so the traversal check matches on Windows
  const indexFile = path.join(rootDir, "index.html");
  const apiBase = new URL(apiOrigin);

  const server = http.createServer((req, res) => {
    let urlPath;
    try {
      urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    } catch {
      // Malformed percent-encoding must never crash the desktop app.
      res.writeHead(400, { "content-type": "text/plain" });
      res.end("Bad Request");
      return;
    }

    if (urlPath.startsWith("/api/")) {
      const headers = { ...req.headers, host: apiBase.host };
      const upstream = http.request(
        { host: apiBase.hostname, port: apiBase.port || 80, path: req.url, method: req.method, headers },
        (up) => {
          res.writeHead(up.statusCode || 502, up.headers);
          up.pipe(res);
        }
      );
      upstream.on("error", () => {
        if (!res.headersSent) {
          res.writeHead(502, { "content-type": "application/json" });
        }
        res.end(JSON.stringify({ detail: `Cannot reach backend at ${apiOrigin}` }));
      });
      req.on("close", () => { try { upstream.destroy(); } catch {} });
      req.pipe(upstream);
      return;
    }

    let filePath = path.normalize(path.join(rootDir, urlPath === "/" ? "index.html" : urlPath));
    if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    let isFile = false;
    try { isFile = fs.existsSync(filePath) && fs.statSync(filePath).isFile(); } catch { isFile = false; }
    if (isFile) {
      res.writeHead(200, { "content-type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream" });
      const stream = fs.createReadStream(filePath);
      stream.on("error", () => {
        if (!res.headersSent) res.writeHead(500, { "content-type": "text/plain" });
        res.end("Read error");
      });
      stream.pipe(res);
      return;
    }
    // SPA fallback (BrowserRouter paths like /trades/3)
    res.writeHead(200, { "content-type": MIME[".html"] });
    fs.createReadStream(indexFile).pipe(res);
  });

  return listen(server, port).catch((err) => {
    if (port !== 0 && err && err.code === "EADDRINUSE") return listen(server, 0);
    throw err;
  });
}

module.exports = { startServer };
