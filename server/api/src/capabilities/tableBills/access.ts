import type { TenantTx } from "../../shared/tenantContext";

/**
 * Which tills and table tablets a bill's kitchen orders belong to. Normally the one that sent them.
 * Once a table's bill was sent to the counter (docs/table-orders.md): its table tablet, and the till
 * that has it open or closed it.
 */
export type BillHolders = Map<string, string[]>;

export async function billHolders(
  tx: TenantTx,
  tenantId: string,
  billIds: string[],
): Promise<BillHolders> {
  if (billIds.length === 0) return new Map();
  const bills = await tx.table_bills.findMany({
    where: { tenant_id: tenantId, id: { in: [...new Set(billIds)] } },
    select: { id: true, table_device_id: true, counter_device_id: true },
  });
  return new Map(
    bills.map((bill) => [
      bill.id,
      [bill.table_device_id, bill.counter_device_id].filter((id): id is string => id !== null),
    ]),
  );
}

export function holdsOrder(
  deviceId: string,
  order: { bill_id: string; pos_device_id: string },
  holders: BillHolders,
): boolean {
  return (holders.get(order.bill_id) ?? [order.pos_device_id]).includes(deviceId);
}
