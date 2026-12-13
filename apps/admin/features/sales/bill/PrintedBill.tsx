"use client";

import { fontFamily, lightColors } from "@zenzoo/design-tokens";
import { billMoney, type Bill, type BillPaper, type BillTaxRow } from "@zenzoo/pricing";
import type { CSSProperties } from "react";

// A printed bill is paper, not screen: it is always dark ink on white whatever the app's theme, so
// it reads the light palette directly, and it is sized in millimetres and points, the units the
// paper and printer work in, rather than the screen's spacing and type scale.
const ink = lightColors.ink;
const muted = lightColors.inkMuted;
const rule = `0.3mm solid ${ink}`;
const faintRule = `0.2mm dashed ${muted}`;

/** The printable width inside each paper's margins. */
const PAGE: Record<BillPaper, { page: string; width: string; font: string; small: string }> = {
  a4: { page: "A4", width: "186mm", font: "10pt", small: "8.5pt" },
  roll80: { page: "80mm auto", width: "72mm", font: "9pt", small: "7.5pt" },
  roll58: { page: "58mm auto", width: "48mm", font: "8pt", small: "6.5pt" },
};

const right: CSSProperties = { textAlign: "right", fontVariantNumeric: "tabular-nums" };

function quantity(value: number, unit: string): string {
  return `${Number(value.toFixed(3))} ${unit}`;
}

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const rate = (value: number) => `${Number(value.toFixed(2))}%`;

interface PrintedBillProps {
  bill: Bill;
  paper: BillPaper;
}

/** The bill laid out for its paper. Print rules (page size, margins) come with it. */
export default function PrintedBill({ bill, paper }: PrintedBillProps) {
  const size = PAGE[paper];
  return (
    <>
      <style>{`
        @page { size: ${size.page}; margin: ${paper === "a4" ? "12mm" : "4mm"}; }
        @media print {
          html, body { background: ${lightColors.surfaceRaised} !important; margin: 0; }
        }
      `}</style>
      <article
        style={{
          width: size.width,
          margin: "0 auto",
          color: ink,
          backgroundColor: lightColors.surfaceRaised,
          fontFamily: fontFamily.sans,
          fontSize: size.font,
          lineHeight: 1.35,
        }}
      >
        {paper === "a4" ? (
          <A4Bill bill={bill} small={size.small} />
        ) : (
          <RollBill bill={bill} small={size.small} />
        )}
      </article>
    </>
  );
}

function Mark({ bill }: { bill: Bill }) {
  if (!bill.mark) return null;
  return (
    <div
      style={{
        textAlign: "center",
        fontWeight: 800,
        letterSpacing: "0.2em",
        border: rule,
        padding: "1mm",
        marginBottom: "2mm",
      }}
    >
      {bill.mark}
    </div>
  );
}

function Rows({ rows, total }: { rows: { label: string; amount: number }[]; total?: number }) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse" }}>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <td>{row.label}</td>
            <td style={right}>{billMoney(row.amount)}</td>
          </tr>
        ))}
        {total !== undefined ? (
          <tr style={{ fontWeight: 800 }}>
            <td style={{ borderTop: rule, paddingTop: "1mm" }}>TOTAL</td>
            <td style={{ ...right, borderTop: rule, paddingTop: "1mm" }}>
              {"₹"} {billMoney(total)}
            </td>
          </tr>
        ) : null}
      </tbody>
    </table>
  );
}

function TaxTable({
  rows,
  included,
  small,
}: {
  rows: BillTaxRow[];
  included: boolean;
  small: string;
}) {
  if (rows.length === 0) return null;
  const cell: CSSProperties = { ...right, padding: "0.5mm 0 0.5mm 2mm" };
  return (
    <div style={{ fontSize: small, marginTop: "3mm" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ borderBottom: faintRule }}>
            <th style={{ textAlign: "left", fontWeight: 600 }}>GST</th>
            <th style={{ ...cell, fontWeight: 600 }}>Taxable</th>
            <th style={{ ...cell, fontWeight: 600 }}>CGST</th>
            <th style={{ ...cell, fontWeight: 600 }}>SGST</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.rate}>
              <td>{rate(row.rate)}</td>
              <td style={cell}>{billMoney(row.taxable)}</td>
              <td style={cell}>{billMoney(row.cgst)}</td>
              <td style={cell}>{billMoney(row.sgst)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {included ? (
        <div style={{ color: muted, marginTop: "1mm" }}>
          GST marked &quot;incl.&quot; is inside the price.
        </div>
      ) : null}
    </div>
  );
}

