import assert from "node:assert/strict";
import { test } from "node:test";
import { storeCodeFromName, storeCodeProblem } from "./storeCode";

test("store code check: accepts lowercase letters, digits and dashes", () => {
  assert.equal(storeCodeProblem("anna-nagar-2"), null);
});

test("store code check: refuses capitals, spaces, a leading dash and symbols", () => {
  for (const bad of ["Anna", "anna nagar", "-anna", "anna_nagar", ""]) {
    assert.notEqual(storeCodeProblem(bad), null, bad);
  }
});

test("store code check: refuses more than 50 characters", () => {
  assert.notEqual(storeCodeProblem("a".repeat(51)), null);
  assert.equal(storeCodeProblem("a".repeat(50)), null);
});

test("store code: lower-cases and joins words with dashes", () => {
  assert.equal(storeCodeFromName("Anna Nagar Branch"), "anna-nagar-branch");
});

test("store code: drops symbols and trims stray dashes", () => {
  assert.equal(storeCodeFromName("  --ZenZoo (T. Nagar)!  "), "zenzoo-t-nagar");
});

test("store code: a name with no English letters falls back to store", () => {
  assert.equal(storeCodeFromName("அண்ணா நகர்"), "store");
});

test("store code: never longer than 50 characters and never ends in a dash", () => {
  const code = storeCodeFromName(`${"a".repeat(49)} b`);
  assert.ok(code.length <= 50);
  assert.ok(!code.endsWith("-"));
});
