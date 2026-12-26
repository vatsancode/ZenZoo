import { parseTypedDiscount, priceCart, type Paise } from "@zenzoo/pricing";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  cancelKitchenItem,
  renameKitchenBill,
  sendToKitchen,
  voidKitchenBill,
} from "../../services/kitchen/kitchenStore";
import { useCatalogueState } from "../catalogue/catalogueStore";
import {
  billLabel,
  emptyBill,
  isBlank,
  MAX_BILL_NAME,
  newId,
  type BillLine,
  type DiscountKind,
  type PosBill,
} from "./bill";
import { checkLine, type LineIssue } from "./lineCheck";
import { openOrdersOf, sentLineIds } from "../kitchen/kitchenView";
import { useKitchen } from "../kitchen/useKitchen";
import { findMenuItem, topCategoryOf, type MenuItem, type MenuVariant } from "./menu";
import type { QrOrder, QrOrderLine } from "./qrOrders";
import { keepBillsSaved, type SavedBills } from "./savedBills";

/** The variant meant when none is named: the item's only one. With several there is no guessing. */
function onlyVariant(item: MenuItem): MenuVariant | undefined {
  return item.variants.length === 1 ? item.variants[0] : undefined;
}

/** A new name goes to the kitchen once the cashier has stopped typing for this long. */
const NAME_SETTLES_MS = 1000;

/** The variant's name is only worth showing when there was a choice. */
function lineName(item: MenuItem, variant: MenuVariant): string {
  return item.variants.length > 1 ? `${item.name} · ${variant.name}` : item.name;
}

/** The item and variant a QR order line asks for, if the till's catalogue still has them. */
function resolveQrLine(line: QrOrderLine) {
  const item = findMenuItem(line.itemId);
  if (!item) return null;
  const variant = line.variantId
    ? item.variants.find((candidate) => candidate.id === line.variantId)
    : onlyVariant(item);
  return variant ? { item, variant } : null;
}

function billFromQrOrder(order: QrOrder): PosBill {
  const lines: BillLine[] = [];
  for (const line of order.lines) {
    const found = resolveQrLine(line);
    if (!found) continue;
    const { item, variant } = found;
    lines.push({
      id: newId(),
      itemId: item.id,
      variantId: variant.id,
      name: lineName(item, variant),
      unitPrice: variant.price,
      quantity: line.quantity,
      note: line.note,
    });
  }
  return {
    id: newId(),
    number: 0,
    name: "",
    defaultLabel: `QR · ${order.table}`,
    source: "qr",
    qrOrderId: order.id,
    lines,
    discountText: "",
    discountKind: "percent",
  };
}

/** What a list of lines comes to, with no discount - for showing a total on a list card. */
export function linesTotal(lines: { unitPrice: Paise; quantity: number }[]): Paise {
  return priceCart({ lines }).total;
}

/** What a QR order comes to, before any discount. */
export function qrOrderTotal(order: QrOrder): Paise {
  return linesTotal(
    order.lines.flatMap((line) => {
      const found = resolveQrLine(line);
      return found ? [{ unitPrice: found.variant.price, quantity: line.quantity }] : [];
    }),
  );
}

/**
 * The till's open bills and incoming QR orders. Several bills can be open at once; one is
 * active and shown in the cart. The fields of the active bill are flattened onto the result
 * so the cart can read `lines`, `priced`, `toPay` directly.
 *
 * With `noNewBills` set (offline too long, or the PIN has changed) a bill that already has items
 * works as usual and can be paid, but nothing starts a new one.
 *
 * It starts from the bills `saved` on the tablet and saves every change there, so open bills are
 * still there after the app is closed.
 */
