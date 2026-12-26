import type { Prisma } from "@prisma/client";
import { runInTenantContext, type TenantTx } from "../../shared/tenantContext";
import { kitchenChanged } from "../kitchen/changes";
import { kitchenOrdersOf, type KitchenDevice, type KitchenOrderDto } from "../kitchen/orders";
import { MAX_OPEN_MS } from "../kitchen/status";
import type { CloseInput, SendBackInput, TableBillInput, TableBillLine } from "./input";

/**
 * Bills that go from a table tablet to the counter till (docs/table-orders.md). One tablet owns a
 * bill at a time, and this decides which. A bill here is not a sale: nothing touches money or stock.
 *
 * As with kitchen orders, the paired tablet is what is trusted, and every change can be repeated.
 */

/** "returned" was given back by the counter; "taken" is with its table, as if it was never sent. */
export type TableBillStatus = "waiting" | "open" | "returned" | "taken" | "paid" | "voided";

export interface TableBillDto {
  id: string;
  version: number;
  name: string;
  status: TableBillStatus;
  lines: TableBillLine[];
  sentAt: string;
  table: { id: string; name: string };
  /** The till that has it, or finished it. */
  counter: { id: string; name: string } | null;
}

export interface TableBillsDto {
  /** The store has a tablet that takes table orders. */
  inUse: boolean;
  bills: TableBillDto[];
  /** For a table tablet: names other tablets are using now, to warn about a second bill. */
  names?: { name: string; tablet: string }[];
}

/** A change that can't be made. Sending it again won't help. */
export class TableBillError extends Error {
  constructor(
    readonly status: 404 | 409,
    readonly code: "NOT_FOUND" | "BILL_TAKEN" | "BILL_CLOSED" | "BILL_RETURNED",
    message: string,
  ) {
    super(message);
  }
}

const WITH_DEVICES = {
  table_device: { select: { id: true, name: true, status: true } },
  counter_device: { select: { id: true, name: true, status: true } },
} satisfies Prisma.table_billsInclude;
type BillRow = Prisma.table_billsGetPayload<{ include: typeof WITH_DEVICES }>;

function toDto(row: BillRow): TableBillDto {
  return {
    id: row.id,
    version: row.version,
    name: row.name,
    status: row.status as TableBillStatus,
    lines: row.lines as unknown as TableBillLine[],
    sentAt: row.sent_at.toISOString(),
    table: { id: row.table_device.id, name: row.table_device.name },
    counter: row.counter_device && { id: row.counter_device.id, name: row.counter_device.name },
  };
}

const contextOf = (device: KitchenDevice) => ({
  tenantId: device.tenantId,
  userId: device.deviceId,
});
const asJson = (lines: TableBillLine[]) => lines as unknown as Prisma.InputJsonValue;
const off = (device: { status: string } | null) => device !== null && device.status !== "active";

/** Sent back to a tablet that is no longer there: a counter has to deal with it after all. */
const strandedAtTable = (row: BillRow) => row.status === "returned" && off(row.table_device);

/** Names on other tablets' unfinished bills, as far as the server has heard of them. */
async function namesInUse(tx: TenantTx, device: KitchenDevice, bills: BillRow[]) {
  const orders = await tx.kitchen_orders.findMany({
    where: {
      tenant_id: device.tenantId,
      store_id: device.storeId,
      pos_device_id: { not: device.deviceId },
      paid_at: null,
      created_at: { gt: new Date(Date.now() - MAX_OPEN_MS) },
      kitchen_order_items: { some: { cancelled_at: null } },
    },
    select: { bill_id: true, bill_name: true, pos_devices: { select: { name: true } } },
  });
  const sent = await tx.table_bills.findMany({
    where: {
      tenant_id: device.tenantId,
      id: { in: orders.map((order) => order.bill_id) },
      status: { not: "taken" },
    },
    select: { id: true },
  });
  const known = new Set(sent.map((bill) => bill.id));
  const names = new Map<string, { name: string; tablet: string }>();
  for (const bill of bills) {
    if (bill.table_device_id === device.deviceId) continue;
    names.set(bill.id, { name: bill.name, tablet: bill.table_device.name });
  }
  for (const order of orders) {
    if (known.has(order.bill_id)) continue;
    names.set(order.bill_id, { name: order.bill_name, tablet: order.pos_devices.name });
  }
  return [...names.values()];
}

