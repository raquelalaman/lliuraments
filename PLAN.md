# Plan: Lliuraments — a single-user classroom deliverables tracker

## Objective
A web app for one teacher to track project submissions for a class group: a grid with one row per student and one column per practice, each cell showing **delivered / late / pending**. The teacher marks a delivery with its date (locked once set, undoable only via a confirm dialog) and manages students and practices. Row totals show delivered/late/pending counts per student; column totals show delivery % and days remaining per practice. No login — it runs on the teacher's machine as a personal tool.

## Folder structure
```
server.js                 # Node server at the repo root, only Node built-in modules (node:http, node:fs, node:path…); serves webs/ and /api
package.json              # "type": "module"; scripts: "start": "node server.js", "test": "node --test"
data/
  lliuraments.json        # JSON data file (gitignored? no — it's data, keep tracked or not, see notes)
webs/
  index.html              # the single page
  styles.css              # clean, mobile-first, accessible styling
  main.js                 # DOM glue: renders the table, wires fetch() calls to /api
  lliuraments.js          # app logic as pure functions (status derivation, totals, validation): one ES module used by both the page and server.js
tests/
  lliuraments.test.mjs    # unit tests for webs/lliuraments.js (node:test + node:assert)
  api.test.mjs            # API tests: createServer on port 0 with a temp copy of the data
```
Key constraint honored: no web file lives at the repo root — everything the browser loads is under `webs/`. `webs/lliuraments.js` holds all logic as pure functions in one ES module, imported by both `server.js` and the page, so `tests/*.test.mjs` can exercise it with `node --test` and **zero installs**. `server.js` stays thin (routing + static files + calling `webs/lliuraments.js`), and `webs/main.js` stays thin (render + events).

## Data model (`data/lliuraments.json`)
```json
{
  "practices":  [{ "id": 1, "title": "Scraper", "dueDate": "2026-02-10" }],
  "students":   [{ "id": 1, "name": "Maria Puig", "group": "1SMR" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-02-08" }]
}
```
- Integer ids, allocated as `max(id)+1` (students/practices); `deliveries` keyed by the `(studentId, practiceId)` pair.
- Dates are `YYYY-MM-DD` strings; comparisons done on date strings only (no timezone math).
- Derived state, never stored: a cell is **delivered** if a delivery exists with `date <= dueDate`, **late** if `date > dueDate`, **pending** if no delivery. Deleting a student or practice cascades to its deliveries.

## API (all JSON under `/api`)
- `GET /api/data` — the whole board in one response (`{ practices, students, deliveries }`), fetched by the page with `fetch` and `cache: "no-store"`; the page computes totals client-side from `webs/lliuraments.js`. One endpoint keeps the server trivial.
- `POST /api/students` `{ name, group }` · `PUT /api/students/:id` · `DELETE /api/students/:id` (cascades deliveries)
- `POST /api/practices` `{ title, dueDate }` · `PUT /api/practices/:id` · `DELETE /api/practices/:id` (cascades deliveries)
- `PUT /api/deliveries/:studentId/:practiceId` `{ date }` — creates **or** overwrites the delivery (this is the "undo": undo = overwrite with a new date, or delete)
- `DELETE /api/deliveries/:studentId/:practiceId` — clears a cell
- Errors: `404` for unknown ids, `400` for invalid payloads (missing/blank name, bad date format, etc.). Writes are serialized (single-user, but the file write must stay atomic: read → mutate → write).

## Testing strategy
**Automated (`node --test`, no installs):**
- `tests/lliuraments.test.mjs` — pure logic: status derivation (on-time vs late boundary — delivery **on** the due date counts as delivered), row totals (delivered/late/pending counts), column totals (delivery % and days-remaining, including "due today" and "overdue"), cascade-delete helpers, id allocation (first id = 1, gaps after deletes), validation rejections (blank title/name, malformed `dueDate`/`date`).
- `tests/api.test.mjs` — API tests: start `createServer` on port 0 with a temp copy of the data, make requests with `fetch`, close the server when done. No test may modify `data/lliuraments.json`.

**Manual (browser, checked by hand):**
- Table readability with a full group (~30 students × 8 practices): horizontal scroll, sticky first column, column totals row placement.
- Locked-cell UX: clicking a filled cell does nothing (or shows the date read-only); the undo button shows a native `confirm()` and only clears on confirm.
- Mobile layout (375px width), keyboard tab-through of the table and forms, color contrast of the three status colors (never color-only — each status also has a letter/icon + `aria-label`).
- Persistence across server restart (data survives because it's on disk).

## The six features, in build order
1. **Read-only board served**: the teacher can run `npm start` and open `http://localhost:3000` to see the students × practices table rendered from `data/lliuraments.json` via `GET /api/board`, with correct delivered/late/pending cell colors and row totals — nothing is editable yet.
2. **Manage students**: the teacher can add a student (name + group), rename one, and delete one (with a confirm dialog that also removes that student's deliveries), and the table updates immediately.
3. **Manage practices**: the teacher can add a practice (title + due date), edit either field, and delete one (with confirm, cascading its deliveries), and the table's columns update immediately.
4. **Mark a delivery**: the teacher can click an empty cell, pick the delivery date in a date picker, and the cell turns green (on time) or amber (late) — and once marked, the cell is locked so the only way to change it is the undo button, which asks for confirmation before clearing the cell.
5. **Column and row insights**: the teacher sees, per student row, delivered/late/pending counts, and per practice column, the delivery percentage and days remaining until the due date (with an "overdue" marker once passed).
6. **Polish**: the teacher gets the finished-product feel — mobile-friendly layout (scrollable table, sticky student column, comfortable touch targets), full keyboard access, and status conveyed by icon + text + color for accessibility.

## Open points before implementation
- `data/lliuraments.json`: commit it to git (seed data) or gitignore it and generate an empty file on first run? I'd gitignore it and create it on first run — cleaner for a personal tool.
- Undo semantics: I've planned "locked = no click-to-edit; undo button + `confirm()` to clear". Confirm that's what you meant by "desfer".

## Tasks
1:[done] T01 · Read-only board served — `tasks/T01-read-only-board.md`
2:[done] T02 · Manage students — `tasks/T02-manage-students.md` (depends on T01)
3:[done] T03 · Manage practices — `tasks/T03-manage-practices.md` (depends on T01)
4:[done] T04 · Mark a delivery — `tasks/T04-mark-a-delivery.md` (depends on T02, T03)
5:[done] T05 · Column and row insights — `tasks/T05-column-and-row-insights.md` (depends on T04)
6:[done] T06 · Polish — `tasks/T06-polish.md` (depends on T04, T05)
7:[done] T07 · Filter the student table by name — `tasks/T07-filter-students-by-name.md` (depends on T01)
