import assert from "node:assert/strict";
import { test } from "node:test";
import { UserFacingError } from "../../shared/errors";
import { moneyOutSql } from "./expenseFilter";

const base = { storeId: "s1" };
const scope = { tenantId: "t1", seesPurchases: true };
const ID = "019c0000-0000-7000-8000-000000000001";

test("no filters means every bill and purchase at the store", () => {
  const { sql, values } = moneyOutSql(scope, base);
  assert.match(sql, /FROM expenses e/);
  assert.match(sql, /UNION ALL[\s\S]*FROM purchases p/);
  assert.deepEqual(values, ["t1", "s1", "t1", "s1"]);
});

test("purchases are left out without access to them, for bills only, or under a category", () => {
  for (const { sql } of [
    moneyOutSql({ ...scope, seesPurchases: false }, base),
    moneyOutSql(scope, { ...base, type: "bill" }),
    moneyOutSql(scope, { ...base, categories: [ID] }),
  ]) {
    assert.doesNotMatch(sql, /FROM purchases/);
  }
});

test("asking for purchases without access to them finds nothing, not bills", () => {
  const { sql } = moneyOutSql({ ...scope, seesPurchases: false }, { ...base, type: "purchase" });
  assert.match(sql, /AND false/);
  assert.doesNotMatch(sql, /FROM purchases/);
});

test("drafts and cancelled purchases never count", () => {
  assert.match(moneyOutSql(scope, base).sql, /p\.status IN \('ordered', 'received'\)/);
});

test("To pay can leave the dates out", () => {
  const dated = { ...base, from: "2026-01-01" };
  const where = (sql: string) => sql.split("UNION ALL")[0]!.split("WHERE").at(-1)!;
  assert.match(where(moneyOutSql(scope, dated).sql), /expense_date >=/);
  assert.doesNotMatch(where(moneyOutSql(scope, dated, { anyDate: true }).sql), /expense_date >=/);
});

test("search escapes % and _ so they mean themselves", () => {
  assert.ok(moneyOutSql(scope, { ...base, q: " 50%_off " }).values.includes("%50\\%\\_off%"));
});

test("bad dates, ids, types and a backwards range are refused in words", () => {
  for (const input of [
    { ...base, from: "2026-13-45" },
    { ...base, to: "yesterday" },
    { ...base, from: "2026-12-31", to: "2026-01-01" },
    { ...base, status: "owed" as never },
    { ...base, type: "refund" as never },
    { ...base, accounts: ["a1"] },
  ]) {
    assert.throws(() => moneyOutSql(scope, input), UserFacingError);
  }
});
