import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { ApiError, apiGet } from "../services/api/client";
import { getPairedTill, loadSession, saveSession } from "../services/api/deviceSession";
import { server } from "./server";
import { storage, vault } from "./stubs/expo-secure-store";

// The server switches a till off when it shows a refresh token whose replacement was already used:
// that looks stolen. So the till may only use new keys once they are safely on the tablet.

const till = { deviceId: "till-1", tillName: "Counter 1", storeId: "store-1", storeName: "Main" };
const onDisk = () =>
  JSON.parse(vault.get("zenzoo.pos.session") ?? "{}") as { refreshToken?: string };
const ask = () => apiGet("/pos/till-pin");

beforeEach(async () => {
  storage.failing = 0;
  storage.onWrite = undefined;
  // Due for a swap: a -> a2, r -> r2.
  await saveSession({
    till,
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(0).toISOString(),
  });
  server.keysSeen = [];
});

test("new keys are not used until they are on the disk", async () => {
  let finishWrite = () => {};
  storage.onWrite = () => new Promise((resolve) => (finishWrite = resolve));
  const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
  const first = ask();
  await pause();
  const second = ask(); // asked while the new keys are being written
  await pause();

  // Closing the app here must be safe: the old keys are stored, and no new one was ever shown.
  assert.equal(onDisk().refreshToken, "r");
  assert.deepEqual(server.keysSeen, ["r"]);

  finishWrite();
  await Promise.all([first, second]);
  assert.equal(onDisk().refreshToken, "r2");
  assert.deepEqual(server.keysSeen, ["r", "a2", "a2"]);
});

test("one failed save is tried again and nothing else notices", async () => {
  storage.failing = 1;
  await ask();
  assert.equal(onDisk().refreshToken, "r2");
  assert.deepEqual(server.keysSeen, ["r", "a2"]);
});

test("while saving keeps failing, the till keeps its old keys and stays paired", async () => {
  storage.failing = 100;
  // Counted as a passing problem, so queued sales and catalogue changes are kept for next time.
  await assert.rejects(ask(), (error) => error instanceof ApiError && error.status === 503);
  assert.equal((await loadSession())?.refreshToken, "r");
  assert.deepEqual(await getPairedTill(), till);
  await assert.rejects(ask());
  assert.deepEqual(server.keysSeen, ["r"], "asks the server for new keys only once");

  storage.failing = 0;
  await ask();
  assert.equal(onDisk().refreshToken, "r2");
  assert.deepEqual(server.keysSeen, ["r", "a2"]);
});
