import { test } from "node:test";
import assert from "node:assert/strict";
import { assertBatchUnitCost } from "./openingStock";

// docs/stock-chunks.md, chunk 2: a batch started by hand costs at least ₹1.
test("a new batch's cost must be at least ₹1", () => {
  for (const bad of [undefined, null, "", "5", 0, 0.5, 0.99, -1, Number.NaN, Infinity]) {
    assert.throws(() => assertBatchUnitCost(bad), /at least ₹1/, String(bad));
  }
});

test("a new batch's cost has at most 2 decimal places", () => {
  assert.throws(() => assertBatchUnitCost(1.555), /2 decimal places/);
});

test("₹1 and real prices are accepted", () => {
  for (const good of [1, 1.5, 0.29 + 1, 49.5, 499.99, 12000]) {
    assert.doesNotThrow(() => assertBatchUnitCost(good), String(good));
  }
});
