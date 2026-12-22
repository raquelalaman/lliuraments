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

/**
 * Start the server on port 0 with a temporary copy of the seed data and
 * register cleanup. Returns the base URL and the temporary data file.
 */
async function startTestServer(t) {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(dataFile, await readFile(DATA_FILE, "utf8"), "utf8");

  const server = createServer(dataFile);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  });

  return { baseUrl: `http://127.0.0.1:${server.address().port}`, dataFile };
}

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

test("POST /api/students creates a student and answers 200 with the full data", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));

  const response = await fetch(`${baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Aina Bosch", group: "2DAW" }),
  });
  assert.strictEqual(response.status, 200);
  assert.match(response.headers.get("content-type"), /application\/json/);

  const body = await response.json();
  assert.ok(Array.isArray(body.practices), "the answer carries the full data");
  assert.ok(Array.isArray(body.students));
  assert.ok(Array.isArray(body.deliveries));

  const created = body.students.find((student) => student.name === "Aina Bosch");
  assert.ok(created, "the new student must be present in the answer");
  assert.strictEqual(created.group, "2DAW");
  const expectedId = Math.max(...before.students.map((student) => student.id)) + 1;
  assert.strictEqual(created.id, expectedId, "the id must be max(id) + 1");

  // The change is persisted in the data file.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    persisted.students.some(
      (student) => student.id === created.id && student.name === "Aina Bosch",
    ),
    "the new student must be written to the data file",
  );
});

test("POST /api/students on empty students allocates the first id (1)", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(
    dataFile,
    JSON.stringify({ practices: [], students: [], deliveries: [] }),
    "utf8",
  );

  const server = createServer(dataFile);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  });

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Primer Alumne", group: "1SMR" }),
  });
  assert.strictEqual(response.status, 200);
  const body = await response.json();
  assert.strictEqual(body.students.length, 1);
  assert.strictEqual(body.students[0].id, 1, "the first id must be 1");
});

test("POST /api/students with a blank name answers 400 and changes nothing", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = await readFile(dataFile, "utf8");

  const response = await fetch(`${baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "   ", group: "2DAW" }),
  });
  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(await response.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    before,
    "the data file must be unchanged",
  );
});

test("POST /api/students with malformed JSON answers 400 and changes nothing", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = await readFile(dataFile, "utf8");

  const response = await fetch(`${baseUrl}/api/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{ this is not json",
  });
  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(await response.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    before,
    "the data file must be unchanged",
  );
});

test("PUT /api/students/:id renames a student; an unknown id answers 404", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const target = before.students[0];

  const renamed = await fetch(`${baseUrl}/api/students/${target.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Nom Nou", group: "2DAW" }),
  });
  assert.strictEqual(renamed.status, 200);
  const renamedBody = await renamed.json();
  const updated = renamedBody.students.find((student) => student.id === target.id);
  assert.ok(updated, "the student must still be present");
  assert.strictEqual(updated.name, "Nom Nou");
  assert.strictEqual(updated.group, "2DAW");
  assert.strictEqual(
    renamedBody.students.length,
    before.students.length,
    "no student is added or removed by a rename",
  );

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    persisted.students.some(
      (student) => student.id === target.id && student.name === "Nom Nou",
    ),
    "the rename must be written to the data file",
  );

  // Unknown id: 404 with the JSON error body, and nothing changes.
  const fileBefore = await readFile(dataFile, "utf8");
  const unknown = await fetch(`${baseUrl}/api/students/999999`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "No", group: "No" }),
  });
  assert.strictEqual(unknown.status, 404);
  assert.deepStrictEqual(await unknown.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    fileBefore,
    "the data file must be unchanged after a 404",
  );
});

