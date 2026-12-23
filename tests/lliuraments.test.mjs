// Unit tests for the pure logic in webs/lliuraments.js.

import test from "node:test";
import assert from "node:assert";

import {
  cellStatus,
  clearDelivery,
  columnTotals,
  filterStudentsByName,
  findDelivery,
  formatDate,
  isValidDate,
  nextId,
  removePractice,
  removeStudent,
  rowTotals,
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

test("rowTotals: counts the three statuses for one student", () => {
  const practices = [
    { id: 1, title: "P1", dueDate: "2026-02-10" },
    { id: 2, title: "P2", dueDate: "2026-02-20" },
    { id: 3, title: "P3", dueDate: "2026-03-01" },
  ];
  const studentDeliveries = [
    { studentId: 1, practiceId: 1, date: "2026-02-08" }, // delivered
    { studentId: 1, practiceId: 2, date: "2026-02-21" }, // late
    // practice 3: no delivery → pending
  ];

  const totals = rowTotals(studentDeliveries, 1, practices);

  assert.deepStrictEqual(totals, { delivered: 1, late: 1, pending: 1 });
});

test("rowTotals: a student with no deliveries at all is all pending", () => {
  const practices = [
    { id: 1, title: "P1", dueDate: "2026-02-10" },
    { id: 2, title: "P2", dueDate: "2026-02-20" },
  ];
  const deliveries = [{ studentId: 1, practiceId: 1, date: "2026-02-08" }];

  const totals = rowTotals(deliveries, 2, practices);

  assert.deepStrictEqual(totals, { delivered: 0, late: 0, pending: 2 });
});

test("rowTotals: other students' deliveries are not counted", () => {
  const practices = [
    { id: 1, title: "P1", dueDate: "2026-02-10" },
    { id: 2, title: "P2", dueDate: "2026-02-20" },
  ];
  const deliveries = [
    { studentId: 1, practiceId: 1, date: "2026-02-08" },
    { studentId: 1, practiceId: 2, date: "2026-02-21" },
    { studentId: 2, practiceId: 1, date: "2026-02-09" },
  ];

  const totals = rowTotals(deliveries, 1, practices);

  assert.deepStrictEqual(totals, { delivered: 1, late: 1, pending: 0 });
  // The other student's own totals are independent.
  assert.deepStrictEqual(rowTotals(deliveries, 2, practices), {
    delivered: 1,
    late: 0,
    pending: 1,
  });
});

test("rowTotals: an empty practice list gives all-zero totals", () => {
  const totals = rowTotals([{ studentId: 1, practiceId: 1, date: "2026-02-08" }], 1, []);
  assert.deepStrictEqual(totals, { delivered: 0, late: 0, pending: 0 });
});

test("columnTotals: percentage with all, some and no deliveries", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-02-10" };
  const students = [
    { id: 1, name: "A", group: "G" },
    { id: 2, name: "B", group: "G" },
    { id: 3, name: "C", group: "G" },
    { id: 4, name: "D", group: "G" },
  ];

  const all = columnTotals(
    students.map((student) => ({ studentId: student.id, practiceId: 1, date: "2026-02-09" })),
    practice,
    students,
    "2026-02-01",
  );
  assert.strictEqual(all.percentage, 100);

  const some = columnTotals(
    [
      { studentId: 1, practiceId: 1, date: "2026-02-09" },
      { studentId: 3, practiceId: 1, date: "2026-02-09" },
    ],
    practice,
    students,
    "2026-02-01",
  );
  assert.strictEqual(some.percentage, 50);

  const none = columnTotals([], practice, students, "2026-02-01");
  assert.strictEqual(none.percentage, 0);
});

test("columnTotals: percentage is 0 when there are no students", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-02-10" };
  const totals = columnTotals([], practice, [], "2026-02-01");
  assert.strictEqual(totals.percentage, 0);
});

