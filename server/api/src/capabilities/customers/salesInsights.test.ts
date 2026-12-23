import assert from "node:assert/strict";
import { test } from "node:test";
import type { SaleDto } from "../sales/dto";
import { CustomerInsightsBuilder } from "./salesInsights";

type Line = SaleDto["lines"][number];
type Ret = SaleDto["returns"][number];
type Pay = SaleDto["payments"][number];

const line = (over: Partial<Line>): Line =>
  ({
    productName: "Food",
    variantName: "Food",
    categoryName: "Pet food",
    quantity: 1,
    returned: 0,
    unitPrice: "100.00",
    discount: "0.00",
    billShare: "0.00",
    ...over,
  }) as Line;
const pay = (code: string, amount: string): Pay => ({ paymentMethodCode: code, amount }) as Pay;

test("store credit, money left on account and habits, newest first", () => {
  const builder = new CustomerInsightsBuilder();
  // Newest: paid 50 from store credit and left 150 on account.
  builder.add({
    number: "A-3",
    soldAt: "2026-12-03T10:00:00.000Z",
    subtotal: "200.00",
    discount: "0.00",
    lines: [line({ productName: "Toy", variantName: "Ball", categoryName: "Toys", quantity: 2 })],
    returns: [],
    payments: [pay("STORE_CREDIT", "50.00"), pay("ON_ACCOUNT", "150.00")],
  } as unknown as SaleDto);
  // Older: 2 bags with 20 off, one brought back for 90 store credit.
  builder.add({
    number: "A-1",
    soldAt: "2026-12-01T10:00:00.000Z",
    subtotal: "200.00",
    discount: "20.00",
    lines: [line({ quantity: 2, returned: 1, discount: "20.00", billShare: "0.00" })],
    returns: [
      {
        number: "RET-1",
        createdAt: "2026-12-02T10:00:00.000Z",
        reason: "Damaged",
        refundMode: "credit",
        refundAmount: "90.00",
      } as Ret,
    ],
    payments: [pay("CASH", "180.00")],
  } as unknown as SaleDto);

  const got = builder.result();
  assert.equal(got.count, 2);
  assert.equal(got.lastPurchaseAt, "2026-12-03T10:00:00.000Z");
  assert.deepEqual(
    got.credit.map((e) => [e.kind, e.reference, e.amount]),
    [
      ["used", "A-3", -50],
      ["issued", "RET-1", 90],
    ],
  );
  assert.equal(got.credit[1]!.detail, "Damaged · sale A-1");
  assert.deepEqual(got.owed, [{ at: "2026-12-03T10:00:00.000Z", reference: "A-3", amount: 150 }]);
  assert.deepEqual(got.preferences.categories, [
    { name: "Toys", spend: 200, share: 69 },
    { name: "Pet food", spend: 90, share: 31 },
  ]);
  assert.deepEqual(got.preferences.items, [
    { name: "Toy - Ball", units: 2 },
    { name: "Food", units: 1 },
  ]);
  assert.deepEqual(
    got.preferences.methods.map((m) => [m.code, m.count, m.share]),
    [
      ["STORE_CREDIT", 1, 50],
      ["ON_ACCOUNT", 1, 50],
      ["CASH", 1, 50],
    ],
  );
  assert.equal(got.preferences.discountPercent, 5);
});

test("a customer with no sales has nothing", () => {
  const got = new CustomerInsightsBuilder().result();
  assert.deepEqual(got, {
    count: 0,
    lastPurchaseAt: null,
    credit: [],
    owed: [],
    preferences: { categories: [], items: [], methods: [], discountPercent: 0 },
  });
});
