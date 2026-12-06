---
name: project-design
description: Visual and structural design rules for the app's pages (semantic HTML, one stylesheet, dense tables, mobile card layout). Use when creating or changing any HTML or CSS for a page, and when reviewing a page against these rules.
---

# Page design

The pages must look like a finished product, not a prototype. Follow every rule below.

## Structure

- Semantic HTML: a `header` with the application name in an `h1`, a `main`, one `section` with its own `h2` per block, and a `footer`.
- The `html` element carries `lang="ca"`.
- The `head` contains `meta charset`, `meta viewport` and a descriptive `title`.

## Styles

- All styles live in `webs/styles.css`. No `style` attributes in the HTML and no styles set from JavaScript.
- Colors, spacing and radii are defined once as CSS custom properties in `:root` and reused from there.
- One single font family: the system font stack. Base font size of 16px or more.
- Content is centered with a maximum width of 1280px. Every block is a card: white background, soft border, rounded corners, sitting on a light gray page background.

## Tables

- The header row uses `th` cells with `scope="col"`.
- The name of each row is a `th` with `scope="row"`.
- Rows are separated by a thin line and cells have enough padding.
- Every data cell carries a `data-label` attribute with its column title; mobile CSS displays it (see Mobile).

## States

- States are shown as badges: the text plus a soft background color — green for Lliurat, amber for Tard, gray for Pendent.
- Color is never the only clue: the text is always there too.

## Density (from 700px wide)

- The main table is the centerpiece of the page and must be compact.
- Each row holds a single line of content and is no taller than 56px. Inside a cell, the state and the date sit side by side, never stacked one under the other, and the date is small text.
- Actions (Edita, Esborra) are small text-only buttons: no background, no border. In a student row they sit next to the name, on the same line.
- A practice header is narrow: the column has `max-width: 200px`, the title may take two lines (`white-space: normal`) and, underneath, on one line of small text, come the date, the days and the actions.
- The student-name column is no wider than 280px.
- With these limits, a table with three practices plus the summary columns fits with no horizontal scrolling in a 1280px window.
- The first column stays fixed (`position: sticky`) while the table scrolls horizontally.

## Page order

- The table comes first; the forms for adding new items come at the end of the page.

## Controls

- Everything clickable is a `button` element with visible text.
- Every form field has its own `label`.
- Delete buttons look different from the other buttons.
- Every action gives visible feedback: the table updates and, when something fails, an error message appears.

## Accessibility

- AA text contrast.
- Visible focus on every interactive element.
- Nothing that depends on the mouse alone: every interaction also works with the keyboard.

## Mobile (below 700px wide)

- The main table stops being a grid and becomes one card per student. This is pure CSS inside a `@media (max-width: 699px)` query; the HTML does not change.
- The `table`, `tbody`, rows and cells become `display: block`.
- Each `tbody` row is a card: border, radius and margin.
- The name cell takes the full width at the top of the card, with the full name readable (never truncated or hidden) and its actions below it or beside it; it is not sticky here.
- Each data cell is one line of the card: on the left, the column title, drawn with `::before` and `content: attr(data-label)`; on the right, the cell content.
- The label takes at least half the line width and never breaks mid-word (no `word-break: break-all`).
- The table header is still visible: each practice `th` is a block with the title, the date and the actions stacked one under the other, before the cards. The other header `th` cells — the corner one and the summary columns — are hidden: on mobile only the practice headers show.
- The footer row shows as one more card.
- The page never scrolls horizontally at any width from 360px up: no element is wider than the screen.

## Responsive

- The page looks right from 360px wide up to the desktop.

## Messages

- The page shows a clear message in Catalan while data is loading, when data cannot be loaded or saved, and when a list is empty.
