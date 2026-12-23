// Lliuraments — app logic as pure functions (no DOM, no server imports).
// Imported by webs/main.js (browser) and available to the tests.

/**
 * Find the delivery for one (student, practice) pair.
 *
 * @param {Array<{studentId: number, practiceId: number, date: string}>} deliveries
 * @param {number} studentId
 * @param {number} practiceId
 * @returns {{studentId: number, practiceId: number, date: string} | null}
 *   the delivery object for that pair, or null when there is none.
 */
export function findDelivery(deliveries, studentId, practiceId) {
  return (
    deliveries.find(
      (delivery) =>
        delivery.studentId === studentId && delivery.practiceId === practiceId,
    ) ?? null
  );
}

/**
 * Derive the state of one cell from its delivery and its practice.
 * Date comparisons are plain YYYY-MM-DD string comparisons (no timezone math).
 *
 * @param {{date: string} | null} delivery the delivery object, or null.
 * @param {{dueDate: string}} practice the practice the cell belongs to.
 * @returns {"delivered" | "late" | "pending"} "delivered" when the delivery
 *   exists and its date is on or before the due date, "late" when it is
 *   after the due date, "pending" when there is no delivery.
 */
export function cellStatus(delivery, practice) {
  if (!delivery) return "pending";
  return delivery.date <= practice.dueDate ? "delivered" : "late";
}

/**
 * Catalan label shown for a status. User-facing text, never colour alone.
 *
 * @param {"delivered" | "late" | "pending"} status
 * @returns {string} "Lliurat", "Tard" or "Pendent".
 */
export function statusLabel(status) {
  if (status === "delivered") return "Lliurat";
  if (status === "late") return "Tard";
  return "Pendent";
}

/**
 * Format a YYYY-MM-DD date as DD/MM/YYYY for display.
 *
 * @param {string} isoDate date as YYYY-MM-DD.
 * @returns {string} the same date as DD/MM/YYYY.
 */
export function formatDate(isoDate) {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Allocate the next integer id: max(id) + 1, or 1 for an empty list.
 * Used for students (and later practices) so ids never collide, even
 * after deletions leave gaps.
 *
 * @param {Array<{id: number}>} items objects with a numeric id.
 * @returns {number} the id to allocate.
 */
export function nextId(items) {
  if (items.length === 0) return 1;
  return Math.max(...items.map((item) => item.id)) + 1;
}

/**
 * Remove one student and cascade-delete every delivery that belongs to
 * them. Returns a NEW object: the input is never mutated.
 *
 * @param {{practices: Array, students: Array<{id: number}>, deliveries: Array<{studentId: number}>}} data
 * @param {number} studentId id of the student to remove.
 * @returns {{practices: Array, students: Array, deliveries: Array}} new data
 *   without the student and without their deliveries.
 */
export function removeStudent(data, studentId) {
  return {
    practices: data.practices,
    students: data.students.filter((student) => student.id !== studentId),
    deliveries: data.deliveries.filter(
      (delivery) => delivery.studentId !== studentId,
    ),
  };
}

/**
 * Check that a value is a real calendar date written as YYYY-MM-DD.
 * The string must match ^\d{4}-\d{2}-\d{2}$ and name an existing day
 * (e.g. "2026-02-30" and "2026-3-04" are invalid).
 *
 * @param {unknown} value value to check.
 * @returns {boolean} true only for a valid YYYY-MM-DD calendar date.
 */
export function isValidDate(value) {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  // Days in the month: 31, or 30 in April/June/September/November, or
  // 29 in February (leap years included, no timezone math needed).
  const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > daysInMonth) return false;
  if (month === 2 && day === 29) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    if (!leap) return false;
  }
  return true;
}

/**
 * Remove one practice and cascade-delete every delivery that belongs to
 * it. Returns a NEW object: the input is never mutated.
 *
 * @param {{practices: Array<{id: number}>, students: Array, deliveries: Array<{practiceId: number}>}} data
 * @param {number} practiceId id of the practice to remove.
 * @returns {{practices: Array, students: Array, deliveries: Array}} new data
 *   without the practice and without its deliveries.
 */
export function removePractice(data, practiceId) {
  return {
    practices: data.practices.filter((practice) => practice.id !== practiceId),
    students: data.students,
    deliveries: data.deliveries.filter(
      (delivery) => delivery.practiceId !== practiceId,
    ),
  };
}

/**
 * Mark the delivery of one (student, practice) pair: create it when the
 * pair has none, overwrite the date when it already has one. Returns a
 * NEW object: the input is never mutated.
 *
 * @param {{practices: Array, students: Array, deliveries: Array<{studentId: number, practiceId: number}>}} data
 * @param {number} studentId id of the student.
 * @param {number} practiceId id of the practice.
 * @param {string} date delivery date as YYYY-MM-DD.
 * @returns {{practices: Array, students: Array, deliveries: Array}} new data
 *   whose deliveries hold { studentId, practiceId, date } for that pair.
 */
