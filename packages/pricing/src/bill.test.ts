import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billMoney, buildBill, isBillPaper, type BillSale } from "./bill";
import { priceCart, type PriceCartInput } from "./pricing";

/** A saved sale as the server would hold it, priced by the same maths the till uses. */
function saleOf(
  input: PriceCartInput,
  items: { name: string; unit?: string; hsnCode?: string }[],
  extra: Partial<BillSale> = {},
): BillSale {
  const cart = priceCart(input);
  return {
    number: "INV-0007",
    soldAt: "2026-12-11T11:12:00.000Z",
    storeName: "Sri Traders",
    customerName: "Walk-in customer",
    voided: false,
    lines: cart.lines.map((line, index) => ({
      name: items[index]!.name,
      quantity: input.lines[index]!.quantity,
      unit: items[index]!.unit ?? "pcs",
      unitPrice: input.lines[index]!.unitPrice,
      lineDiscount: line.lineDiscount,
      lineTotal: line.payable,
      tax: line.tax,
      gstRate: input.lines[index]!.gst?.rate ?? 0,
      gstIncluded: input.lines[index]!.gst?.included ?? false,
      hsnCode: items[index]!.hsnCode,
    })),
    subtotal: cart.subtotal,
    lineDiscounts: cart.lineDiscounts,
    billDiscount: cart.billDiscount,
    total: cart.total,
    payments: [{ name: "Cash", amount: cart.total }],
    creditUsed: 0,
    due: 0,
    ...extra,
  };
}

const gstSale = saleOf(
  {
    lines: [
      { unitPrice: 25000, quantity: 2, gst: { rate: 5, included: false } },
      { unitPrice: 30000, quantity: 1, gst: { rate: 18, included: true } },
    ],
    billDiscount: { type: "amount", paise: 4000 },
  },
  [
    { name: "Dog food 1kg", hsnCode: "2309" },
    { name: "Leash", hsnCode: "4201" },
  ],
  {
    gstin: "33ABCDE1234F1Z7",
    gstBusinessName: "Sri Traders Pvt Ltd",
    address: "12 Main Road, Chennai, Tamil Nadu 600001",
    phone: "9840012345",
    email: "shop@example.com",
  },
);

const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);

describe("a GST bill", () => {
  const bill = buildBill(gstSale);

  it("is a tax invoice under the GST name, with the saved address and GSTIN", () => {
    assert.equal(bill.title, "TAX INVOICE");
    assert.equal(bill.heading, "Sri Traders Pvt Ltd");
    assert.equal(bill.address, "12 Main Road, Chennai, Tamil Nadu 600001");
    assert.deepEqual(bill.contact, ["Phone 9840012345", "shop@example.com"]);
    assert.equal(bill.gstin, "33ABCDE1234F1Z7");
    assert.equal(bill.mark, null);
  });

  it("shows each line at its shelf price, with HSN and rate underneath", () => {
    assert.deepEqual(
      bill.lines.map((line) => [line.amount, line.detail]),
      [
        [50000, "HSN 2309  GST 5%"],
        [30000, "HSN 4201  GST 18% incl."],
      ],
    );
  });

  it("adds up: subtotal, less discount, plus GST added on top, is the total", () => {
    assert.equal(sum(bill.lines.map((line) => line.amount)), gstSale.subtotal);
    assert.equal(sum(bill.totals.map((row) => row.amount)), bill.total);
    assert.deepEqual(
      bill.totals.map((row) => row.label),
      ["Subtotal", "Discount", "CGST", "SGST"],
    );
  });

  it("has a tax table by rate whose GST is all the sale's GST, split in equal halves", () => {
    assert.deepEqual(
      bill.taxTable.map((row) => row.rate),
      [5, 18],
    );
    const tax = sum(gstSale.lines.map((line) => line.tax));
    assert.equal(sum(bill.taxTable.map((row) => row.cgst + row.sgst)), tax);
    for (const row of bill.taxTable) assert.equal(row.cgst, row.sgst);
    assert.equal(bill.taxIncluded, true);
  });

  it("is marked cancelled when the sale was", () => {
    assert.equal(buildBill({ ...gstSale, voided: true }).mark, "CANCELLED");
  });
});

describe("a bill without GST", () => {
  const sale = saleOf(
    { lines: [{ unitPrice: 12050, quantity: 1.5, discount: { type: "percent", percent: 10 } }] },
    [{ name: "Rice", unit: "kg" }],
    {
      address: "5 New Street, Chennai, Tamil Nadu 600040",
      payments: [{ name: "UPI", amount: 10000 }],
      due: 0,
    },
  );
  const bill = buildBill(sale);

  it("is headed with the store's name, with no GST parts", () => {
    assert.equal(bill.title, null);
    assert.equal(bill.heading, "Sri Traders");
    assert.equal(bill.gstin, null);
    assert.deepEqual(bill.taxTable, []);
    assert.equal(bill.taxIncluded, false);
  });

  it("shows the line's own discount under it, and still adds up", () => {
    assert.equal(bill.lines[0]!.detail, "Less 18.08");
    assert.equal(sum(bill.totals.map((row) => row.amount)), bill.total);
    assert.deepEqual(
      bill.totals.map((row) => row.label),
      ["Subtotal", "Discount"],
    );
  });

  it("prints no address on an older sale that kept none", () => {
    assert.equal(buildBill({ ...sale, address: null, phone: null }).address, null);
    assert.deepEqual(buildBill({ ...sale, address: null }).contact, []);
  });
});

describe("payments", () => {
  it("lists store credit and what is left to pay later after the money taken", () => {
    const bill = buildBill({
      ...gstSale,
      payments: [{ name: "Cash", amount: 50000 }],
      creditUsed: 10000,
      due: gstSale.total - 60000,
    });
    assert.deepEqual(
      bill.payments.map((row) => row.label),
      ["Cash", "Store credit", "To pay later"],
    );
    assert.equal(sum(bill.payments.map((row) => row.amount)), gstSale.total);
  });
});

describe("helpers", () => {
  it("writes money with Indian grouping and two decimals", () => {
    assert.equal(billMoney(12345650), "1,23,456.50");
    assert.equal(billMoney(5), "0.05");
    assert.equal(billMoney(-4000), "-40.00");
  });

  it("knows the three papers", () => {
    for (const paper of ["a4", "roll80", "roll58"]) assert.ok(isBillPaper(paper));
    assert.ok(!isBillPaper("letter"));
  });
});
