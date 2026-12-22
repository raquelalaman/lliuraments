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
