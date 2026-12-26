// M16: three table tablets and two tills, each running the app's own code, on a bad connection and
// killed at random. However it goes, every bill must be paid once, with the right dishes.
// Needs Node 22 (node:sqlite) for the tablets: M16_NODE says where it is, if it isn't this one.
import { fork } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { API_URL, newId } from "../lib/api.mjs";
import { seed, signedIn, Results } from "../lib/context.mjs";
import { one, q } from "../lib/db.mjs";

const RUN_MS = Number(process.env.M16_SECONDS ?? 25) * 1000;
const pos = resolve(import.meta.dirname ?? new URL(".", import.meta.url).pathname.replace(/^\/(\w:)/, "$1"), "../../apps/pos");
const r = new Results("M16 table tablets");
const owner = await signedIn("owner");
// Not the main store: M15 leaves bills there that only its own tills can finish.
const storeId = seed.stores.branch;
await owner.put(`/stores/${storeId}/kitchen`, { enabled: true });
const folder = mkdtempSync(join(tmpdir(), "zenzoo-m16-"));
const run = newId().slice(-6);

const maybe = new Map(); // bill -> dishes that may be on it
const sure = new Map(); // bill -> dishes that must be, unless taken off
const removed = new Set();
const problems = [];
let kills = 0;

async function tablet(name, type) {
  const dev = await owner.post("/pos-devices", { storeId, name: `${name} ${run}`, type });
  const res = await fetch(`${API_URL}/pos/pair`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: dev.pairingCode, deviceKey: `m16-${newId()}`, supports: ["table"] }),
  });
  const { accessToken: token } = await res.json();
  const till = { deviceId: dev.id, tillName: name, storeId, storeName: "Main", type };
  const file = join(folder, `${name}.db`);
  const it = { id: dev.id, name, file, finished: false, state: null, child: null };
  const start = () => {
    const child = fork(join(pos, "test/tables/tablet.ts"), [JSON.stringify({ file, token, till })], {
      cwd: pos,
      execPath: process.env.M16_NODE ?? process.execPath,
      execArgv: ["--no-warnings", "--import", pathToFileURL(createRequire(join(pos, "package.json")).resolve("tsx")).href],
      env: { ...process.env, EXPO_PUBLIC_API_URL: API_URL, TSX_TSCONFIG_PATH: join(pos, "test/tsconfig.json") },
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    });
    let said = "";
    child.stderr.on("data", (text) => (said = (said + text).slice(-1500)));
    it.child = child;
    child.on("message", (m) => {
      const note = (map) => map.set(m.billId, (map.get(m.billId) ?? new Set()).add(m.lineId));
      if (m.what === "adding") note(maybe);
      if (m.what === "added") note(sure);
      if (m.what === "removing") removed.add(m.lineId);
      if (m.what === "problem") problems.push(m.event);
      if (m.what === "left") it.state = m;
      if (m.what === "finished") it.finished = true;
    });
    child.on("exit", (code) => {
      if (!code) return;
      console.log(`${name} stopped by itself: ${said}`);
      process.exit(1);
    });
  };
  start();
  it.kill = () =>
    new Promise((gone) => {
      it.child.once("exit", gone);
      it.child.kill("SIGKILL");
    }).then(start);
  return it;
}

const tablets = await Promise.all([
  tablet("T1", "table"),
  tablet("T2", "table"),
  tablet("T3", "table"),
  tablet("C1", "till"),
  tablet("C2", "till"),
]);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const end = Date.now() + RUN_MS;
while (Date.now() < end) {
  await wait(1500);
  // The last ones to be killed still have to come back up.
  if (Date.now() > end - 1500) break;
  await tablets[Math.floor(Math.random() * tablets.length)].kill();
  kills += 1;
}
// The internet is back and everyone finishes what is open.
await wait(3000);
const last = Date.now() + 40_000;
while (Date.now() < last && !tablets.every((it) => it.finished)) {
  // Again and again: one that is still starting doesn't hear it.
  for (const it of tablets) if (it.child.connected) it.child.send("calm", () => {});
  await wait(500);
}
const unfinished = tablets.filter((it) => !it.finished).map((it) => [it.name, it.state]);
r.eq("M16-1", "every tablet ends with nothing left open or waiting", [], unfinished);
tablets.forEach((it) => it.child.kill());
await wait(300);

const { DatabaseSync } = await import("node:sqlite").catch(() => ({}));
const sales = [];
let queued = 0;
for (const { file } of tablets) {
  const db = new DatabaseSync(file);
  for (const row of db.prepare("SELECT payload FROM outbox").all()) sales.push(JSON.parse(row.payload));
  queued += db.prepare("SELECT count(*) AS n FROM kitchen_queue").get().n;
}
const paidTimes = new Map();
for (const sale of sales) paidTimes.set(sale.billId, (paidTimes.get(sale.billId) ?? 0) + 1);
r.eq("M16-2", "no bill was paid twice", [], [...paidTimes].filter(([, n]) => n > 1));
r.eq("M16-3", "every bill was paid", [], [...sure.keys()].filter((id) => !paidTimes.has(id)));
const wrong = sales.filter(({ billId, lineIds }) => {
  const must = [...(sure.get(billId) ?? [])].filter((id) => !removed.has(id));
  const may = maybe.get(billId) ?? new Set();
  return !must.every((id) => lineIds.includes(id)) || !lineIds.every((id) => may.has(id)) || new Set(lineIds).size !== lineIds.length;
});
r.eq("M16-4", "every bill was paid with its own dishes, none missing or doubled", [], wrong.map((s) => s.billId));
r.eq("M16-5", "nothing was left untold", 0, queued);
const ids = tablets.map((it) => q(it.id)).join(",");
const left = one(`SELECT count(*)::int AS n FROM table_bills WHERE table_device_id IN (${ids}) AND closed_at IS NULL`).n;
r.eq("M16-6", "the server has no bill left open", 0, left);
const twice = one(`SELECT count(*)::int AS n FROM (SELECT i.id FROM kitchen_order_items i JOIN kitchen_orders o ON o.id = i.order_id
  WHERE o.pos_device_id IN (${ids}) GROUP BY i.id HAVING count(*) > 1) d`).n;
r.eq("M16-7", "no dish went to the kitchen twice", 0, twice);
r.eq("M16-8", "no tablet reported a problem", [], problems);
console.log(`${sales.length} bills paid, ${kills} tablets killed, ${removed.size} dishes taken off, in ${folder}`);
r.eq("M16-9", "enough happened to mean something", true, sales.length > 15);
process.exit(r.items.some((i) => i.verdict === "BUG") ? 1 : 0);
