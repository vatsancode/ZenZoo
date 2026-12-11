import assert from "node:assert/strict";
import { test } from "node:test";
import { buildGstReport, type ReportSale } from "./report";

const sale = (
  number: string,
  day: string,
  lines: ReportSale["lines"],
  returns: ReportSale["returns"] = [],
  inMonth = true,
): ReportSale => ({
  number,
  day,
  customer: "Walk-in",
  inMonth,
  lines,
  returns,
});

// The example month from the plan (docs/gst-chunks.md, chunk 13).
const december = [
  sale(
    "A-101",
    "2026-12-03",
    [{ id: "b", quantity: 1, total: 525000, tax: 25000, rate: 5, hsn: null }],
    [
      {
        number: "RET-001",
        day: "2026-12-20",
        inMonth: true,
        value: 525000,
        refund: 525000,
        items: [{ saleItemId: "b", quantity: 1 }],
      },
    ],
  ),
  sale("A-102", "2026-12-05", [
    { id: "m", quantity: 3, total: 18000, tax: 2746, rate: 18, hsn: null },
  ]),
  sale("A-103", "2026-12-08", [
    { id: "c", quantity: 1, total: 389400, tax: 59400, rate: 18, hsn: "8504" },
  ]),
  sale("A-104", "2026-12-09", [{ id: "x", quantity: 1, total: 4500, tax: 0, rate: 0, hsn: null }]),
];

test("the example month adds up", () => {
  const report = buildGstReport(december);
  assert.equal(report.taxable, 349754);
  assert.equal(report.tax, 62146);
  assert.deepEqual(
    report.rates.map((r) => [r.rate, r.soldTaxable, r.returnedTaxable, r.taxable, r.tax]),
    [
      [0, 4500, 0, 4500, 0],
      [5, 500000, 500000, 0, 0],
      [18, 345254, 0, 345254, 62146],
    ],
  );
  assert.deepEqual(
    report.hsn.map((r) => [r.hsn, r.quantity, r.taxable, r.tax]),
    [
      ["8504", 1, 330000, 59400],
      [null, 4, 19754, 2746],
    ],
  );
  assert.deepEqual(report.bills.map((b) => [b.number, b.taxable, b.tax, b.total]).at(-1), [
    "RET-001",
    -500000,
    -25000,
    -525000,
  ]);
});

test("a return counts in its own month, not the sale's", () => {
  const november = sale(
    "A-090",
    "2026-11-28",
    [{ id: "b", quantity: 1, total: 525000, tax: 25000, rate: 5, hsn: null }],
    [
      {
        number: "RET-002",
        day: "2026-12-03",
        inMonth: true,
        value: 525000,
        refund: 525000,
        items: [{ saleItemId: "b", quantity: 1 }],
      },
    ],
    false,
  );
  const report = buildGstReport([november]);
  assert.equal(report.tax, -25000);
  assert.deepEqual(
    report.bills.map((b) => b.number),
    ["RET-002"],
  );
});

test("a part refund gives back only its share of GST", () => {
  const report = buildGstReport([
    sale(
      "A-1",
      "2026-12-01",
      [{ id: "b", quantity: 1, total: 525000, tax: 25000, rate: 5, hsn: null }],
      [
        {
          number: "RET-1",
          day: "2026-12-02",
          inMonth: true,
          value: 525000,
          refund: 420000,
          items: [{ saleItemId: "b", quantity: 1 }],
        },
      ],
    ),
  ]);
  assert.equal(report.rates[0]!.returnedTax, 20000);
  assert.equal(report.rates[0]!.returnedTaxable, 400000);
  assert.equal(report.tax, 5000);
});
