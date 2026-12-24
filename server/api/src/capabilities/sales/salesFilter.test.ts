import assert from "node:assert/strict";
import { test } from "node:test";
import type { SaleDto } from "./dto";
import { SalesSummer, salesWhere, shopDayStart } from "./salesFilter";

test("a shop day starts at the shop's own midnight", () => {
  assert.equal(
    shopDayStart("2026-10-15", "Asia/Kolkata").toISOString(),
    "2026-10-14T18:30:00.000Z",
  );
  assert.equal(shopDayStart("2026-10-15", "UTC").toISOString(), "2026-10-15T00:00:00.000Z");
  // New York: summer time ends on 1 Nov 2026, so 2 Nov starts at 05:00 UTC, 31 Oct at 04:00.
  assert.equal(
    shopDayStart("2026-10-31", "America/New_York").toISOString(),
    "2026-10-31T04:00:00.000Z",
  );
  assert.equal(
    shopDayStart("2026-11-02", "America/New_York").toISOString(),
    "2026-11-02T05:00:00.000Z",
  );
});

test("the date range covers the whole of the last day in shop time", () => {
  const where = salesWhere("t", {
    storeId: "s",
    from: "2026-10-15",
    to: "2026-10-15",
    timeZone: "Asia/Kolkata",
  }) as { sold_at: { gte: Date; lt: Date } };
  assert.equal(where.sold_at.gte.toISOString(), "2026-10-14T18:30:00.000Z");
  assert.equal(where.sold_at.lt.toISOString(), "2026-10-15T18:30:00.000Z");
});

test("bad filters are refused in words", () => {
  assert.throws(() => salesWhere("t", { storeId: "s", from: "15-10-2026" }), /date like/);
  assert.throws(
    () => salesWhere("t", { storeId: "s", from: "2026-10-16", to: "2026-10-15" }),
    /after/,
  );
  assert.throws(
    () => salesWhere("t", { storeId: "s", from: "2026-10-15", timeZone: "Mars/Base" }),
    /time zone/,
  );
});

test("blank search and empty lists filter nothing", () => {
  const where = salesWhere("t", { storeId: "s", q: "   ", methods: [], accounts: [""] });
  assert.equal("AND" in where, false);
});

test("a category keeps only sales with an item from it or its subcategories, commas and all", () => {
  const where = salesWhere("t", { storeId: "s", categories: ["Tea, coffee", ""] });
  const names = { in: ["Tea, coffee"] };
  // The main category itself, or anything directly under it.
  const either = { OR: [{ parent_id: null, name: names }, { parent: { is: { name: names } } }] };
  assert.ok(JSON.stringify(where).includes(`"categories":{"is":${JSON.stringify(either)}}`));
  assert.equal("AND" in salesWhere("t", { storeId: "s", categories: [""] }), false);
});

test("searching for walk-in finds sales without a customer", () => {
  const where = salesWhere("t", { storeId: "s", q: "Walk" }) as { AND: { OR: object[] }[] };
  assert.ok(where.AND[0]!.OR.some((part) => JSON.stringify(part) === '{"customer_id":null}'));
});

function sale(overrides: Partial<SaleDto>): SaleDto {
  return {
    status: "completed",
    total: "0.00",
    discount: "0.00",
    tax: "0.00",
    lines: [],
    returns: [],
    payments: [],
    ...overrides,
  } as SaleDto;
}

test("totals match the Sales screen's sums, and a cancelled sale counts for nothing", () => {
  const summer = new SalesSummer();
  // 2 units at 590 incl. 90 GST, cost 400; one unit back with 295 refunded (45 GST of it).
  summer.add(
    sale({
      total: "590.00",
      discount: "10.00",
      tax: "90.00",
      lines: [
        {
          quantity: 2,
          returned: 1,
          cost: "400.00",
          returnedCost: "200.00",
        } as SaleDto["lines"][number],
      ],
      returns: [{ refundAmount: "295.00", refundTax: "45.00" } as SaleDto["returns"][number]],
    }),
  );
  summer.add(
    sale({
      status: "voided",
      total: "1000.00",
      lines: [
        {
          quantity: 5,
          returned: 0,
          cost: "1.00",
          returnedCost: "0.00",
        } as SaleDto["lines"][number],
      ],
    }),
  );
  summer.add(
    sale({
      total: "100.50",
      lines: [
        {
          quantity: 0.25,
          returned: 0,
          cost: "20.25",
          returnedCost: "0.00",
        } as SaleDto["lines"][number],
      ],
    }),
  );
  assert.deepEqual(summer.result(), {
    count: 3,
    revenue: "395.50",
    refunds: "295.00",
    discounts: "10.00",
    // (590 - 295 - 45 - 200) + (100.50 - 20.25)
    profit: "130.25",
    units: 2.25,
  });
});
