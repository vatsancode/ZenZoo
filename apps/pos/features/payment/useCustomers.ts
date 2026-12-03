import { useEffect, useState, useSyncExternalStore } from "react";
import {
  customersPulled,
  customersVersion,
  getLocalCustomer,
  searchCustomers,
  subscribeCustomers,
} from "../../services/customers/customerRepo";
import { syncCustomers } from "../../services/sync/customerSync";
import type { PosCustomer } from "./customers";

/** How many matches the picker lists; typing narrows them down. */
export const CUSTOMER_MATCHES = 30;

const useCustomersVersion = () =>
  useSyncExternalStore(subscribeCustomers, customersVersion, customersVersion);

const logReadFailure = (error: unknown) => {
  console.error("[payment] could not read the customers saved on this till:", error);
};

/**
 * Customers matching what was typed, from the till's own copy - so it works with no connection.
 * `loading` stays true until the whole list has reached this till once.
 */
export function useCustomerSearch(query: string) {
  const version = useCustomersVersion();
  const [result, setResult] = useState<{ matches: PosCustomer[]; more: boolean; loading: boolean }>(
    {
      matches: [],
      more: false,
      loading: true,
    },
  );

  useEffect(() => {
    // A slower, older search must not overwrite a newer one.
    let stale = false;
    // One extra row says whether there are more than the list shows.
    Promise.all([searchCustomers(query, CUSTOMER_MATCHES + 1), customersPulled()])
      .then(([rows, pulled]) => {
        if (stale) return;
        setResult({
          matches: rows.slice(0, CUSTOMER_MATCHES),
          more: rows.length > CUSTOMER_MATCHES,
          loading: !pulled,
        });
      })
      .catch(logReadFailure);
    return () => {
      stale = true;
    };
  }, [query, version]);

  return result;
}

/**
 * The customer chosen for this payment, kept in step with the till's copy (a new name or balance
 * shows at once). If they are no longer on it (archived), `onRemoved` is told. Opening the payment
 * screen also asks the server for anything new.
 */
export function useChosenCustomer(onRemoved: (customer: PosCustomer) => void) {
  const version = useCustomersVersion();
  const [customer, setCustomer] = useState<PosCustomer | undefined>(undefined);

  useEffect(() => {
    void syncCustomers();
  }, []);

  const id = customer?.id;
  useEffect(() => {
    if (!customer) return;
    let stale = false;
    getLocalCustomer(customer.id)
      .then((latest) => {
        if (stale) return;
        setCustomer(latest ?? undefined);
        if (!latest) onRemoved(customer);
      })
      .catch(logReadFailure);
    return () => {
      stale = true;
    };
    // Re-read only when the saved customers change or someone else is chosen.
  }, [id, version]);

  return [customer, setCustomer] as const;
}
