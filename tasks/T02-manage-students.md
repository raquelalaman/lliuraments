# T02 · Manage students

Depends on: T01 (the read-only board must exist: the students are added, renamed and deleted from the table view and the board re-renders from the API response)

## Goal

The teacher can add a student (name + group), rename one and delete one (with a confirm dialog that also removes that student's deliveries), and the table updates immediately after every change.

## Context

Second feature of the six-feature list in PLAN.md. It adds the student write endpoints to `server.js` (read → mutate → write the data file atomically: temp file + rename, no in-memory copy), the student helpers to `webs/lliuraments.js` and the students form to `webs/index.html` + `webs/main.js`. After every successful write the server answers 200 with the full updated data and the page re-renders the table from that response, without a full reload.

## Do not

- No practice management (add/edit/delete practices): that is T03.
- No delivery marking or undo on cells: that is T04.
- No row or column totals: that is T05.
- No mobile card layout or keyboard-access polish: that is T06.
- Do not change the `GET /api/data` contract created in T01, and do not add any npm dependency.

## Acceptance criteria

1. **Server**: `POST /api/students` with body `{ "name": "...", "group": "..." }` creates a student with `id = max(id)+1` (first id = 1) and answers 200 with the full updated data. `PUT /api/students/:id` with the same body replaces that student's `name` and `group` and answers 200 with the full updated data. `DELETE /api/students/:id` removes the student **and every delivery with that `studentId`** and answers 200 with the full updated data. Invalid data — malformed JSON, or `name` or `group` missing or blank after trimming — answers 400 with `{ "error": "missatge" }` and nothing changes. An unknown `:id` in `PUT` or `DELETE` answers 404 with `{ "error": "missatge" }` and nothing changes.
2. **Logic**: `webs/lliuraments.js` exports `nextId(items)` — takes an array of objects with numeric `id` and returns `max(id)+1`, or `1` when the array is empty — and `removeStudent(data, studentId)` — returns a **new** object (the input is never mutated) whose `students` array has no entry with that `id` and whose `deliveries` array has no entry with that `studentId`. The server and the page use these functions; no id or cascade logic is duplicated inline.
3. **Page**: the students form shows the label `Nom`, the label `Grup`, the input placeholders `Nom de l'alumne` and `Grup`, and the button `Afegeix alumne`; submitting it adds the student and re-renders the table from the server response without a full reload. Each row's last cell has a button `Elimina` that opens a native `confirm()` reading exactly `Segur que vols eliminar l'alumne <nom>?`; confirming deletes the student (and their deliveries) and re-renders, cancelling changes nothing. When the server answers 400 or 404, or does not respond, the page shows a visible error message instead of going blank.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `nextId` (empty array → 1; gaps after deletes) and `removeStudent` (student and its deliveries removed; other students' deliveries kept; input object not mutated). `tests/api.test.mjs` covers `POST /api/students` (200 with full data, new student present, id allocated), `POST` with a blank `name` (400, `{ "error": "missatge" }`, data file unchanged), `PUT /api/students/:id` (rename works; unknown id → 404), and `DELETE /api/students/:id` (200 with the student and its deliveries gone from the response; unknown id → 404). No test modifies `data/lliuraments.json`.
