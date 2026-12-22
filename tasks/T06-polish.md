# T06 · Polish

Depends on: T04 and T05 (the finished-product feel applies to the complete board: the marked cells with their undo button and the row and column summary cells must exist before the layout, keyboard access and accessibility polish is applied to them)

## Goal

The teacher gets the finished-product feel — mobile-friendly layout (scrollable table, sticky student column, comfortable touch targets), full keyboard access, and status conveyed by icon + text + color for accessibility.

## Context

Sixth and last feature of the six-feature list in PLAN.md. It is a presentation-only task: it changes `webs/styles.css` and, where the markup needs it, `webs/index.html` and `webs/main.js`, following the `project-design` skill. No API route, no pure function and no stored data changes: the board keeps working exactly as in T01–T05. The mobile card layout is pure CSS inside a `@media (max-width: 699px)` query — the HTML does not change — and every data cell already carries its `data-label` attribute for the mobile layout.

## Do not

- No new API route and no change to any endpoint or to the data model: the server and `webs/lliuraments.js` are untouched.
- No new feature beyond the polish: no totals logic (T05), no delivery marking (T04), no new user-facing action.
- Do not add any npm dependency, and do not put any web file at the repo root.

## Acceptance criteria

1. **Server**: no new route and no change to any endpoint: `GET /api/data` keeps answering 200 with `{ "practices": [...], "students": [...], "deliveries": [...] }` and the write endpoints keep their contracts, so there is no invalid-data or unknown-id case to add in this task.
2. **Logic**: no new pure function and no change to any existing one in `webs/lliuraments.js`: the polish is presentation-only, and `cellStatus`, `statusLabel`, `formatDate`, `findDelivery`, `nextId`, `removeStudent`, `isValidDate`, `removePractice`, `setDelivery` and `clearDelivery` keep their exact signatures and behaviour.
3. **Page**: below 700px wide the table becomes one card per student (pure CSS, the HTML does not change): each row is a card with the student name at the top and one line per practice showing the column title (drawn with `::before` and `content: attr(data-label)`) beside the cell content; the page never scrolls horizontally from 360px up. From 700px up the first column stays fixed (`position: sticky`) while the table scrolls horizontally, and every row is a single line no taller than 56px. Every status cell shows an icon plus its text label (`Lliurat`, `Tard`, `Pendent`) plus its colour, with the same `aria-label` as before, so the status is never conveyed by colour alone. Every interactive element (the date inputs, `Desfer`, `Elimina`, `Edita`, the form buttons) is a real control reachable and operable with the keyboard, with a visible focus style, and the touch targets are comfortable on mobile.
4. **Tests**: `npm test` passes. `tests/lliuraments.test.mjs` keeps passing unchanged (no pure function changed) and `tests/api.test.mjs` keeps passing unchanged (no endpoint changed): `GET /api/data` still answers 200 with the three arrays and the existing routes keep their contracts. No test modifies `data/lliuraments.json`.