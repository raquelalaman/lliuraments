// Unit tests for the pure logic in webs/lliuraments.js.

import test from "node:test";
import assert from "node:assert";

import {
  cellStatus,
  findDelivery,
  formatDate,
  nextId,
  removeStudent,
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

test("nextId: an empty list allocates id 1", () => {
  assert.strictEqual(nextId([]), 1);
});

test("nextId: allocates max(id) + 1", () => {
  assert.strictEqual(nextId([{ id: 1 }, { id: 2 }, { id: 3 }]), 4);
});

test("nextId: gaps after deletes do not reuse ids", () => {
  // Students 2 and 3 were deleted: the next id is still max + 1.
  assert.strictEqual(nextId([{ id: 1 }, { id: 4 }]), 5);
  assert.strictEqual(nextId([{ id: 7 }]), 8);
});

test("removeStudent: removes the student and cascades their deliveries", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-02-10" }],
    students: [
      { id: 1, name: "Maria", group: "1SMR" },
      { id: 2, name: "Jan", group: "1SMR" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-02-08" },
      { studentId: 2, practiceId: 1, date: "2026-02-09" },
      { studentId: 1, practiceId: 1, date: "2026-02-10" },
    ],
  };

  const updated = removeStudent(data, 1);

  assert.deepStrictEqual(
    updated.students,
    [{ id: 2, name: "Jan", group: "1SMR" }],
    "the removed student must be gone",
  );
  assert.deepStrictEqual(
    updated.deliveries,
    [{ studentId: 2, practiceId: 1, date: "2026-02-09" }],
    "only the removed student's deliveries must be gone",
  );
  assert.deepStrictEqual(updated.practices, data.practices, "practices are kept");
});

test("removeStudent: keeps other students' deliveries", () => {
  const data = {
    practices: [],
    students: [
      { id: 1, name: "A", group: "G" },
      { id: 2, name: "B", group: "G" },
      { id: 3, name: "C", group: "G" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-02-08" },
      { studentId: 2, practiceId: 1, date: "2026-02-09" },
      { studentId: 3, practiceId: 1, date: "2026-02-10" },
    ],
  };

  const updated = removeStudent(data, 2);

  assert.strictEqual(updated.students.length, 2);
  assert.deepStrictEqual(
    updated.deliveries.map((delivery) => delivery.studentId),
    [1, 3],
    "the other students' deliveries must be kept",
  );
});

test("removeStudent: returns a new object and never mutates the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-02-10" }],
    students: [
      { id: 1, name: "Maria", group: "1SMR" },
      { id: 2, name: "Jan", group: "1SMR" },
    ],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-02-08" }],
  };
  const snapshot = JSON.parse(JSON.stringify(data));

  const updated = removeStudent(data, 1);

  assert.notStrictEqual(updated, data, "the result must be a new object");
  assert.notStrictEqual(updated.students, data.students, "new students array");
  assert.notStrictEqual(updated.deliveries, data.deliveries, "new deliveries array");
  assert.deepStrictEqual(data, snapshot, "the input must not be mutated");
});
