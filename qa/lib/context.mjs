// Shared set-up for every flow script: the seed ids and signed-in sessions.
import { readFileSync } from "node:fs";
import { Session } from "./api.mjs";

export const seed = JSON.parse(readFileSync(new URL("../results/seed.json", import.meta.url), "utf8"));

export async function signedIn(role = "owner") {
  const user = seed.users[role];
  const s = new Session(role);
  await s.signIn(user.email, user.password);
  return s;
}

/** A tiny result recorder: each step is PASS, BUG or INFO, with what was expected and seen. */
export class Results {
  constructor(module) {
    this.module = module;
    this.items = [];
  }
  pass(id, what) {
    this.items.push({ id, verdict: "PASS", what });
    console.log(`PASS ${id} ${what}`);
  }
  bug(id, what, expected, actual) {
    this.items.push({ id, verdict: "BUG", what, expected, actual });
    console.log(`BUG  ${id} ${what}\n     expected: ${expected}\n     actual:   ${actual}`);
  }
  info(id, what) {
    this.items.push({ id, verdict: "INFO", what });
    console.log(`INFO ${id} ${what}`);
  }
  /** Records PASS when equal, BUG otherwise. */
  eq(id, what, expected, actual) {
    const same = JSON.stringify(expected) === JSON.stringify(actual);
    if (same) this.pass(id, `${what} (${JSON.stringify(actual)})`);
    else this.bug(id, what, JSON.stringify(expected), JSON.stringify(actual));
    return same;
  }
}
