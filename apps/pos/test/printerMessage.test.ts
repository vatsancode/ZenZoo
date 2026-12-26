import assert from "node:assert/strict";
import { test } from "node:test";
import { reasonOf } from "../services/printer";

test("the cashier sees the printer's reason, not the code that failed", () => {
  const expo =
    "Call to function 'ZenzooDevices.send' has been rejected.\n→ Caused by: The USB printer isn't plugged in.";
  assert.equal(reasonOf(new Error(expo)), "The USB printer isn't plugged in.");
  assert.equal(reasonOf(new Error("Bluetooth is off.")), "Bluetooth is off.");
  assert.match(reasonOf(new Error("")), /didn't answer/);
});