test("DELETE /api/students/:id removes the student and their deliveries; unknown id answers 404", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const target = before.students.find((student) =>
    before.deliveries.some((delivery) => delivery.studentId === student.id),
  );
  assert.ok(target, "the seed data needs a student with deliveries");

  const response = await fetch(`${baseUrl}/api/students/${target.id}`, {
    method: "DELETE",
  });
  assert.strictEqual(response.status, 200);
  const body = await response.json();

  assert.ok(
    !body.students.some((student) => student.id === target.id),
    "the student must be gone from the answer",
  );
  assert.ok(
    !body.deliveries.some((delivery) => delivery.studentId === target.id),
    "the student's deliveries must be gone from the answer",
  );
  assert.ok(
    body.deliveries.every((delivery) => delivery.studentId !== target.id),
    "no delivery of the removed student may remain",
  );
  // Other students keep their deliveries.
  const kept = before.deliveries.filter(
    (delivery) => delivery.studentId !== target.id,
  );
  assert.deepStrictEqual(body.deliveries, kept);

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    !persisted.students.some((student) => student.id === target.id),
    "the deletion must be written to the data file",
  );
  assert.ok(
    !persisted.deliveries.some((delivery) => delivery.studentId === target.id),
    "the cascade must be written to the data file",
  );

  // Unknown id: 404 with the JSON error body, and nothing changes.
  const fileBefore = await readFile(dataFile, "utf8");
  const unknown = await fetch(`${baseUrl}/api/students/999999`, {
    method: "DELETE",
  });
  assert.strictEqual(unknown.status, 404);
  assert.deepStrictEqual(await unknown.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    fileBefore,
    "the data file must be unchanged after a 404",
  );
});

test("POST /api/practices creates a practice and answers 200 with the full data", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));

  const response = await fetch(`${baseUrl}/api/practices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Pràctica Nova", dueDate: "2026-03-15" }),
  });
  assert.strictEqual(response.status, 200);
  assert.match(response.headers.get("content-type"), /application\/json/);

  const body = await response.json();
  assert.ok(Array.isArray(body.practices), "the answer carries the full data");
  assert.ok(Array.isArray(body.students));
  assert.ok(Array.isArray(body.deliveries));

  const created = body.practices.find((practice) => practice.title === "Pràctica Nova");
  assert.ok(created, "the new practice must be present in the answer");
  assert.strictEqual(created.dueDate, "2026-03-15");
  const expectedId = Math.max(...before.practices.map((practice) => practice.id)) + 1;
  assert.strictEqual(created.id, expectedId, "the id must be max(id) + 1");

  // The change is persisted in the data file.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    persisted.practices.some(
      (practice) => practice.id === created.id && practice.title === "Pràctica Nova",
    ),
    "the new practice must be written to the data file",
  );
});

test("POST /api/practices on empty practices allocates the first id (1)", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "lliuraments-test-"));
  const dataFile = join(dir, "lliuraments.json");
  await writeFile(
    dataFile,
    JSON.stringify({ practices: [], students: [], deliveries: [] }),
    "utf8",
  );

  const server = createServer(dataFile);
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(async () => {
    await new Promise((done) => server.close(done));
    await rm(dir, { recursive: true, force: true });
  });

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/practices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Primera Pràctica", dueDate: "2026-02-01" }),
  });
  assert.strictEqual(response.status, 200);
  const body = await response.json();
  assert.strictEqual(body.practices.length, 1);
  assert.strictEqual(body.practices[0].id, 1, "the first id must be 1");
});

test("POST /api/practices with a blank title answers 400 and changes nothing", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = await readFile(dataFile, "utf8");

  const response = await fetch(`${baseUrl}/api/practices`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "   ", dueDate: "2026-03-15" }),
  });
  assert.strictEqual(response.status, 400);
  assert.deepStrictEqual(await response.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    before,
    "the data file must be unchanged",
  );
});

test("POST /api/practices with a malformed dueDate answers 400 and changes nothing", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = await readFile(dataFile, "utf8");

  for (const dueDate of ["2026-02-30", "15/03/2026", "2026-3-15", ""]) {
    const response = await fetch(`${baseUrl}/api/practices`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Pràctica", dueDate }),
    });
    assert.strictEqual(response.status, 400, `dueDate ${JSON.stringify(dueDate)} must be rejected`);
    assert.deepStrictEqual(await response.json(), { error: "missatge" });
  }
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    before,
    "the data file must be unchanged",
  );
});

test("PUT /api/practices/:id edits title and date; an unknown id answers 404", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const target = before.practices[0];

  const edited = await fetch(`${baseUrl}/api/practices/${target.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Títol Nou", dueDate: "2026-04-01" }),
  });
  assert.strictEqual(edited.status, 200);
  const editedBody = await edited.json();
  const updated = editedBody.practices.find((practice) => practice.id === target.id);
  assert.ok(updated, "the practice must still be present");
  assert.strictEqual(updated.title, "Títol Nou");
  assert.strictEqual(updated.dueDate, "2026-04-01");
  assert.strictEqual(
    editedBody.practices.length,
    before.practices.length,
    "no practice is added or removed by an edit",
  );

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    persisted.practices.some(
      (practice) => practice.id === target.id && practice.title === "Títol Nou",
    ),
    "the edit must be written to the data file",
  );

  // Unknown id: 404 with the JSON error body, and nothing changes.
  const fileBefore = await readFile(dataFile, "utf8");
  const unknown = await fetch(`${baseUrl}/api/practices/999999`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "No", dueDate: "2026-04-01" }),
  });
  assert.strictEqual(unknown.status, 404);
  assert.deepStrictEqual(await unknown.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    fileBefore,
    "the data file must be unchanged after a 404",
  );
});

