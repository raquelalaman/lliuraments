# T04 · Mark a delivery

Depends on: T02 and T03 (the board must have students and practices with a due date to mark: cells are marked from the table view built in T01, and the endpoints reuse the validation and write conventions of T02 and T03)

## Goal

The teacher can click an empty cell, pick the delivery date in a date picker, and the cell turns green (on time) or amber (late) — and once marked, the cell is locked so the only way to change it is the undo button, which asks for confirmation before clearing the cell.

## Context

Fourth feature of the six-feature list in PLAN.md. It adds the delivery endpoints to `server.js` (`PUT` creates or overwrites, `DELETE` clears; read → mutate → write the data file atomically, like T02 and T03), the delivery helpers to `webs/lliuraments.js` and the cell interaction to `webs/main.js`. Dates travel as `YYYY-MM-DD` strings in JSON and display as DD/MM/YYYY on the page. After every successful write the server answers 200 with the full updated data and the page re-renders the table from that response, without a full reload.

## Do not

- No row or column totals, no delivery percentage and no days-remaining insights: that is T05.
- No mobile card layout, sticky first column or keyboard-access polish: that is T06.
- Do not change the `GET /api/data` contract from T01, the student endpoints from T02 or the practice endpoints from T03, and do not add any npm dependency.

## Acceptance criteria

1. **Server**: `PUT /api/deliveries/:studentId/:practiceId` with body `{ "date": "YYYY-MM-DD" }` creates the delivery for that pair **or overwrites** the existing one and answers 200 with the full updated data. `DELETE /api/deliveries/:studentId/:practiceId` removes the delivery for that pair and answers 200 with the full updated data. Invalid data — malformed JSON, `date` missing or blank after trimming, or a `date` that is not a real date in `YYYY-MM-DD` format — answers 400 with `{ "error": "missatge" }` and nothing changes. An unknown `:studentId` or `:practiceId` in either route answers 404 with `{ "error": "missatge" }` and nothing changes.
2. **Logic**: `webs/lliuraments.js` exports `setDelivery(data, studentId, practiceId, date)` — returns a **new** object (the input is never mutated) whose `deliveries` array holds the delivery `{ studentId, practiceId, date }` for that pair, replacing any existing one — and `clearDelivery(data, studentId, practiceId)` — returns a **new** object (the input is never mutated) whose `deliveries` array has no entry with that pair. The server validates `date` with `isValidDate` from T03; no delivery logic is duplicated inline.
3. **Page**: every pending cell contains a date input (`<input type="date">`) whose `aria-label` names the student and the practice; picking a date sends `PUT /api/deliveries/:studentId/:practiceId` and re-renders the table from the server response without a full reload — the cell then shows `Lliurat` (green) or `Tard` (amber) together with the delivery date as DD/MM/YYYY. A marked cell is locked: clicking it does nothing, and the only way to change it is the button `Desfer` inside the cell, which opens a native `confirm()` reading exactly `Segur que vols desfer el lliurament de <nom> per <títol>?`; confirming sends `DELETE /api/deliveries/:studentId/:practiceId` and re-renders (the cell goes back to `Pendent` with its date input), cancelling changes nothing. When the server answers 400 or 404, or does not respond, the page shows a visible error message instead of going blank.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `setDelivery` (creates the delivery for a pair without one; overwrites the date of a pair that already has one; other pairs kept; input object not mutated) and `clearDelivery` (removes only the delivery of that pair; input object not mutated). `tests/api.test.mjs` covers `PUT /api/deliveries/:studentId/:practiceId` (200 with full data, the delivery present in the response; marking twice overwrites the date; unknown student or practice id → 404; malformed `date` → 400 with `{ "error": "missatge" }` and the data file unchanged) and `DELETE /api/deliveries/:studentId/:practiceId` (200 with the delivery gone from the response; unknown id → 404). No test modifies `data/lliuraments.json`.