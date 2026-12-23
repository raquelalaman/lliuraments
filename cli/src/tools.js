import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Resolve the data file relative to this module, not the current directory.
const dataPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "data",
  "lliuraments.json",
);

/**
 * Read data/lliuraments.json from disk. The file is read on every call so
 * results always reflect the current data. The file is never written to.
 *
 * @returns {{practices: Array, students: Array, deliveries: Array}} the data.
 */
function readData() {
  return JSON.parse(readFileSync(dataPath, "utf8"));
}

/**
 * Normalize a name for comparison: lowercase and strip accents, so
 * "Júlia" and "julia" are equal.
 *
 * @param {string} value the name to normalize.
 * @returns {string} the normalized name.
 */
function normalizeName(value) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

/**
 * Find a student by their integer id.
 *
 * @param {Array<{id: number}>} students the students to search.
 * @param {unknown} studentId the id to look for.
 * @returns {{id: number} | null} the student, or null when the id is not an
 *   integer or no student has it.
 */
function findStudentById(students, studentId) {
  if (!Number.isInteger(studentId)) return null;
  return students.find((student) => student.id === studentId) ?? null;
}

/**
 * Find a student by their first name, ignoring case and accents ("julia"
 * finds "Júlia"). Only the first name (nom de pila) is matched.
 *
 * @param {{name: string}} args the tool arguments.
 * @returns {{id: number, name: string, group: string} | {error: string}}
 *   the student, or an error object.
 */
export function get_student_by_name({ name } = {}) {
  try {
    if (typeof name !== "string" || name.trim() === "") {
      return { error: "name must be a non-empty string" };
    }
    const query = normalizeName(name);
    const { students } = readData();
    const student = students.find(
      (student) => normalizeName(student.name.split(/\s+/)[0]) === query,
    );
    if (!student) return { error: "student not found" };
    return { ...student };
  } catch (error) {
    return { error: error.message };
  }
}

/**
 * Count the delivery statuses of one student across all practices:
 * delivered (on or before the due date), late (after the due date) and
 * pending (no delivery). Date comparisons are plain YYYY-MM-DD string
 * comparisons, like the rest of the app.
 *
 * @param {{studentId: number}} args the tool arguments.
 * @returns {{studentId: number, delivered: number, late: number, pending: number} | {error: string}}
 *   the summary, or an error object.
 */
export function get_student_summary({ studentId } = {}) {
  try {
    if (!Number.isInteger(studentId)) {
      return { error: "studentId must be an integer" };
    }
    const data = readData();
    const student = findStudentById(data.students, studentId);
    if (!student) return { error: "student not found" };
    let delivered = 0;
    let late = 0;
    let pending = 0;
    for (const practice of data.practices) {
      const delivery = data.deliveries.find(
        (delivery) =>
          delivery.studentId === studentId && delivery.practiceId === practice.id,
      );
      if (!delivery) pending += 1;
      else if (delivery.date > practice.dueDate) late += 1;
      else delivered += 1;
    }
    return { studentId, delivered, late, pending };
  } catch (error) {
    return { error: error.message };
  }
}

/**
 * List the practices a student has not delivered yet, with their id,
 * title and due date.
 *
 * @param {{studentId: number}} args the tool arguments.
 * @returns {{studentId: number, practices: Array<{id: number, title: string, dueDate: string}>} | {error: string}}
 *   the pending practices, or an error object.
 */
export function get_pending_practices({ studentId } = {}) {
  try {
    if (!Number.isInteger(studentId)) {
      return { error: "studentId must be an integer" };
    }
    const data = readData();
    const student = findStudentById(data.students, studentId);
    if (!student) return { error: "student not found" };
    const practices = data.practices
      .filter(
        (practice) =>
          !data.deliveries.some(
            (delivery) =>
              delivery.studentId === studentId &&
              delivery.practiceId === practice.id,
          ),
      )
      .map((practice) => ({
        id: practice.id,
        title: practice.title,
        dueDate: practice.dueDate,
      }));
    return { studentId, practices };
  } catch (error) {
    return { error: error.message };
  }
}

/**
 * The available tools, keyed by function name.
 */
export const TOOLS = {
  get_student_by_name,
  get_student_summary,
  get_pending_practices,
};

/**
 * Tool definitions in the function-calling format, one entry per local
 * tool. The descriptions tell the model when to use each tool and that
 * studentId comes from get_student_by_name.
 */
export const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "get_student_by_name",
      description:
        'Find a student by their first name, ignoring case and accents ("julia" finds "Júlia"). Use this first to look up a student and obtain their studentId, which the other tools require.',
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          name: {
            type: "string",
            description: "The student's first name.",
          },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_student_summary",
      description:
        "Count how many practices a student has delivered on time, late and pending. Use this when asked about a student's delivery status. Requires the studentId obtained from get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "The id of the student, obtained from get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_pending_practices",
      description:
        "List the practices a student has not delivered yet, with their id, title and due date. Use this when asked which practices are still pending for a student. Requires the studentId obtained from get_student_by_name.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          studentId: {
            type: "integer",
            description:
              "The id of the student, obtained from get_student_by_name.",
          },
        },
        required: ["studentId"],
      },
    },
  },
];