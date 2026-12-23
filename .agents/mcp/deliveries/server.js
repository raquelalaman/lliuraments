// deliveries MCP server.
//
// Exposes three tools so an agent can consult, add and remove student
// deliveries in data/lliuraments.json without editing the file by hand:
//   - list_pending    (optional group filter)
//   - add_delivery    (studentId, practiceId, date)
//   - remove_delivery (studentId, practiceId)
//
// The pure logic (pending computation and validation) lives in exported
// functions that receive the data as a parameter, so it can be tested with
// sample data without touching the real file. The data file path is resolved
// from this module's own location (import.meta.url), not from the current
// working directory, because OpenCode launches the MCP from another folder.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Absolute path to data/lliuraments.json, resolved from this file's folder.
// server.js lives at <repo>/.agents/mcp/deliveries/server.js, so the data
// file is three levels up: deliveries -> mcp -> .agents -> <repo>.
const DATA_FILE = path.resolve(
  fileURLToPath(new URL("../../../data/lliuraments.json", import.meta.url)),
);

// Reads and parses the data file. Returns { practices, students, deliveries }.
export async function readData(file = DATA_FILE) {
  const raw = await readFile(file, "utf8");
  return JSON.parse(raw);
}

// Writes the data back as JSON with 2-space indentation.
export async function writeData(data, file = DATA_FILE) {
  await writeFile(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

// Returns true when value is a real calendar date in YYYY-MM-DD format.
// Rejects wrong separators, non-zero-padded parts, impossible months/days
// and dates that do not exist on the calendar (e.g. 2026-02-30).
export function isValidDate(value) {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return false;
  if (day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

// Returns the practices a student has not delivered. When group is given,
// only students in that group are considered. Returns one entry per student:
// { studentId, name, group, pending: [{ practiceId, title, dueDate }] }.
export function listPending(data, group) {
  const delivered = new Set(
    data.deliveries.map((d) => `${d.studentId}:${d.practiceId}`),
  );
  const students =
    typeof group === "string" && group !== ""
      ? data.students.filter((s) => s.group === group)
      : data.students;

  return students.map((student) => ({
    studentId: student.id,
    name: student.name,
    group: student.group,
    pending: data.practices
      .filter((p) => !delivered.has(`${student.id}:${p.id}`))
      .map((p) => ({
        practiceId: p.id,
        title: p.title,
        dueDate: p.dueDate,
      })),
  }));
}

// Validates an add_delivery call against the data. Returns an error message
// string describing what fails, or null when the call is valid.
export function validateAddDelivery(data, studentId, practiceId, date) {
  const student = data.students.find((s) => s.id === studentId);
  if (!student) {
    return `Student ${studentId} does not exist.`;
  }
  const practice = data.practices.find((p) => p.id === practiceId);
  if (!practice) {
    return `Practice ${practiceId} does not exist.`;
  }
  if (!isValidDate(date)) {
    return `Date "${date}" is not a real date in YYYY-MM-DD format.`;
  }
  const already = data.deliveries.some(
    (d) => d.studentId === studentId && d.practiceId === practiceId,
  );
  if (already) {
    return `Student ${studentId} has already delivered practice ${practiceId}.`;
  }
  return null;
}

// Validates a remove_delivery call against the data. Returns an error message
// string describing what fails, or null when the call is valid.
export function validateRemoveDelivery(data, studentId, practiceId) {
  const exists = data.deliveries.some(
    (d) => d.studentId === studentId && d.practiceId === practiceId,
  );
  if (!exists) {
    return `Delivery for student ${studentId} and practice ${practiceId} does not exist.`;
  }
  return null;
}

// Builds the McpServer with the three tools registered. Exported so tests can
// inspect it; main() connects it to a stdio transport.
export function createServer() {
  const server = new McpServer({
    name: "deliveries",
    version: "1.0.0",
  });

  server.registerTool(
    "list_pending",
    {
      title: "List pending deliveries",
      description:
        "For each student (or only the students of a group), returns the practices they have not delivered yet.",
      inputSchema: {
        group: z
          .string()
          .optional()
          .describe("Only return students in this group; omit for all students."),
      },
    },
    async ({ group }) => {
      const data = await readData();
      const result = listPending(data, group);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    },
  );

  server.registerTool(
    "add_delivery",
    {
      title: "Add a delivery",
      description:
        "Records that a student delivered a practice on a given date (YYYY-MM-DD) and saves the data file.",
      inputSchema: {
        studentId: z.number().int().describe("Id of the student."),
        practiceId: z.number().int().describe("Id of the practice."),
        date: z
          .string()
          .describe("Delivery date in YYYY-MM-DD format (a real calendar date)."),
      },
    },
    async ({ studentId, practiceId, date }) => {
      const data = await readData();
      const error = validateAddDelivery(data, studentId, practiceId, date);
      if (error) {
        return {
          content: [{ type: "text", text: error }],
          isError: true,
        };
      }
      data.deliveries.push({ studentId, practiceId, date });
      await writeData(data);
      return {
        content: [
          {
            type: "text",
            text: `Delivery recorded: student ${studentId} delivered practice ${practiceId} on ${date}.`,
          },
        ],
      };
    },
  );

  server.registerTool(
    "remove_delivery",
    {
      title: "Remove a delivery",
      description:
        "Removes the delivery of a practice by a student and saves the data file.",
      inputSchema: {
        studentId: z.number().int().describe("Id of the student."),
        practiceId: z.number().int().describe("Id of the practice."),
      },
    },
    async ({ studentId, practiceId }) => {
      const data = await readData();
      const error = validateRemoveDelivery(data, studentId, practiceId);
      if (error) {
        return {
          content: [{ type: "text", text: error }],
          isError: true,
        };
      }
      data.deliveries = data.deliveries.filter(
        (d) => !(d.studentId === studentId && d.practiceId === practiceId),
      );
      await writeData(data);
      return {
        content: [
          {
            type: "text",
            text: `Delivery removed: student ${studentId} no longer has practice ${practiceId} delivered.`,
          },
        ],
      };
    },
  );

  return server;
}

async function main() {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

// Only start the stdio server when run directly, so tests can import the
// module without opening a transport.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}