import { useEffect, useState, useSyncExternalStore } from "react";
import { salesVersion, subscribeSales } from "../../services/local-db/outbox";
import {
  getHistorySale,
  historyMethods,
  historyTotals,
  listHistory,
  type HistoryFilters,
  type HistoryRow,
  type HistorySale,
  type HistoryTotals,
} from "../../services/local-db/salesHistory";

const logReadFailure = (error: unknown) => {
  console.error("[sales] could not read the sales on this till:", error);
};

const EMPTY_TOTALS: HistoryTotals = { count: 0, total: 0, discount: 0, cash: 0, units: 0 };

/** Changes whenever a sale is saved or its upload state changes. */
const useSalesVersion = () => useSyncExternalStore(subscribeSales, salesVersion, salesVersion);

/**
 * One page of this tablet's sales and the totals for the whole filtered list, read from the
 * tablet's own copy. `loading` is true only before the first answer.
 */
export function useSalesHistory(filters: HistoryFilters, page: number, pageSize: number) {
  const version = useSalesVersion();
  const [state, setState] = useState<{
    rows: HistoryRow[];
    totals: HistoryTotals;
    loading: boolean;
  }>({ rows: [], totals: EMPTY_TOTALS, loading: true });

  const key = JSON.stringify(filters);
  useEffect(() => {
    let stale = false;
    Promise.all([listHistory(filters, pageSize, (page - 1) * pageSize), historyTotals(filters)])
      .then(([rows, totals]) => {
        if (!stale) setState({ rows, totals, loading: false });
      })
      .catch(logReadFailure);
    return () => {
      stale = true;
    };
    // `filters` is compared by its contents.
  }, [key, page, pageSize, version]);

  return state;
}

/** The payment method names found in this tablet's sales, for the filter. */
export function useHistoryMethods(open: boolean): string[] {
  const version = useSalesVersion();
  const [methods, setMethods] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    let stale = false;
    historyMethods()
      .then((next) => {
        if (!stale) setMethods(next);
      })
      .catch(logReadFailure);
    return () => {
      stale = true;
    };
  }, [open, version]);
  return methods;
}

/** One sale, kept up to date as its upload state changes. Undefined while it is being read. */
export function useHistorySale(id: string): HistorySale | null | undefined {
  const version = useSalesVersion();
  const [sale, setSale] = useState<HistorySale | null | undefined>(undefined);
  useEffect(() => {
    let stale = false;
    getHistorySale(id)
      .then((next) => {
        if (!stale) setSale(next);
      })
      .catch((error) => {
        logReadFailure(error);
        if (!stale) setSale(null);
      });
    return () => {
      stale = true;
    };
  }, [id, version]);
  return sale;
}