test("DELETE /api/practices/:id removes the practice and its deliveries; unknown id answers 404", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const target = before.practices.find((practice) =>
    before.deliveries.some((delivery) => delivery.practiceId === practice.id),
  );
  assert.ok(target, "the seed data needs a practice with deliveries");

  const response = await fetch(`${baseUrl}/api/practices/${target.id}`, {
    method: "DELETE",
  });
  assert.strictEqual(response.status, 200);
  const body = await response.json();

  assert.ok(
    !body.practices.some((practice) => practice.id === target.id),
    "the practice must be gone from the answer",
  );
  assert.ok(
    !body.deliveries.some((delivery) => delivery.practiceId === target.id),
    "the practice's deliveries must be gone from the answer",
  );
  // Other practices keep their deliveries.
  const kept = before.deliveries.filter(
    (delivery) => delivery.practiceId !== target.id,
  );
  assert.deepStrictEqual(body.deliveries, kept);

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    !persisted.practices.some((practice) => practice.id === target.id),
    "the deletion must be written to the data file",
  );
  assert.ok(
    !persisted.deliveries.some((delivery) => delivery.practiceId === target.id),
    "the cascade must be written to the data file",
  );

  // Unknown id: 404 with the JSON error body, and nothing changes.
  const fileBefore = await readFile(dataFile, "utf8");
  const unknown = await fetch(`${baseUrl}/api/practices/999999`, {
    method: "DELETE",
  });
  assert.strictEqual(unknown.status, 404);
  assert.deepStrictEqual(await unknown.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    fileBefore,
    "the data file must be unchanged after a 404",
  );
});

test("PUT /api/deliveries/:studentId/:practiceId marks a delivery and answers 200 with the full data", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  // A pair without a delivery in the seed data: the PUT must create it.
  const student = before.students.find(
    (s) => !before.deliveries.some((d) => d.studentId === s.id),
  );
  const practice = before.practices[0];
  assert.ok(student, "the seed data needs a student without deliveries");

  const response = await fetch(
    `${baseUrl}/api/deliveries/${student.id}/${practice.id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-11-19" }),
    },
  );
  assert.strictEqual(response.status, 200);
  assert.match(response.headers.get("content-type"), /application\/json/);

  const body = await response.json();
  assert.ok(Array.isArray(body.practices), "the answer carries the full data");
  assert.ok(Array.isArray(body.students));
  assert.ok(Array.isArray(body.deliveries));

  const marked = body.deliveries.find(
    (delivery) =>
      delivery.studentId === student.id && delivery.practiceId === practice.id,
  );
  assert.ok(marked, "the delivery must be present in the answer");
  assert.strictEqual(marked.date, "2026-11-19");

  // The change is persisted in the data file.
  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    persisted.deliveries.some(
      (delivery) =>
        delivery.studentId === student.id &&
        delivery.practiceId === practice.id &&
        delivery.date === "2026-11-19",
    ),
    "the delivery must be written to the data file",
  );
});

test("PUT /api/deliveries/:studentId/:practiceId twice overwrites the date", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const student = before.students[0];
  const practice = before.practices[0];

  const first = await fetch(
    `${baseUrl}/api/deliveries/${student.id}/${practice.id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-11-15" }),
    },
  );
  assert.strictEqual(first.status, 200);
  const firstBody = await first.json();
  const firstMarked = firstBody.deliveries.filter(
    (delivery) =>
      delivery.studentId === student.id && delivery.practiceId === practice.id,
  );
  assert.strictEqual(firstMarked.length, 1, "the pair must have one delivery");
  assert.strictEqual(firstMarked[0].date, "2026-11-15");

  const second = await fetch(
    `${baseUrl}/api/deliveries/${student.id}/${practice.id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-11-16" }),
    },
  );
  assert.strictEqual(second.status, 200);
  const secondBody = await second.json();
  const secondMarked = secondBody.deliveries.filter(
    (delivery) =>
      delivery.studentId === student.id && delivery.practiceId === practice.id,
  );
  assert.strictEqual(
    secondMarked.length,
    1,
    "marking twice must overwrite, not duplicate",
  );
  assert.strictEqual(secondMarked[0].date, "2026-11-16");

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  const persistedMarked = persisted.deliveries.filter(
    (delivery) =>
      delivery.studentId === student.id && delivery.practiceId === practice.id,
  );
  assert.strictEqual(persistedMarked.length, 1);
  assert.strictEqual(persistedMarked[0].date, "2026-11-16");
});

test("PUT /api/deliveries/:studentId/:practiceId with an unknown id answers 404 and changes nothing", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = await readFile(dataFile, "utf8");
  const practice = JSON.parse(before).practices[0];

  const unknownStudent = await fetch(
    `${baseUrl}/api/deliveries/999999/${practice.id}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-11-19" }),
    },
  );
  assert.strictEqual(unknownStudent.status, 404);
  assert.deepStrictEqual(await unknownStudent.json(), { error: "missatge" });

  const unknownPractice = await fetch(
    `${baseUrl}/api/deliveries/1/999999`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: "2026-11-19" }),
    },
  );
  assert.strictEqual(unknownPractice.status, 404);
  assert.deepStrictEqual(await unknownPractice.json(), { error: "missatge" });

  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    before,
    "the data file must be unchanged after a 404",
  );
});

