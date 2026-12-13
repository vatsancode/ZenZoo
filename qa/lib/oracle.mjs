// An independent bill calculator written from the documented rules (docs/gst-plan.md and the
// pricing package's own documented contract), used to check what the server says a bill comes to.
//   - gross = quantity x price, to the paisa
//   - line discount (amount or %) taken off the gross, never more than it
//   - bill discount taken off what is left, spread over the lines in proportion (largest remainder)
//   - GST per line on what is left after both discounts; CGST = half, rounded half-up; SGST equal
//   - "added on top": the customer pays net + GST; "included": the customer pays net, GST is inside
// Works in whole paise with BigInt so nothing drifts.

export const P = (rupees) => Math.round(Number(rupees) * 100);

function halfUpDiv(a, b) {
  // a, b BigInt, a >= 0, b > 0: a / b rounded half-up.
  return (2n * a + b) / (2n * b);
}

function discountOf(base, d) {
  if (!d || base <= 0) return 0;
  let raw;
  if (d.type === "percent") {
    const bp = BigInt(Math.round(Math.min(Math.max(Number(d.value), 0), 100) * 100));
    raw = Number(halfUpDiv(BigInt(base) * bp, 10000n));
  } else {
    raw = Math.max(P(d.value), 0);
  }
  return Math.min(raw, base);
}

function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (total <= 0 || sum <= 0) return weights.map(() => 0);
  const parts = weights.map((w, i) => {
    const prod = BigInt(total) * BigInt(w);
    return { i, share: Number(prod / BigInt(sum)), rem: prod % BigInt(sum) };
  });
  let left = total - parts.reduce((a, p) => a + p.share, 0);
  const shares = parts.map((p) => p.share);
  const order = [...parts].sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  for (const p of order) {
    if (left <= 0) break;
    if (weights[p.i] === 0) continue;
    shares[p.i] += 1;
    left -= 1;
  }
  return shares;
}

/**
 * lines: [{ price (rupees), quantity, rate (percent) | null when GST is off, included, discount? }]
 * billDiscount: { type, value } | undefined
 */
export function priceBill(lines, billDiscount) {
  const first = lines.map((l) => {
    const gross = Math.round((Math.round(l.quantity * 1000) * P(l.price)) / 1000);
    const lineDiscount = discountOf(gross, l.discount);
    return { gross, lineDiscount, after: gross - lineDiscount };
  });
  const subtotal = first.reduce((a, l) => a + l.gross, 0);
  const lineDiscounts = first.reduce((a, l) => a + l.lineDiscount, 0);
  const billDisc = discountOf(subtotal - lineDiscounts, billDiscount);
  const shares = allocate(billDisc, first.map((l) => l.after));
  const out = first.map((l, i) => {
    const line = lines[i];
    const net = l.gross - l.lineDiscount - shares[i];
    let tax = 0;
    if (line.rate !== null && line.rate !== undefined) {
      const r = BigInt(Math.round(line.rate * 100));
      const denom = 2n * (10000n + (line.included ? r : 0n));
      tax = Number(halfUpDiv(BigInt(net) * r, denom)) * 2;
    }
    const payable = line.rate !== null && line.rate !== undefined && !line.included ? net + tax : net;
    return { gross: l.gross, lineDiscount: l.lineDiscount, billShare: shares[i], net, tax, payable };
  });
  return {
    lines: out,
    subtotal,
    lineDiscounts,
    billDiscount: billDisc,
    tax: out.reduce((a, l) => a + l.tax, 0),
    total: out.reduce((a, l) => a + l.payable, 0),
  };
}

/** Deterministic pseudo-random numbers, so a failing combination can be re-run exactly. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
