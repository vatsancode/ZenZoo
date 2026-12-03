import type { BadgeTone } from "../../components/Badge";
import type { HistoryStatus } from "../../services/local-db/salesHistory";

export const UPLOAD_LABEL: Record<HistoryStatus, string> = {
  uploaded: "Uploaded",
  waiting: "Waiting",
  needs_review: "Needs attention",
};

/** Green once the server has it, amber while waiting, red when someone must look. */
export function uploadTone(status: HistoryStatus): BadgeTone {
  return status === "uploaded" ? "success" : status === "waiting" ? "warning" : "danger";
}

/** What the server noticed about a sale, in plain words (server: capabilities/sales/recordTillSale). */
const FLAG_TEXT: Record<string, string> = {
  price_changed: "A price had changed on the server. The till's price was kept.",
  stock_short: "The server had less stock than was sold. It is recorded as owed.",
  item_unavailable: "An item had been switched off on the server.",
  method_off: "A payment method or its account had been switched off.",
  customer_archived: "The customer had been archived.",
  customer_missing: "The customer wasn't found, so it was saved as a walk-in.",
  cashier_inactive: "The cashier is no longer active.",
  cashier_missing: "The cashier wasn't found, so it was saved under the owner.",
  clock_wrong: "The tablet's clock was ahead, so it was saved with the time it arrived.",
  duplicate_number: "Another sale already had this receipt number.",
  old_sale: "It reached the server more than 30 days after it was made.",
  quantity_unit: "A quantity has decimals, but its unit is now counted in whole numbers.",
};

export function flagText(flag: string): string {
  return FLAG_TEXT[flag] ?? "The server noted something about this sale.";
}
