import { startCatalogueSync } from "./catalogueSync";
import { startCustomerSync } from "./customerSync";
import { startPaymentMethodSync } from "./paymentMethodSync";

/**
 * The menu, customers and payment methods come from the tablet's own copy; this brings them up to
 * date now and keeps them so. With no session yet they do nothing until there is one.
 */
export function startSyncs(): void {
  startCatalogueSync();
  startCustomerSync();
  startPaymentMethodSync();
}
