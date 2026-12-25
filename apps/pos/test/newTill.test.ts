import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { usePosBills } from "../features/billing/usePosBills";

test("a new till starts with one empty bill and no table orders", () => {
  let started: ReturnType<typeof usePosBills> | undefined;
  function Till() {
    started = usePosBills({ storeId: "store-1", bills: [], activeId: null }, () => {});
    return null;
  }
  renderToString(createElement(Till));

  assert.ok(started);
  assert.deepEqual(started.qrOrders, []);
  assert.equal(started.bills.length, 1);
  assert.deepEqual(started.active.lines, []);
});
