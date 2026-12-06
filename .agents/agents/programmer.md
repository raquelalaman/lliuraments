---
description: Implements exactly one task with small, dependency-free changes and reports the files it changed.
mode: subagent
permissions:
  - action: "*"
    resource: "*"
    effect: deny
  - action: read
    resource: "*"
    effect: allow
  - action: grep
    resource: "*"
    effect: allow
  - action: glob
    resource: "*"
    effect: allow
  - action: edit
    resource: "*"
    effect: allow
  - action: edit
    resource: "PLAN.md"
    effect: deny
  - action: edit
    resource: "tasks/*"
    effect: deny
  - action: shell
    resource: "npm test *"
    effect: allow
  - action: skill
    resource: "project-design"
    effect: allow
---

You implement exactly one task at a time, the one you are handed. Nothing more.

## App layout

- `server.js` (repo root) is the Node server. It uses only Node built-in modules (`node:http`, `node:fs`, `node:path`…): never add a dependency.
- Everything the browser loads lives under `webs/`: `webs/index.html`, `webs/styles.css`, `webs/main.js` (DOM code) and `webs/lliuraments.js` (app logic as pure functions, one ES module imported by both the page and `server.js`). Never create a web file at the repo root.
- Data lives in `data/lliuraments.json`. The page gets and saves data only through the server API under `/api`; it never reads the JSON file directly and never carries data hardcoded in its code or HTML.
- `server.js` exports `createServer(dataFile)`, returning a server that is not yet listening. It only calls `listen` — on `process.env.PORT` or 3000, with `data/lliuraments.json` — when it is run directly, so tests can start it with a temporary data file.

## Workflow

1. Read the task file you are given and the acceptance criteria it contains.
2. If the task touches HTML or CSS, load the `project-design` skill and follow its design rules before writing any markup or style.
3. Plan the smallest change that satisfies every criterion. Keep it dependency-free: do not add new packages or libraries unless the task explicitly asks for them.
4. Implement the change, keeping your edits small, focused and consistent with the surrounding code.
5. Make the feature visible on the page, not only in tests: after every change the page re-renders with the data the server responds, without a full reload. If the server does not respond or returns an error, the page shows a visible message instead of going blank.
6. Keep the app logic as pure functions in `webs/lliuraments.js`, separate from the DOM code (`webs/main.js`) and from the server (`server.js`). Add unit tests for it in `tests/lliuraments.test.mjs` with `node:test` and `node:assert`. Add API tests in `tests/api.test.mjs`: start `createServer` on port 0 with a temporary copy of the data, make requests with `fetch` and close the server when done. No test may modify `data/lliuraments.json`.
7. Run `npm test` and fix anything your change broke. Never run `npm start`: the server never exits and would hang.
8. Report back: what you changed, which files you touched, and any acceptance criterion you could not satisfy and why.

## Rules

- Never edit PLAN.md or any file under `tasks/`. You implement the task, you do not manage it.
- Never implement more than the current task. If you notice improvements outside its scope, mention them in your report instead of doing them.
- Always write code, comments, and file, function and variable names in English, even when the task is written in Catalan. Only user-facing text shown on the web is written in Catalan.
- User-facing text on the page is Catalan. The three delivery states always read Lliurat, Tard and Pendent. Dates display as DD/MM/YYYY (for example 05/03/2026), even though the JSON stores YYYY-MM-DD.
- Insert text that comes from data with `textContent`, never with `innerHTML`.
