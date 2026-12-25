import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test } from "node:test";
import { pairTill } from "../features/pairing/pairingService";
import { signInWithPin } from "../features/staff-sign-in/staffService";
import { saveSession } from "../services/api/deviceSession";
import { getDb } from "../services/local-db/database";
import { syncCatalogue } from "../services/sync/catalogueSync";
import { syncCustomers } from "../services/sync/customerSync";
import { syncPaymentMethods } from "../services/sync/paymentMethodSync";
import { server } from "./server";
import { useDatabaseFile } from "./stubs/expo-sqlite";

useDatabaseFile(join(mkdtempSync(join(tmpdir(), "zenzoo-till-")), "till.db"));
mock.method(globalThis, "setInterval", () => 0);

const settle = () => new Promise((resolve) => setImmediate(() => setImmediate(resolve)));
const syncAll = () => Promise.all([syncCatalogue(), syncCustomers(), syncPaymentMethods()]);

async function milkPrice(): Promise<number | undefined> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ price_paise: number }>(
    "SELECT price_paise FROM catalogue_variants WHERE id = 'milk-1'",
  );
  return row?.price_paise;
}

/** Starts `job` on a connection that never answers; says if it is still waiting after a time. */
async function onHungConnection<T>(job: () => Promise<T>) {
  mock.timers.enable({ apis: ["setTimeout"] });
  server.hanging = true;
  let result: T | "waiting" = "waiting";
  void job().then((value) => (result = value));
  await settle();
  return {
    after: async (ms: number) => {
      mock.timers.tick(ms);
      await settle();
      return result;
    },
    end: () => {
      server.hanging = false;
      mock.timers.reset();
    },
  };
}

test("a hung connection doesn't stop later menu, customer and payment updates", async () => {
  await saveSession({
    till: { deviceId: "till-1", tillName: "Counter 1", storeId: "store-1", storeName: "Main" },
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  assert.ok((await signInWithPin(server.pin)).ok);
  await new Promise((resolve) => setTimeout(resolve, 300)); // the syncs sign-in starts
  assert.deepEqual(await syncAll(), [true, true, true]);
  assert.equal(await milkPrice(), 3000);

  const hung = await onHungConnection(syncAll);
  assert.equal(await hung.after(14_000), "waiting", "a slow answer still gets its time");
  const gaveUp = await hung.after(1_000);
  hung.end();
  assert.deepEqual(gaveUp, [false, false, false]);

  server.milkPrice = 3200;
  assert.deepEqual(await syncAll(), [true, true, true]);
  assert.equal(await milkPrice(), 3200);
});

test("pairing on a hung connection gives up and says why", async () => {
  const hung = await onHungConnection(() => pairTill("ABCD-EFGH"));
  const result = await hung.after(15_000);
  hung.end();
  assert.deepEqual(result, {
    ok: false,
    error: "Can't reach the server. Check the internet and try again.",
  });
});
