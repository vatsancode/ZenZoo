import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, mock, test } from "node:test";
import { signInWithPin } from "../features/staff-sign-in/staffService";
import { saveSession } from "../services/api/deviceSession";
import {
  getSignedInStaff,
  getTillSession,
  isPinNeeded,
  signOut,
} from "../services/api/tillSession";
import {
  contactSnapshot,
  resetContactForTests,
  updateContact,
} from "../services/connection/contact";
import { queueSummary, saveSaleOffline } from "../services/local-db/outbox";
import { prepareHistory } from "../services/local-db/salesHistory";
import { getDb } from "../services/local-db/database";
import { resetUploaderForTests, uploadNow } from "../services/sync/salesUpload";
import { keepSession, resetSessionKeeperForTests } from "../services/sync/sessionKeeper";
import { server } from "./server";
import { vault } from "./stubs/expo-secure-store";
import { useDatabaseFile } from "./stubs/expo-sqlite";

const HOUR = 3_600_000;
const file = join(mkdtempSync(join(tmpdir(), "zenzoo-till-")), "till.db");
useDatabaseFile(file);

// The clock only: real timers still run.
let now = Date.parse("2026-12-25T09:00:00Z");
mock.method(Date, "now", () => now);
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args: []) {
    if (args.length === 0) super(now);
    else super(...args);
  }
} as DateConstructor;
mock.method(globalThis, "setInterval", () => 0);

const settle = () => new Promise((resolve) => setTimeout(resolve, 300));

async function pair(storeId = "store-1") {
  await saveSession({
    till: { deviceId: "till-1", tillName: "Counter 1", storeId, storeName: "Main" },
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(now + HOUR).toISOString(),
  });
}

/** Closes and opens the app: memory is gone, the database file and secure storage stay. */
async function restartApp() {
  await settle();
  signOut();
  resetContactForTests();
  resetSessionKeeperForTests();
  resetUploaderForTests();
  await updateContact();
}

async function sell(): Promise<string> {
  const id = randomUUID();
  await saveSaleOffline({
    id,
    prefix: "T1",
    build: (receiptNumber) => ({
      id,
      storeId: "store-1",
      receiptNumber,
      soldAt: new Date().toISOString(),
      total: 5000,
    }),
  });
  return id;
}

const errorOf = async (pin: string) => {
  const result = await signInWithPin(pin);
  return result.ok ? null : result;
};

beforeEach(async () => {
  await settle();
  Object.assign(server, {
    online: true,
    failing: false,
    tillRefused: false,
    pin: "4826",
    pinSetAt: "2026-12-01T00:00:00.000Z",
    calls: [],
  });
  server.sales.clear();
  vault.clear();
  const db = await getDb();
  await db.execAsync(
    "DELETE FROM outbox; DELETE FROM local_sales; DELETE FROM meta WHERE key LIKE 'setting:%'",
  );
  await pair();
  await restartApp();
});

test("a till that never signed in online can't sign in offline", async () => {
  server.online = false;
  assert.match((await errorOf("4826"))!.error, /No internet\. Connect once/);
});

test("after one online sign-in the PIN works offline, even after a restart", async () => {
  assert.equal((await signInWithPin("4826")).ok, true);
  await restartApp();
  server.online = false;
  assert.equal((await errorOf("1111"))!.error, "Wrong PIN. 4 tries left.");
  assert.equal((await signInWithPin("4826")).ok, true);
  assert.equal(getSignedInStaff()?.id, "m1");
  assert.equal(getTillSession(), null);
});

test("the PIN is never saved as it was typed", async () => {
  await signInWithPin("4826");
  await settle();
  const saved =
    [...vault.values()].join() +
    JSON.stringify(await (await getDb()).getAllAsync("SELECT * FROM meta"));
  assert.ok(vault.has("zenzoo.pos.offlinePin"));
  assert.ok(!/"4826"|:4826[,}]/.test(saved));
});

test("a server in trouble counts as offline; a wrong PIN it refused does not", async () => {
  await signInWithPin("4826");
  await restartApp();
  server.failing = true;
  assert.equal((await signInWithPin("4826")).ok, true);
  server.failing = false;
  server.pin = "5937";
  assert.equal((await errorOf("4826"))!.error, "Wrong PIN. 4 tries left.");
});

test("wrong PINs offline lock the till for longer each time, and a restart doesn't help", async () => {
  await signInWithPin("4826");
  await restartApp();
  server.online = false;
  const lockAfterFive = async () => {
    for (let i = 0; i < 4; i += 1) assert.match((await errorOf("1111"))!.error, /Wrong PIN/);
    return (await errorOf("1111"))!.lockedSeconds;
  };
  assert.equal(await lockAfterFive(), 60);
  await restartApp();
  assert.equal((await errorOf("4826"))!.lockedSeconds, 60);
  now += 61_000;
  assert.equal(await lockAfterFive(), 300);
  now += 301_000;
  assert.equal(await lockAfterFive(), 900);
  now += 901_000;
  assert.equal(await lockAfterFive(), 900);
  now -= 30 * 24 * HOUR;
  assert.equal((await errorOf("4826"))!.lockedSeconds, 900, "a clock set back locks no longer");
  now += 901_000;
  assert.equal((await signInWithPin("4826")).ok, true);
});

