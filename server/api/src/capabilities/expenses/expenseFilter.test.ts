import assert from "node:assert/strict";
import { test } from "node:test";
import { UserFacingError } from "../../shared/errors";
import { expensesWhere } from "./expenseFilter";

const base = { storeId: "s1" };

test("no filters means every bill at the store", () => {
  assert.deepEqual(expensesWhere("t1", base), { tenant_id: "t1", store_id: "s1" });
});

test("dates, status, categories and accounts narrow the bills", () => {
  const where = expensesWhere("t1", {
    ...base,
    status: "paid",
    from: "2026-01-01",
    to: "2026-12-31",
    categories: ["c1", ""],
    accounts: ["a1"],
  });
  assert.equal(where.status, "paid");
  assert.deepEqual(where.expense_date, {
    gte: new Date("2026-01-01T00:00:00.000Z"),
    lte: new Date("2026-12-31T00:00:00.000Z"),
  });
  assert.deepEqual(where.expense_category_id, { in: ["c1"] });
  assert.deepEqual(where.payment_account_id, { in: ["a1"] });
});

test("To pay can leave the dates out", () => {
  const where = expensesWhere("t1", { ...base, from: "2026-01-01" }, { anyDate: true });
  assert.equal(where.expense_date, undefined);
});

test("search escapes % and _ so they mean themselves", () => {
  const where = expensesWhere("t1", { ...base, q: " 50%_off " });
  assert.deepEqual((where.OR as { payee: unknown }[])[0]?.payee, {
    contains: "50\\%\\_off",
    mode: "insensitive",
  });
});

test("bad dates and a backwards range are refused in words", () => {
  for (const input of [
    { ...base, from: "2026-13-45" },
    { ...base, to: "yesterday" },
    { ...base, from: "2026-12-31", to: "2026-01-01" },
    { ...base, status: "owed" as never },
  ]) {
    assert.throws(() => expensesWhere("t1", input), UserFacingError);
  }
});
