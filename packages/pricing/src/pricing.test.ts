import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseTypedDiscount,
  priceCart,
  PricingError,
  returnValue,
  toPaise,
  toRupees,
  type PriceLineInput,
} from "./pricing";
import { addQuantities, quantityIssue, roundQuantity, subtractQuantity } from "./quantity";

const line = (
  rupees: number,
  quantity = 1,
  discount?: PriceLineInput["discount"],
): PriceLineInput => ({
  unitPrice: toPaise(rupees),
  quantity,
  discount,
});

describe("toPaise / toRupees", () => {
  it("converts rupees exactly, even where floats wobble", () => {
    assert.equal(toPaise(450), 45000);
    assert.equal(toPaise("12.50"), 1250);
    assert.equal(toPaise(1.005), 101); // 1.005 * 100 = 100.49999999999999 as a float
    assert.equal(toPaise(0.1 + 0.2), 30);
    assert.equal(toRupees(1250), 12.5);
  });

  it("refuses something that isn't an amount", () => {
    assert.throws(() => toPaise("abc"), PricingError);
  });
});

describe("parseTypedDiscount", () => {
  it("reads what was typed, and treats junk as no discount", () => {
    assert.deepEqual(parseTypedDiscount("50", "amount"), { type: "amount", paise: 5000 });
    assert.deepEqual(parseTypedDiscount("12.5", "percent"), { type: "percent", percent: 12.5 });
    assert.deepEqual(parseTypedDiscount("250", "percent"), { type: "percent", percent: 100 });
    for (const typed of ["", "  ", "0", "-5", "abc"]) {
      assert.equal(parseTypedDiscount(typed, "amount"), undefined, typed);
    }
  });

  it("takes the whole bill for an enormous amount instead of throwing", () => {
    for (const typed of ["10000000000000000", "99999999999999999999", "1e30", "1e307"]) {
      const cart = priceCart({
        lines: [line(450, 2)],
        billDiscount: parseTypedDiscount(typed, "amount"),
      });
      assert.equal(cart.billDiscount, 90000, typed);
      assert.equal(cart.total, 0, typed);
    }
  });
});

describe("priceCart", () => {
  it("prices a plain cart", () => {
    const cart = priceCart({ lines: [line(450, 2), line(120)] });
    assert.equal(cart.subtotal, 102000);
    assert.equal(cart.lineDiscounts, 0);
    assert.equal(cart.billDiscount, 0);
    assert.equal(cart.total, 102000);
  });

  it("takes a line discount, as a flat amount or a percentage", () => {
    const cart = priceCart({
      lines: [
        line(100, 1, { type: "amount", paise: 1000 }),
        line(200, 1, { type: "percent", percent: 10 }),
      ],
    });
    assert.deepEqual(
      cart.lines.map((l) => l.lineDiscount),
      [1000, 2000],
    );
    assert.equal(cart.total, 30000 - 3000);
  });

  it("never discounts below zero or above the price", () => {
    const cart = priceCart({
      lines: [
        line(100, 1, { type: "amount", paise: 999999 }),
        line(50, 1, { type: "percent", percent: 500 }),
      ],
    });
    assert.deepEqual(
      cart.lines.map((l) => l.net),
      [0, 0],
    );
    assert.equal(cart.total, 0);
  });

  it("takes the bill discount off what is left after the line discounts", () => {
    const cart = priceCart({
      lines: [line(100, 1, { type: "amount", paise: 2000 }), line(100)],
      billDiscount: { type: "percent", percent: 10 },
    });
    // 20000 - 2000 = 18000 left; 10% of that is 1800.
    assert.equal(cart.billDiscount, 1800);
    assert.equal(cart.total, 16200);
  });

  it("spreads the bill discount so the shares add up to it exactly", () => {
    // Three equal lines and a 1 rupee discount: 34 + 33 + 33 paise, never 33 + 33 + 33.
    const cart = priceCart({
      lines: [line(10), line(10), line(10)],
      billDiscount: { type: "amount", paise: 100 },
    });
    assert.deepEqual(
      cart.lines.map((l) => l.billShare),
      [34, 33, 33],
    );
    assert.equal(
      cart.lines.reduce((sum, l) => sum + l.billShare, 0),
      cart.billDiscount,
    );
  });

  it("keeps every line's figures consistent with the totals the database checks", () => {
    const cart = priceCart({
      lines: [line(99.99, 3, { type: "percent", percent: 7.5 }), line(0.01, 7), line(1234.56, 2)],
      billDiscount: { type: "percent", percent: 12.5 },
    });
    const sum = (pick: (l: (typeof cart.lines)[number]) => number) =>
      cart.lines.reduce((total, l) => total + pick(l), 0);
    assert.equal(
      sum((l) => l.gross),
      cart.subtotal,
    );
    assert.equal(
      sum((l) => l.lineDiscount),
      cart.lineDiscounts,
    );
    assert.equal(
      sum((l) => l.billShare),
      cart.billDiscount,
    );
    assert.equal(
      sum((l) => l.net),
      cart.total,
    );
    // sales.discount_amount = sum of the lines' discount_amount, and total = subtotal - discount.
    assert.equal(cart.total, cart.subtotal - sum((l) => l.discount));
    for (const l of cart.lines) assert.ok(l.net >= 0 && l.billShare <= l.gross - l.lineDiscount);
  });

  it("gives a free line none of the bill discount", () => {
    const cart = priceCart({
      lines: [line(100), line(50, 1, { type: "percent", percent: 100 })],
      billDiscount: { type: "amount", paise: 500 },
    });
    assert.deepEqual(
      cart.lines.map((l) => l.billShare),
      [500, 0],
    );
  });

  it("handles an empty cart and zero quantities", () => {
    assert.equal(priceCart({ lines: [] }).total, 0);
    assert.equal(
      priceCart({ lines: [line(100, 0)], billDiscount: { type: "amount", paise: 100 } }).total,
      0,
    );
  });

  it("is exact on large amounts", () => {
    const cart = priceCart({
      lines: [{ unitPrice: toPaise(99_999_999.99), quantity: 99 }],
      billDiscount: { type: "percent", percent: 33.33 },
    });
    // 9,899,999,999.01 rupees x 33.33% - far past where float arithmetic stays whole.
    assert.equal(cart.subtotal, 989_999_999_901);
    assert.equal(cart.billDiscount, 329_966_999_967); // half-up of 329,966,999,966.6733
    assert.equal(cart.total, cart.subtotal - cart.billDiscount);
  });

  it("rejects input an honest till would never send", () => {
    assert.throws(() => priceCart({ lines: [{ unitPrice: -1, quantity: 1 }] }), PricingError);
    assert.throws(() => priceCart({ lines: [{ unitPrice: 10.5, quantity: 1 }] }), PricingError);
    assert.throws(() => priceCart({ lines: [{ unitPrice: 100, quantity: -1 }] }), PricingError);
    assert.throws(
      () => priceCart({ lines: [{ unitPrice: 100, quantity: Number.NaN }] }),
      PricingError,
    );
  });
});

