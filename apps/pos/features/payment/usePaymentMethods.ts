import { useEffect, useState, useSyncExternalStore } from "react";
import {
  paymentMethodsVersion,
  readPaymentMethods,
  subscribePaymentMethods,
  type LocalPaymentMethod,
} from "../../services/payments/paymentMethodRepo";
import { syncPaymentMethods } from "../../services/sync/paymentMethodSync";

/**
 * The payment methods saved on this till, so they are offered with no connection too. `loading`
 * stays true until a list has reached this till once. Opening the payment screen also asks the
 * server for anything new.
 */
export function usePaymentMethods(): { methods: LocalPaymentMethod[]; loading: boolean } {
  const version = useSyncExternalStore(
    subscribePaymentMethods,
    paymentMethodsVersion,
    paymentMethodsVersion,
  );
  const [result, setResult] = useState<{ methods: LocalPaymentMethod[]; loading: boolean }>({
    methods: [],
    loading: true,
  });

  useEffect(() => {
    void syncPaymentMethods();
  }, []);

  useEffect(() => {
    let stale = false;
    readPaymentMethods()
      .then(({ methods, pulled }) => {
        if (!stale) setResult({ methods, loading: !pulled });
      })
      .catch((error) => {
        console.error("[payment] could not read the payment methods saved on this till:", error);
      });
    return () => {
      stale = true;
    };
  }, [version]);

  return result;
}
