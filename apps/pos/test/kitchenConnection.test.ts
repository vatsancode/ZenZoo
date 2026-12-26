import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test } from "node:test";
import { saveSession } from "../services/api/deviceSession";
import { startKitchenSync } from "../services/kitchen/kitchenSync";
import { server } from "./server";
import { useDatabaseFile } from "./stubs/expo-sqlite";

useDatabaseFile(join(mkdtempSync(join(tmpdir(), "zenzoo-events-")), "till.db"));
mock.method(globalThis, "setInterval", () => 0);

let opened = 0;
/** A push connection that always ends at once, as behind a proxy that doesn't let it through. */
class Refused {
  onloadend: () => void = () => {};
  open() {}
  setRequestHeader() {}
  abort() {}
  send() {
    opened += 1;
    setImmediate(() => this.onloadend());
  }
}
Object.assign(globalThis, { XMLHttpRequest: Refused });

const settle = async () => {
  for (let i = 0; i < 30; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

test("a push connection that never works is tried less and less often", async () => {
  await saveSession({
    till: { deviceId: "till-1", tillName: "Counter 1", storeId: "store-1", storeName: "Main" },
    accessToken: "a",
    refreshToken: "r",
    accessExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  });
  server.kitchenOn = true;
  mock.timers.enable({ apis: ["setTimeout"] });
  startKitchenSync();
  for (let second = 0; second < 300; second += 1) {
    await settle();
    mock.timers.tick(1000);
  }
  mock.timers.reset();
  assert.ok(opened >= 5 && opened <= 20, `opened ${opened} times in five minutes`);
});
