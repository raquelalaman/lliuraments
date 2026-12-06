# T01 · Read-only board served

Depends on: —

## Goal

Start the server and show the board: `server.js` serves `GET /api/data` and the static files under `webs/`; the page renders one row per student, one column per practice and the delivery status in every cell. Nothing is editable yet.

## Context

First task of the six-feature list in PLAN.md (feature 1). It creates `server.js` (exporting `createServer(dataFile)`, which only listens when run directly), `data/lliuraments.json` (seed data with at least 3 students, 2 practices and a few deliveries, including one delivered on the due date and one late), `webs/index.html`, `webs/styles.css`, `webs/main.js` and `webs/lliuraments.js`. The board is read from `GET /api/data` with `cache: "no-store"`; no data is hardcoded in the client code or HTML.

## Do not

- No write endpoints (`POST`/`PUT`/`DELETE` under `/api`): editing is T02, T03 and T04.
- No row or column totals and no per-column days-remaining: that is feature 5 (T05).
- No mobile card layout, sticky first column or keyboard-access polish: that is feature 6 (T06).
- Do not add any npm dependency: Node built-in modules only.
- Do not put any web file at the repo root; everything the browser loads lives under `webs/`.

## Acceptance criteria

1. **Server**: `server.js` exports `createServer(dataFile)`, returning a server that is not yet listening; it only calls `listen` — on `process.env.PORT` or 3000, with `data/lliuraments.json` — when run directly. `GET /api/data` answers 200 with the body `{ "practices": [...], "students": [...], "deliveries": [...] }`, read fresh from the data file on every request (no in-memory copy). Any other `/api/*` route answers 404 with the body `{ "error": "missatge" }`. No request body is accepted by any route in this task, so no 400 case exists yet; static files are served only from `webs/` (a path containing `..` or resolving outside `webs/` answers 404 and never leaves the directory).
2. **Logic**: `webs/lliuraments.js` exports `findDelivery(deliveries, studentId, practiceId)` — returns the delivery object for that `(studentId, practiceId)` pair, or `null` — and `cellStatus(delivery, practice)` — with `delivery` a delivery object or `null` and `practice` a practice object with `dueDate` — and returns `"delivered"` when `delivery.date <= practice.dueDate` (delivery **on** the due date counts as delivered), `"late"` when `delivery.date > practice.dueDate` and `"pending"` when `delivery` is `null`.
3. **Page**: `webs/index.html` loads `main.js` as a module, which fetches `/api/data` with `cache: "no-store"` and renders one table row per student and one column per practice; each cell shows exactly one of the Catalan labels `Lliurat`, `Tard` or `Pendent`, inserted with `textContent`. The table's first header cell reads `Alumne`, then one header cell per practice with its title and due date formatted DD/MM/YYYY. The page title is `Lliuraments`. When the fetch fails or the server answers an error, the page shows the visible message `No s'han pogut carregar les dades.` instead of going blank.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `findDelivery` (pair found and missing pair) and `cellStatus` (on-time boundary — delivery on the due date is `"delivered"` —, late and pending). `tests/api.test.mjs` starts `createServer` on port 0 with a temporary copy of the data and checks `GET /api/data` (200 with the three arrays, and a change written to the temp file between two requests is visible in the second response) and a 404 with `{ "error": "missatge" }` for an unknown `/api` route. No test modifies `data/lliuraments.json`.
