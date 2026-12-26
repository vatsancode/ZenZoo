import type { Express, Request, Response } from "express";
import { setCatalogueItemEnabled } from "../capabilities/actions/setCatalogueItemEnabled";
import { runInTenantContext } from "../shared/tenantContext";
import { getPosDevice } from "./requirePosDevice";
import { getTillActor, requireOrderingSession, requireTillSession } from "./requireTillSession";
import { cursorParam, CURSOR_TIME as TS, REPLAY_SECONDS, ZERO_UUID } from "./syncCursor";

/** Items and variants are sent in pages this big; the till keeps asking until `hasMore` is false. */
const PAGE_SIZE = 200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ItemRow {
  id: string;
  name: string;
  category_id: string;
  kind: string;
  pricing_mode: string;
  status: string;
  catalogue_enabled: boolean;
  is_sellable: boolean;
  cursor: string;
}

interface VariantRow {
  id: string;
  sellable_id: string;
  name: string;
  sku: string | null;
  price_paise: bigint;
  status: string;
  cursor: string;
}

/**
 * GET /pos/sync/catalogue?items=<cursor>&variants=<cursor>
 * Everything in the till's own store that changed after the two cursors, oldest first, one page at
 * a time. Items and variants have their own cursors because switching one variant off changes the
 * variant, not its item. Off and archived rows are sent too (with their status) so the till can show
 * them as off and switch them back on. Categories are few, so they always come whole: that also
 * lets the till drop any category that was deleted.
 */
async function pullCatalogue(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const device = getPosDevice(req);
  const itemsFrom = cursorParam(req.query.items);
  const variantsFrom = cursorParam(req.query.variants);
  if (!itemsFrom || !variantsFrom) {
    res.status(400).json({ error: "That sync position is not valid." });
    return;
  }
  const [itemTs, itemCursorId] = itemsFrom.split("|") as [string, string];
  const [variantTs, variantCursorId] = variantsFrom.split("|") as [string, string];
  // On the first request of a sync the till asks to "replay": start a little before its bookmark, so
  // a change whose save finished late (its updated_at is older than a bookmark already passed) is
  // still picked up. Rows the till already has are saved again unchanged, which is harmless.
  const replay = req.query.replay === "1";
  const replaySeconds = replay ? REPLAY_SECONDS : 0;
  const itemId = replay ? ZERO_UUID : itemCursorId;
  const variantId = replay ? ZERO_UUID : variantCursorId;

  const data = await runInTenantContext(
    { tenantId: device.tenantId, userId: device.deviceId },
    async (tx) => {
      const items = await tx.$queryRawUnsafe<ItemRow[]>(
        `SELECT id, name, category_id, kind, pricing_mode, status, catalogue_enabled, is_sellable, ${TS} AS cursor
           FROM sellables
          WHERE tenant_id = $1::uuid AND store_id = $2::uuid
            AND (updated_at, id) > ($3::timestamptz - $5::int * interval '1 second', $4::uuid)
          ORDER BY updated_at, id
          LIMIT ${PAGE_SIZE}`,
        device.tenantId,
        device.storeId,
        itemTs,
        itemId,
        replaySeconds,
      );
      const variants = await tx.$queryRawUnsafe<VariantRow[]>(
        `SELECT id, sellable_id, name, sku, (base_price * 100)::bigint AS price_paise, status, ${TS} AS cursor
           FROM variants
          WHERE tenant_id = $1::uuid AND store_id = $2::uuid
            AND (updated_at, id) > ($3::timestamptz - $5::int * interval '1 second', $4::uuid)
          ORDER BY updated_at, id
          LIMIT ${PAGE_SIZE}`,
        device.tenantId,
        device.storeId,
        variantTs,
        variantId,
        replaySeconds,
      );
      const categories = await tx.categories.findMany({
        where: { tenant_id: device.tenantId, store_id: device.storeId },
        select: { id: true, name: true, parent_id: true, updated_at: true },
      });
      return { items, variants, categories };
    },
  );

  const lastItem = data.items[data.items.length - 1];
  const lastVariant = data.variants[data.variants.length - 1];
  res.status(200).json({
    items: data.items.map((row) => ({
      id: row.id,
      name: row.name,
      categoryId: row.category_id,
      kind: row.kind,
      pricing: row.pricing_mode,
      // Not in the catalogue (an ingredient, or taken out) or archived in inventory: sent so the
      // till can drop it. It comes back by itself when it is added or un-archived.
      forSale: row.is_sellable && row.status === "active",
      // The catalogue's own on/off switch - the product's status is not touched by it.
      enabled: row.catalogue_enabled,
      updatedAt: row.cursor,
    })),
    variants: data.variants.map((row) => ({
      id: row.id,
      itemId: row.sellable_id,
      name: row.name,
      // What a barcode scan on the till matches (the product's barcode is kept as its SKU).
      sku: row.sku?.trim() || null,
      pricePaise: Number(row.price_paise),
      enabled: row.status === "active",
      updatedAt: row.cursor,
    })),
    categories: data.categories.map((row) => ({
      id: row.id,
      name: row.name,
      parentId: row.parent_id,
      updatedAt: row.updated_at.toISOString(),
    })),
    next: {
      items: lastItem ? `${lastItem.cursor}|${lastItem.id}` : itemsFrom,
      variants: lastVariant ? `${lastVariant.cursor}|${lastVariant.id}` : variantsFrom,
    },
    hasMore: data.items.length === PAGE_SIZE || data.variants.length === PAGE_SIZE,
  });
}

