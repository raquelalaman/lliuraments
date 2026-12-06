// Lliuraments — read-only HTTP server (T01).
// Node built-in modules only, zero dependencies.
//
// `createServer(dataFile)` returns a server that is NOT yet listening.
// The server only calls `listen` (on process.env.PORT or 3000, with
// data/lliuraments.json) when this file is run directly.

import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(fileURLToPath(import.meta.url));

// Content types for the static files served from webs/.
const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendText(res, status, text) {
  const body = Buffer.from(text);
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": body.length,
  });
  res.end(body);
}

/**
 * Serve a static file from `webs/` only.
 * Paths containing ".." or resolving outside `webs/` answer 404 and never
 * leave the directory.
 */
async function serveStatic(res, websDir, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    sendText(res, 404, "Not found");
    return;
  }
  if (decoded.includes("..")) {
    sendText(res, 404, "Not found");
    return;
  }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const websRoot = resolve(websDir);
  const filePath = normalize(join(websRoot, relative));
  if (filePath !== websRoot && !filePath.startsWith(websRoot + "/")) {
    sendText(res, 404, "Not found");
    return;
  }
  let file;
  try {
    file = await readFile(filePath);
  } catch {
    sendText(res, 404, "Not found");
    return;
  }
  const contentType = CONTENT_TYPES[extname(filePath).toLowerCase()];
  if (!contentType) {
    sendText(res, 404, "Not found");
    return;
  }
  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "Content-Length": file.length,
  });
  res.end(file);
}

/**
 * Build the application server for one data file.
 * The data file is read fresh on every GET /api/data request:
 * there is no in-memory copy of the data.
 *
 * @param {string} dataFile absolute or relative path to the JSON data file.
 * @returns {import("node:http").Server} a server that is not yet listening.
 */
export function createServer(dataFile) {
  const websDir = join(ROOT, "webs");

  return createHttpServer(async (req, res) => {
    let pathname;
    try {
      pathname = new URL(req.url, "http://localhost").pathname;
    } catch {
      sendText(res, 404, "Not found");
      return;
    }

    if (pathname === "/api/data") {
      if (req.method !== "GET") {
        sendJson(res, 404, { error: "missatge" });
        return;
      }
      try {
        // Fresh read on every request — nothing is cached in memory.
        const raw = await readFile(dataFile, "utf8");
        const data = JSON.parse(raw);
        sendJson(res, 200, {
          practices: data.practices ?? [],
          students: data.students ?? [],
          deliveries: data.deliveries ?? [],
        });
      } catch {
        // Missing or unreadable data file: answer an error, never crash.
        sendJson(res, 500, { error: "missatge" });
      }
      return;
    }

    // Any other /api/* route is unknown in this task: 404 with a JSON body.
    if (pathname.startsWith("/api/")) {
      sendJson(res, 404, { error: "missatge" });
      return;
    }

    await serveStatic(res, websDir, pathname);
  });
}

// Only listen when run directly (`node server.js`), never when imported
// (e.g. by the API tests, which start the server themselves on port 0).
const isRunDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isRunDirectly) {
  const port = Number(process.env.PORT) || 3000;
  const server = createServer(join(ROOT, "data", "lliuraments.json"));
  server.listen(port, () => {
    console.log(`Lliuraments server listening on http://localhost:${port}`);
  });
}
