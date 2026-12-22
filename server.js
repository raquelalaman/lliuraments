// Lliuraments — HTTP server: read-only board (T01) + student writes (T02)
// + practice writes (T03) + delivery writes (T04).
// Node built-in modules only, zero dependencies.
//
// `createServer(dataFile)` returns a server that is NOT yet listening.
// The server only calls `listen` (on process.env.PORT or 3000, with
// data/lliuraments.json) when this file is run directly.

import { randomUUID } from "node:crypto";
import { createServer as createHttpServer } from "node:http";
import { readFile, rename, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  clearDelivery,
  isValidDate,
  nextId,
  removePractice,
  removeStudent,
  setDelivery,
} from "./webs/lliuraments.js";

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

  // Writes are serialized: every write task is chained onto the previous
  // one, so two concurrent requests can never interleave read → mutate →
  // write on the same data file.
  let writeQueue = Promise.resolve();
  function enqueueWrite(task) {
    const run = writeQueue.then(task, task);
    writeQueue = run.catch(() => {});
    return run;
  }

  /** Read the data file fresh: there is no in-memory copy of the data. */
  async function readData() {
    const raw = await readFile(dataFile, "utf8");
    return JSON.parse(raw);
  }

  /**
   * Write the data atomically: write a temp file next to the data file,
   * then rename it over the target. A reader never sees a half-written
   * file, and a crash leaves either the old or the new content.
   */
  async function writeData(data) {
    const tempFile = `${dataFile}.${randomUUID()}.tmp`;
    await writeFile(tempFile, `${JSON.stringify(data, null, 2)}\n`, "utf8");
    await rename(tempFile, dataFile);
  }

  /** Read the request body as text (used to detect malformed JSON). */
  async function readBody(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8");
  }

  /**
   * Validate a student payload: `name` and `group` must be present and
   * not blank after trimming. Returns the trimmed values or null.
   */
  function parseStudentPayload(body) {
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return null;
    }
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    const { name, group } = payload;
    if (typeof name !== "string" || typeof group !== "string") return null;
    const trimmedName = name.trim();
    const trimmedGroup = group.trim();
    if (trimmedName === "" || trimmedGroup === "") return null;
    return { name: trimmedName, group: trimmedGroup };
  }

  /** Parse an id from an /api/students/:id path; null when not a number. */
  function parseStudentId(pathname) {
    const match = pathname.match(/^\/api\/students\/(\d+)$/);
    if (!match) return null;
    return Number(match[1]);
  }

  /**
   * Handle POST /api/students, PUT /api/students/:id and
   * DELETE /api/students/:id. Throws when the data file cannot be read
   * or written; the caller answers 500 in that case.
   */
  async function handleStudentsRoute(req, res, pathname) {
    const studentId = parseStudentId(pathname);

    if (req.method === "POST" && pathname === "/api/students") {
      const body = await readBody(req);
      const student = parseStudentPayload(body);
      if (!student) {
        sendJson(res, 400, { error: "missatge" });
        return;
      }
      await enqueueWrite(async () => {
        const data = await readData();
        const students = data.students ?? [];
        students.push({ id: nextId(students), ...student });
        await writeData({ ...data, students });
      });
      const data = await readData();
      sendJson(res, 200, {
        practices: data.practices ?? [],
        students: data.students ?? [],
        deliveries: data.deliveries ?? [],
      });
      return;
    }

    if (studentId !== null && (req.method === "PUT" || req.method === "DELETE")) {
      let student = null;
      if (req.method === "PUT") {
        const body = await readBody(req);
        student = parseStudentPayload(body);
        if (!student) {
          sendJson(res, 400, { error: "missatge" });
          return;
        }
      }
      await enqueueWrite(async () => {
        const data = await readData();
        const students = data.students ?? [];
        const existing = students.find((s) => s.id === studentId);
        if (!existing) {
          // Unknown id: answer 404 and change nothing.
          sendJson(res, 404, { error: "missatge" });
          return;
        }
        if (req.method === "PUT") {
          existing.name = student.name;
          existing.group = student.group;
          await writeData({ ...data, students });
        } else {
          // Cascade: the student and every delivery with that studentId.
          await writeData(removeStudent(data, studentId));
        }
      });
      if (res.writableEnded) return; // 404 was already sent inside the task.
      const data = await readData();
      sendJson(res, 200, {
        practices: data.practices ?? [],
        students: data.students ?? [],
        deliveries: data.deliveries ?? [],
      });
      return;
    }

    // Known /api/students path with an unsupported method: 404.
    sendJson(res, 404, { error: "missatge" });
  }

  /**
   * Validate a practice payload: `title` must be present and not blank
   * after trimming, and `dueDate` must be a real YYYY-MM-DD calendar
   * date. Returns the trimmed values or null.
   */
  function parsePracticePayload(body) {
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return null;
    }
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    const { title, dueDate } = payload;
    if (typeof title !== "string" || typeof dueDate !== "string") return null;
    const trimmedTitle = title.trim();
    const trimmedDueDate = dueDate.trim();
    if (trimmedTitle === "") return null;
    if (!isValidDate(trimmedDueDate)) return null;
    return { title: trimmedTitle, dueDate: trimmedDueDate };
  }

  /** Parse an id from an /api/practices/:id path; null when not a number. */
  function parsePracticeId(pathname) {
    const match = pathname.match(/^\/api\/practices\/(\d+)$/);
    if (!match) return null;
    return Number(match[1]);
  }

  /**
   * Handle POST /api/practices, PUT /api/practices/:id and
   * DELETE /api/practices/:id. Throws when the data file cannot be read
   * or written; the caller answers 500 in that case.
   */
  async function handlePracticesRoute(req, res, pathname) {
    const practiceId = parsePracticeId(pathname);

    if (req.method === "POST" && pathname === "/api/practices") {
      const body = await readBody(req);
      const practice = parsePracticePayload(body);
      if (!practice) {
        sendJson(res, 400, { error: "missatge" });
        return;
      }
      await enqueueWrite(async () => {
        const data = await readData();
        const practices = data.practices ?? [];
        practices.push({ id: nextId(practices), ...practice });
        await writeData({ ...data, practices });
      });
      const data = await readData();
      sendJson(res, 200, {
        practices: data.practices ?? [],
        students: data.students ?? [],
        deliveries: data.deliveries ?? [],
      });
      return;
    }

    if (practiceId !== null && (req.method === "PUT" || req.method === "DELETE")) {
      let practice = null;
      if (req.method === "PUT") {
        const body = await readBody(req);
        practice = parsePracticePayload(body);
        if (!practice) {
          sendJson(res, 400, { error: "missatge" });
          return;
        }
      }
      await enqueueWrite(async () => {
        const data = await readData();
        const practices = data.practices ?? [];
        const existing = practices.find((p) => p.id === practiceId);
        if (!existing) {
          // Unknown id: answer 404 and change nothing.
          sendJson(res, 404, { error: "missatge" });
          return;
        }
        if (req.method === "PUT") {
          existing.title = practice.title;
          existing.dueDate = practice.dueDate;
          await writeData({ ...data, practices });
        } else {
          // Cascade: the practice and every delivery with that practiceId.
          await writeData(removePractice(data, practiceId));
        }
      });
      if (res.writableEnded) return; // 404 was already sent inside the task.
      const data = await readData();
      sendJson(res, 200, {
        practices: data.practices ?? [],
        students: data.students ?? [],
        deliveries: data.deliveries ?? [],
      });
      return;
    }

    // Known /api/practices path with an unsupported method: 404.
    sendJson(res, 404, { error: "missatge" });
  }

  /**
   * Validate a delivery payload: `date` must be present, not blank after
   * trimming, and a real YYYY-MM-DD calendar date. Returns the trimmed
   * date or null.
   */
  function parseDeliveryPayload(body) {
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      return null;
    }
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }
    const { date } = payload;
    if (typeof date !== "string") return null;
    const trimmedDate = date.trim();
    if (trimmedDate === "") return null;
    if (!isValidDate(trimmedDate)) return null;
    return trimmedDate;
  }

  /**
   * Parse the studentId/practiceId pair from an /api/deliveries/:studentId/:practiceId
   * path; null when the path does not match.
   */
  function parseDeliveryPath(pathname) {
    const match = pathname.match(/^\/api\/deliveries\/(\d+)\/(\d+)$/);
    if (!match) return null;
    return { studentId: Number(match[1]), practiceId: Number(match[2]) };
  }

  /**
   * Handle PUT /api/deliveries/:studentId/:practiceId (create or overwrite
   * the delivery of the pair) and DELETE /api/deliveries/:studentId/:practiceId
   * (clear it). Throws when the data file cannot be read or written; the
   * caller answers 500 in that case.
   */
  async function handleDeliveriesRoute(req, res, pathname) {
    const pair = parseDeliveryPath(pathname);
    if (!pair) {
      // Known /api/deliveries path with an unsupported method: 404.
      sendJson(res, 404, { error: "missatge" });
      return;
    }
    const { studentId, practiceId } = pair;

    if (req.method !== "PUT" && req.method !== "DELETE") {
      // Known /api/deliveries path with an unsupported method: 404.
      sendJson(res, 404, { error: "missatge" });
      return;
    }

    let date = null;
    if (req.method === "PUT") {
      const body = await readBody(req);
      date = parseDeliveryPayload(body);
      if (date === null) {
        sendJson(res, 400, { error: "missatge" });
        return;
      }
    }

    await enqueueWrite(async () => {
      const data = await readData();
      const students = data.students ?? [];
      const practices = data.practices ?? [];
      const studentExists = students.some((student) => student.id === studentId);
      const practiceExists = practices.some((practice) => practice.id === practiceId);
      if (!studentExists || !practiceExists) {
        // Unknown id: answer 404 and change nothing.
        sendJson(res, 404, { error: "missatge" });
        return;
      }
      if (req.method === "PUT") {
        await writeData(setDelivery(data, studentId, practiceId, date));
      } else {
        await writeData(clearDelivery(data, studentId, practiceId));
      }
    });
    if (res.writableEnded) return; // 404 was already sent inside the task.
    const data = await readData();
    sendJson(res, 200, {
      practices: data.practices ?? [],
      students: data.students ?? [],
      deliveries: data.deliveries ?? [],
    });
  }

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

    // Student writes (T02). Every successful write answers 200 with the
    // full updated data; invalid payloads answer 400 and unknown ids 404,
    // both with { error: "missatge" } and without changing the data file.
    if (pathname === "/api/students" || /^\/api\/students\/\d+$/.test(pathname)) {
      try {
        await handleStudentsRoute(req, res, pathname);
      } catch {
        // Data file unreadable or unwritable: answer an error, never crash.
        if (!res.writableEnded) sendJson(res, 500, { error: "missatge" });
      }
      return;
    }

    // Practice writes (T03). Every successful write answers 200 with the
    // full updated data; invalid payloads answer 400 and unknown ids 404,
    // both with { error: "missatge" } and without changing the data file.
    if (pathname === "/api/practices" || /^\/api\/practices\/\d+$/.test(pathname)) {
      try {
        await handlePracticesRoute(req, res, pathname);
      } catch {
        // Data file unreadable or unwritable: answer an error, never crash.
        if (!res.writableEnded) sendJson(res, 500, { error: "missatge" });
      }
      return;
    }

    // Delivery writes (T04). Every successful write answers 200 with the
    // full updated data; invalid payloads answer 400 and unknown ids 404,
    // both with { error: "missatge" } and without changing the data file.
    if (
      pathname === "/api/deliveries" ||
      /^\/api\/deliveries\/\d+\/\d+$/.test(pathname)
    ) {
      try {
        await handleDeliveriesRoute(req, res, pathname);
      } catch {
        // Data file unreadable or unwritable: answer an error, never crash.
        if (!res.writableEnded) sendJson(res, 500, { error: "missatge" });
      }
      return;
    }

    // Any other /api/* route is unknown: 404 with a JSON body.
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
