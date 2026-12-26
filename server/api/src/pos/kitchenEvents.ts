import type { Request, Response } from "express";
import { onKitchenChanged, type KitchenStore } from "../capabilities/kitchen/changes";
import { getPosDevice } from "./requirePosDevice";

/** Often enough that no router or proxy on the way closes a quiet connection. */
const HEARTBEAT_MS = 25_000;
/** The tablet then connects again, so one that has been switched off doesn't stay connected. */
const MAX_AGE_MS = 15 * 60_000;

const CHANGED = "event: changed\ndata: {}\n\n";

interface Connection {
  send: (message: string) => void;
  end: () => void;
}

/** The connected tablets of each store, by device: each has one connection at most. */
const stores = new Map<string, Map<string, Connection>>();
const keyOf = ({ tenantId, storeId }: KitchenStore) => `${tenantId}:${storeId}`;

onKitchenChanged((store) => {
  for (const tablet of stores.get(keyOf(store))?.values() ?? []) tablet.send(CHANGED);
});

/**
 * GET /pos/kitchen/events
 * Stays open and says "changed" the moment the store's kitchen orders change (server-sent events).
 * It never carries the orders themselves: the tablet fetches them, so a missed message loses
 * nothing. It also says it once on connecting, to catch up on whatever happened in between.
 *
 * Connections are kept in this server's memory, which is right for one API server. A second one
 * would need the change passed between them (see events/README.md).
 */
export function kitchenEvents(req: Request, res: Response): void {
  const device = getPosDevice(req);
  const key = keyOf(device);
  // The tablet's earlier connection, most likely lost without either side noticing. Ended before
  // the store is looked up: if it was the only one, ending it drops the store's list.
  stores.get(key)?.get(device.deviceId)?.end();
  const tablets = stores.get(key) ?? new Map<string, Connection>();
  stores.set(key, tablets);

  // Once ended it is written to no more: Node treats a late write as an error nobody handles.
  let open = true;
  const connection: Connection = {
    send: (message) => {
      if (open) res.write(message);
    },
    end: () => {
      if (!open) return;
      open = false;
      clearInterval(heartbeat);
      clearTimeout(oldAge);
      if (tablets.get(device.deviceId) === connection) tablets.delete(device.deviceId);
      if (tablets.size === 0 && stores.get(key) === tablets) stores.delete(key);
      res.end();
    },
  };
  const heartbeat = setInterval(() => connection.send(": still here\n\n"), HEARTBEAT_MS);
  const oldAge = setTimeout(connection.end, MAX_AGE_MS);
  tablets.set(device.deviceId, connection);
  res.on("close", connection.end);

  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform" });
  connection.send(CHANGED);
}