export function usePosBills(saved: SavedBills, onSaveProblem: () => void, noNewBills = false) {
  const [bills, setBills] = useState<PosBill[]>(() =>
    saved.bills.length > 0 ? saved.bills : [emptyBill(1)],
  );
  const counter = useRef(Math.max(...bills.map((bill) => bill.number)));
  const [activeId, setActiveId] = useState(
    () => (bills.find((bill) => bill.id === saved.activeId) ?? bills[bills.length - 1]!).id,
  );
  const [qrOrders, setQrOrders] = useState<QrOrder[]>([]);
  // The line just deleted, so a slip of the finger can be undone. Only shown on its own bill.
  const [lastRemoved, setLastRemoved] = useState<{
    billId: string;
    line: BillLine;
    index: number;
  } | null>(null);

  const [keeper] = useState(() => {
    const created = keepBillsSaved(saved.storeId, onSaveProblem);
    created.startFrom(saved.bills);
    return created;
  });
  useEffect(() => keeper.save(bills, activeId), [keeper, bills, activeId]);
  useEffect(() => keeper.stop, [keeper]);

  const active = bills.find((bill) => bill.id === activeId) ?? bills[0]!;

  // Lines the kitchen has: they stay as they are, and more of the same goes on a new line.
  const kitchen = useKitchen();
  const sentIds = useMemo(
    () => sentLineIds(kitchen.orders, active.id),
    [kitchen.orders, active.id],
  );
  const unsent = active.lines.filter((line) => !sentIds.has(line.id));

  function tellNewName(bill: PosBill) {
    const label = billLabel(bill);
    if (openOrdersOf(kitchen.orders, bill.id).some((order) => order.billName !== label)) {
      void renameKitchenBill(bill.id, label);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => bills.forEach(tellNewName), NAME_SETTLES_MS);
    return () => clearTimeout(timer);
  }, [bills, kitchen.orders]);

  const priced = useMemo(
    () =>
      priceCart({
        lines: active.lines.map((line) => ({ unitPrice: line.unitPrice, quantity: line.quantity })),
        billDiscount: parseTypedDiscount(active.discountText, active.discountKind),
      }),
    [active.lines, active.discountText, active.discountKind],
  );

  // Re-checked whenever the catalogue in memory changes, by line id. Empty when all is well.
  const { items: catalogueItems } = useCatalogueState();
  const lineIssues = useMemo(() => {
    const issues = new Map<string, LineIssue>();
    for (const line of active.lines) {
      const issue = checkLine(line, catalogueItems);
      // A dish that sold out after it was sent is still on its way to the table, or eaten.
      if (issue?.kind === "unavailable" && sentIds.has(line.id)) continue;
      if (issue) issues.set(line.id, issue);
    }
    return issues;
  }, [active.lines, catalogueItems, sentIds]);

  const toPay = priced.total;
  const itemCount = active.lines.reduce((sum, line) => sum + line.quantity, 0);

  function updateActive(change: (bill: PosBill) => PosBill) {
    setBills((current) => current.map((bill) => (bill.id === active.id ? change(bill) : bill)));
  }

  /**
   * Adds one of the picked variant, or of the item's only variant when none was picked. Returns
   * false when it would start a new bill and none may be started.
   */
  function add(item: MenuItem, picked?: MenuVariant): boolean {
    if (noNewBills && active.lines.length === 0) return false;
    const variant = picked ?? onlyVariant(item);
    if (!variant || variant.disabled) return true;
    updateActive((bill) => {
      const existing = bill.lines.find(
        (line) => line.itemId === item.id && line.variantId === variant.id && !sentIds.has(line.id),
      );
      if (existing) {
        return {
          ...bill,
          lines: bill.lines.map((line) =>
            line.id === existing.id ? { ...line, quantity: line.quantity + 1 } : line,
          ),
        };
      }
      return {
        ...bill,
        lines: [
          ...bill.lines,
          {
            id: newId(),
            itemId: item.id,
            variantId: variant.id,
            name: lineName(item, variant),
            unitPrice: variant.price,
            quantity: 1,
            note: "",
          },
        ],
      };
    });
    return true;
  }

  function setQuantity(id: string, quantity: number) {
    updateActive((bill) => ({
      ...bill,
      lines:
        quantity <= 0
          ? bill.lines.filter((line) => line.id !== id)
          : bill.lines.map((line) => (line.id === id ? { ...line, quantity } : line)),
    }));
  }

  /**
   * Adds or takes away from a line's quantity (never below 1; use removeLine to delete).
   * Works from the latest state, so several quick taps in a row all count.
   */
  function changeQuantity(id: string, delta: number) {
    updateActive((bill) => ({
      ...bill,
      lines: bill.lines.map((line) =>
        line.id === id ? { ...line, quantity: Math.max(1, line.quantity + delta) } : line,
      ),
    }));
  }

  /** The cashier takes the new price for a line that was flagged. */
  function acceptPrice(id: string) {
    const issue = lineIssues.get(id);
    if (issue?.kind !== "price") return;
    updateActive((bill) => ({
      ...bill,
      lines: bill.lines.map((line) =>
        line.id === id ? { ...line, unitPrice: issue.price } : line,
      ),
    }));
  }

  function removeLine(id: string) {
    const index = active.lines.findIndex((line) => line.id === id);
    const line = active.lines[index];
    if (!line) return;
    setLastRemoved({ billId: active.id, line, index });
    updateActive((bill) => ({ ...bill, lines: bill.lines.filter((l) => l.id !== id) }));
  }

  /** Sends every line the kitchen doesn't have yet as the bill's next order. */
  function sendUnsent() {
    void sendToKitchen(
      { id: active.id, name: billLabel(active) },
      unsent.map(({ id, itemId, name, quantity, note }) => ({
        id,
        name,
        quantity,
        note,
        category: topCategoryOf(itemId),
      })),
    );
  }

  /** Takes a sent line off the bill. The kitchen is told, unless its order was already served. */
  async function cancelSentLine(orderId: string, lineId: string) {
    const billId = active.id;
    if (!(await cancelKitchenItem(orderId, lineId))) return;
    setBills((current) =>
      current.map((bill) =>
        bill.id === billId
          ? { ...bill, lines: bill.lines.filter((line) => line.id !== lineId) }
          : bill,
      ),
    );
  }

  function voidBill(id: string) {
    void voidKitchenBill(id);
    removeBill(id);
  }

  function undoRemove() {
    if (!lastRemoved || lastRemoved.billId !== active.id) return;
    const { line, index } = lastRemoved;
    setLastRemoved(null);
    updateActive((bill) => {
      const same = bill.lines.find(
        (l) => l.itemId === line.itemId && l.variantId === line.variantId && !sentIds.has(l.id),
      );
      if (same) {
        return {
          ...bill,
          lines: bill.lines.map((l) =>
            l.id === same.id ? { ...l, quantity: l.quantity + line.quantity } : l,
          ),
        };
      }
      const lines = [...bill.lines];
      lines.splice(Math.min(index, lines.length), 0, line);
      return { ...bill, lines };
    });
  }

  function setNote(id: string, note: string) {
    updateActive((bill) => ({
      ...bill,
      lines: bill.lines.map((line) => (line.id === id ? { ...line, note } : line)),
    }));
  }

  function newBill() {
    if (noNewBills) return;
    // Already on a blank counter bill: reuse it instead of piling up empty ones.
    if (isBlank(active)) return;
    counter.current += 1;
    const bill = emptyBill(counter.current);
    setBills((current) => [...current, bill]);
    setActiveId(bill.id);
  }

  function switchBill(id: string) {
    setActiveId(id);
  }

  /** Opens a QR order as a bill with its items filled in (or jumps to it if already open). */
  function openQrOrder(orderId: string) {
    const existing = bills.find((bill) => bill.qrOrderId === orderId);
    if (existing) {
      setActiveId(existing.id);
      return;
    }
    const order = qrOrders.find((candidate) => candidate.id === orderId);
    if (!order || noNewBills) return;
    const bill = billFromQrOrder(order);
    const replaceBlank = isBlank(active);
    setBills((current) => [...current.filter((b) => !(replaceBlank && b.id === active.id)), bill]);
    setActiveId(bill.id);
  }

  /**
   * Takes a bill off the till: thrown away (void) or paid (finish). Either way a QR order's bill
   * also clears the order itself.
   */
  function removeBill(id: string) {
    const bill = bills.find((candidate) => candidate.id === id);
    if (!bill) return;
    if (bill.qrOrderId) {
      setQrOrders((current) => current.filter((order) => order.id !== bill.qrOrderId));
    }
    const remaining = bills.filter((candidate) => candidate.id !== id);
    if (remaining.length === 0) {
      counter.current += 1;
      const fresh = emptyBill(counter.current);
      setBills([fresh]);
      setActiveId(fresh.id);
      return;
    }
    setBills(remaining);
    if (activeId === id) setActiveId(remaining[remaining.length - 1]?.id ?? remaining[0]!.id);
  }

  return {
    bills,
    active,
    label: billLabel(active),
    /** Nothing on the active bill, and no name. */
    blank: isBlank(active),
    qrOrders,
    lines: active.lines,
    priced,
    itemCount,
    discountText: active.discountText,
    discountKind: active.discountKind,
    toPay,
    lineIssues,
    kitchen,
    /** The active bill's lines the kitchen doesn't have. */
    unsent,
    sendUnsent,
    cancelSentLine,
    /** Before paying: a name typed a moment ago still has to reach the kitchen. */
    tellNewName: () => tellNewName(active),
    /** True while the bill can't be charged until the cashier deals with a flagged line. */
    needsReview: lineIssues.size > 0,
    acceptPrice,
    add,
    setQuantity,
    changeQuantity,
    removeLine,
    undoRemove,
    dismissRemoved: () => setLastRemoved(null),
    removedLine: lastRemoved && lastRemoved.billId === active.id ? lastRemoved.line : null,
    setNote,
    setName: (name: string) =>
      updateActive((bill) => ({ ...bill, name: name.slice(0, MAX_BILL_NAME) })),
    setDiscountText: (text: string) => updateActive((bill) => ({ ...bill, discountText: text })),
    setDiscountKind: (kind: DiscountKind) =>
      updateActive((bill) => ({ ...bill, discountKind: kind })),
    newBill,
    switchBill,
    openQrOrder,
    voidBill,
    finishBill: removeBill,
  };
}

export type Bill = ReturnType<typeof usePosBills>;
