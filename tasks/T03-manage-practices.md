# T03 · Manage practices

Depends on: T01 (the read-only board must exist: practices are the table's columns and the board re-renders from the API response; independent of T02)

## Goal

The teacher can add a practice (title + due date), edit either field, and delete one (with a confirm dialog that also removes that practice's deliveries), and the table's columns update immediately after every change.

## Context

Third feature of the six-feature list in PLAN.md. It adds the practice write endpoints to `server.js`, the practice helpers to `webs/lliuraments.js` and a practices form to `webs/index.html` + `webs/main.js`, mirroring the students form from T02. Dates travel as `YYYY-MM-DD` strings in JSON and display as DD/MM/YYYY on the page. After every successful write the server answers 200 with the full updated data and the page re-renders the table from that response, without a full reload.

## Do not

- No student management (that is T02) and no delivery marking or undo on cells (that is T04).
- No per-column delivery percentage or days-remaining insights: that is T05.
- No mobile card layout or keyboard-access polish: that is T06.
- Do not change the `GET /api/data` contract from T01 or the student endpoints from T02, and do not add any npm dependency.

## Acceptance criteria

1. **Server**: `POST /api/practices` with body `{ "title": "...", "dueDate": "YYYY-MM-DD" }` creates a practice with `id = max(id)+1` (first id = 1) and answers 200 with the full updated data. `PUT /api/practices/:id` with the same body replaces that practice's `title` and `dueDate` and answers 200 with the full updated data. `DELETE /api/practices/:id` removes the practice **and every delivery with that `practiceId`** and answers 200 with the full updated data. Invalid data — malformed JSON, `title` missing or blank after trimming, or a `dueDate` that is not a real date in `YYYY-MM-DD` format — answers 400 with `{ "error": "missatge" }` and nothing changes. An unknown `:id` in `PUT` or `DELETE` answers 404 with `{ "error": "missatge" }` and nothing changes.
2. **Logic**: `webs/lliuraments.js` exports `isValidDate(value)` — returns `true` only for a `YYYY-MM-DD` string that matches `^\d{4}-\d{2}-\d{2}$` and names a real calendar date (e.g. `"2026-02-30"` and `"2026-3-04"` are `false`) — and `removePractice(data, practiceId)` — returns a **new** object (the input is never mutated) whose `practices` array has no entry with that `id` and whose `deliveries` array has no entry with that `practiceId`. Id allocation reuses `nextId` from T02; no id logic is duplicated.
3. **Page**: the practices form shows the label `Títol`, the label `Data límit`, the input placeholders `Títol de la pràctica` and the date input, and the button `Afegeix pràctica`; submitting it adds the practice and re-renders the table — a new column appears — from the server response without a full reload. Each column header shows the practice title and its due date as DD/MM/YYYY, an edit button `Edita` and a delete button `Elimina`. `Edita` fills the form with that practice's title and date and switches the button label to `Desa` (submitting updates the practice and restores the `Afegeix pràctica` label). `Elimina` opens a native `confirm()` reading exactly `Segur que vols eliminar la pràctica <títol>?`; confirming deletes the practice (and its deliveries) and re-renders, cancelling changes nothing. When the server answers 400 or 404, or does not respond, the page shows a visible error message instead of going blank.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `isValidDate` (valid date, wrong separator, impossible day like `2026-02-30`, empty string) and `removePractice` (practice and its deliveries removed; other practices' deliveries kept; input object not mutated). `tests/api.test.mjs` covers `POST /api/practices` (200 with full data, new practice present, id allocated), `POST` with a blank `title` and with a malformed `dueDate` (400, `{ "error": "missatge" }`, data file unchanged), `PUT /api/practices/:id` (edit title and date; unknown id → 404) and `DELETE /api/practices/:id` (200 with the practice and its deliveries gone from the response; unknown id → 404). No test modifies `data/lliuraments.json`.
