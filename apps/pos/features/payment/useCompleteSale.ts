import * as Crypto from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { getPairedTill } from "../../services/api/deviceSession";
import { getSignedInStaff } from "../../services/api/tillSession";
import { findSavedSale, saveSaleOffline } from "../../services/local-db/outbox";
import { getReceiptPrefix } from "../../services/local-db/receiptCounter";
import { kitchenBillPaid } from "../../services/kitchen/kitchenStore";
import { wakeUploader } from "../../services/sync/salesUpload";
import {
  buildSaleRecord,
  MAX_SALE_LINES,
  type SaleDraft,
  type SaleRecord,
} from "../sales/saleRecord";

/** What the payment screen knows about the sale; the till and cashier are added here. */
export type SaleDetails = Pick<
  SaleDraft,
  "lines" | "priced" | "discountText" | "discountKind" | "customer" | "payments"
>;

const NOT_SAVED = "The sale was not saved. Try again.";

/**
 * Saves the sale on this till when the cashier completes it. Nothing here waits for the network.
 * One payment screen makes at most one sale: its id is made on the first try and reused after a
 * failure, so trying again can never save it twice.
 */
export function useCompleteSale(billId: string, lineCount: number) {
  // undefined while it is being read.
  const [prefix, setPrefix] = useState<string | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saleId = useRef<string | null>(null);
  // State alone is too slow to stop a second tap.
  const busy = useRef(false);

  useEffect(() => {
    getReceiptPrefix()
      .then(setPrefix)
      .catch((cause) => {
        console.error("[payment] could not read the receipt prefix:", cause);
        setPrefix(null);
      });
  }, []);

  /** Why this sale can't be saved at all, whatever is typed. */
  const blocked =
    lineCount > MAX_SALE_LINES
      ? "Split this into two bills."
      : !getSignedInStaff()
        ? "Sign in again to complete sales."
        : prefix === null
          ? "Sign in again to get receipt numbers."
          : null;

  /** The saved sale, or null when nothing was saved (the reason is in `error`). */
  async function complete(details: SaleDetails): Promise<SaleRecord | null> {
    const cashier = getSignedInStaff();
    if (busy.current || blocked || !prefix || !cashier) return null;
    busy.current = true;
    setSaving(true);
    setError(null);
    const id = (saleId.current ??= Crypto.randomUUID());
    try {
      const till = await getPairedTill();
      if (!till) throw new Error("This till is not paired.");
      const draft: SaleDraft = {
        ...details,
        id,
        storeId: till.storeId,
        deviceId: till.deviceId,
        soldAt: new Date(),
        cashier: { membershipId: cashier.id, name: cashier.name },
      };
      const record = await saveSaleOffline({
        id,
        prefix,
        build: (receiptNumber) => buildSaleRecord(draft, receiptNumber),
        openBillId: billId,
      });
      // Saved. The server hears about it shortly; the cashier never waits for that.
      wakeUploader();
      kitchenBillPaid();
      return record;
    } catch (cause) {
      console.error("[payment] saving the sale failed:", cause);
      // An error can arrive after the save went through: look before saying it did not.
      const saved = await findSavedSale<SaleRecord>(id).catch(() => null);
      if (saved) kitchenBillPaid();
      else setError(NOT_SAVED);
      return saved;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return { complete, saving, error, blocked, ready: prefix !== undefined };
}