export function setDelivery(data, studentId, practiceId, date) {
  const others = data.deliveries.filter(
    (delivery) =>
      !(delivery.studentId === studentId && delivery.practiceId === practiceId),
  );
  return {
    practices: data.practices,
    students: data.students,
    deliveries: [...others, { studentId, practiceId, date }],
  };
}

/**
 * Clear the delivery of one (student, practice) pair: the new deliveries
 * array has no entry with that pair. Returns a NEW object: the input is
 * never mutated.
 *
 * @param {{practices: Array, students: Array, deliveries: Array<{studentId: number, practiceId: number}>}} data
 * @param {number} studentId id of the student.
 * @param {number} practiceId id of the practice.
 * @returns {{practices: Array, students: Array, deliveries: Array}} new data
 *   without the delivery of that pair.
 */
export function clearDelivery(data, studentId, practiceId) {
  return {
    practices: data.practices,
    students: data.students,
    deliveries: data.deliveries.filter(
      (delivery) =>
        !(delivery.studentId === studentId && delivery.practiceId === practiceId),
    ),
  };
}

/**
 * Filter students by name: keep the students whose name contains the
 * query as a substring, ignoring case (both sides lowercased before
 * comparing). An empty or whitespace-only query keeps every student.
 * Returns a NEW array: the input is never mutated.
 *
 * @param {Array<{name: string}>} students the students to filter.
 * @param {string} query the text to look for inside the names.
 * @returns {Array<{name: string}>} the matching students, in input order.
 */
export function filterStudentsByName(students, query) {
  const needle = String(query ?? "").trim().toLowerCase();
  if (needle === "") return [...students];
  return students.filter((student) =>
    student.name.toLowerCase().includes(needle),
  );
}

/**
 * Count the three statuses for one student across the practices: a
 * practice with no delivery counts as pending. Status logic is not
 * duplicated: every cell goes through cellStatus.
 *
 * @param {Array<{studentId: number, practiceId: number, date: string}>} deliveries
 * @param {number} studentId id of the student to count.
 * @param {Array<{id: number, dueDate: string}>} practices the practices to count.
 * @returns {{delivered: number, late: number, pending: number}} the counts
 *   of the three statuses for that student.
 */
export function rowTotals(deliveries, studentId, practices) {
  const totals = { delivered: 0, late: 0, pending: 0 };
  for (const practice of practices) {
    const delivery = findDelivery(deliveries, studentId, practice.id);
    totals[cellStatus(delivery, practice)] += 1;
  }
  return totals;
}

/**
 * Delivery percentage and days remaining for one practice column.
 * `percentage` is the integer percent of students that have a delivery
 * for the practice (0 when there are no students); `daysRemaining` is
 * the number of days from `today` to the due date (negative once
 * passed); `overdue` is true when the due date is before today. Date
 * comparisons are plain YYYY-MM-DD string comparisons (no timezone math).
 *
 * @param {Array<{studentId: number, practiceId: number, date: string}>} deliveries
 * @param {{id: number, dueDate: string}} practice the practice of the column.
 * @param {Array<{id: number}>} students the students of the board.
 * @param {string} today the current date as YYYY-MM-DD.
 * @returns {{percentage: number, daysRemaining: number, overdue: boolean}}
 *   the column insights.
 */
export function columnTotals(deliveries, practice, students, today) {
  const withDelivery = students.filter((student) =>
    Boolean(findDelivery(deliveries, student.id, practice.id)),
  ).length;
  const percentage =
    students.length === 0 ? 0 : Math.round((withDelivery / students.length) * 100);
  const daysRemaining = daysBetween(today, practice.dueDate);
  const overdue = practice.dueDate < today;
  return { percentage, daysRemaining, overdue };
}

/**
 * Number of days from one YYYY-MM-DD date to another (negative when the
 * second date is before the first). Calendar arithmetic on the date
 * parts only, no timezone math.
 *
 * @param {string} fromIso date as YYYY-MM-DD.
 * @param {string} toIso date as YYYY-MM-DD.
 * @returns {number} days from `fromIso` to `toIso`.
 */
function daysBetween(fromIso, toIso) {
  const [fromYear, fromMonth, fromDay] = fromIso.split("-").map(Number);
  const [toYear, toMonth, toDay] = toIso.split("-").map(Number);
  const from = Date.UTC(fromYear, fromMonth - 1, fromDay);
  const to = Date.UTC(toYear, toMonth - 1, toDay);
  return Math.round((to - from) / 86400000);
}
