import { formatPrice } from "../../lib/stock-display";

// A till sale's flags in plain words (what the server notes: server/api/.../recordTillSale.ts).

type Detail = Record<string, unknown>;

const rupees = (paise: unknown) => (typeof paise === "number" ? formatPrice(paise / 100) : "?");
const word = (value: unknown, fallback: string) =>
  typeof value === "string" && value.trim() !== "" ? value : fallback;

function itemsOf(details: unknown): Detail[] {
  const items = (details as { items?: unknown } | null)?.items;
  return Array.isArray(items)
    ? items.filter((item): item is Detail => typeof item === "object" && item !== null)
    : [];
}

function tillTime(value: unknown): string {
  if (typeof value !== "string") return "a later date";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/** One sentence per thing the server noted, for one flag. */
export function flagLines(kind: string, details: unknown): string[] {
  const items = itemsOf(details);
  const each = (make: (item: Detail) => string) => (items.length ? items.map(make) : [make({})]);
  switch (kind) {
    case "price_changed":
      return each(
        (i) =>
          `${word(i.name, "An item")} was sold at ${rupees(i.tillPrice)}; the price is now ${rupees(i.serverPrice)}.`,
      );
    case "stock_short":
      return each((i) => {
        const name = word(i.name, "An item");
        if (typeof i.sold !== "number" || typeof i.short !== "number") {
          return `${name}: sold more than the recorded stock.`;
        }
        if (i.short >= i.sold) return `${name}: ${i.sold} sold, none in the recorded stock.`;
        return `${name}: ${i.sold} sold, only ${Math.round((i.sold - i.short) * 1000) / 1000} in the recorded stock, ${i.short} owed.`;
      });
    case "item_unavailable":
      return each((i) => `${word(i.name, "An item")} was sold after it was switched off.`);
    case "method_off":
      return each(
        (i) =>
          `Paid by ${word(i.name, "a method")} after it, or its account, was switched off. The money went to its linked account.`,
      );
    case "customer_archived":
      return each((i) => `${word(i.name, "The customer")} had been archived.`);
    case "customer_missing":
      return each((i) =>
        `The customer ${word(i.name, "")} wasn't found, so it was saved as a walk-in.`.replace(
          "  ",
          " ",
        ),
      );
    case "cashier_inactive":
      return each((i) => `${word(i.name, "The cashier")} is no longer active.`);
    case "cashier_missing":
      return each((i) =>
        `The cashier ${word(i.name, "")} wasn't found, so it was saved under the owner.`.replace(
          "  ",
          " ",
        ),
      );
    case "clock_wrong":
      return each(
        (i) =>
          `The tablet's clock said ${tillTime(i.tillTime)}, so it was saved with the time it arrived. Check the tablet's clock.`,
      );
    case "duplicate_number":
      return each(
        (i) =>
          `Printed as ${word(i.printed, "?")}, which another sale already had. Saved as ${word(i.savedAs, "?")}.`,
      );
    case "old_sale":
      return each(
        (i) => `Made on ${tillTime(i.soldAt)} and reached the server more than 30 days later.`,
      );
    case "quantity_unit":
      return each(
        (i) =>
          `${word(i.name, "An item")}: ${i.quantity ?? "?"} sold, but its unit (${word(i.unit, "?")}) is counted in whole numbers.`,
      );
    default:
      return ["The server noted something about this sale."];
  }
}

/** A short title per kind, for the list. */
export const FLAG_TITLE: Record<string, string> = {
  price_changed: "Price changed",
  stock_short: "Short stock",
  item_unavailable: "Item switched off",
  method_off: "Payment method switched off",
  customer_archived: "Customer archived",
  customer_missing: "Customer not found",
  cashier_inactive: "Cashier no longer active",
  cashier_missing: "Cashier not found",
  clock_wrong: "Tablet clock wrong",
  duplicate_number: "Receipt number used twice",
  old_sale: "Uploaded late",
  quantity_unit: "Unit counted whole",
};
