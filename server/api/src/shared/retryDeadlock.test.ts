import assert from "node:assert/strict";
import { test } from "node:test";
import { retryDeadlock } from "./retryDeadlock";

const deadlock = () => new Error('PostgresError { code: "40P01", message: "deadlock detected" }');

/** Fails with `error` the first `times` runs, then answers "saved". */
function failing(times: number, error: () => Error) {
  const calls = { count: 0 };
  const run = async () => {
    calls.count += 1;
    if (calls.count <= times) throw error();
    return "saved";
  };
  return { calls, run };
}

test("runs again after a deadlock", async () => {
  for (const error of [
    deadlock,
    () => Object.assign(new Error("write conflict"), { code: "P2034" }),
    () => Object.assign(new Error("raw query failed"), { code: "P2010", meta: { code: "40P01" } }),
  ]) {
    const { calls, run } = failing(2, error);
    assert.equal(await retryDeadlock(run), "saved");
    assert.equal(calls.count, 3);
  }
});

test("gives up after four tries", async () => {
  const { calls, run } = failing(9, deadlock);
  await assert.rejects(retryDeadlock(run), /deadlock detected/);
  assert.equal(calls.count, 4);
});

test("never repeats any other error", async () => {
  const { calls, run } = failing(1, () => new Error("Only 2 of Milk left."));
  await assert.rejects(retryDeadlock(run), /Only 2 of Milk left/);
  assert.equal(calls.count, 1);
});
