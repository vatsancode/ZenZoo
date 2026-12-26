import assert from "node:assert/strict";
import { test } from "node:test";
import { CLEAR_AFTER_MS, isOpen, kitchenStatus, type OrderTimes } from "./status";

const now = new Date("2026-12-26T12:00:00Z");
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
const waiting = { startedAt: null, doneAt: null, cancelledAt: null, servedAt: null };
const cooking = { ...waiting, startedAt: ago(5) };
const done = (minutes: number) => ({ ...cooking, doneAt: ago(minutes) });
const served = (minutes: number) => ({ ...done(minutes), servedAt: ago(minutes) });
const cancelled = (minutes: number) => ({ ...cooking, cancelledAt: ago(minutes) });
const order = (over: Partial<OrderTimes>): OrderTimes => ({
  createdAt: ago(60),
  servedAt: null,
  paidAt: null,
  items: [waiting, waiting],
  ...over,
});

test("the status follows the order's times", () => {
  assert.equal(kitchenStatus(order({})), "new");
  assert.equal(kitchenStatus(order({ items: [cooking, waiting] })), "preparing");
  assert.equal(kitchenStatus(order({ items: [done(1), waiting] })), "preparing");
  assert.equal(kitchenStatus(order({ items: [waiting, cancelled(1)] })), "new");
  assert.equal(kitchenStatus(order({ items: [done(1), done(2)] })), "ready");
  assert.equal(kitchenStatus(order({ items: [done(1), cancelled(2)] })), "ready");
  assert.equal(kitchenStatus(order({ items: [cancelled(1), cancelled(2)] })), "cancelled");
  assert.equal(kitchenStatus(order({ servedAt: ago(1) })), "served");
  assert.equal(kitchenStatus(order({ items: [served(1), cooking] })), "preparing");
  assert.equal(kitchenStatus(order({ items: [served(1), done(1)] })), "ready");
  assert.equal(kitchenStatus(order({ items: [served(1), served(2)] })), "served");
  assert.equal(kitchenStatus(order({ items: [served(1), cancelled(2)] })), "served");
});

test("a forgotten order clears 30 minutes after it is both ready and paid", () => {
  assert.equal(CLEAR_AFTER_MS, 30 * 60_000);
  const items = [done(31), done(40)];
  assert.equal(isOpen(order({ items }), "till", now), true, "ready, not paid");
  assert.equal(isOpen(order({ paidAt: ago(50) }), "till", now), true, "paid, not ready");
  assert.equal(isOpen(order({ items, paidAt: ago(29) }), "till", now), true, "paid just now");
  assert.equal(isOpen(order({ items, paidAt: ago(50) }), "till", now), false);
  assert.equal(isOpen(order({ items, paidAt: ago(50) }), "kitchen", now), false);
  assert.equal(
    isOpen(order({ items: [done(50), cancelled(5)], paidAt: ago(50) }), "till", now),
    true,
    "became ready when its last item was cancelled",
  );
});

test("a cancelled order stays on the kitchen screen for 10 minutes", () => {
  assert.equal(isOpen(order({ items: [cancelled(9)] }), "kitchen", now), true);
  assert.equal(isOpen(order({ items: [cancelled(11)] }), "kitchen", now), false);
  assert.equal(isOpen(order({ items: [cancelled(1)] }), "till", now), false);
});

test("no order stays open for more than a day", () => {
  assert.equal(isOpen(order({ createdAt: ago(23 * 60) }), "kitchen", now), true);
  assert.equal(isOpen(order({ createdAt: ago(25 * 60) }), "kitchen", now), false);
});