/** A receipt roll: everything in one narrow column. */
function RollBill({ bill, small }: { bill: Bill; small: string }) {
  return (
    <>
      <Mark bill={bill} />
      <header style={{ textAlign: "center", marginBottom: "3mm" }}>
        {bill.title ? <div style={{ fontWeight: 700 }}>{bill.title}</div> : null}
        <div style={{ fontWeight: 800, fontSize: "1.2em" }}>{bill.heading}</div>
        {bill.address ? <div>{bill.address}</div> : null}
        {bill.contact.map((line) => (
          <div key={line}>{line}</div>
        ))}
        {bill.gstin ? <div>GSTIN {bill.gstin}</div> : null}
      </header>

      <div style={{ display: "flex", justifyContent: "space-between", gap: "2mm" }}>
        <span>Bill {bill.number}</span>
        <span>{when(bill.soldAt)}</span>
      </div>
      <div style={{ paddingBottom: "1.5mm", borderBottom: faintRule }}>
        Customer: {bill.customerName}
      </div>

      <div style={{ padding: "1.5mm 0", borderBottom: faintRule }}>
        {bill.lines.map((line, index) => (
          <div key={index} style={{ marginBottom: "1.2mm" }}>
            <div style={{ fontWeight: 600 }}>{line.name}</div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "2mm" }}>
              <span>
                {quantity(line.quantity, line.unit)} x {billMoney(line.rate)}
              </span>
              <span style={right}>{billMoney(line.amount)}</span>
            </div>
            {line.detail ? (
              <div style={{ fontSize: small, color: muted }}>{line.detail}</div>
            ) : null}
          </div>
        ))}
      </div>

      <div style={{ paddingTop: "1.5mm" }}>
        <Rows rows={bill.totals} total={bill.total} />
      </div>

      <TaxTable rows={bill.taxTable} included={bill.taxIncluded} small={small} />

      {bill.payments.length > 0 ? (
        <div style={{ marginTop: "3mm", paddingTop: "1.5mm", borderTop: faintRule }}>
          <Rows rows={bill.payments} />
        </div>
      ) : null}

      <div style={{ textAlign: "center", marginTop: "4mm" }}>Thank you! Visit again.</div>
    </>
  );
}

/** A full-page invoice: the same parts, laid out across an A4 sheet. */
function A4Bill({ bill, small }: { bill: Bill; small: string }) {
  const head: CSSProperties = {
    textAlign: "left",
    fontWeight: 600,
    padding: "1.5mm 2mm",
    borderBottom: rule,
  };
  const cell: CSSProperties = { padding: "1.5mm 2mm", verticalAlign: "top" };
  return (
    <>
      <Mark bill={bill} />
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: "10mm",
          paddingBottom: "4mm",
          borderBottom: rule,
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: "1.6em" }}>{bill.heading}</div>
          {bill.address ? <div>{bill.address}</div> : null}
          {bill.contact.map((line) => (
            <div key={line}>{line}</div>
          ))}
          {bill.gstin ? <div style={{ fontWeight: 600 }}>GSTIN {bill.gstin}</div> : null}
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ fontWeight: 800, fontSize: "1.3em" }}>{bill.title ?? "BILL"}</div>
          <div>No. {bill.number}</div>
          <div>{when(bill.soldAt)}</div>
        </div>
      </header>

      <div style={{ padding: "3mm 0" }}>
        <span style={{ color: muted }}>Bill to </span>
        <span style={{ fontWeight: 600 }}>{bill.customerName}</span>
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ ...head, width: "8mm" }}>#</th>
            <th style={head}>Item</th>
            <th style={{ ...head, ...right }}>Qty</th>
            <th style={{ ...head, ...right }}>Rate</th>
            <th style={{ ...head, ...right }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {bill.lines.map((line, index) => (
            <tr key={index} style={{ borderBottom: faintRule }}>
              <td style={cell}>{index + 1}</td>
              <td style={cell}>
                <div>{line.name}</div>
                {line.detail ? (
                  <div style={{ fontSize: small, color: muted }}>{line.detail}</div>
                ) : null}
              </td>
              <td style={{ ...cell, ...right }}>{quantity(line.quantity, line.unit)}</td>
              <td style={{ ...cell, ...right }}>{billMoney(line.rate)}</td>
              <td style={{ ...cell, ...right }}>{billMoney(line.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div
        style={{ display: "flex", justifyContent: "space-between", gap: "10mm", marginTop: "4mm" }}
      >
        <div style={{ flex: 1 }}>
          <TaxTable rows={bill.taxTable} included={bill.taxIncluded} small={small} />
          {bill.payments.length > 0 ? (
            <div style={{ marginTop: "3mm", maxWidth: "70mm" }}>
              <div style={{ fontWeight: 600 }}>Paid</div>
              <Rows rows={bill.payments} />
            </div>
          ) : null}
        </div>
        <div style={{ width: "70mm" }}>
          <Rows rows={bill.totals} total={bill.total} />
        </div>
      </div>

      <div style={{ textAlign: "center", marginTop: "10mm", color: muted }}>
        Thank you for your business.
      </div>
    </>
  );
}
