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
