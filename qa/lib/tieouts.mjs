// Tie-out checks: numbers that must agree across modules (qa/business-flows.md section 3).
// Each check recomputes a figure from the underlying events and compares it with what the system
// stores. Read-only. Returns [{ id, name, ok, problems: [...] }].
import { rows, q } from "./db.mjs";

const money = (n) => Math.round(Number(n) * 100);
const qty = (n) => Math.round(Number(n) * 1000);

function check(id, name, problems) {
  return { id, name, ok: problems.length === 0, problems };
}

/** T1: each batch's available quantity = its stock movements added up; never below zero. */
export function t1Stock(tenantId) {
  const bad = rows(`
    SELECT b.id, b.store_id, v.sku, b.received_quantity, b.available_quantity,
           coalesce(sum(stock_movement_sign(m.movement_type) * m.quantity), 0) AS from_movements
      FROM inventory_batches b
      JOIN variants v ON v.id = b.variant_id
      LEFT JOIN stock_movements m ON m.batch_id = b.id
     WHERE b.tenant_id = ${q(tenantId)}
     GROUP BY b.id, v.sku
    HAVING b.available_quantity <> coalesce(sum(stock_movement_sign(m.movement_type) * m.quantity), 0)
        OR b.available_quantity < 0`);
  return check("T1", "Stock on hand = stock movements", bad.map((r) => `${r.sku} batch ${r.id}: stored ${r.available_quantity}, movements ${r.from_movements}`));
}

/**
 * T2: each account's stored balance = opening balance + every money event that touches it,
 * recomputed from the source records (sales, refunds, cancels, customer payments, purchase
 * payments, paid expenses, transfers), and = the sum of its ledger rows.
 */
export function t2Accounts(tenantId) {
  const t = q(tenantId);
  const accounts = rows(`
    SELECT a.id, a.name, a.code, a.balance, a.opening_balance,
      (SELECT coalesce(sum(l.amount), 0) FROM account_ledger l WHERE l.account_id = a.id) AS ledger_sum,
      (SELECT l.balance_after FROM account_ledger l WHERE l.account_id = a.id ORDER BY l.created_at DESC, l.id DESC LIMIT 1) AS last_after,
      (SELECT coalesce(sum(p.amount), 0) FROM sale_payments p JOIN sales s ON s.id = p.sale_id
        WHERE p.payment_account_id = a.id AND s.status = 'completed') AS sales_in,
      (SELECT coalesce(sum(r.refund_amount), 0) FROM sale_returns r
        WHERE r.refund_account_id = a.id AND r.status = 'completed' AND r.refund_mode = 'money') AS refunds_out,
      (SELECT coalesce(sum(-c.amount), 0) FROM customer_credit_ledger c
        WHERE c.payment_account_id = a.id) AS customer_payments_in,
      (SELECT coalesce(sum(pp.amount), 0) FROM purchase_payments pp WHERE pp.payment_account_id = a.id) AS purchase_out,
      (SELECT coalesce(sum(e.total), 0) FROM expenses e WHERE e.payment_account_id = a.id AND e.status = 'paid') AS expenses_out,
      (SELECT coalesce(sum(x.amount), 0) FROM account_transfers x WHERE x.to_account_id = a.id) AS transfers_in,
      (SELECT coalesce(sum(x.amount), 0) FROM account_transfers x WHERE x.from_account_id = a.id) AS transfers_out,
      (SELECT coalesce(sum(x.amount), 0) FROM account_deposits x WHERE x.account_id = a.id) AS money_added
      FROM payment_accounts a WHERE a.tenant_id = ${t}`);
  const problems = [];
  for (const a of accounts) {
    const expected =
      money(a.opening_balance) + money(a.sales_in) - money(a.refunds_out) + money(a.customer_payments_in) -
      money(a.purchase_out) - money(a.expenses_out) + money(a.transfers_in) - money(a.transfers_out) + money(a.money_added);
    if (expected !== money(a.balance))
      problems.push(`${a.name}: stored ${a.balance}, recomputed from events ${(expected / 100).toFixed(2)}`);
    if (money(a.ledger_sum) !== money(a.balance))
      problems.push(`${a.name}: stored ${a.balance}, ledger rows add to ${a.ledger_sum}`);
    if (a.last_after !== null && money(a.last_after) !== money(a.balance))
      problems.push(`${a.name}: stored ${a.balance}, last ledger row says ${a.last_after}`);
  }
  return check("T2", "Account balance = its events = its ledger", problems);
}

