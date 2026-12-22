// Unit tests for the pure logic in webs/lliuraments.js.

import test from "node:test";
import assert from "node:assert";

import {
  cellStatus,
  clearDelivery,
  findDelivery,
  formatDate,
  isValidDate,
  nextId,
  removePractice,
  removeStudent,
  setDelivery,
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

test("isValidDate accepts a real YYYY-MM-DD calendar date", () => {
  assert.strictEqual(isValidDate("2026-02-10"), true);
  assert.strictEqual(isValidDate("2026-12-31"), true);
  assert.strictEqual(isValidDate("2024-02-29"), true, "2024 is a leap year");
  assert.strictEqual(isValidDate("2026-01-01"), true);
});

test("isValidDate rejects a wrong separator or format", () => {
  assert.strictEqual(isValidDate("2026/02/10"), false, "slashes are not allowed");
  assert.strictEqual(isValidDate("2026-3-04"), false, "month must have two digits");
  assert.strictEqual(isValidDate("26-02-10"), false, "year must have four digits");
  assert.strictEqual(isValidDate("2026-02-10 "), false, "no trailing space");
});

test("isValidDate rejects an impossible day", () => {
  assert.strictEqual(isValidDate("2026-02-30"), false, "February never has 30 days");
  assert.strictEqual(isValidDate("2026-02-29"), false, "2026 is not a leap year");
  assert.strictEqual(isValidDate("2026-04-31"), false, "April has 30 days");
  assert.strictEqual(isValidDate("2026-00-10"), false, "month 0 does not exist");
  assert.strictEqual(isValidDate("2026-13-01"), false, "month 13 does not exist");
  assert.strictEqual(isValidDate("2026-01-00"), false, "day 0 does not exist");
});

test("isValidDate rejects an empty string and non-strings", () => {
  assert.strictEqual(isValidDate(""), false);
  assert.strictEqual(isValidDate(null), false);
  assert.strictEqual(isValidDate(undefined), false);
  assert.strictEqual(isValidDate(20260210), false);
});

test("removePractice: removes the practice and cascades its deliveries", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-02-10" },
      { id: 2, title: "P2", dueDate: "2026-03-01" },
    ],
    students: [
      { id: 1, name: "Maria", group: "1SMR" },
      { id: 2, name: "Jan", group: "1SMR" },
    ],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-02-08" },
      { studentId: 2, practiceId: 1, date: "2026-02-09" },
      { studentId: 1, practiceId: 2, date: "2026-03-01" },
    ],
  };

  const updated = removePractice(data, 1);

  assert.deepStrictEqual(
    updated.practices,
    [{ id: 2, title: "P2", dueDate: "2026-03-01" }],
    "the removed practice must be gone",
  );
  assert.deepStrictEqual(
    updated.deliveries,
    [{ studentId: 1, practiceId: 2, date: "2026-03-01" }],
    "only the removed practice's deliveries must be gone",
  );
  assert.deepStrictEqual(updated.students, data.students, "students are kept");
});

test("removePractice: keeps other practices' deliveries", () => {
  const data = {
    practices: [
      { id: 1, title: "A", dueDate: "2026-02-10" },
      { id: 2, title: "B", dueDate: "2026-02-20" },
      { id: 3, title: "C", dueDate: "2026-03-01" },
    ],
    students: [],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-02-08" },
      { studentId: 2, practiceId: 2, date: "2026-02-18" },
      { studentId: 3, practiceId: 3, date: "2026-02-28" },
    ],
  };

  const updated = removePractice(data, 2);

  assert.strictEqual(updated.practices.length, 2);
  assert.deepStrictEqual(
    updated.deliveries.map((delivery) => delivery.practiceId),
    [1, 3],
    "the other practices' deliveries must be kept",
  );
});

test("removePractice: returns a new object and never mutates the input", () => {
  const data = {
    practices: [
      { id: 1, title: "P1", dueDate: "2026-02-10" },
      { id: 2, title: "P2", dueDate: "2026-03-01" },
    ],
    students: [{ id: 1, name: "Maria", group: "1SMR" }],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-02-08" },
      { studentId: 1, practiceId: 2, date: "2026-03-01" },
    ],
  };
  const snapshot = JSON.parse(JSON.stringify(data));

  const updated = removePractice(data, 1);

  assert.notStrictEqual(updated, data, "the result must be a new object");
  assert.notStrictEqual(updated.practices, data.practices, "new practices array");
  assert.notStrictEqual(updated.deliveries, data.deliveries, "new deliveries array");
  assert.deepStrictEqual(data, snapshot, "the input must not be mutated");
});

