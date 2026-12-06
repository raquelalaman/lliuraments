// Unit tests for the pure logic in webs/lliuraments.js.

import test from "node:test";
import assert from "node:assert";

import {
  cellStatus,
  findDelivery,
  formatDate,
  statusLabel,
} from "../webs/lliuraments.js";

const deliveries = [
  { studentId: 1, practiceId: 1, date: "2026-02-08" },
  { studentId: 2, practiceId: 1, date: "2026-02-12" },
  { studentId: 1, practiceId: 2, date: "2026-03-01" },
];

test("findDelivery returns the delivery for a known pair", () => {
  const found = findDelivery(deliveries, 1, 1);
  assert.deepStrictEqual(found, { studentId: 1, practiceId: 1, date: "2026-02-08" });
});

test("findDelivery returns null for a missing pair", () => {
  assert.strictEqual(findDelivery(deliveries, 2, 2), null);
  // A student with deliveries but not for this practice: still null.
  assert.strictEqual(findDelivery(deliveries, 3, 1), null);
});

test("cellStatus: a delivery before the due date is delivered", () => {
  assert.strictEqual(cellStatus({ date: "2026-02-08" }, { dueDate: "2026-02-10" }), "delivered");
});

test("cellStatus: a delivery ON the due date is delivered (boundary)", () => {
  assert.strictEqual(cellStatus({ date: "2026-02-10" }, { dueDate: "2026-02-10" }), "delivered");
});

test("cellStatus: a delivery after the due date is late", () => {
  assert.strictEqual(cellStatus({ date: "2026-02-11" }, { dueDate: "2026-02-10" }), "late");
});

test("cellStatus: no delivery is pending", () => {
  assert.strictEqual(cellStatus(null, { dueDate: "2026-02-10" }), "pending");
});

test("statusLabel maps each status to its Catalan label", () => {
  assert.strictEqual(statusLabel("delivered"), "Lliurat");
  assert.strictEqual(statusLabel("late"), "Tard");
  assert.strictEqual(statusLabel("pending"), "Pendent");
});

test("formatDate renders YYYY-MM-DD as DD/MM/YYYY", () => {
  assert.strictEqual(formatDate("2026-02-10"), "10/02/2026");
  assert.strictEqual(formatDate("2026-12-04"), "04/12/2026");
});