/** A table tablet's own unfinished bills, or every one a counter till can see, oldest first. */
export async function listTableBills(device: KitchenDevice): Promise<TableBillsDto> {
  return runInTenantContext(contextOf(device), async (tx) => {
    const rows = await tx.table_bills.findMany({
      where: {
        tenant_id: device.tenantId,
        store_id: device.storeId,
        closed_at: null,
        status: { not: "taken" },
      },
      orderBy: [{ sent_at: "asc" }, { id: "asc" }],
      include: WITH_DEVICES,
    });
    if (device.deviceType === "table") {
      return {
        inUse: true,
        bills: rows.filter((row) => row.table_device_id === device.deviceId).map(toDto),
        names: await namesInUse(tx, device, rows),
      };
    }
    const tablets = await tx.pos_devices.count({
      where: {
        tenant_id: device.tenantId,
        store_id: device.storeId,
        device_type: "table",
        status: "active",
      },
    });
    const bills = rows
      .filter((row) => row.status !== "returned" || strandedAtTable(row))
      .map((row) => {
        // Nobody has it any more, so any till may open it.
        const free = strandedAtTable(row) || (row.status === "open" && off(row.counter_device));
        return free ? { ...toDto(row), status: "waiting" as const, counter: null } : toDto(row);
      });
    return { inUse: tablets > 0 || bills.length > 0, bills };
  });
}

/** One of a table tablet's own bills, finished or not. */
export async function getTableBill(table: KitchenDevice, billId: string): Promise<TableBillDto> {
  const bill = await runInTenantContext(contextOf(table), (tx) =>
    tx.table_bills.findFirst({
      where: { tenant_id: table.tenantId, id: billId, table_device_id: table.deviceId },
      include: WITH_DEVICES,
    }),
  );
  if (!bill) throw notHere();
  return toDto(bill);
}

