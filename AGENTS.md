# AGENTS.md — Lliuraments

Guide to the OpenCode harness of this repository: the agents in `.agents/agents/`, the commands in `.agents/commands/`, the skills in `.agents/skills/` and the task workflow they implement. `.opencode/` is a symlink to `.agents/`; always write to `.agents/`, never to `.opencode/`.

## When the task workflow runs

The task workflow below runs **only** when the user runs `/next-task` or `/run-tasks`, or explicitly asks to continue task-driven development. For ordinary prompts — greetings, questions, debugging, one-off fixes — answer normally and do **not** touch the "## Tasks" section of `PLAN.md`.

## Task workflow

- Tasks are Markdown files in `tasks/`, one file per task, each with its acceptance criteria.
- The "## Tasks" section of `PLAN.md` is the single source of truth for task order and status. Statuses: `N:[backlog]`, `N:[ready]`, `N:[in progress]`, `N:[in review]`, `N:[done]`.
- `/next-task` picks the highest-priority `N:[ready]` task (lowest N; tasks left `in progress` or `in review` by an interrupted run go back to `ready`), implements that one task only, verifies every acceptance criterion, marks the task `done` only when all of them pass, and commits it as `TXX: <title>`. If validation fails, the task goes back to `ready` with the reason written under it and nothing is committed.
- `/run-tasks` runs the `/next-task` workflow in a loop: one task per cycle, re-reading `PLAN.md` before and after every cycle. It stops when no `[ready]` task is left, as soon as a cycle fails, or after the given number of completed tasks (10 by default), and prints a summary of the run.
- Only the orchestrator edits `PLAN.md`, and only its "## Tasks" section. Never work on more than one task per run.

### Roles

- **orchestrator** (`.agents/agents/orchestrator.md`, primary) — coordinates one task at a time: picks the first ready task, delegates implementation and review, marks the task done and commits it. Writes no code.
- **programmer** (`.agents/agents/programmer.md`, subagent) — implements exactly one task with small, dependency-free changes and reports the files it changed.
- **reviewer** (`.agents/agents/reviewer.md`, subagent) — reviews the changed files, checks every acceptance criterion, runs the tests and reports a verdict. Never edits files and never runs `npm start`.

## Skills

- **project-design** (`.agents/skills/project-design/SKILL.md`) — visual and structural design rules for the pages: semantic structure, one stylesheet, dense tables, mobile card layout. The programmer loads it whenever a task touches HTML or CSS; the reviewer checks pages against it.
- **code-review** (`.agents/skills/code-review/SKILL.md`) — the review checklist, in order: acceptance criteria, no regressions, data through the API only, server rules, `textContent` only, design rules, simplicity. The reviewer loads it on every review.

## Project structure

- `server.js` (repo root) — Node server using only Node built-in modules. It serves the static files under `webs/` and a JSON API under `/api`. It exports `createServer(dataFile)`; it only listens when run directly, on the port in `process.env.PORT` or 3000, with `data/lliuraments.json`.
- `webs/` — the whole web app: `index.html`, `styles.css`, `main.js` (DOM code) and `lliuraments.js` (app logic as pure functions, one ES module shared by the page and the server). No web file lives at the repo root.
- `data/lliuraments.json` — the data file. The page reads and saves data only through the API (`GET /api/data` with `cache: "no-store"`, plus the write endpoints); it never reads the file directly and never carries data hardcoded in its code or HTML.
- `tests/` — tests run by `node --test`: `lliuraments.test.mjs` (pure logic) and `api.test.mjs` (API tests on port 0 with a temporary copy of the data).
- `cli/` — a minimal function-calling CLI (Node 20+, ES modules, no dependencies) over the same data. `src/app.js` takes the question from the command line and runs the function-calling loop (at most 5 model calls); `src/tools.js` exposes the three tools (`get_student_by_name`, `get_student_summary`, `get_pending_practices`) and their `TOOL_DEFINITIONS`, reading `data/lliuraments.json` directly; `src/llm.js` sends the messages to the chat completions endpoint. It is configured from `cli/settings.env` (see `cli/settings.env.example`) and run with `npm start -- "question"` inside `cli/`.
- The app starts with `npm start` and opens at http://localhost:3000.

## Validation

- Run `npm test` (it runs `node --test`) after every change and before declaring anything done.
- The reviewer runs the full suite, not only the new tests, and pastes the complete `npm test` output in its report. A task is `done` only if the tests pass.
- Nobody runs `npm start` during development: the server never exits and would hang the agent.
- No test may modify `data/lliuraments.json`: API tests copy the data to a temporary file first.

## Language

- Everything in the harness — agents, commands, skills, this file — plus all code, comments, file and function names, JSON keys, `PLAN.md`, task files and commit messages is written **in English**, even when the user writes in Catalan.
- Only user-facing text on the web and `README.md` are written **in Catalan**.
- Answer the user in the user's own language.