/** Only things in the till's own store can be switched from the till. */
async function inThisStore(req: Request, id: string): Promise<boolean> {
  const device = getPosDevice(req);
  const actor = getTillActor(req);
  return runInTenantContext(actor, async (tx) => {
    const rows = await tx.$queryRaw<{ store_id: string }[]>`
      SELECT store_id FROM sellables WHERE id = ${id}::uuid AND tenant_id = ${device.tenantId}::uuid
    `;
    return rows[0]?.store_id === device.storeId;
  });
}

const STATUS_FOR_CODE: Record<string, number> = {
  PERMISSION_DENIED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  POLICY_VIOLATION: 422,
};

/**
 * PUT /pos/catalogue/items/:id/status  { enabled }
 * Switches one catalogue item on or off for sale - only the catalogue's own switch, never the
 * product in inventory. Same rule as Admin: the person signed in on the till needs the
 * catalogue-edit permission, and setting a state it already has is harmless, so a retry after a
 * lost reply is safe.
 */
async function switchItem(req: Request, res: Response): Promise<void> {
  res.set("Cache-Control", "no-store");
  const id = String(req.params.id ?? "");
  const enabled = (req.body as { enabled?: unknown } | undefined)?.enabled;
  if (!UUID.test(id) || typeof enabled !== "boolean") {
    res.status(400).json({ error: "Send enabled as true or false." });
    return;
  }
  if (!(await inThisStore(req, id))) {
    res.status(404).json({ error: "That item isn't in this store." });
    return;
  }

  const result = await setCatalogueItemEnabled.execute(getTillActor(req), { id, enabled });
  if (!result.ok) {
    res
      .status(STATUS_FOR_CODE[result.error.code] ?? 500)
      .json({ error: result.error.message, code: result.error.code });
    return;
  }
  res.status(200).json({ id, enabled });
}

function safe(handler: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error("[pos] catalogue request failed:", error);
      if (!res.headersSent) {
        res.status(503).json({ error: "Temporary problem, please try again." });
      }
    }
  };
}

export function registerCatalogueSync(app: Express): void {
  app.get("/pos/sync/catalogue", requireOrderingSession, safe(pullCatalogue));
  app.put("/pos/catalogue/items/:id/status", requireTillSession, safe(switchItem));
}
