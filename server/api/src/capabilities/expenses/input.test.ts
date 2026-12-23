import assert from "node:assert/strict";
import { test } from "node:test";
import { UserFacingError } from "../../shared/errors";
import { assertPaidNotFuture, cleanExpense, type ExpenseInput } from "./input";

const bill = (extra: Partial<ExpenseInput>): ExpenseInput => ({
  categoryId: "rent",
  date: "2026-12-15",
  status: "pending",
  lines: [{ description: "Rent", amount: 10000 }],
  ...extra,
});

const refused = (input: ExpenseInput, message: RegExp) =>
  assert.throws(
    () => cleanExpense(input),
    (error: unknown) => {
      assert.ok(error instanceof UserFacingError);
      assert.match(error.message, message);
      return true;
    },
  );

test("a bill takes its one category, and its lines keep only description and amount", () => {
  const clean = cleanExpense(
    bill({
      categoryId: "rent",
      lines: [
        { description: " Rent ", amount: 10000 },
        { description: "Cleaning", amount: 500 },
      ],
    }),
  );
  assert.equal(clean.categoryId, "rent");
  assert.equal(clean.total, 10500);
  assert.deepEqual(clean.lines, [
    { description: "Rent", amount: 10000 },
    { description: "Cleaning", amount: 500 },
  ]);
});

test("a bill with no category is refused", () => {
  refused(bill({ categoryId: "" }), /Choose a category/);
});

test("a paid date after today is refused; today and earlier are fine", () => {
  const now = new Date("2026-12-22T10:00:00Z");
  assert.doesNotThrow(() => assertPaidNotFuture("2026-12-22", now));
  assert.doesNotThrow(() => assertPaidNotFuture("2026-11-30", now));
  // Late evening in UTC is already the next day in the Pacific's UTC+14: still allowed.
  assert.doesNotThrow(() => assertPaidNotFuture("2026-12-23", new Date("2026-12-22T11:00:00Z")));
  assert.throws(() => assertPaidNotFuture("2026-12-24", now), /can't be in the future/);
  // A paid bill dated far ahead is refused when saved.
  refused(
    bill({ status: "paid", accountId: "a", paidDate: "2999-01-01" }),
    /can't be in the future/,
  );
});