test("PUT /api/deliveries/:studentId/:practiceId with a malformed date answers 400 and changes nothing", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = await readFile(dataFile, "utf8");
  const data = JSON.parse(before);
  const student = data.students[0];
  const practice = data.practices[0];

  const bodies = [
    "{ this is not json",
    JSON.stringify({}),
    JSON.stringify({ date: "   " }),
    JSON.stringify({ date: "2026-02-30" }),
    JSON.stringify({ date: "19/11/2026" }),
    JSON.stringify({ date: "2026-3-15" }),
  ];
  for (const body of bodies) {
    const response = await fetch(
      `${baseUrl}/api/deliveries/${student.id}/${practice.id}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body,
      },
    );
    assert.strictEqual(response.status, 400, `body ${body} must be rejected`);
    assert.deepStrictEqual(await response.json(), { error: "missatge" });
  }

  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    before,
    "the data file must be unchanged",
  );
});

test("DELETE /api/deliveries/:studentId/:practiceId removes the delivery; unknown id answers 404", async (t) => {
  const { baseUrl, dataFile } = await startTestServer(t);
  const before = JSON.parse(await readFile(dataFile, "utf8"));
  const target = before.deliveries[0];

  const response = await fetch(
    `${baseUrl}/api/deliveries/${target.studentId}/${target.practiceId}`,
    { method: "DELETE" },
  );
  assert.strictEqual(response.status, 200);
  const body = await response.json();

  assert.ok(
    !body.deliveries.some(
      (delivery) =>
        delivery.studentId === target.studentId &&
        delivery.practiceId === target.practiceId,
    ),
    "the delivery must be gone from the answer",
  );
  // The other deliveries are kept.
  const kept = before.deliveries.filter(
    (delivery) =>
      !(
        delivery.studentId === target.studentId &&
        delivery.practiceId === target.practiceId
      ),
  );
  assert.deepStrictEqual(body.deliveries, kept);

  const persisted = JSON.parse(await readFile(dataFile, "utf8"));
  assert.ok(
    !persisted.deliveries.some(
      (delivery) =>
        delivery.studentId === target.studentId &&
        delivery.practiceId === target.practiceId,
    ),
    "the deletion must be written to the data file",
  );

  // Unknown id: 404 with the JSON error body, and nothing changes.
  const fileBefore = await readFile(dataFile, "utf8");
  const unknown = await fetch(
    `${baseUrl}/api/deliveries/999999/${target.practiceId}`,
    { method: "DELETE" },
  );
  assert.strictEqual(unknown.status, 404);
  assert.deepStrictEqual(await unknown.json(), { error: "missatge" });
  assert.strictEqual(
    await readFile(dataFile, "utf8"),
    fileBefore,
    "the data file must be unchanged after a 404",
  );
});
