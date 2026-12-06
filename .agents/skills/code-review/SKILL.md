---
name: code-review
description: How to review changes in this app (dependency-free HTML, CSS and JavaScript with a Node server). Use when reviewing code changed by a task, to verify its acceptance criteria, catch regressions and check server and client rules.
---

# Code review

This app is plain HTML, CSS and JavaScript served by a small Node server, with no third-party dependencies. Review the changed files against the checks below, in this exact order. A failure in an earlier check is already a reason to reject the change.

## 1. Acceptance criteria of the current task

- Read the task file in `tasks/` and check every acceptance criterion against the changed code, one by one.
- A criterion that cannot be verified by reading the code or running the tests is reported as unverified, never assumed to pass.

## 2. Existing functionality

- Check that what already worked still works: run `npm test` (all tests, not only the new ones) and look for regressions, broken imports or behavior silently changed outside the task's scope.

## 3. Data flows through the API only

- The page gets and saves its data only through the server API under `/api`: `GET /api/data` to load the board, the write endpoints for every change.
- No data may be hardcoded in the client code: no arrays or objects of real domain data written as literals in JavaScript, and no data baked into the HTML.

## 4. Server rules

- Every endpoint validates what it receives: required fields, types and formats are checked before use.
- Responses use the correct HTTP status code. A successful write answers 200 with the full updated data. Invalid data or malformed JSON answers 400; an unknown route or id answers 404; both with the body `{ "error": "missatge" }` and nothing changed.
- Request bodies over 100 kB are rejected, and no route may serve a file from outside `webs/` (watch for `..` traversal and absolute paths).
- The server reads the data file on every request and writes it on every change — first to a temporary file, then renamed — keeping no copy in memory.
- `server.js` exports `createServer(dataFile)` returning a server that is not yet listening; it only listens, on `process.env.PORT` or 3000, when run directly.

## 5. Safe DOM writes

- Text that comes from data is inserted with `textContent` (or `createTextNode`), never with `innerHTML`. `innerHTML` with interpolated data is a cross-site-scripting hole: flag it even if the current data looks trusted.

## 6. Design rules

- Check the page against the `project-design` skill: structure, styles, tables, states, density, controls, accessibility and the mobile card layout.

## 7. Simplicity and legibility

- The code is simple and readable: clear names, no dead code, no commented-out blocks, no leftover `console.log`.

## How to fix

- Prefer small, targeted corrections over large refactors. If a change works but is clumsily written, say so as a note; do not demand a rewrite of code the task did not need to touch.
