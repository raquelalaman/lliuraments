# T07 · Filter the student table by name

Depends on: T01 (the read-only board must exist: the filter narrows the student rows of the table that T01 renders, and the board re-renders from the same data)

## Goal

The teacher can type text into a filter field above the student table and see only the students whose name contains that text (case-insensitive); when the field is empty, every student is shown again.

## Context

GitHub issue #1. It adds one pure function to `webs/lliuraments.js` and a filter field to `webs/index.html` + `webs/main.js`. No new API route is needed: the filter is pure client-side logic applied to the students that `GET /api/data` already returns (PLAN.md: "the page computes totals client-side from `webs/lliuraments.js`"). The filter works on the same data the board renders, so it also applies to the mobile card layout without any extra change.

## Do not

- No new API route and no change to any existing endpoint (`/api/data`, students, practices, deliveries): the filter is pure client-side logic.
- No filtering by group, by status or by any field other than the student name.
- Do not change the `GET /api/data` contract from T01 or the write endpoints from T02, T03 and T04, and do not add any npm dependency.

## Acceptance criteria

1. **Server**: no new route. `GET /api/data` keeps answering 200 with `{ "practices": [...], "students": [...], "deliveries": [...] }` and every existing endpoint keeps its contract; the filter is computed on the page from that data, so the server has no invalid-data or unknown-id case to add in this task.
2. **Logic**: `webs/lliuraments.js` exports `filterStudentsByName(students, query)` — returns the students whose `name` contains `query` as a substring, ignoring case (both sides lowercased before comparing); when `query` is empty or only whitespace, it returns all students. The input array is never mutated. No name-matching logic is duplicated inline in the page.
3. **Page**: a text input with the label `Cerca per nom` sits above the student table. Typing in it re-renders the table showing only the matching students, without a full reload and without refetching the data; clearing the field shows every student again. The filter applies to the mobile card layout too (the same filtered student list drives both views). The rest of the board (columns, cells, summaries) is unchanged.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` covers `filterStudentsByName` (a matching subset is returned; matching is case-insensitive; a non-matching query returns an empty list; an empty or whitespace-only query returns all students; the input array is not mutated). `tests/api.test.mjs` keeps passing unchanged: `GET /api/data` still answers 200 with the three arrays and the existing routes keep their contracts. No test modifies `data/lliuraments.json`.