/** Changes one bill, taking turns with anyone else changing it, and returns it as it is now. */
async function changeBill<T = object>(
  device: KitchenDevice,
  billId: string,
  change: (tx: TenantTx, bill: BillRow | null, now: Date) => Promise<T>,
): Promise<TableBillDto & T> {
  const result = await runInTenantContext(contextOf(device), async (tx) => {
    // Also holds back a second tablet that would add the same bill at this moment.
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtextextended(${`table_bill:${device.tenantId}:${billId}`}, 0))
    `;
    const find = () =>
      tx.table_bills.findFirst({
        where: { tenant_id: device.tenantId, id: billId, store_id: device.storeId },
        include: WITH_DEVICES,
      });
    const extra = await change(tx, await find(), new Date());
    return { ...toDto((await find()) as BillRow), ...extra };
  });
  kitchenChanged(device);
  return result;
}

const save = (
  tx: TenantTx,
  bill: BillRow,
  now: Date,
  data: Prisma.table_billsUncheckedUpdateInput,
) =>
  tx.table_bills.update({
    where: { tenant_id_id: { tenant_id: bill.tenant_id, id: bill.id } },
    data: { ...data, updated_at: now },
  });

const notHere = () => new TableBillError(404, "NOT_FOUND", "That bill isn't here.");

/** A table tablet's own bill, or one of a tablet that was switched off: it may be this one, paired again. */
const isTablesOwn = (table: KitchenDevice, bill: BillRow) =>
  bill.table_device_id === table.deviceId || off(bill.table_device);

/** Says why a table can't have its bill: a counter has it, or it is finished. */
function takenBy(bill: BillRow): TableBillError {
  const who = bill.counter_device?.name ?? "The counter";
  return bill.closed_at
    ? new TableBillError(409, "BILL_CLOSED", `${who} already ${bill.status} this bill.`)
    : new TableBillError(409, "BILL_TAKEN", `${who} has this bill open. Ask them to send it back.`);
}

/** Table: sends a bill to the counter, for the first time or after taking it back. */
export function sendTableBill(table: KitchenDevice, billId: string, input: TableBillInput) {
  return changeBill(table, billId, async (tx, bill, now) => {
    const sent = {
      version: input.version,
      name: input.name,
      lines: asJson(input.lines),
      status: "waiting",
      sent_at: new Date(now.getTime() - input.heldSeconds * 1000),
    };
    if (!bill) {
      await tx.table_bills.create({
        data: {
          ...sent,
          tenant_id: table.tenantId,
          id: billId,
          store_id: table.storeId,
          table_device_id: table.deviceId,
        },
      });
      return {};
    }
    if (!isTablesOwn(table, bill)) throw notHere();
    // Sent before, or taken back while it was still on its way.
    if (input.version <= bill.version) return {};
    if (bill.counter_device_id) throw takenBy(bill);
    await save(tx, bill, now, { ...sent, table_device_id: table.deviceId });
    return {};
  });
}

/**
 * Table: gets its bill back. One that never arrived is noted as taken, so that a copy still on
 * its way changes nothing when it does.
 */
export function takeBackTableBill(table: KitchenDevice, billId: string, version: number) {
  return changeBill(table, billId, async (tx, bill, now) => {
    if (!bill) {
      await tx.table_bills.create({
        data: {
          tenant_id: table.tenantId,
          id: billId,
          store_id: table.storeId,
          table_device_id: table.deviceId,
          version,
          status: "taken",
        },
      });
      return {};
    }
    if (!isTablesOwn(table, bill)) throw notHere();
    if (version < bill.version) return {};
    if (bill.counter_device_id) throw takenBy(bill);
    // A newer one never arrived: what is saved here is older than what the tablet has.
    const newer = version > bill.version;
    await save(tx, bill, now, {
      status: "taken",
      version,
      table_device_id: table.deviceId,
      ...(newer ? { name: "", lines: [] } : {}),
    });
    return {};
  });
}

/** Counter: opens a bill to charge it. Only one till can have it. */
export function openTableBill(
  till: KitchenDevice,
  billId: string,
): Promise<TableBillDto & { orders: KitchenOrderDto[] }> {
  return changeBill(till, billId, async (tx, bill, now) => {
    if (!bill) throw notHere();
    if (bill.closed_at) throw takenBy(bill);
    if (bill.status === "taken" || (bill.status === "returned" && !strandedAtTable(bill))) {
      throw new TableBillError(409, "BILL_RETURNED", "The table took this bill back.");
    }
    const mine = bill.counter_device_id === till.deviceId;
    if (bill.status === "open" && !mine && !off(bill.counter_device)) {
      const who = bill.counter_device?.name ?? "Another till";
      throw new TableBillError(409, "BILL_TAKEN", `${who} already has this bill open.`);
    }
    if (!mine) await save(tx, bill, now, { status: "open", counter_device_id: till.deviceId });
    return { orders: await kitchenOrdersOf(tx, till.tenantId, billId) };
  });
}

/**
 * Whether this till still has this very bill, and so may give it back or finish it. One a switched-off
 * till had counts too: that may be this till, paired again, telling late that it was paid.
 */
function assertMine(till: KitchenDevice, bill: BillRow | null, version: number): asserts bill {
  if (!bill) throw notHere();
  const mine = bill.counter_device_id === till.deviceId || off(bill.counter_device);
  if (!mine || bill.version !== version) throw takenBy(bill);
}

/** Counter: gives the bill back to its table, without what it cancelled meanwhile. */
export function sendBackTableBill(till: KitchenDevice, billId: string, input: SendBackInput) {
  return changeBill(till, billId, async (tx, bill, now) => {
    // Told before: the table may have sent it again since.
    if (bill && (bill.version > input.version || ["returned", "taken"].includes(bill.status))) {
      return {};
    }
    assertMine(till, bill, input.version);
    if (bill.closed_at) throw takenBy(bill);
    await save(tx, bill, now, {
      status: "returned",
      counter_device_id: null,
      name: input.name,
      lines: asJson(input.lines),
    });
    return {};
  });
}

/** Counter: the bill was paid or voided. Never undone. */
export function closeTableBill(till: KitchenDevice, billId: string, input: CloseInput) {
  return changeBill(till, billId, async (tx, bill, now) => {
    assertMine(till, bill, input.version);
    if (bill.closed_at) return {};
    await save(tx, bill, now, {
      status: input.outcome,
      counter_device_id: till.deviceId,
      closed_at: now,
      void_reason: input.reason || null,
    });
    if (input.outcome === "paid") {
      await tx.kitchen_orders.updateMany({
        where: {
          tenant_id: till.tenantId,
          store_id: till.storeId,
          bill_id: billId,
          paid_at: null,
        },
        data: { paid_at: now },
      });
    }
    return {};
  });
}
