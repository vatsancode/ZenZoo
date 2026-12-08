import assert from "node:assert/strict";
import { test } from "node:test";
import { checkGst, gstState } from "./gst";

const full = { enabled: true, gstin: "33ABCDE1234F1Z7", businessName: "A", address: "B" };

test("good GSTINs pass", () => {
  assert.deepEqual(checkGst(full), {});
  assert.deepEqual(checkGst({ ...full, gstin: "27AAPFU0939F1ZV" }), {});
  assert.equal(gstState("33"), "Tamil Nadu");
});

test("bad GSTINs are refused", () => {
  for (const gstin of ["33ABCDE1234F1Z5", "33ABCDE1234F0Z7", "40ABCDE1234F1Z7", "33ABCDE1234"]) {
    assert.ok(checkGst({ ...full, gstin }).gstin, gstin);
  }
});

test("everything is needed while on, nothing while off", () => {
  const empty = { enabled: true, gstin: "", businessName: " ", address: "" };
  assert.deepEqual(Object.keys(checkGst(empty)), ["gstin", "businessName", "address"]);
  assert.deepEqual(checkGst({ ...empty, enabled: false }), {});
  assert.ok(checkGst({ ...empty, enabled: false, gstin: "123" }).gstin);
});
