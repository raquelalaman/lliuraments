# deliveries MCP server

A simple Model Context Protocol server (Node.js, ES modules) that lets an
agent consult, add and remove student deliveries in `data/lliuraments.json`
without editing the file by hand.

The only dependencies are the official MCP SDK (`@modelcontextprotocol/sdk`)
and `zod`.

## Tools

| Tool | Parameters | Description |
| --- | --- | --- |
| `list_pending` | `group` (string, optional) | For each student (or only the students of `group`), returns the practices they have not delivered yet. |
| `add_delivery` | `studentId` (integer), `practiceId` (integer), `date` (string, `YYYY-MM-DD`) | Records a delivery and saves the data file. |
| `remove_delivery` | `studentId` (integer), `practiceId` (integer) | Removes a delivery and saves the data file. |

### Errors

`add_delivery` returns a clear error, without saving anything, when:

- the student does not exist,
- the practice does not exist,
- the date is not a real calendar date in `YYYY-MM-DD` format,
- the student has already delivered that practice.

`remove_delivery` returns an error when the delivery does not exist.

Every error message says what failed.

## Data file

The server reads and writes `<repo>/data/lliuraments.json`, whose structure is:

```json
{
  "practices": [{ "id": 1, "title": "...", "dueDate": "2026-11-20" }],
  "students": [{ "id": 1, "name": "...", "group": "1SMR" }],
  "deliveries": [{ "studentId": 1, "practiceId": 1, "date": "2026-11-19" }]
}
```

The file is saved as JSON with 2-space indentation. The path is resolved from
this module's own location (`import.meta.url`), not from the current working
directory, because OpenCode launches the MCP from another folder.

## Run

The server speaks MCP over stdio and is started by the MCP client:

```sh
node .agents/mcp/deliveries/server.js
```

## Test

The pure logic (pending computation and validation) lives in exported
functions that receive the data as a parameter. The tests use sample data and
never read or modify `data/lliuraments.json`:

```sh
npm --prefix .agents/mcp/deliveries test
```

## OpenCode configuration

Registered in the project `opencode.json` as a local MCP server:

```json
{
  "mcp": {
    "servers": {
      "deliveries": {
        "type": "local",
        "command": ["node", ".agents/mcp/deliveries/server.js"]
      }
    }
  }
}
```