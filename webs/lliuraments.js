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
