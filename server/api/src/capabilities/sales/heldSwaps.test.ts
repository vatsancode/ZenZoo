import assert from "node:assert/strict";
import { test } from "node:test";
import { applySwaps } from "./heldSwaps";

const held = {
  id: "s1",
  lines: [
    { variantId: "gone", name: "Old item", quantity: 1, unitPrice: 4500 },
    { variantId: "kept", name: "Kept item", quantity: 2, unitPrice: 1000 },
  ],
  payments: [{ methodId: "old-upi", name: "UPI", amount: 6500 }],
};

test("swaps the chosen item and method, leaving everything else", () => {
  const result = applySwaps(held, {
    items: [{ from: "gone", to: "new" }],
    methods: [{ from: "old-upi", to: "upi" }],
  });
  assert.ok("payload" in result);
  const lines = result.payload.lines as { variantId: string; unitPrice: number }[];
  assert.equal(lines[0]!.variantId, "new");
  assert.equal(lines[0]!.unitPrice, 4500);
  assert.equal(lines[1]!.variantId, "kept");
  assert.equal((result.payload.payments as { methodId: string }[])[0]!.methodId, "upi");
});

test("never changes the held copy itself", () => {
  applySwaps(held, { items: [{ from: "gone", to: "new" }] });
  assert.equal(held.lines[0]!.variantId, "gone");
});

test("no swaps is a plain copy", () => {
  const result = applySwaps(held, {});
  assert.ok("payload" in result);
  assert.deepEqual(result.payload, held);
});

test("refuses an item or method the sale doesn't have", () => {
  assert.deepEqual(applySwaps(held, { items: [{ from: "nope", to: "x" }] }), {
    problem: "That item isn't on this sale.",
  });
  assert.deepEqual(applySwaps(held, { methods: [{ from: "nope", to: "x" }] }), {
    problem: "That payment method isn't on this sale.",
  });
});

test("refuses the same item chosen twice", () => {
  const result = applySwaps(held, {
    items: [
      { from: "gone", to: "a" },
      { from: "gone", to: "b" },
    ],
  });
  assert.deepEqual(result, { problem: "The same item was chosen twice." });
});