/** T5: a completed sale's lines add to its total, and its payments add to its total. */
export function t5Sales(tenantId) {
  const bad = rows(`
    SELECT s.id, s.sale_number, s.total_amount,
      (SELECT coalesce(sum(i.line_total), 0) FROM sale_items i WHERE i.sale_id = s.id) AS lines,
      (SELECT coalesce(sum(p.amount), 0) FROM sale_payments p WHERE p.sale_id = s.id) AS paid,
      (SELECT coalesce(sum(i.tax_amount), 0) FROM sale_items i WHERE i.sale_id = s.id) AS line_tax,
      s.tax_amount
      FROM sales s WHERE s.tenant_id = ${q(tenantId)} AND s.status IN ('completed', 'voided')`);
  const problems = [];
  for (const s of bad) {
    if (money(s.lines) !== money(s.total_amount)) problems.push(`${s.sale_number}: total ${s.total_amount}, lines add to ${s.lines}`);
    if (money(s.paid) !== money(s.total_amount)) problems.push(`${s.sale_number}: total ${s.total_amount}, payments add to ${s.paid}`);
    if (money(s.line_tax) !== money(s.tax_amount)) problems.push(`${s.sale_number}: tax ${s.tax_amount}, line taxes add to ${s.line_tax}`);
  }
  return check("T5", "Sale total = lines = payments", problems);
}

/** T6: every sold unit came out of a batch or is recorded as owed. */
export function t6SaleBatches(tenantId) {
  const bad = rows(`
    SELECT s.sale_number, v.sku, i.quantity,
      (SELECT coalesce(sum(b.quantity), 0) FROM sale_item_batches b WHERE b.sale_item_id = i.id) AS from_batches,
      (SELECT coalesce(sum(f.quantity - f.filled_quantity), 0) FROM sale_item_shortfalls f WHERE f.sale_item_id = i.id AND f.closed_at IS NULL) AS owed,
      (SELECT count(*) FROM sale_item_shortfalls f WHERE f.sale_item_id = i.id) AS has_shortfall
      FROM sale_items i JOIN sales s ON s.id = i.sale_id JOIN variants v ON v.id = i.variant_id
      JOIN sellables sl ON sl.id = v.sellable_id
     WHERE i.tenant_id = ${q(tenantId)} AND s.status = 'completed' AND sl.kind = 'product'`);
  const problems = [];
  for (const r of bad) {
    if (Number(r.has_shortfall) > 0) {
      if (qty(r.from_batches) + qty(r.owed) > qty(r.quantity))
        problems.push(`${r.sale_number} ${r.sku}: sold ${r.quantity}, batches ${r.from_batches} + owed ${r.owed}`);
    } else if (qty(r.from_batches) !== qty(r.quantity)) {
      problems.push(`${r.sale_number} ${r.sku}: sold ${r.quantity}, taken from batches ${r.from_batches}`);
    }
  }
  return check("T6", "Sold units = units taken from batches (+ owed)", problems);
}

/** T4: customer balance shown by the API = sum of the customer's ledger. */
export async function t4Customers(session, tenantId, customerIds) {
  const problems = [];
  for (const id of customerIds) {
    const ledger = rows(`SELECT coalesce(sum(amount), 0) AS s FROM customer_credit_ledger WHERE customer_id = ${q(id)}`)[0].s;
    const shown = await session.get(`/customers/${id}`);
    const balance = shown.balance ?? shown.customer?.balance;
    if (balance === undefined) problems.push(`customer ${id}: API shows no balance field (${Object.keys(shown).join(",")})`);
    else if (money(balance) !== money(ledger)) problems.push(`${shown.name ?? id}: API ${balance}, ledger ${ledger}`);
  }
  return check("T4", "Customer balance = customer ledger", problems);
}

/** All database-only tie-outs at once. */
export function databaseTieouts(tenantId) {
  return [t1Stock(tenantId), t2Accounts(tenantId), t5Sales(tenantId), t6SaleBatches(tenantId)];
}

export function printTieouts(results) {
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"} ${r.id} ${r.name}`);
    for (const p of r.problems) console.log(`     - ${p}`);
  }
}
