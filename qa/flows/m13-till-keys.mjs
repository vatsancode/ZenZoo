// M13: a paired till swapping its sign-in keys. An old key that comes back is either the till's own
// delayed request or a stolen copy (docs/pos-crash-test-findings.md, problem 16): within a minute of
// the swap it is refused and nothing else happens, after that the till is switched off.
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { bulkWrite, one, q } from "../lib/db.mjs";

const r = new Results("M13 till keys");
const owner = await signedIn("owner");

const post = async (path, body) => {
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
async function pair(name) {
  const dev = await owner.post("/pos-devices", { storeId: seed.stores.main, name });
  const deviceKey = `qa-key-${newId().replace(/-/g, "")}`;
  return { id: dev.id, keys: (await post("/pos/pair", { code: dev.pairingCode, deviceKey })).body };
}
const swap = (keys) => post("/pos/token/refresh", { refreshToken: keys.refreshToken });
/** Any ordinary request: this is what marks a key as used. */
const use = async (keys) =>
  (
    await fetch(`${API_URL}/pos/till-pin`, {
      headers: { authorization: `Bearer ${keys.accessToken}` },
    })
  ).status;
const status = (till) => one(`SELECT status FROM pos_devices WHERE id = ${q(till.id)}`).status;
const minutePasses = (till) =>
  bulkWrite(
    `UPDATE pos_device_tokens SET created_at = created_at - interval '61 seconds',
       replaced_at = replaced_at - interval '61 seconds' WHERE device_id = ${q(till.id)}`,
  );

{
  const till = await pair("M13 delayed");
  const now = (await swap(till.keys)).body;
  await use(now);
  const late = await swap(till.keys);
  r.eq("M13-1a", "a delayed request with the old key is told to try later", 503, late.status);
  r.eq("M13-1b", "it is given no keys", undefined, late.body.refreshToken);
  r.eq("M13-1c", "the till stays paired", "active", status(till));
  r.eq("M13-1d", "the till's own key still works", 200, await use(now));
  const next = await swap(now);
  r.eq("M13-1e", "and can still be swapped", 200, next.status);

  await use(next.body);
  minutePasses(till);
  const stolen = await swap(till.keys);
  r.eq("M13-2a", "the old key a minute later is refused", 401, stolen.status);
  r.eq("M13-2b", "the till is switched off", "revoked", status(till));
  r.eq("M13-2c", "and its keys stop working", 401, await use(next.body));
}
{
  const till = await pair("M13 lost reply");
  await swap(till.keys); // the answer never reaches the till
  minutePasses(till);
  const again = await swap(till.keys);
  r.eq("M13-3a", "after a lost answer, however late, asking again works", 200, again.status);
  await use(again.body);
  // The minute counts from the newest swap, not the first one.
  r.eq(
    "M13-3b",
    "a delayed copy after that is told to try later",
    503,
    (await swap(till.keys)).status,
  );
  r.eq("M13-3c", "the till stays paired", "active", status(till));
}
process.exit(r.items.some((i) => i.verdict === "BUG") ? 1 : 0);
