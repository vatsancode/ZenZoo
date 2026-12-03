import { defineCapability } from "../capability";
import { runInTenantContext } from "../../shared/tenantContext";
import { customerBalances } from "../customers/ledger";
import { CURSOR_TIME, ZERO_UUID } from "../../pos/syncCursor";

/** Customers are sent in pages this big; the till keeps asking until `hasMore` is false. */
export const CUSTOMER_PAGE_SIZE = 500;

export interface PullTillCustomersInput {
  /** The bookmark to carry on after, already checked: "<updated_at>|<id>". */
  after: string;
  /** Above 0, start this many seconds before the bookmark's time. */
  replaySeconds: number;
}

/** Only what billing needs: no email, address or notes ever reach a till. */
export interface TillCustomerChange {
  id: string;
  name: string;
  phone: string | null;
  /** Above 0 they owe the shop, below 0 they hold store credit. */
  balancePaise: number;
  /** False once archived: the till removes them. */
  active: boolean;
  updatedAt: string;
}

export interface TillCustomerPage {
  customers: TillCustomerChange[];
  next: string;
  hasMore: boolean;
}

interface Row {
  id: string;
  name: string;
  phone: string | null;
  status: string;
  cursor: string;
}

/**
 * Customers that changed after the till's bookmark, oldest change first. Tenant-wide, because a
 * customer is known at every store. A balance change counts as a change: a database trigger moves
 * the customer's updated_at on every credit ledger entry.
 */
export const pullTillCustomers = defineCapability<PullTillCustomersInput, TillCustomerPage>({
  name: "pullTillCustomers",
  kind: "read",
  requiredPermission: "pos:view",
  async handler(actor, input) {
    const [time, id] = input.after.split("|") as [string, string];
    // A replay takes every row from the earlier time on, so the bookmark's id no longer applies.
    const afterId = input.replaySeconds > 0 ? ZERO_UUID : id;

    return runInTenantContext(actor, async (tx) => {
      const rows = await tx.$queryRawUnsafe<Row[]>(
        `SELECT id, name, phone, status, ${CURSOR_TIME} AS cursor
           FROM customers
          WHERE tenant_id = $1::uuid
            AND (updated_at, id) > ($2::timestamptz - $4::int * interval '1 second', $3::uuid)
          ORDER BY updated_at, id
          LIMIT ${CUSTOMER_PAGE_SIZE}`,
        actor.tenantId,
        time,
        afterId,
        input.replaySeconds,
      );
      const balances = await customerBalances(
        tx,
        actor.tenantId,
        rows.map((row) => row.id),
      );
      const last = rows[rows.length - 1];
      return {
        customers: rows.map((row) => ({
          id: row.id,
          name: row.name,
          phone: row.phone,
          balancePaise: balances.get(row.id) ?? 0,
          active: row.status === "active",
          updatedAt: row.cursor,
        })),
        next: last ? `${last.cursor}|${last.id}` : input.after,
        hasMore: rows.length === CUSTOMER_PAGE_SIZE,
      };
    });
  },
});
