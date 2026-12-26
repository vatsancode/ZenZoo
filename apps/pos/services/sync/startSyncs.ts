import { getPairedTill, isTable } from "../api/deviceSession";
import { startCatalogueSync } from "./catalogueSync";
import { startCustomerSync } from "./customerSync";
import { startPaymentMethodSync } from "./paymentMethodSync";

/**
 * The menu, customers and payment methods come from the tablet's own copy; this brings them up to
 * date now and keeps them so. With no session yet they do nothing until there is one. A table tablet
 * takes no payment, so it only needs the menu, and the server gives it nothing else.
 */
export function startSyncs(): void {
  startCatalogueSync();
  getPairedTill()
    .then((tablet) => {
      if (tablet && isTable(tablet)) return;
      startCustomerSync();
      startPaymentMethodSync();
    })
    .catch((error) => console.error("[sync] could not read this tablet's pairing:", error));
}
