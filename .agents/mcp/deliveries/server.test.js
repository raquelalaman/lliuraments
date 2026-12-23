// Tests for the pure logic of the deliveries MCP server.
//
// These tests use sample data defined here and never read or modify
// data/lliuraments.json.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  isValidDate,
  listPending,
  validateAddDelivery,
  validateRemoveDelivery,
} from "./server.js";

// Sample data with the same shape as data/lliuraments.json.
const sampleData = () => ({
  practices: [
    { id: 1, title: "Practice one", dueDate: "2026-11-20" },
    { id: 2, title: "Practice two", dueDate: "2026-12-04" },
  ],
  students: [
    { id: 1, name: "Alice", group: "1SMR" },
    { id: 2, name: "Bob", group: "1SMR" },
    { id: 3, name: "Carol", group: "2DAW" },
  ],
  deliveries: [{ studentId: 1, practiceId: 1, date: "2026-11-19" }],
});

test("isValidDate accepts real dates in YYYY-MM-DD format", () => {
  assert.equal(isValidDate("2026-12-23"), true);
  assert.equal(isValidDate("2026-01-01"), true);
  assert.equal(isValidDate("2026-12-31"), true);
  // Leap year: February 29 exists in 2024.
  assert.equal(isValidDate("2024-02-29"), true);
});

test("isValidDate rejects malformed or impossible dates", () => {
  // Wrong format: not zero-padded, wrong separators, extra text.
  assert.equal(isValidDate("2026-2-3"), false);
  assert.equal(isValidDate("2026/12/23"), false);
  assert.equal(isValidDate("2026-12-23T00:00:00"), false);
  assert.equal(isValidDate("not-a-date"), false);
  assert.equal(isValidDate(""), false);
  // Out of range parts.
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("2026-00-10"), false);
  assert.equal(isValidDate("2026-01-00"), false);
  assert.equal(isValidDate("2026-01-32"), false);
  // Non-existent calendar dates.
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("2026-04-31"), false);
  // Not a leap year.
  assert.equal(isValidDate("2023-02-29"), false);
  // Non-string values.
  assert.equal(isValidDate(null), false);
  assert.equal(isValidDate(20261223), false);
  assert.equal(isValidDate(undefined), false);
});

test("listPending returns pending practices for every student", () => {
  const result = listPending(sampleData());
  assert.equal(result.length, 3);

  // Alice (id 1) delivered practice 1, so only practice 2 is pending.
  const alice = result.find((s) => s.studentId === 1);
  assert.deepEqual(alice, {
    studentId: 1,
    name: "Alice",
    group: "1SMR",
    pending: [{ practiceId: 2, title: "Practice two", dueDate: "2026-12-04" }],
  });

  // Bob and Carol delivered nothing.
  const bob = result.find((s) => s.studentId === 2);
  assert.deepEqual(
    bob.pending.map((p) => p.practiceId),
    [1, 2],
  );
  const carol = result.find((s) => s.studentId === 3);
  assert.deepEqual(
    carol.pending.map((p) => p.practiceId),
    [1, 2],
  );
});

test("listPending filters students by group", () => {
  const result = listPending(sampleData(), "1SMR");
  assert.deepEqual(
    result.map((s) => s.studentId),
    [1, 2],
  );

  // An unknown group matches no student.
  assert.deepEqual(listPending(sampleData(), "999"), []);

  // An empty group behaves like no filter.
  assert.equal(listPending(sampleData(), "").length, 3);
});

test("validateAddDelivery accepts a valid delivery", () => {
  assert.equal(
    validateAddDelivery(sampleData(), 2, 2, "2026-12-03"),
    null,
  );
});

test("validateAddDelivery rejects an unknown student", () => {
  const error = validateAddDelivery(sampleData(), 99, 1, "2026-12-03");
  assert.match(error, /Student 99 does not exist/);
});

test("validateAddDelivery rejects an unknown practice", () => {
  const error = validateAddDelivery(sampleData(), 1, 99, "2026-12-03");
  assert.match(error, /Practice 99 does not exist/);
});

test("validateAddDelivery rejects an invalid date", () => {
  const error = validateAddDelivery(sampleData(), 2, 2, "2026-02-30");
  assert.match(error, /not a real date/);
  assert.match(error, /2026-02-30/);
});

test("validateAddDelivery rejects a delivery that already exists", () => {
  // Alice already delivered practice 1.
  const error = validateAddDelivery(sampleData(), 1, 1, "2026-11-20");
  assert.match(error, /already delivered/);
});

test("validateRemoveDelivery accepts an existing delivery", () => {
  assert.equal(validateRemoveDelivery(sampleData(), 1, 1), null);
});

test("validateRemoveDelivery rejects a delivery that does not exist", () => {
  const error = validateRemoveDelivery(sampleData(), 2, 1);
  assert.match(error, /does not exist/);
  assert.match(error, /student 2/);
  assert.match(error, /practice 1/);
});