import assert from "node:assert/strict";
import { test } from "node:test";
import { checkGst, gstRateProblem, gstState, hsnProblem } from "./gst";
import { priceCart, PricingError, returnTaxes } from "./pricing";

const full = {
  enabled: true,
  gstin: "33ABCDE1234F1Z7",
  businessName: "A",
  address: "B",
  addressSame: false,
};

test("good GSTINs pass", () => {
  assert.deepEqual(checkGst(full), {});
  assert.deepEqual(checkGst({ ...full, gstin: "27AAPFU0939F1ZV" }), {});
  assert.equal(gstState("33"), "Tamil Nadu");
});

test("bad GSTINs are refused", () => {
  for (const gstin of ["33ABCDE1234F1Z5", "33ABCDE1234F0Z7", "40ABCDE1234F1Z7", "33ABCDE1234"]) {
    assert.ok(checkGst({ ...full, gstin }).gstin, gstin);
  }
});

test("everything is needed while on, nothing while off", () => {
  const empty = { enabled: true, gstin: "", businessName: " ", address: "", addressSame: false };
  assert.deepEqual(Object.keys(checkGst(empty)), ["gstin", "businessName", "address"]);
  assert.deepEqual(checkGst({ ...empty, enabled: false }), {});
  assert.ok(checkGst({ ...empty, enabled: false, gstin: "123" }).gstin);
});

test("no typed address is needed while it is the same as the store's", () => {
  assert.deepEqual(checkGst({ ...full, address: "", addressSame: true }), {});
  assert.ok(checkGst({ ...full, address: "x".repeat(301), addressSame: true }).address);
});

test("item GST rates", () => {
  for (const rate of [0, 5, 18, 12.5, 0.25, 100])
    assert.equal(gstRateProblem(rate), null, `${rate}`);
  for (const rate of [-1, 101, 5.125, NaN, "5", null]) assert.ok(gstRateProblem(rate), `${rate}`);
});

test("HSN codes", () => {
  for (const code of ["", " ", "0901", "090121", "09012100"]) {
    assert.equal(hsnProblem(code), null, code);
  }
  for (const code of ["901", "09012", "090121001", "09AB"]) assert.ok(hsnProblem(code), code);
});

const one = (unitPrice: number, rate: number, included: boolean, quantity = 1) =>
  priceCart({ lines: [{ unitPrice, quantity, gst: { rate, included } }] });

test("GST added on top, or already in the price", () => {
  const on = one(10000, 5, false);
  assert.deepEqual([on.tax, on.cgst, on.sgst, on.total], [500, 250, 250, 10500]);
  const inside = one(10000, 5, true);
  assert.deepEqual([inside.tax, inside.total, inside.lines[0]!.taxable], [476, 10000, 9524]);
});

test("each half is rounded, so CGST and SGST match", () => {
  // Exact GST 50.5 paise: halves of 25.25 round to 25 each.
  assert.equal(one(1010, 5, false).tax, 50);
  // A half of exactly half a paisa rounds up.
  assert.equal(one(20, 5, false).tax, 2);
});

test("a mixed bill with a rupee discount", () => {
  const cart = priceCart({
    lines: [
      { unitPrice: 10000, quantity: 1, gst: { rate: 5, included: false } },
      { unitPrice: 10000, quantity: 1, gst: { rate: 18, included: true } },
    ],
    billDiscount: { type: "amount", paise: 2000 },
  });
  assert.deepEqual(
    cart.lines.map((line) => [line.net, line.tax, line.payable]),
    [
      [9000, 450, 9450],
      [9000, 1372, 9000],
    ],
  );
  assert.deepEqual([cart.tax, cart.cgst, cart.sgst, cart.total], [1822, 911, 911, 18450]);
});

test("weighed quantities, 0%, 100% and no GST", () => {
  assert.equal(one(10000, 5, false, 1.25).total, 13126);
  assert.deepEqual([one(999, 0, false).tax, one(999, 0, true).total], [0, 999]);
  assert.equal(one(10000, 100, false).total, 20000);
  assert.equal(one(10000, 100, true).tax, 5000);
  const plain = priceCart({ lines: [{ unitPrice: 999, quantity: 3 }] });
  assert.deepEqual([plain.tax, plain.total, plain.lines[0]!.payable], [0, 2997, 2997]);
});

test("a bad rate is refused", () => {
  assert.throws(() => one(100, 101, false), PricingError);
});

test("a line's GST comes back exactly, however it is returned", () => {
  // 3 milkers at Rs 60 with 18% inside: Rs 27.46 GST.
  const lines = [{ id: "m", quantity: 3, total: 18000, tax: 2746 }];
  const one = { items: [{ saleItemId: "m", quantity: 1 }], value: 6000, refund: 6000 };
  const parts = returnTaxes(lines, [one, one, one]).map((r) => r.goodsTax);
  assert.deepEqual(parts, [916, 914, 916]);
  assert.equal(
    parts.reduce((a, b) => a + b, 0),
    2746,
  );
  for (const part of parts) assert.equal(part % 2, 0);
});

test("GST comes back in the same share as the money", () => {
  const lines = [{ id: "b", quantity: 1, total: 525000, tax: 25000 }];
  const items = [{ saleItemId: "b", quantity: 1 }];
  const back = (refund: number) =>
    returnTaxes(lines, [{ items, value: 525000, refund }])[0]!.refundedTax;
  assert.equal(back(525000), 25000);
  assert.equal(back(420000), 20000);
  assert.equal(back(0), 0);
});

test("a line with no GST gives none back", () => {
  const lines = [{ id: "x", quantity: 2, total: 200, tax: 0 }];
  const r = returnTaxes(lines, [
    { items: [{ saleItemId: "x", quantity: 1 }], value: 100, refund: 100 },
  ]);
  assert.equal(r[0]!.goodsTax, 0);
  assert.equal(r[0]!.refundedTax, 0);
});

test("a part refund over two lines: each line gives back its own share", () => {
  // Board Rs 5,250 (Rs 250 GST) and milker Rs 60 (Rs 9.16 GST), refunded half.
  const lines = [
    { id: "b", quantity: 1, total: 525000, tax: 25000 },
    { id: "m", quantity: 1, total: 6000, tax: 916 },
  ];
  const items = [
    { saleItemId: "b", quantity: 1 },
    { saleItemId: "m", quantity: 1 },
  ];
  const [r] = returnTaxes(lines, [{ items, value: 531000, refund: 265500 }]);
  assert.deepEqual(
    r!.lines.map((l) => [l.refund, l.refundTax]),
    [
      [262500, 12500],
      [3000, 458],
    ],
  );
  assert.equal(r!.refundedTax, 12958);
});
