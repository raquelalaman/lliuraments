// API tests: start the real server on port 0 with a temporary copy of the
// data, make requests with fetch, close the server when done.
// data/lliuraments.json is only READ to build the temporary copy; it is
// never modified.

import test from "node:test";
import assert from "node:assert";

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA_FILE = join(ROOT, "data", "lliuraments.json");

const { createServer } = await import(pathToFileURL(join(ROOT, "server.js")).href);

test("GET /api/data answers 200 with the three arrays, fresh on every request", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(dataFile, await readFile(DATA_FILE, "utf8"), "utf8");

  const server = createServer(dataFile);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  // First request: the seed data, as three arrays.
  const first = await fetch(`${baseUrl}/api/data`, { cache: "no-store" });
  assert.strictEqual(first.status, 200);
  assert.match(first.headers.get("content-type"), /application\/json/);
  const firstBody = await first.json();
  assert.ok(Array.isArray(firstBody.practices), "practices must be an array");
  assert.ok(Array.isArray(firstBody.students), "students must be an array");
  assert.ok(Array.isArray(firstBody.deliveries), "deliveries must be an array");
  assert.ok(firstBody.students.length >= 3, "the seed data needs at least 3 students");
  assert.ok(firstBody.practices.length >= 2, "the seed data needs at least 2 practices");

  // Change the temporary file between two requests: the server must not
  // cache the data, so the second response shows the change.
  const changed = JSON.parse(await readFile(dataFile, "utf8"));
  changed.students.push({ id: 99, name: "Alumne Nou", group: "2DAW" });
  await writeFile(dataFile, JSON.stringify(changed), "utf8");

  const second = await fetch(`${baseUrl}/api/data`, { cache: "no-store" });
  assert.strictEqual(second.status, 200);
  const secondBody = await second.json();
  assert.strictEqual(
    secondBody.students.length,
    firstBody.students.length + 1,
    "the new student must appear in the second response",
  );
  assert.ok(
    secondBody.students.some((student) => student.name === "Alumne Nou"),
    "the changed file content must be visible, not a cached copy",
  );
});

test("an unknown /api route answers 404 with { error: 'missatge' }", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(dataFile, await readFile(DATA_FILE, "utf8"), "utf8");

  const server = createServer(dataFile);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const response = await fetch(`${baseUrl}/api/unknown`, { cache: "no-store" });
  assert.strictEqual(response.status, 404);
  assert.match(response.headers.get("content-type"), /application\/json/);
  assert.deepStrictEqual(await response.json(), { error: "missatge" });
});

test("static files are served only from webs/ and never escape it", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(dataFile, await readFile(DATA_FILE, "utf8"), "utf8");

  const server = createServer(dataFile);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  // The page and its assets are served from webs/.
  const page = await fetch(`${baseUrl}/`);
  assert.strictEqual(page.status, 200);
  assert.match(page.headers.get("content-type"), /text\/html/);
  const pageBody = await page.text();
  assert.match(pageBody, /<title>Lliuraments<\/title>/);

  // Traversal paths that would leave webs/ answer 404 and never leak the
  // data file: the first is normalised by fetch to /package.json (outside
  // webs/), the second encodes "../" so the raw path keeps the ".." marker.
  const traversal = await fetch(`${baseUrl}/../package.json`, {
    cache: "no-store",
  });
  assert.strictEqual(traversal.status, 404);
  const traversalBody = await traversal.text();
  assert.doesNotMatch(traversalBody, /"practices"/, "the data file must not leak");

  const encoded = await fetch(`${baseUrl}/%2e%2e%2fdata/lliuraments.json`, {
    cache: "no-store",
  });
  assert.strictEqual(encoded.status, 404);
  const encodedBody = await encoded.text();
  assert.doesNotMatch(encodedBody, /"practices"/, "the data file must not leak");
});