test("setDelivery: creates the delivery for a pair that has none", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-02-10" }],
    students: [{ id: 1, name: "Maria", group: "1SMR" }],
    deliveries: [],
  };

  const updated = setDelivery(data, 1, 1, "2026-02-08");

  assert.deepStrictEqual(
    updated.deliveries,
    [{ studentId: 1, practiceId: 1, date: "2026-02-08" }],
    "the new delivery must be present for that pair",
  );
  assert.deepStrictEqual(updated.practices, data.practices, "practices are kept");
  assert.deepStrictEqual(updated.students, data.students, "students are kept");
});

test("setDelivery: overwrites the date of a pair that already has one", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-02-10" }],
    students: [{ id: 1, name: "Maria", group: "1SMR" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-02-08" }],
  };

  const updated = setDelivery(data, 1, 1, "2026-02-09");

  assert.deepStrictEqual(
    updated.deliveries,
    [{ studentId: 1, practiceId: 1, date: "2026-02-09" }],
    "the existing delivery must be replaced, not duplicated",
  );
});

test("setDelivery: keeps the other pairs' deliveries", () => {
  const data = {
    practices: [],
    students: [],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-02-08" },
      { studentId: 2, practiceId: 1, date: "2026-02-09" },
      { studentId: 1, practiceId: 2, date: "2026-02-10" },
    ],
  };

  const updated = setDelivery(data, 1, 1, "2026-02-11");

  assert.deepStrictEqual(
    updated.deliveries.filter(
      (delivery) => !(delivery.studentId === 1 && delivery.practiceId === 1),
    ),
    [
      { studentId: 2, practiceId: 1, date: "2026-02-09" },
      { studentId: 1, practiceId: 2, date: "2026-02-10" },
    ],
    "the other pairs must be kept untouched",
  );
});

test("setDelivery: returns a new object and never mutates the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-02-10" }],
    students: [{ id: 1, name: "Maria", group: "1SMR" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-02-08" }],
  };
  const snapshot = JSON.parse(JSON.stringify(data));

  const updated = setDelivery(data, 1, 1, "2026-02-09");

  assert.notStrictEqual(updated, data, "the result must be a new object");
  assert.notStrictEqual(updated.deliveries, data.deliveries, "new deliveries array");
  assert.deepStrictEqual(data, snapshot, "the input must not be mutated");
});

test("clearDelivery: removes only the delivery of that pair", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-02-10" }],
    students: [{ id: 1, name: "Maria", group: "1SMR" }],
    deliveries: [
      { studentId: 1, practiceId: 1, date: "2026-02-08" },
      { studentId: 2, practiceId: 1, date: "2026-02-09" },
      { studentId: 1, practiceId: 2, date: "2026-02-10" },
    ],
  };

  const updated = clearDelivery(data, 1, 1);

  assert.deepStrictEqual(
    updated.deliveries,
    [
      { studentId: 2, practiceId: 1, date: "2026-02-09" },
      { studentId: 1, practiceId: 2, date: "2026-02-10" },
    ],
    "only the delivery of that pair must be gone",
  );
  assert.deepStrictEqual(updated.practices, data.practices, "practices are kept");
  assert.deepStrictEqual(updated.students, data.students, "students are kept");
});

test("clearDelivery: returns a new object and never mutates the input", () => {
  const data = {
    practices: [{ id: 1, title: "P1", dueDate: "2026-02-10" }],
    students: [{ id: 1, name: "Maria", group: "1SMR" }],
    deliveries: [{ studentId: 1, practiceId: 1, date: "2026-02-08" }],
  };
  const snapshot = JSON.parse(JSON.stringify(data));

  const updated = clearDelivery(data, 1, 1);

  assert.notStrictEqual(updated, data, "the result must be a new object");
  assert.notStrictEqual(updated.deliveries, data.deliveries, "new deliveries array");
  assert.deepStrictEqual(data, snapshot, "the input must not be mutated");
});
