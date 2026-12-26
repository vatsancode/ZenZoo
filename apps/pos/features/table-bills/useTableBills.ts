import { useSyncExternalStore } from "react";
import {
  subscribeTableBills,
  tableBillsState,
  type TableBillsState,
} from "../../services/table-bills/tableBillStore";

/** The bills between the table tablets and the counter, kept up to date. */
export function useTableBills(): TableBillsState {
  return useSyncExternalStore(subscribeTableBills, tableBillsState, tableBillsState);
}