test("columnTotals: percentage counts late deliveries too (a delivery is a delivery)", () => {
  const practice = { id: 1, title: "P1", dueDate: "2026-02-10" };
  const students = [
    { id: 1, name: "A", group: "G" },
    { id: 2, name: "B", group: "G" },
  ];
  const totals = columnTotals(
    [{ studentId: 1, practiceId: 1, date: "2026-02-15" }], // late
    practice,
    students,
    "2026-02-01",
  );
  assert.strictEqual(totals.percentage, 50);
});

test("columnTotals: daysRemaining is positive, zero (due today) and negative", () => {
  const students = [{ id: 1, name: "A", group: "G" }];

  const future = columnTotals([], { id: 1, title: "P", dueDate: "2026-02-15" }, students, "2026-02-10");
  assert.strictEqual(future.daysRemaining, 5);

  const today = columnTotals([], { id: 1, title: "P", dueDate: "2026-02-10" }, students, "2026-02-10");
  assert.strictEqual(today.daysRemaining, 0);

  const past = columnTotals([], { id: 1, title: "P", dueDate: "2026-02-05" }, students, "2026-02-10");
  assert.strictEqual(past.daysRemaining, -5);
});

test("columnTotals: overdue is true only after the due date", () => {
  const students = [{ id: 1, name: "A", group: "G" }];

  const before = columnTotals([], { id: 1, title: "P", dueDate: "2026-02-11" }, students, "2026-02-10");
  assert.strictEqual(before.overdue, false);

  const onTheDay = columnTotals([], { id: 1, title: "P", dueDate: "2026-02-10" }, students, "2026-02-10");
  assert.strictEqual(onTheDay.overdue, false, "due today is not overdue yet");

  const after = columnTotals([], { id: 1, title: "P", dueDate: "2026-02-09" }, students, "2026-02-10");
  assert.strictEqual(after.overdue, true);
});

const students = [
  { id: 1, name: "Maria López", group: "1SMR" },
  { id: 2, name: "Jan Novak", group: "1SMR" },
  { id: 3, name: "marina Costa", group: "1ASX" },
];

test("filterStudentsByName: returns the students whose name contains the query", () => {
  const filtered = filterStudentsByName(students, "a");

  assert.deepStrictEqual(
    filtered.map((student) => student.id),
    [1, 2, 3],
    "every name contains an 'a' (Maria, Jan, marina)",
  );

  const onlyJan = filterStudentsByName(students, "ov");
  assert.deepStrictEqual(
    onlyJan.map((student) => student.id),
    [2],
    "only Jan Novak contains 'ov'",
  );
});

test("filterStudentsByName: matching ignores case on both sides", () => {
  assert.deepStrictEqual(
    filterStudentsByName(students, "MARIA").map((student) => student.id),
    [1],
    "an uppercase query matches a lowercase name",
  );
  assert.deepStrictEqual(
    filterStudentsByName(students, "marina").map((student) => student.id),
    [3],
    "a lowercase query matches an uppercase name",
  );
});

test("filterStudentsByName: a non-matching query returns an empty list", () => {
  assert.deepStrictEqual(filterStudentsByName(students, "zzz"), []);
});

test("filterStudentsByName: an empty or whitespace-only query returns all students", () => {
  assert.deepStrictEqual(filterStudentsByName(students, ""), students);
  assert.deepStrictEqual(filterStudentsByName(students, "   "), students);
  assert.deepStrictEqual(filterStudentsByName(students, "\t "), students);
});

test("filterStudentsByName: never mutates the input array", () => {
  const input = [
    { id: 1, name: "Maria López", group: "1SMR" },
    { id: 2, name: "Jan Novak", group: "1SMR" },
  ];
  const snapshot = JSON.parse(JSON.stringify(input));

  const filtered = filterStudentsByName(input, "jan");

  assert.notStrictEqual(filtered, input, "the result must be a new array");
  assert.deepStrictEqual(input, snapshot, "the input must not be mutated");
});