describe("returnValue", () => {
  it("is the share of the line total, and all of it when everything comes back", () => {
    assert.equal(returnValue(40000, 4, 0, 1), 10000);
    assert.equal(returnValue(40000, 4, 0, 4), 40000);
    assert.equal(returnValue(40000, 4, 3, 1), 10000);
  });

  it("adds up to exactly the line total however it is split (3 units of 100.00, 1 at a time)", () => {
    // 100.00 over 3 units = 33.33 + 33.34 + 33.33 (cumulative half-up), never 3 x 33.33 = 99.99.
    const parts = [0, 1, 2].map((done) => returnValue(10000, 3, done, 1));
    assert.deepEqual(parts, [3333, 3334, 3333]);
    assert.equal(
      parts.reduce((a, b) => a + b, 0),
      10000,
    );
  });

  it("gives the same total whatever order and grouping the returns come in", () => {
    const total = 98765; // an awkward amount
    for (const split of [[7], [3, 4], [1, 6], [2, 2, 3], [1, 1, 1, 1, 1, 1, 1]]) {
      let done = 0;
      let sum = 0;
      for (const n of split) {
        sum += returnValue(total, 7, done, n);
        done += n;
      }
      assert.equal(sum, total, split.join("+"));
    }
  });

  it("is exact on large amounts", () => {
    assert.equal(returnValue(99_999_999_999_999, 3, 0, 3), 99_999_999_999_999);
  });

  it("returns 0 for nothing, and refuses more than was sold or nonsense", () => {
    assert.equal(returnValue(10000, 3, 0, 0), 0);
    assert.throws(() => returnValue(10000, 3, 2, 2), PricingError);
    assert.throws(() => returnValue(10000, 3, 0, -1), PricingError);
    assert.throws(() => returnValue(-1, 3, 0, 1), PricingError);
    // Finer than the 3 places a quantity is kept to.
    assert.throws(() => returnValue(10000, 3.0005, 0, 1), PricingError);
  });

  it("shares a part-quantity line the same way: 1.5 kg back from 2.5 kg", () => {
    assert.equal(returnValue(25000, 2.5, 0, 1.5), 15000);
    // 0.1 + 0.2 kg must add up to exactly 0.3 kg's worth, float noise or not.
    const parts = returnValue(10000, 0.3, 0, 0.1) + returnValue(10000, 0.3, 0.1, 0.2);
    assert.equal(parts, 10000);
  });
});

describe("priceCart with part-quantities", () => {
  it("rounds quantity × price to the paisa", () => {
    // 1.255 kg at 99.99 = 125.48745 -> 125.49
    assert.equal(priceCart({ lines: [{ unitPrice: 9999, quantity: 1.255 }] }).total, 12549);
    // 0.1 kg at 30.00 = 3.00 exactly, not 3.0000000000000004
    assert.equal(priceCart({ lines: [{ unitPrice: 3000, quantity: 0.1 }] }).total, 300);
  });
});

describe("quantities", () => {
  it("adds and subtracts without float noise", () => {
    assert.equal(addQuantities(0.1, 0.2), 0.3);
    assert.equal(subtractQuantity(1, 0.9), 0.1);
    assert.equal(roundQuantity(1.23456), 1.235);
  });

  it("follows the unit's own rule", () => {
    assert.equal(quantityIssue(1.5, true), null);
    assert.equal(quantityIssue(1.5, false, { unit: "pcs" }), "pcs is counted in whole numbers.");
    assert.equal(quantityIssue(1.2345, true), "Use at most 3 decimal places.");
    assert.equal(quantityIssue(0, true), "Enter a quantity above 0.");
    assert.equal(quantityIssue(0, true, { allowZero: true }), null);
    assert.equal(quantityIssue(Number.NaN, true), "Enter a quantity.");
  });
});
