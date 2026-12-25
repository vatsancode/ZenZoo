// M11: the till PIN on the server (docs/pos-step-f-logic.md): the wrong-PIN lock is counted in the
// database, before each PIN is checked, and a till can ask when the PIN was last set.
// To check that a lock survives a restart, restart the test API and run with --after-restart.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { bulkWrite, one, q } from "../lib/db.mjs";

const r = new Results("M11 till PIN");
const PIN = "4826";
const WRONG = "1111";
// Holds a test till's token, so it stays out of the repository.
const STATE = join(tmpdir(), "zenzoo-qa-m11.json");

const call = async (till, method, path, body) => {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${till.token}` },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json(), retry: res.headers.get("retry-after") };
};
const signIn = (till, pin) => call(till, "POST", "/pos/sign-in", { pin });
const tries = (till) =>
  one(
    `SELECT pin_wrong_tries n, pin_locked_until IS NOT NULL locked FROM pos_devices WHERE id = ${q(till.id)}`,
  );
const endLock = (till) =>
  bulkWrite(
    `UPDATE pos_devices SET pin_locked_until = now() - interval '1 second' WHERE id = ${q(till.id)}`,
  );

if (process.argv.includes("--after-restart")) {
  if (!existsSync(STATE)) throw new Error("Run without --after-restart first.");
  const till = JSON.parse(readFileSync(STATE, "utf8"));
  r.eq(
    "M11-R1",
    "a lock is still there after the API restarts",
    429,
    (await signIn(till, PIN)).status,
  );
  process.exit(r.items.some((i) => i.verdict === "BUG") ? 1 : 0);
}

const owner = await signedIn("owner");
async function pair(name) {
  const dev = await owner.post("/pos-devices", { storeId: seed.stores.main, name });
  const res = await fetch(`${API_URL}/pos/pair`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      code: dev.pairingCode,
      deviceKey: `qa-key-${newId().replace(/-/g, "")}`,
    }),
  });
  return { id: dev.id, token: (await res.json()).accessToken };
}
const setPin = (pin) => owner.raw("PUT", "/till-pin", { pin, password: seed.users.owner.password });

const till = await pair(`QA PIN ${Date.now()}`);
const other = await pair(`QA PIN other ${Date.now()}`);

const set = await setPin(PIN);
r.eq("M11-1", "the owner sets the till PIN", 200, set.status);

const good = await signIn(till, PIN);
r.eq("M11-2", "the right PIN signs in", 200, good.status);
const status = await call(till, "GET", "/pos/till-pin");
r.eq(
  "M11-3",
  "sign-in and the till-only read agree on when the PIN was set",
  good.body.pinSetAt,
  status.body.pinSetAt,
);
r.eq(
  "M11-4",
  "the till-only read says nothing but that date",
  ["pinSetAt"],
  Object.keys(status.body),
);
r.eq(
  "M11-5",
  "it needs a paired till",
  401,
  (await call({ token: "nope" }, "GET", "/pos/till-pin")).status,
);

const four = [];
for (let i = 0; i < 4; i += 1) four.push((await signIn(till, WRONG)).body.error);
r.eq(
  "M11-6",
  "wrong PINs count down",
  [
    "Wrong PIN. 4 tries left.",
    "Wrong PIN. 3 tries left.",
    "Wrong PIN. 2 tries left.",
    "Wrong PIN. 1 try left.",
  ],
  four,
);
r.eq("M11-7", "the right PIN on the last try signs in", 200, (await signIn(till, PIN)).status);
r.eq("M11-8", "and clears the count", { n: 0, locked: false }, tries(till));

const many = await Promise.all(Array.from({ length: 30 }, () => signIn(till, WRONG)));
r.eq(
  "M11-9",
  "of 30 wrong PINs sent at once only 4 are answered 'wrong'; the rest are locked out",
  4,
  many.filter((x) => x.status === 403).length,
);
const locked = await signIn(till, PIN);
r.eq("M11-10", "a locked till refuses the right PIN too", 429, locked.status);
r.eq(
  "M11-11",
  "and says how long to wait",
  true,
  Number(locked.retry) > 0 && Number(locked.retry) <= 60,
);
r.eq("M11-12", "another till isn't affected", 200, (await signIn(other, PIN)).status);

endLock(till);
r.eq(
  "M11-13",
  "after the lock the count starts again",
  "Wrong PIN. 4 tries left.",
  (await signIn(till, WRONG)).body.error,
);
r.eq("M11-14", "and the right PIN works", 200, (await signIn(till, PIN)).status);

await setPin("5937");
const changed = await call(till, "GET", "/pos/till-pin");
r.eq(
  "M11-15",
  "changing the PIN changes the date",
  true,
  changed.body.pinSetAt > good.body.pinSetAt,
);
r.eq("M11-16", "the old PIN is refused at once", 403, (await signIn(till, PIN)).status);
await setPin(PIN);

for (let i = 0; i < 5; i += 1) await signIn(other, WRONG);
r.eq("M11-17", "left locked for the restart check", true, tries(other).locked);
writeFileSync(STATE, JSON.stringify(other));

process.exit(r.items.some((i) => i.verdict === "BUG") ? 1 : 0);