test("offline for 24 hours warns, 72 hours stops sign-in, one answer puts it right", async () => {
  await signInWithPin("4826");
  await restartApp();
  server.online = false;
  now += 25 * HOUR;
  await updateContact();
  assert.equal(contactSnapshot().stage, "warn");
  assert.equal((await signInWithPin("4826")).ok, true);
  now += 48 * HOUR;
  await restartApp();
  assert.equal(contactSnapshot().stage, "stop");
  assert.match((await errorOf("4826"))!.error, /offline for 3 days/);
  now -= 60 * HOUR;
  assert.match(
    (await errorOf("4826"))!.error,
    /offline for 3 days/,
    "a clock set back doesn't help",
  );
  now += 60 * HOUR;
  server.online = true;
  assert.equal((await signInWithPin("4826")).ok, true);
  assert.equal(contactSnapshot().stage, "ok");
});

test("a bill open at hour 72 can still be paid and saved", async () => {
  await signInWithPin("4826");
  server.online = false;
  now += 80 * HOUR;
  await updateContact();
  assert.equal(contactSnapshot().stage, "stop");
  assert.ok(getSignedInStaff(), "still signed in, so the payment can finish");
  await sell();
  assert.equal((await queueSummary()).waiting, 1);
});

test("unsent sales survive months offline, restarts, clean-ups and pairing again, then upload once", async () => {
  await signInWithPin("4826");
  server.online = false;
  const ids: string[] = [];
  for (let i = 0; i < 45; i += 1) ids.push(await sell());

  for (let day = 0; day < 100; day += 10) {
    now += 10 * 24 * HOUR;
    await restartApp();
    await prepareHistory(); // the daily clean-up of old sales
    await uploadNow(); // fails: no internet
    assert.equal((await queueSummary()).waiting, 45);
  }

  // Back online, but the till's keys ran out long ago: it goes back to pairing.
  server.online = true;
  server.tillRefused = true;
  await uploadNow();
  assert.equal((await queueSummary()).waiting, 45, "losing the pairing loses no sale");

  // Paired to another store by mistake: nothing is sent as that store's.
  server.tillRefused = false;
  await pair("store-2");
  await uploadNow();
  assert.equal(server.sales.size, 0);
  assert.equal((await queueSummary()).waiting, 45);

  await pair("store-1");
  await uploadNow();
  assert.deepEqual([...server.sales.keys()].sort(), [...ids].sort(), "every sale, once each");
  assert.deepEqual(await queueSummary(), { waiting: 0, needsAttention: 0 });
});

test("a sale is on the disk, not only in memory, the moment it is saved", async () => {
  const id = await sell();
  const other = new DatabaseSync(file, { readOnly: true });
  assert.ok(other.prepare("SELECT 1 FROM outbox WHERE id = ?").get(id));
  other.close();
});

test("a person signed in offline gets a token quietly when the server is back", async () => {
  await signInWithPin("4826");
  await restartApp();
  server.online = false;
  await signInWithPin("4826");
  await keepSession();
  assert.equal(getTillSession(), null);
  server.online = true;
  await keepSession();
  assert.ok(getTillSession());
  now += 13 * HOUR;
  assert.equal(getTillSession(), null, "the token runs out after 12 hours");
  await keepSession();
  assert.ok(getTillSession(), "and is renewed");
});

test("a PIN changed in Admin: the old copy goes, the new PIN is asked for, selling isn't cut off", async () => {
  await signInWithPin("4826");
  await settle();
  server.pin = "5937";
  server.pinSetAt = "2026-12-26T00:00:00.000Z";
  await keepSession();
  assert.equal(isPinNeeded(), true);
  assert.ok(getSignedInStaff(), "the open bill can still be paid");
  assert.equal((await signInWithPin("5937")).ok, true);
  assert.equal(isPinNeeded(), false);
  await restartApp();
  server.online = false;
  assert.equal((await errorOf("4826"))!.error, "Wrong PIN. 4 tries left.");
  assert.equal((await signInWithPin("5937")).ok, true);
});

test("a PIN changed while the till was offline is refused once, not tried again and again", async () => {
  await signInWithPin("4826");
  await restartApp();
  server.online = false;
  await signInWithPin("4826");
  server.pin = "5937";
  server.pinSetAt = "2026-12-26T00:00:00.000Z";
  server.online = true;
  for (let i = 0; i < 3; i += 1) await keepSession();
  assert.equal(isPinNeeded(), true);
  assert.ok(server.calls.filter((path) => path === "/pos/sign-in").length <= 1);
});

test("a till switched off in Admin forgets the offline PIN", async () => {
  await signInWithPin("4826");
  await settle();
  server.tillRefused = true;
  await uploadNow();
  await sell();
  await uploadNow();
  assert.equal(vault.has("zenzoo.pos.offlinePin"), false);
  assert.equal((await queueSummary()).waiting, 1);
});
