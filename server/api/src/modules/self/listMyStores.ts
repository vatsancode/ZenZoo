import { runInTenantContext } from "../../shared/tenantContext";
import {
  DEFAULT_BILL_PAPER,
  isBillPaper,
  type BillPaper,
  type GstDetails,
  type StoreDetails,
} from "@zenzoo/pricing";
import { DETAILS_SELECT, detailsFromRow } from "../../capabilities/stores/storeDetails";
import type { CapabilityActor } from "@zenzoo/types";

export interface MyStoreDto {
  id: string;
  name: string;
  code: string;
  /** The store type's code, e.g. "retail" - see the store_types table. */
  type: string;
  /** The store type as the person reads it, e.g. "Cafe & Restaurant". */
  typeName: string;
  /** "active", or "suspended" for a store that has been turned off. */
  status: string;
  /** Address, phone and email; every part empty for a store made before they were asked for. */
  details: StoreDetails;
  /** What the store's bills carry; empty strings where never filled in. */
  gst: GstDetails;
  /** The paper its admin bills print on. */
  billPaper: BillPaper;
  /** Whether its tills can send orders to a kitchen screen. */
  kitchenEnabled: boolean;
}

export interface ListMyStoresOptions {
  /** Also return stores that have been turned off. The switcher and till never ask for these. */
  includeInactive?: boolean;
}

/**
 * Not a capability, same reasoning as getCurrentUser: which of your own
 * tenant's stores you may act in is inherent to your own membership (see
 * shared/storeAccess.ts for the membership_store_access rule this mirrors),
 * not a separately permission-gated resource. This is what the frontend's
 * store switcher calls to populate its options.
 */
export async function listMyStores(
  actor: CapabilityActor,
  options: ListMyStoresOptions = {},
): Promise<MyStoreDto[]> {
  return runInTenantContext(actor, async (tx) => {
    const membership = await tx.tenant_memberships.findFirst({
      where: { tenant_id: actor.tenantId, user_id: actor.userId, status: "active" },
      select: { id: true },
    });
    if (!membership) return [];

    const restrictions = await tx.membership_store_access.findMany({
      where: { tenant_id: actor.tenantId, membership_id: membership.id },
      select: { store_id: true },
    });

    const rows = await tx.stores.findMany({
      where: {
        tenant_id: actor.tenantId,
        // "archived" is a permanent shutdown, so it is never listed.
        status: options.includeInactive ? { in: ["active", "suspended"] } : "active",
        ...(restrictions.length > 0 ? { id: { in: restrictions.map((r) => r.store_id) } } : {}),
      },
      // Oldest first, so the first one is the main store.
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        code: true,
        status: true,
        store_type: true,
        store_types: { select: { name: true } },
        gst_enabled: true,
        gstin: true,
        gst_business_name: true,
        gst_address: true,
        gst_address_same: true,
        bill_paper: true,
        kitchen_enabled: true,
        ...DETAILS_SELECT,
      },
    });

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      type: row.store_type,
      typeName: row.store_types.name,
      status: row.status,
      details: detailsFromRow(row),
      gst: {
        enabled: row.gst_enabled,
        gstin: row.gstin ?? "",
        businessName: row.gst_business_name ?? "",
        address: row.gst_address ?? "",
        addressSame: row.gst_address_same,
      },
      billPaper: isBillPaper(row.bill_paper) ? row.bill_paper : DEFAULT_BILL_PAPER,
      kitchenEnabled: row.kitchen_enabled,
    }));
  });
}
