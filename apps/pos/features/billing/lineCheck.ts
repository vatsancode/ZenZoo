// Compares a line already on a bill with the catalogue as it is now: a sync (or a switch on the
// Catalogue screen) can change the price or take the item off sale while the bill is still open.
// Nothing is changed here - the cashier is told, and decides.
import type { Paise } from "@zenzoo/pricing";
import type { CatalogueItem } from "../catalogue/catalogueData";

export type LineIssue =
  /** Switched off or gone: it has to come off the bill. */
  | { kind: "unavailable" }
  /** Now sells at `price`, not what the line says. */
  | { kind: "price"; price: Paise };

export function checkLine(
  line: { itemId: string; variantId: string; unitPrice: Paise },
  items: CatalogueItem[],
): LineIssue | null {
  const item = items.find((candidate) => candidate.id === line.itemId);
  const variant = item?.variants?.find((candidate) => candidate.id === line.variantId);
  if (!item || !item.enabled || item.pricing !== "fixed" || !variant || !variant.enabled) {
    return { kind: "unavailable" };
  }
  return variant.price === line.unitPrice ? null : { kind: "price", price: variant.price };
}
