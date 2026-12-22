# T05 · Column and row insights

Depends on: T04 (the board must show marked deliveries: the row counts and the column percentage are computed from the deliveries the teacher marks, and the page re-renders the totals from the server response)

## Goal

The teacher sees, per student row, delivered/late/pending counts, and per practice column, the delivery percentage and days remaining until the due date (with an "overdue" marker once passed).

## Context

Fifth feature of the six-feature list in PLAN.md. It adds the totals helpers to `webs/lliuraments.js` and the summary cells to `webs/index.html` + `webs/main.js`. No new API route is needed: the totals are computed client-side from the data `GET /api/data` already returns (PLAN.md: "the page computes totals client-side from `webs/lliuraments.js`"). Days remaining are computed against the current date on the client; date comparisons stay plain `YYYY-MM-DD` string comparisons, with no timezone math.

## Do not

- No new API route and no change to any existing endpoint (`/api/data`, students, practices, deliveries): the totals are pure client-side logic.
- No mobile card layout, sticky first column or keyboard-access polish: that is T06.
- Do not change the `GET /api/data` contract from T01 or the write endpoints from T02, T03 and T04, and do not add any npm dependency.

## Acceptance criteria

1. **Server**: no new route. `GET /api/data` keeps answering 200 with `{ "practices": [...], "students": [...], "deliveries": [...] }` and every existing endpoint keeps its contract; the totals are computed on the page from that data, so the server has no invalid-data or unknown-id case to add in this task.
2. **Logic**: `webs/lliuraments.js` exports `rowTotals(deliveries, studentId, practices)` — returns `{ delivered, late, pending }`, the counts of the three statuses for that student across `practices` (a practice with no delivery counts as `pending`) — and `columnTotals(deliveries, practice, students, today)` — returns `{ percentage, daysRemaining, overdue }`, where `percentage` is the integer percent of `students` that have a delivery for `practice` (0 when there are no students), `daysRemaining` is the number of days from `today` to `practice.dueDate` (negative once passed) and `overdue` is `true` when `practice.dueDate < today`. Both reuse `cellStatus` from T01; no status logic is duplicated inline.
3. **Page**: each student row ends with a summary cell showing the three counts with the labels `Lliurat`, `Tard` and `Pendent` (for example `Lliurat 2 · Tard 1 · Pendent 3`), and each practice column ends with a summary cell showing the delivery percentage and the days remaining (for example `75% · 5 dies restants`; `0% · vencuda` when overdue). The summary cells are the last cell of every row and of the header row, and the table re-renders them from the server response after every change, without a full reload.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `rowTotals` (counts of the three statuses for one student; a student with no deliveries at all → all pending; other students' deliveries not counted) and `columnTotals` (percentage with all, some and no deliveries; `daysRemaining` positive, zero — due today — and negative; `overdue` true only after the due date). `tests/api.test.mjs` keeps passing unchanged: `GET /api/data` still answers 200 with the three arrays and the existing routes keep their contracts. No test modifies `data/lliuraments.json`.